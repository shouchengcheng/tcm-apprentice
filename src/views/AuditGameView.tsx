import { useEffect, useState } from 'react';
import { useGame } from '../context/useGame';
import {
  AUDIT_WAVE_SIZE,
  buildShuffledAuditDeck,
  evaluateAuditChoice,
  getAuditInitialSeconds,
  getWaveRiskMultiplier,
  getWaveTimeLimitPerSlip,
  type AuditFeedbackRecord,
  type AuditGameMode,
  type AuditRunOptions,
  type AuditSettlementResult,
} from '../engine/prescriptionAudit';
import { SKILL_IDS, hasSkill, isDivisionGateOpen } from '../engine/skills';
import type { AuditTicketDef } from '../types/knowledge';

export function AuditGameView() {
  const { save, commitAuditSettlement, setActiveTab } = useGame();

  const initialSeconds = getAuditInitialSeconds(save);
  const hasHourglass = hasSkill(save, SKILL_IDS.AUDIT_HOURGLASS);
  const auditUnlocked =
    isDivisionGateOpen(save) &&
    (save.tracks.herbal.unlocked || save.tracks.acupuncture.unlocked);

  const [mode, setMode] = useState<AuditGameMode>('wave');
  const [phase, setPhase] = useState<'briefing' | 'running' | 'wave_decision' | 'settled'>('briefing');
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [slipMaxSec, setSlipMaxSec] = useState(getWaveTimeLimitPerSlip(1, hasHourglass));
  const [wave, setWave] = useState(1);
  const [waveProgress, setWaveProgress] = useState(0);
  const [deck, setDeck] = useState<AuditTicketDef[]>([]);
  const [cursor, setCursor] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [history, setHistory] = useState<{ ticket: AuditTicketDef; isCorrect: boolean }[]>([]);
  const [lastFeedback, setLastFeedback] = useState<AuditFeedbackRecord | null>(null);
  const [settlement, setSettlement] = useState<AuditSettlementResult | null>(null);

  const startRun = (selectedMode: AuditGameMode = mode) => {
    setMode(selectedMode);
    setDeck(buildShuffledAuditDeck());
    setCursor(0);
    setCombo(0);
    setMaxCombo(0);
    setHistory([]);
    setLastFeedback(null);
    setSettlement(null);
    setWave(1);
    setWaveProgress(0);
    if (selectedMode === 'wave') {
      const firstLimit = getWaveTimeLimitPerSlip(1, hasHourglass);
      setSlipMaxSec(firstLimit);
      setSecondsLeft(firstLimit);
    } else {
      const totalSec = getAuditInitialSeconds(save);
      setSlipMaxSec(totalSec);
      setSecondsLeft(totalSec);
    }
    setPhase('running');
  };

  useEffect(() => {
    if (phase !== 'running') return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const finishAuditRun = (
    finalHistory: { ticket: AuditTicketDef; isCorrect: boolean }[],
    finalMaxCombo: number,
    options?: AuditRunOptions
  ) => {
    const res = commitAuditSettlement(finalHistory, finalMaxCombo, options);
    setSettlement(res);
    setPhase('settled');
  };

  // Trigger settlement cleanly when countdown hits 0
  if (phase === 'running' && secondsLeft === 0) {
    if (mode === 'wave') {
      const currentTicket = deck[cursor % Math.max(1, deck.length)];
      const timeoutHistory = currentTicket
        ? [...history, { ticket: currentTicket, isCorrect: false }]
        : history;
      finishAuditRun(timeoutHistory, maxCombo, {
        mode: 'wave',
        wavesCleared: Math.max(0, wave - 1),
        riskMultiplier: 0,
        bustedByLeak: true,
      });
    } else {
      finishAuditRun(history, maxCombo, { mode: 'classic' });
    }
  }

  const advanceDeckCursor = (nextHistLen: number) => {
    if (cursor + 1 >= deck.length) {
      setDeck(buildShuffledAuditDeck(nextHistLen * 37 + 19));
      setCursor(0);
    } else {
      setCursor((c) => c + 1);
    }
  };

  const handleDecision = (approve: boolean) => {
    if (phase !== 'running' || secondsLeft <= 0) return;
    const currentTicket = deck[cursor % deck.length];
    const feedback = evaluateAuditChoice(currentTicket, approve);

    const nextCombo = feedback.isCorrect ? combo + 1 : 0;
    const nextMaxCombo = Math.max(maxCombo, nextCombo);
    const nextHistory = [...history, { ticket: currentTicket, isCorrect: feedback.isCorrect }];

    setCombo(nextCombo);
    setMaxCombo(nextMaxCombo);
    setHistory(nextHistory);
    setLastFeedback(feedback);

    if (mode === 'wave') {
      const leakedDanger = !currentTicket.shouldApprove && !feedback.isCorrect;
      if (leakedDanger) {
        finishAuditRun(nextHistory, nextMaxCombo, {
          mode: 'wave',
          wavesCleared: Math.max(0, wave - 1),
          riskMultiplier: 0,
          bustedByLeak: true,
        });
        return;
      }

      const nextProgress = waveProgress + 1;
      advanceDeckCursor(nextHistory.length);
      if (nextProgress >= AUDIT_WAVE_SIZE) {
        setWaveProgress(AUDIT_WAVE_SIZE);
        setPhase('wave_decision');
      } else {
        setWaveProgress(nextProgress);
        const limit = getWaveTimeLimitPerSlip(wave, hasHourglass);
        setSlipMaxSec(limit);
        setSecondsLeft(limit);
      }
      return;
    }

    // Classic 120s mode
    advanceDeckCursor(nextHistory.length);
  };

  const handleContinueNextWave = () => {
    const nextWave = wave + 1;
    const nextLimit = getWaveTimeLimitPerSlip(nextWave, hasHourglass);
    setWave(nextWave);
    setWaveProgress(0);
    setSlipMaxSec(nextLimit);
    setSecondsLeft(nextLimit);
    setPhase('running');
  };

  const handleCashOutWave = () => {
    finishAuditRun(history, maxCombo, {
      mode: 'wave',
      wavesCleared: wave,
      riskMultiplier: getWaveRiskMultiplier(wave),
      bustedByLeak: false,
    });
  };

  if (phase === 'briefing') {
    return (
      <section className="folio-panel folio-panel-classic" aria-labelledby="audit-brief-title">
        <div className="section-header">
          <div>
            <h1 id="audit-brief-title" className="section-title" style={{ fontSize: '1.45rem' }}>
              极速审方官 · 高压处方核验台
            </h1>
            <p className="section-subtitle">
              限时审阅汤剂与针灸处方，专克「十八反十九畏、妊娠禁忌、同名异方、生熟炮制、寒热误治」高危红线
            </p>
          </div>
          <span className="tag tag-cinnabar">
            {hasHourglass ? '延刻审方漏已生效' : '标准审方沙漏'}
          </span>
        </div>

        <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
          <div className="callout-box">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>急诊波次押注模式（推荐）：</strong>
            <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
              <li>每波 <strong>{AUDIT_WAVE_SIZE} 张处方</strong>，随波次推进显性压缩单张限时（18s → 14s → 11s → 8s{hasHourglass ? '，沙漏 +3s' : ''}）。</li>
              <li>每波清零后自主抉择：<strong>封单稳收</strong>（锁定 ×1.0 / ×1.5 / ×2.2 / ×3.0 倍率）或<strong>加注下波</strong>。</li>
              <li>若加注波次中<strong>漏放违禁危方或单张超时</strong>，本局押注赏金即刻归零并扣声誉！</li>
            </ul>
          </div>

          <div className="callout-box callout-amber">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>经典 120 秒模式 & 防盲猜红线：</strong>
            <p style={{ marginTop: '0.4rem', fontSize: '0.88rem' }}>
              经典模式限时 <strong>{initialSeconds} 秒</strong> 连续审单。无论何种模式，均严禁盲点混钱：需审满 <strong>4 单且正判率 ≥ 70%</strong> 方解锁高额赏金；错判词条将直接记入今日艾宾浩斯错题本！
            </p>
          </div>
        </div>

        {!auditUnlocked ? (
          <div className="callout-box callout-amber">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>
              脚手架准入提示（先筑通识，再司审方）：
            </strong>
            <p style={{ marginTop: '0.4rem', fontSize: '0.9rem' }}>
              审方核验涉及《中药学》十八反十九畏、《方剂学》寒热配伍及《针灸学》禁针与妊娠禁忌。请先修习《通识底座脉》开启「医馆分科」，并至少拜入<strong>「本草方药脉」</strong>或<strong>「经络针灸脉」</strong>其一后，方可升座执印审方！
            </p>
            <div style={{ marginTop: '0.75rem' }}>
              <button
                id="btn-audit-goto-tracks"
                type="button"
                className="btn btn-primary btn-mobile-full"
                onClick={() => setActiveTab('tracks')}
              >
                前往杏林分科修习馆筑基拜师
              </button>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button
              id="btn-start-audit-wave"
              type="button"
              className="btn btn-primary btn-mobile-full"
              onClick={() => startRun('wave')}
            >
              开启「急诊波次押注」审方（推荐）
            </button>
            <button
              id="btn-start-audit-run"
              type="button"
              className="btn btn-indigo btn-mobile-full"
              onClick={() => startRun('classic')}
            >
              开启经典 {initialSeconds} 秒连续审方
            </button>
          </div>
        )}
      </section>
    );
  }

  if (phase === 'wave_decision') {
    const curMult = getWaveRiskMultiplier(wave);
    const nextMult = getWaveRiskMultiplier(wave + 1);
    const nextLimit = getWaveTimeLimitPerSlip(wave + 1, hasHourglass);

    return (
      <section className="folio-panel folio-panel-classic" aria-labelledby="audit-wave-decision-title">
        <div className="callout-box callout-success" style={{ marginBottom: '1rem' }}>
          <h2 id="audit-wave-decision-title" style={{ fontSize: '1.3rem' }}>
            第 {wave} 波急诊处方全部安全过关！
          </h2>
          <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
            当前已审 {history.length} 单（正判 {history.filter((h) => h.isCorrect).length} 单，最高连击 ×
            {maxCombo}）｜ 当前锁定赏金倍率：<strong>×{curMult.toFixed(1)}</strong>
          </p>
        </div>

        <div className="callout-box callout-amber" style={{ marginBottom: '1rem' }}>
          <strong>风险收益抉择（见好就收，还是乘胜加注？）：</strong>
          <p style={{ marginTop: '0.35rem', fontSize: '0.88rem' }}>
            若继续挑战<strong>第 {wave + 1} 波</strong>，单张审方时限将压缩至 <strong>{nextLimit} 秒/单</strong>，通关后总诊金倍率跃升至 <strong>×{nextMult.toFixed(1)}</strong>；但若新波次中漏放 1 张违禁危方或超时，本局押注诊金将直接归零！
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <button
            id="btn-audit-cashout"
            type="button"
            className="btn btn-indigo btn-mobile-full"
            onClick={handleCashOutWave}
          >
            封单稳收（按 ×{curMult.toFixed(1)} 倍率安全领赏）
          </button>
          <button
            id="btn-audit-next-wave"
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={handleContinueNextWave}
          >
            加注第 {wave + 1} 波（{nextLimit}s/单 · 冲 ×{nextMult.toFixed(1)} 倍率）→
          </button>
        </div>
      </section>
    );
  }

  if (phase === 'settled' && settlement) {
    return (
      <section className="folio-panel folio-panel-classic" aria-labelledby="audit-settle-title">
        <div
          className={`callout-box ${
            settlement.passedKnowledgeThreshold ? 'callout-success' : 'callout-danger'
          }`}
          style={{ marginBottom: '1rem' }}
        >
          <h1 id="audit-settle-title" style={{ fontSize: '1.32rem' }}>
            {settlement.bustedByLeak
              ? '急诊爆单 · 危方漏放/超时，本局押注归零！'
              : settlement.passedKnowledgeThreshold
                ? '审方严谨 · 悬壶守门人！'
                : '审方失察 · 未达七成准入红线'}
          </h1>
          <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
            共审阅 {settlement.totalReviewed} 单 ｜ 准确 {settlement.correctCount} 单 ｜ 失察{' '}
            {settlement.wrongCount} 单（正判率 {Math.round(settlement.accuracy * 100)}%）｜ 最高连击 ×
            {settlement.maxCombo}
            {settlement.mode === 'wave' &&
              ` ｜ 过关 ${settlement.wavesCleared} 波（倍率 ×${settlement.riskMultiplier.toFixed(1)}）`}
          </p>
        </div>

        <div className="grid-3" style={{ marginBottom: '1rem' }}>
          <div className="role-slot">
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>总医阶历练</span>
            <strong style={{ fontSize: '1.25rem', color: 'var(--cinnabar)' }}>
              +{settlement.rewards.globalExpGained} EXP
            </strong>
          </div>
          <div className="role-slot">
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>审方俸禄</span>
            <strong style={{ fontSize: '1.25rem', color: 'var(--amber-gold)' }}>
              +{settlement.rewards.goldGained} 铜钱
            </strong>
          </div>
          <div className="role-slot">
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>结算评定</span>
            <strong style={{ fontSize: '1.05rem' }}>
              {settlement.bustedByLeak
                ? '押注爆单归零'
                : settlement.passedKnowledgeThreshold
                  ? settlement.mode === 'wave'
                    ? `×${settlement.riskMultiplier.toFixed(1)} 倍封单领赏`
                    : '达标全额发放'
                  : '未满 70% 已折减'}
            </strong>
          </div>
        </div>

        {/* Mistake Review List */}
        {history.some((h) => !h.isCorrect) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1rem' }}>
            <strong style={{ fontFamily: 'var(--font-serif)' }}>本局错判处方复盘（已同步列入待复习队列）：</strong>
            {history
              .filter((h) => !h.isCorrect)
              .slice(0, 6)
              .map((h, i) => (
                <div key={`${h.ticket.id}-${i}`} className="callout-box callout-danger">
                  <div style={{ fontWeight: 700 }}>
                    {h.ticket.patient} — {h.ticket.diagnosis}（应选：
                    {h.ticket.shouldApprove ? '准予发药/施针' : '驳回改方'}）
                  </div>
                  <div style={{ fontSize: '0.85rem', marginTop: '0.2rem' }}>
                    {h.ticket.explanation}
                  </div>
                </div>
              ))}
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={() => startRun(mode)}
          >
            再开一局（{mode === 'wave' ? '波次押注' : '经典 120s'}）
          </button>
          <button
            type="button"
            className="btn btn-mobile-full"
            onClick={() => setPhase('briefing')}
          >
            返回模式选择
          </button>
        </div>
      </section>
    );
  }

  // Active Running View
  const currentTicket = deck[cursor % Math.max(1, deck.length)];
  const timePct = Math.max(0, Math.round((secondsLeft / Math.max(1, slipMaxSec)) * 100));
  const isPregnantHighlight = currentTicket?.patient.includes('妊') || currentTicket?.patient.includes('孕');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Countdown & Live Metrics Bar */}
      <section className="folio-panel">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.6rem',
            marginBottom: '0.55rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {mode === 'wave' && (
              <span className="tag tag-indigo">
                第 {wave} 波（{waveProgress + 1}/{AUDIT_WAVE_SIZE} 单 · ×{getWaveRiskMultiplier(wave).toFixed(1)}）
              </span>
            )}
            <span
              className={`tag ${
                secondsLeft <= (mode === 'wave' ? 4 : 20) ? 'tag-danger' : 'tag-cinnabar'
              }`}
            >
              {mode === 'wave' ? `本单倒计时：${secondsLeft} 秒` : `更漏剩余：${secondsLeft} 秒`}
            </span>
            <span className="tag tag-amber">连击 ×{combo}</span>
            <span className="tag">
              已审 {history.length} 单（正判 {history.filter((h) => h.isCorrect).length}）
            </span>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() =>
              finishAuditRun(history, maxCombo, {
                mode,
                wavesCleared: Math.max(0, wave - 1),
                riskMultiplier: mode === 'wave' ? getWaveRiskMultiplier(Math.max(1, wave - 1)) : 1,
                bustedByLeak: false,
              })
            }
          >
            提前交卷结算
          </button>
        </div>

        <div className="exp-bar-track">
          <div className="exp-bar-fill" style={{ width: `${timePct}%` }} />
        </div>
      </section>

      {/* Active Prescription Slip */}
      {currentTicket && (
        <section className="folio-panel folio-panel-classic" aria-live="polite">
          <div className="prescription-paper">
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
              <span className="tag tag-indigo">{currentTicket.rxType}</span>
              <span className={isPregnantHighlight ? 'tag tag-danger' : 'tag'}>
                患者：{currentTicket.patient}
              </span>
            </div>

            <div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>临床辨证诊断</div>
              <h2 style={{ fontSize: '1.22rem', marginTop: '0.15rem' }}>
                {currentTicket.diagnosis}
              </h2>
            </div>

            <div
              style={{
                padding: '0.85rem',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-hairline)',
              }}
            >
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                拟签发药味剂量 / 针刺穴位法度：
              </div>
              <div
                style={{
                  fontFamily: 'var(--font-serif)',
                  fontSize: '1.08rem',
                  fontWeight: 700,
                  lineHeight: 1.55,
                }}
              >
                {currentTicket.itemsText}
              </div>
            </div>

            <div className="grid-2" style={{ marginTop: '0.25rem' }}>
              <button
                id="btn-audit-approve"
                type="button"
                className="btn btn-indigo"
                style={{ minHeight: '3.1rem', fontSize: '1rem' }}
                onClick={() => handleDecision(true)}
              >
                ✓ 准予发药 / 施针
              </button>
              <button
                id="btn-audit-reject"
                type="button"
                className="btn btn-primary"
                style={{ minHeight: '3.1rem', fontSize: '1rem' }}
                onClick={() => handleDecision(false)}
              >
                ✕ 驳回改方（存有违禁/误治）
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Instant Last-Slip Audit Feedback */}
      {lastFeedback && (
        <div
          className={`callout-box ${
            lastFeedback.isCorrect ? 'callout-success' : 'callout-danger'
          }`}
        >
          <strong>
            {lastFeedback.isCorrect ? '【上一单：明察秋毫】' : '【上一单：审方失察】'}
            {lastFeedback.violationCategory ? `（${lastFeedback.violationCategory}）` : ''}：
          </strong>{' '}
          {lastFeedback.explanation}
        </div>
      )}
    </div>
  );
}
