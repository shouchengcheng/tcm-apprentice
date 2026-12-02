import { useState } from 'react';
import { useGame } from '../context/useGame';
import { casesById, casesData, tracksById } from '../data';
import {
  buildCaseBypassQuestions,
  createConsultationSession,
  getExamEffectiveCost,
  getNewSynergyHintForCase,
  isCaseUnlockedForPlayer,
  type CaseBypassQuestion,
} from '../engine/consultation';
import { getConsultationDepositCost } from '../engine/governance';
import { SKILL_IDS, getGlobalRankMeta, hasSkill } from '../engine/skills';
import type { ConsultationEvaluation, ConsultationSessionState } from '../types/engine';
import type { FourExamKey } from '../types/knowledge';

const EXAM_KEYS: FourExamKey[] = ['inspection', 'auscultation', 'inquiry', 'palpation'];

const MODALITY_META = [
  { key: 'herbal', title: '汤液内服处方（本草方药脉）' },
  { key: 'acupuncture', title: '经络刺灸配穴（经络针灸脉）' },
  { key: 'tuina', title: '手法理筋整复（推拿正骨脉）' },
  { key: 'yangsheng', title: '药食起居将息（食疗养生脉）' },
] as const;

export function ClinicView() {
  const { save, submitConsultation, setActiveTab, payDeposit, unlockCaseViaExam } = useGame();

  const [session, setSession] = useState<ConsultationSessionState | null>(null);
  const [evaluation, setEvaluation] = useState<ConsultationEvaluation | null>(null);

  // Pure knowledge-gated bypass exam state (3/3 correct unlocks case regardless of rank)
  const [bypassCaseId, setBypassCaseId] = useState<string | null>(null);
  const [bypassQuestions, setBypassQuestions] = useState<CaseBypassQuestion[]>([]);
  const [bypassIdx, setBypassIdx] = useState(0);
  const [bypassPicked, setBypassPicked] = useState<number | null>(null);
  const [bypassCorrectCount, setBypassCorrectCount] = useState(0);
  const [bypassFinished, setBypassFinished] = useState(false);

  const rankMeta = getGlobalRankMeta(save.player.globalRank);
  const freePulseOwned = hasSkill(save, SKILL_IDS.FREE_PULSE);

  const startBypassExam = (caseId: string) => {
    setBypassCaseId(caseId);
    setBypassQuestions(buildCaseBypassQuestions(caseId));
    setBypassIdx(0);
    setBypassPicked(null);
    setBypassCorrectCount(0);
    setBypassFinished(false);
  };

  const closeBypassExam = () => {
    setBypassCaseId(null);
    setBypassQuestions([]);
    setBypassPicked(null);
    setBypassFinished(false);
  };

  const handleBypassAnswer = (optIdx: number) => {
    if (bypassPicked !== null || !bypassQuestions[bypassIdx]) return;
    setBypassPicked(optIdx);
    if (optIdx === bypassQuestions[bypassIdx].quiz.answerIndex) {
      setBypassCorrectCount((c) => c + 1);
    }
  };

  const handleBypassNext = () => {
    if (!bypassCaseId) return;
    if (bypassIdx + 1 < bypassQuestions.length) {
      setBypassIdx((i) => i + 1);
      setBypassPicked(null);
    } else {
      setBypassFinished(true);
      if (bypassCorrectCount === bypassQuestions.length && bypassQuestions.length > 0) {
        unlockCaseViaExam(bypassCaseId);
      }
    }
  };

  const startCase = (caseId: string) => {
    const c = casesById[caseId];
    const deposit = c ? getConsultationDepositCost(c.difficulty) : 0;
    if (deposit > 0 && !payDeposit(deposit, `坐堂会诊「${c.title}」`)) {
      return;
    }
    setEvaluation(null);
    setSession(createConsultationSession(save, caseId));
  };

  const handleRevealExam = (examKey: FourExamKey) => {
    if (!session || session.submitted) return;
    if (session.revealedExams.includes(examKey)) return;
    const cost = getExamEffectiveCost(save, session.caseId, examKey);
    if (session.apRemaining < cost) return;

    setSession({
      ...session,
      apRemaining: session.apRemaining - cost,
      revealedExams: [...session.revealedExams, examKey],
    });
  };

  const handleConfirmSyndrome = () => {
    if (!session || !session.selectedSyndromeId) return;
    setSession({
      ...session,
      syndromeConfirmed: true,
    });
  };

  const handleSelectTreatment = (
    modKey: 'herbal' | 'acupuncture' | 'tuina' | 'yangsheng',
    optionId: string
  ) => {
    if (!session || session.submitted) return;
    setSession((prev) => {
      if (!prev) return prev;
      const current = prev.selectedTreatments[modKey];
      return {
        ...prev,
        selectedTreatments: {
          ...prev.selectedTreatments,
          [modKey]: current === optionId ? undefined : optionId,
        },
      };
    });
  };

  const handleSubmitRx = () => {
    if (!session) return;
    const committed: ConsultationSessionState = { ...session, submitted: true };
    setSession(committed);
    const result = submitConsultation(committed);
    setEvaluation(result);
  };

  // Pure Knowledge-Gated Bypass Exam View
  if (bypassCaseId && !session) {
    const targetCase = casesById[bypassCaseId];
    const currentQ = bypassQuestions[bypassIdx];
    const passedBypass =
      bypassFinished && bypassCorrectCount === bypassQuestions.length && bypassQuestions.length > 0;

    return (
      <section className="folio-panel folio-panel-classic" aria-labelledby="bypass-exam-title">
        <div className="section-header">
          <div>
            <h1 id="bypass-exam-title" className="section-title" style={{ fontSize: '1.35rem' }}>
              悬壶揭榜 · 纯知识直通考核
            </h1>
            <p className="section-subtitle">
              目标医案：{targetCase?.title} ｜ 0 铜钱无损考核，答对全部 {bypassQuestions.length} 道辨证红线题即永久解锁接诊
            </p>
          </div>
          <button type="button" className="btn btn-sm" onClick={closeBypassExam}>
            返回候诊名册
          </button>
        </div>

        {bypassFinished ? (
          <div className={`callout-box ${passedBypass ? 'callout-success' : 'callout-amber'}`}>
            <h2 style={{ fontSize: '1.18rem' }}>
              {passedBypass
                ? '真知过关 · 揭榜成功！'
                : `揭榜未竟（答对 ${bypassCorrectCount} / ${bypassQuestions.length} 题，须全对直通）`}
            </h2>
            <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
              {passedBypass
                ? '你已凭纯正中医功底突破医阶门槛，永久解锁该疑难医案接诊资格！'
                : '本次考核零扣声誉、零扣铜钱，欢迎温书后随时再次凭真知揭榜！'}
            </p>
            <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', marginTop: '0.85rem' }}>
              {passedBypass ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    const cid = bypassCaseId;
                    closeBypassExam();
                    startCase(cid);
                  }}
                >
                  立即升堂接诊此案 →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => startBypassExam(bypassCaseId)}
                >
                  重新揭榜作答
                </button>
              )}
              <button type="button" className="btn" onClick={closeBypassExam}>
                返回候诊名册
              </button>
            </div>
          </div>
        ) : currentQ ? (
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', marginBottom: '0.65rem' }}>
              <span className="tag tag-cinnabar">
                第 {bypassIdx + 1} / {bypassQuestions.length} 题
              </span>
              <span className="tag tag-indigo">{currentQ.tag}</span>
              <span className="tag">当前答对 {bypassCorrectCount} 题</span>
            </div>

            <div className="prescription-paper" style={{ marginBottom: '0.85rem' }}>
              <p style={{ fontSize: '1rem', fontWeight: 600, lineHeight: 1.6 }}>{currentQ.quiz.stem}</p>
            </div>

            <div className="option-list">
              {currentQ.quiz.options.map((opt, idx) => {
                const picked = bypassPicked === idx;
                let cls = picked ? 'selected' : '';
                if (bypassPicked !== null) {
                  if (idx === currentQ.quiz.answerIndex) cls = 'correct';
                  else if (picked) cls = 'wrong';
                }
                return (
                  <button
                    key={opt}
                    type="button"
                    className={`option-btn ${cls}`}
                    disabled={bypassPicked !== null}
                    onClick={() => handleBypassAnswer(idx)}
                  >
                    <span className="tag">{String.fromCharCode(65 + idx)}</span>
                    <span>{opt}</span>
                  </button>
                );
              })}
            </div>

            {bypassPicked !== null && (
              <div
                className={`callout-box ${
                  bypassPicked === currentQ.quiz.answerIndex ? 'callout-success' : 'callout-danger'
                }`}
                style={{ marginTop: '0.85rem' }}
              >
                <p style={{ fontSize: '0.9rem' }}>{currentQ.quiz.explanation}</p>
                <div style={{ marginTop: '0.65rem' }}>
                  <button type="button" className="btn btn-primary btn-sm" onClick={handleBypassNext}>
                    {bypassIdx + 1 < bypassQuestions.length ? '下一题 →' : '查看揭榜结果'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : null}
      </section>
    );
  }

  // Case List Selection View
  if (!session) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
        <section className="folio-panel" aria-labelledby="clinic-hall-heading">
          <div className="section-header" style={{ marginBottom: '0.65rem' }}>
            <div>
              <h1 id="clinic-hall-heading" className="section-title" style={{ fontSize: '1.45rem' }}>
                悬壶坐堂问诊室
              </h1>
              <p className="section-subtitle">
                四诊合参审病机，单科可愈疾；兼修诸脉可触发多科协同，高阶疑难案亦支持「凭真知揭榜」零刷级直通
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span className="tag tag-cinnabar">每案初始行动点：{rankMeta.maxAp} AP</span>
              {freePulseOwned && <span className="tag tag-sage">叔和切脉诀：切诊 0 AP</span>}
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: '0.85rem' }}>
            {casesData.cases.map((c) => {
              const unlocked = isCaseUnlockedForPlayer(save, c);
              const bypassed =
                save.player.globalRank < c.requiredRank &&
                (save.abilities.unlockedCases ?? []).includes(c.id);
              const reqRankTitle = getGlobalRankMeta(c.requiredRank).title;
              const solved = (save.mastery[c.id]?.correct ?? 0) > 0;
              const newSynergyHint = getNewSynergyHintForCase(save, c);

              return (
                <div
                  key={c.id}
                  className={`track-card ${!unlocked ? 'locked' : ''}`}
                >
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', flexWrap: 'wrap' }}>
                      <span className="tag tag-indigo">
                        难度 {'★'.repeat(c.difficulty)} · {c.patientProfile.solarTerm}
                      </span>
                      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                        {newSynergyHint && (
                          <span className="tag tag-cinnabar" title={`已解锁新脉，重诊可触发「${newSynergyHint}」`}>
                            ★ 新脉可破 · 再诊悟协同
                          </span>
                        )}
                        {solved ? (
                          <span className="tag tag-sage">已治愈立卷</span>
                        ) : bypassed ? (
                          <span className="tag tag-sage">真知揭榜已通</span>
                        ) : !unlocked ? (
                          <span className="tag tag-amber">需「{reqRankTitle}」或揭榜直通</span>
                        ) : (
                          <span className="tag tag-cinnabar">候诊中</span>
                        )}
                      </div>
                    </div>

                    <h2 style={{ fontSize: '1.12rem' }}>{c.title}</h2>
                    <div style={{ fontSize: '0.83rem', color: 'var(--text-muted)' }}>
                      患者：{c.patientProfile.name}（{c.patientProfile.gender}，{c.patientProfile.age}岁，
                      {c.patientProfile.occupation}）
                    </div>
                    {c.patientProfile.note && (
                      <div style={{ fontSize: '0.8rem', color: 'var(--danger)', fontWeight: 600 }}>
                        {c.patientProfile.note}
                      </div>
                    )}
                    <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                      主诉：「{c.chiefComplaint}」
                    </p>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.35rem' }}>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                      支持协同：{c.synergyRules.map((s) => s.name).join(' / ')}
                    </span>
                    {unlocked ? (
                      <button
                        id={`btn-start-case-${c.id}`}
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => startCase(c.id)}
                      >
                        {getConsultationDepositCost(c.difficulty) > 0
                          ? `升堂接诊 (${getConsultationDepositCost(c.difficulty)}铜钱药资)`
                          : '升堂接诊'}
                      </button>
                    ) : (
                      <button
                        id={`btn-bypass-case-${c.id}`}
                        type="button"
                        className="btn btn-indigo btn-sm"
                        onClick={() => startBypassExam(c.id)}
                      >
                        凭真知揭榜（3题直通）
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    );
  }

  // Active Consultation Desk
  const activeCase = casesById[session.caseId];
  const unlockedModalityDefs = MODALITY_META.filter(
    (m) => save.tracks[m.key].unlocked && (activeCase.modalities[m.key]?.length ?? 0) > 0
  );
  const selectedModalityCount = Object.values(session.selectedTreatments).filter(Boolean).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
      {/* Case Header Bar */}
      <section className="folio-panel folio-panel-classic">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
              <span className="tag tag-cinnabar">坐堂诊案</span>
              <span className="tag">
                {activeCase.patientProfile.name} · {activeCase.patientProfile.gender} ·{' '}
                {activeCase.patientProfile.age}岁 · {activeCase.patientProfile.solarTerm}
              </span>
            </div>
            <h1 style={{ fontSize: '1.35rem', marginTop: '0.4rem' }}>{activeCase.title}</h1>
            <p style={{ marginTop: '0.3rem', color: 'var(--text-secondary)' }}>
              <strong>主诉：</strong>
              {activeCase.chiefComplaint}
            </p>
            {activeCase.patientProfile.note && (
              <p style={{ marginTop: '0.25rem', color: 'var(--danger)', fontWeight: 600, fontSize: '0.88rem' }}>
                {activeCase.patientProfile.note}
              </p>
            )}
          </div>

          <div style={{ display: 'flex', gap: '0.55rem', alignItems: 'center' }}>
            <span className="stat-chip stat-chip-rank">
              剩余问诊行动点：<strong>{session.apRemaining} / {session.apMax} AP</strong>
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setSession(null);
                setEvaluation(null);
              }}
            >
              返回候诊名册
            </button>
          </div>
        </div>
      </section>

      {/* Step 1: Four Examinations */}
      <section className="folio-panel" aria-labelledby="four-exams-heading">
        <div className="section-header">
          <div>
            <h2 id="four-exams-heading" className="section-title">
              第一步 · 望闻问切四诊采集
            </h2>
            <p className="section-subtitle">
              消耗行动点（AP）探查四诊实据；习得「叔和切脉诀」可 0 AP 免费诊脉
            </p>
          </div>
        </div>

        <div className="grid-2">
          {EXAM_KEYS.map((ek) => {
            const detail = activeCase.fourExams[ek];
            const revealed = session.revealedExams.includes(ek);
            const cost = getExamEffectiveCost(save, activeCase.id, ek);

            return (
              <div key={ek} className="role-slot" style={{ justifyContent: 'space-between', gap: '0.6rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1rem' }}>
                    {detail.label}
                  </strong>
                  {revealed ? (
                    <span className="tag tag-sage">已探明</span>
                  ) : (
                    <button
                      id={`btn-exam-${ek}`}
                      type="button"
                      className="btn btn-sm btn-indigo"
                      disabled={session.apRemaining < cost || session.submitted}
                      onClick={() => handleRevealExam(ek)}
                    >
                      施行诊察 ({cost === 0 ? '免费 0 AP' : `-${cost} AP`})
                    </button>
                  )}
                </div>

                {revealed ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <p style={{ fontSize: '0.9rem' }}>{detail.summary}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                      {detail.keyClues.map((clue) => (
                        <span key={clue} className="tag tag-amber">
                          {clue}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                    尚未诊察此项线索……
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Optional Aha-Loop: Contradiction Present Card */}
      {activeCase.contradictionChallenge &&
        session.revealedExams.includes(activeCase.contradictionChallenge.requiredExam) && (
          <section
            className="folio-panel"
            style={{ borderColor: 'var(--cinnabar)' }}
            aria-labelledby="contradiction-heading"
          >
            <div className="section-header">
              <div>
                <h2 id="contradiction-heading" className="section-title">
                  辨假存真 · 拍板指证核心矛盾（选做加分）
                </h2>
                <p className="section-subtitle">
                  {activeCase.contradictionChallenge.prompt}（命中额外 +{activeCase.contradictionChallenge.bonusScore} 洞察分、+{activeCase.contradictionChallenge.bonusGold} 铜钱）
                </p>
              </div>
              {session.contradictionResolved && (
                <span
                  className={`tag ${
                    activeCase.contradictionChallenge.evidenceOptions.find(
                      (e) => e.id === session.contradictionChoiceId
                    )?.isCorrect
                      ? 'tag-sage'
                      : 'tag-danger'
                  }`}
                >
                  {activeCase.contradictionChallenge.evidenceOptions.find(
                    (e) => e.id === session.contradictionChoiceId
                  )?.isCorrect
                    ? '指证命中'
                    : '指证偏离'}
                </span>
              )}
            </div>

            <div className="callout-box callout-amber" style={{ marginBottom: '0.75rem' }}>
              <strong>表面假象 / 迷惑点：</strong>
              {activeCase.contradictionChallenge.surfaceClaim}
            </div>

            <div className="option-list">
              {activeCase.contradictionChallenge.evidenceOptions.map((ev) => {
                const picked = session.contradictionChoiceId === ev.id;
                let cls = picked ? 'selected' : '';
                if (session.contradictionResolved) {
                  if (ev.isCorrect) cls = 'correct';
                  else if (picked) cls = 'wrong';
                }
                return (
                  <button
                    key={ev.id}
                    type="button"
                    className={`option-btn ${cls}`}
                    disabled={session.contradictionResolved || session.submitted}
                    onClick={() =>
                      setSession({
                        ...session,
                        contradictionChoiceId: ev.id,
                        contradictionResolved: true,
                      })
                    }
                  >
                    <span className="tag">{picked ? '●' : '○'}</span>
                    <span>{ev.label}</span>
                  </button>
                );
              })}
            </div>

            {session.contradictionResolved && (
              <div
                className={`callout-box ${
                  activeCase.contradictionChallenge.evidenceOptions.find(
                    (e) => e.id === session.contradictionChoiceId
                  )?.isCorrect
                    ? 'callout-success'
                    : 'callout-danger'
                }`}
                style={{ marginTop: '0.75rem' }}
              >
                <p style={{ fontSize: '0.9rem' }}>
                  {
                    activeCase.contradictionChallenge.evidenceOptions.find(
                      (e) => e.id === session.contradictionChoiceId
                    )?.feedback
                  }
                </p>
                {activeCase.contradictionChallenge.evidenceOptions.find(
                  (e) => e.id === session.contradictionChoiceId
                )?.isCorrect && (
                  <p style={{ marginTop: '0.35rem', fontWeight: 600, fontSize: '0.9rem' }}>
                    ★ {activeCase.contradictionChallenge.ahaReveal}
                  </p>
                )}
              </div>
            )}
          </section>
        )}

      {/* Step 2: Syndrome Differentiation */}
      <section className="folio-panel" aria-labelledby="syndrome-diff-heading">
        <div className="section-header">
          <div>
            <h2 id="syndrome-diff-heading" className="section-title">
              第二步 · 审证求机（先议病机，后议方药）
            </h2>
            <p className="section-subtitle">
              省下未用 AP 且准确定证可获「见微知著」洞察加分；但少于 2 诊仓促妄断致误将加重声誉惩戒
            </p>
          </div>
          {session.syndromeConfirmed && <span className="tag tag-sage">证型已立</span>}
        </div>

        <div className="option-list">
          {activeCase.syndromeOptions.map((syn) => {
            const isSelected = session.selectedSyndromeId === syn.id;
            let stateCls = isSelected ? 'selected' : '';
            if (evaluation) {
              if (syn.isCorrect) stateCls = 'correct';
              else if (isSelected) stateCls = 'wrong';
            }

            return (
              <button
                key={syn.id}
                type="button"
                className={`option-btn ${stateCls}`}
                disabled={session.syndromeConfirmed}
                onClick={() =>
                  setSession({ ...session, selectedSyndromeId: syn.id })
                }
              >
                <span className="tag">{isSelected ? '●' : '○'}</span>
                <span>{syn.name}</span>
              </button>
            );
          })}
        </div>

        {!session.syndromeConfirmed && (
          <div
            style={{
              marginTop: '0.85rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: '0.6rem',
            }}
          >
            <button
              id="btn-confirm-syndrome"
              type="button"
              className="btn btn-primary btn-mobile-full"
              disabled={!session.selectedSyndromeId || session.revealedExams.length === 0}
              onClick={handleConfirmSyndrome}
            >
              落锤定证，展开施治处方笺
            </button>
            {session.revealedExams.length === 0 && (
              <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                请至少采集 1 项四诊实据后再行定证
              </span>
            )}
          </div>
        )}
      </section>

      {/* Step 3: Dynamic Multi-Modality Treatment */}
      {session.syndromeConfirmed && (
        <section className="folio-panel" aria-labelledby="treatment-stage-heading">
          <div className="section-header">
            <div>
              <h2 id="treatment-stage-heading" className="section-title">
                第三步 · 多科协同施治处方笺
              </h2>
              <p className="section-subtitle">
                任选一门已修专科即可独立施治过关；若兼选多门契合治法，将激发高阶多科协同加成！
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => setActiveTab('tracks')}
            >
              去分科馆开启更多专业 →
            </button>
          </div>

          {unlockedModalityDefs.length === 0 ? (
            <div className="callout-box callout-amber" style={{ marginBottom: '1rem' }}>
              你当前处于<strong>纯通识筑基期</strong>（尚未开启方药/针灸/推拿/养生专科）。只要上方四诊采集 ≥ 3 项且<strong>辨证准确</strong>，即可凭通识辨证功底结案领赏；开启专科后将在此处解锁丰富处方手段！
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem' }}>
              {unlockedModalityDefs.map((mod) => {
                const options = activeCase.modalities[mod.key] ?? [];
                const pickedId = session.selectedTreatments[mod.key];
                return (
                  <div key={mod.key} className="prescription-paper">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.04rem' }}>
                        【{tracksById[mod.key].sealChar}】{mod.title}
                      </strong>
                      <span className="tag">可单选或不施此法</span>
                    </div>

                    <div className="option-list">
                      {options.map((opt) => {
                        const isPicked = pickedId === opt.id;
                        let cls = isPicked ? 'selected' : '';
                        if (evaluation && isPicked) {
                          cls = opt.score > 0 && !opt.isContraindicated ? 'correct' : 'wrong';
                        }
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            className={`option-btn ${cls}`}
                            disabled={session.submitted}
                            onClick={() => handleSelectTreatment(mod.key, opt.id)}
                          >
                            <span className="tag">{isPicked ? '已选' : '备选'}</span>
                            <div>
                              <div style={{ fontWeight: 600 }}>{opt.label}</div>
                              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                                {opt.sublabel}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {!session.submitted && (
            <div style={{ marginTop: '1rem', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                id="btn-submit-consultation"
                type="button"
                className="btn btn-primary btn-mobile-full"
                disabled={unlockedModalityDefs.length > 0 && selectedModalityCount === 0}
                onClick={handleSubmitRx}
              >
                朱批签发医案处方
              </button>
            </div>
          )}
        </section>
      )}

      {/* Step 4: Clinical Evaluation & Master Commentary */}
      {evaluation && (
        <section className="folio-panel folio-panel-classic" aria-labelledby="case-eval-heading">
          <div
            className={`callout-box ${
              evaluation.passed ? 'callout-success' : 'callout-danger'
            }`}
            style={{ marginBottom: '1rem' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <h2 id="case-eval-heading" style={{ fontSize: '1.22rem' }}>
                医案评级：【{evaluation.grade} 级】{evaluation.gradeTitle}
              </h2>
              <span className="tag tag-cinnabar">综合疗效分：{evaluation.totalScore}</span>
            </div>
            <p style={{ marginTop: '0.45rem', fontSize: '0.92rem' }}>
              <strong>辨证评议：</strong>
              {evaluation.syndromeFeedback}
            </p>
            {evaluation.apSavedBonusScore > 0 && (
              <p style={{ marginTop: '0.35rem', fontSize: '0.88rem', color: 'var(--jade-green)', fontWeight: 600 }}>
                ★ 见微知著 · 省 AP 速断加成：+{evaluation.apSavedBonusScore} 洞察分、+{evaluation.apSavedBonusGold} 铜钱
              </p>
            )}
            {evaluation.rushedWrongPenalty && (
              <p style={{ marginTop: '0.35rem', fontSize: '0.88rem', color: 'var(--danger)', fontWeight: 600 }}>
                ⚠ 未尽四诊（不足 2 诊）仓促妄断致误，额外加扣 5 点悬壶声誉！
              </p>
            )}
            {evaluation.contradictionResult?.hit && (
              <p style={{ marginTop: '0.35rem', fontSize: '0.88rem', color: 'var(--cinnabar)', fontWeight: 600 }}>
                ★ 拍板指证核心矛盾命中（+{evaluation.contradictionResult.bonusScore} 分 / +{evaluation.contradictionResult.bonusGold} 铜钱）：
                {evaluation.contradictionResult.ahaReveal}
              </p>
            )}
          </div>

          {evaluation.triggeredSynergies.length > 0 && (
            <div className="callout-box callout-amber" style={{ marginBottom: '1rem' }}>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.05rem' }}>
                ★ 触发多专业临床协同妙法：
              </strong>
              {evaluation.triggeredSynergies.map((syn) => (
                <div key={syn.name} style={{ marginTop: '0.4rem' }}>
                  <span className="tag tag-cinnabar" style={{ marginRight: '0.45rem' }}>
                    {syn.name} (+{syn.bonusGold} 铜钱)
                  </span>
                  <span>{syn.rationale}</span>
                </div>
              ))}
            </div>
          )}

          {evaluation.modalityFeedbacks.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem', marginBottom: '1rem' }}>
              {evaluation.modalityFeedbacks.map((mf) => (
                <div
                  key={mf.track}
                  className={`callout-box ${mf.isContraindicated || mf.score < 0 ? 'callout-danger' : ''}`}
                >
                  <strong>【{tracksById[mf.track].name}】{mf.optionLabel}：</strong>
                  <p style={{ marginTop: '0.2rem', fontSize: '0.88rem' }}>{mf.feedback}</p>
                </div>
              ))}
            </div>
          )}

          <div className="callout-box" style={{ marginBottom: '1rem' }}>
            <strong style={{ fontFamily: 'var(--font-serif)' }}>【太医馆复盘按语】</strong>
            <p style={{ marginTop: '0.25rem' }}>{activeCase.masterComment}</p>
          </div>

          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span className="stat-chip stat-chip-rank">
                总医阶 <strong>+{evaluation.rewards.globalExpGained} EXP</strong>
              </span>
              <span className="stat-chip stat-chip-gold">
                诊金 <strong>+{evaluation.rewards.goldGained} 铜钱</strong>
              </span>
              {Object.entries(evaluation.rewards.trackExpGained).map(([tid, val]) => (
                <span key={tid} className="stat-chip">
                  {tracksById[tid as keyof typeof tracksById].name} <strong>+{val} EXP</strong>
                </span>
              ))}
            </div>

            <button
              id="btn-back-to-clinic-list"
              type="button"
              className="btn btn-primary btn-mobile-full"
              onClick={() => {
                setSession(null);
                setEvaluation(null);
              }}
            >
              归档医案，继续接诊
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
