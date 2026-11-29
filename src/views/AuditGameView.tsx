import { useEffect, useState } from 'react';
import { useGame } from '../context/useGame';
import {
  buildShuffledAuditDeck,
  evaluateAuditChoice,
  getAuditInitialSeconds,
  type AuditFeedbackRecord,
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

  const [phase, setPhase] = useState<'briefing' | 'running' | 'settled'>('briefing');
  const [secondsLeft, setSecondsLeft] = useState(initialSeconds);
  const [deck, setDeck] = useState<AuditTicketDef[]>([]);
  const [cursor, setCursor] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [history, setHistory] = useState<{ ticket: AuditTicketDef; isCorrect: boolean }[]>([]);
  const [lastFeedback, setLastFeedback] = useState<AuditFeedbackRecord | null>(null);
  const [settlement, setSettlement] = useState<AuditSettlementResult | null>(null);

  const startRun = () => {
    const totalSec = getAuditInitialSeconds(save);
    setDeck(buildShuffledAuditDeck(Date.now()));
    setCursor(0);
    setCombo(0);
    setMaxCombo(0);
    setHistory([]);
    setLastFeedback(null);
    setSettlement(null);
    setSecondsLeft(totalSec);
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
    finalMaxCombo: number
  ) => {
    const res = commitAuditSettlement(finalHistory, finalMaxCombo);
    setSettlement(res);
    setPhase('settled');
  };

  // Trigger settlement cleanly when countdown hits 0
  if (phase === 'running' && secondsLeft === 0) {
    finishAuditRun(history, maxCombo);
  }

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

    // Reshuffle seamlessly if player clears entire deck within time limit
    if (cursor + 1 >= deck.length) {
      setDeck(buildShuffledAuditDeck(Date.now() + nextHistory.length));
      setCursor(0);
    } else {
      setCursor((c) => c + 1);
    }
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
              限时流水线审阅汤剂与针灸处方，专克「十八反十九畏、妊娠禁忌、神阙禁针、寒热误治、乌附超量」死记痛点
            </p>
          </div>
          <span className="tag tag-cinnabar">
            单局时限：{initialSeconds} 秒 {hasHourglass ? '(延刻审方漏已加成)' : ''}
          </span>
        </div>

        <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
          <div className="callout-box">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>五大核心审方红线：</strong>
            <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
              <li><strong>十八反十九畏</strong>：半夏反乌附、甘遂大戟战甘草、参芍叛藜芦。</li>
              <li><strong>妊娠禁刺禁药</strong>：怀妊妇女严禁针合谷、三阴交、肩井、关元及投乌附峻药。</li>
              <li><strong>禁针与危险深刺</strong>：神阙禁针，肩井深刺致气胸，风池严禁向内上深刺伤延髓。</li>
              <li><strong>寒热虚实误治</strong>：风寒表实误投生石膏苦寒，阴虚火旺误投姜附纯燥。</li>
              <li><strong>剧毒超量短煎</strong>：生附子、生川乌超量且不先煎久煎。</li>
            </ul>
          </div>

          <div className="callout-box callout-amber">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>防盲猜教育红线：</strong>
            <p style={{ marginTop: '0.4rem', fontSize: '0.88rem' }}>
              严禁无脑乱点混取铜钱！单局需至少审阅 <strong>4 张处方且正判率 ≥ 70%</strong> 方可解锁连击高额赏金与专精经验；盲目乱按仅得微薄辛苦费，错判词条将直接记入今日艾宾浩斯错题本！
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
          <button
            id="btn-start-audit-run"
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={startRun}
          >
            升座执印 · 开启 {initialSeconds} 秒极速审方
          </button>
        )}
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
            {settlement.passedKnowledgeThreshold
              ? '审方严谨 · 悬壶守门人！'
              : '审方失察 · 未达七成准入红线'}
          </h1>
          <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
            共审阅 {settlement.totalReviewed} 单 ｜ 准确 {settlement.correctCount} 单 ｜ 失察{' '}
            {settlement.wrongCount} 单（正判率 {Math.round(settlement.accuracy * 100)}%）｜ 最高连击 ×
            {settlement.maxCombo}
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
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>连击评定</span>
            <strong style={{ fontSize: '1.05rem' }}>
              {settlement.passedKnowledgeThreshold ? '达标全额发放' : '未满 70% 已折减'}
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
            onClick={startRun}
          >
            再开一局极速审方
          </button>
          <button
            type="button"
            className="btn btn-mobile-full"
            onClick={() => setPhase('briefing')}
          >
            返回审方说明
          </button>
        </div>
      </section>
    );
  }

  // Active Running View
  const currentTicket = deck[cursor % Math.max(1, deck.length)];
  const timePct = Math.max(0, Math.round((secondsLeft / initialSeconds) * 100));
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
            <span className={`tag ${secondsLeft <= 20 ? 'tag-danger' : 'tag-cinnabar'}`}>
              更漏剩余：{secondsLeft} 秒
            </span>
            <span className="tag tag-amber">连击 ×{combo}</span>
            <span className="tag">
              已审 {history.length} 单（正判{' '}
              {history.filter((h) => h.isCorrect).length}）
            </span>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => finishAuditRun(history, maxCombo)}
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
