import { useMemo, useState } from 'react';
import { useGame } from '../context/useGame';
import { acupointsById, chaptersById, herbsById, tracksById } from '../data';
import {
  detectAcuContraindications,
  detectHerbIncompatibilities,
  deterministicShuffle,
  evaluateAcuPrescription,
  evaluateHerbPrescription,
  evaluateSequenceOrder,
} from '../engine/miniGames';
import { SKILL_IDS, getGlobalRankMeta, hasSkill } from '../engine/skills';
import type {
  ChallengeAttemptResult,
  PracticeSessionConfig,
  RewardSummary,
  SandboxChallenge,
} from '../types/engine';
import type { FormulaRole, NeedlingTechnique } from '../types/knowledge';
import type { SaveDataV2, TrackId } from '../types/save';

const ROLES: FormulaRole[] = ['君', '臣', '佐', '使'];

interface ChallengeStepViewProps {
  challenge: SandboxChallenge;
  stepIdx: number;
  totalSteps: number;
  save: SaveDataV2;
  shieldAvailable: boolean;
  onAttemptCommitted: (res: ChallengeAttemptResult) => ChallengeAttemptResult;
  onNext: () => void;
}

function ChallengeStepView({
  challenge,
  stepIdx,
  totalSteps,
  save,
  onAttemptCommitted,
  onNext,
}: ChallengeStepViewProps) {
  const [attemptResult, setAttemptResult] = useState<ChallengeAttemptResult | null>(null);

  // Mode 1: Quiz state
  const [pickedQuizIdx, setPickedQuizIdx] = useState<number | null>(null);
  const [eliminatedIndices, setEliminatedIndices] = useState<number[]>([]);
  const [showMnemonic, setShowMnemonic] = useState(false);

  // Mode 2: Matching state
  const [selectedLeftIdx, setSelectedLeftIdx] = useState<number | null>(null);
  const [matchedLeftIndices, setMatchedLeftIndices] = useState<number[]>([]);
  const [matchingMistakes, setMatchingMistakes] = useState(0);

  // Mode 3: Herbal Prescription state (supports multiple herbs per role, e.g. Guizhi Tang / Xiao Chaihu Tang)
  const [activeRole, setActiveRole] = useState<FormulaRole>('君');
  const [roleSlots, setRoleSlots] = useState<Record<FormulaRole, string[]>>({
    君: [],
    臣: [],
    佐: [],
    使: [],
  });

  // Mode 4: Acupuncture Prescription state
  const [selectedAcuPoints, setSelectedAcuPoints] = useState<string[]>([]);
  const [selectedTechnique, setSelectedTechnique] = useState<NeedlingTechnique>('毫针泻法');

  // Mode 5: Sequence Ordering state
  const [sequenceItems, setSequenceItems] = useState<string[]>(() =>
    challenge.kind === 'sequence' ? challenge.shuffledSteps : []
  );

  const hasEliminateSkill = hasSkill(save, SKILL_IDS.HERB_ELIMINATE);
  const hasMeridianSkill = hasSkill(save, SKILL_IDS.ACU_MERIDIAN_HINT);
  const hasSongSkill = hasSkill(save, SKILL_IDS.SONG_MNEMONIC);

  const shuffledRightPairs = useMemo(() => {
    if (challenge.kind !== 'matching') return [];
    const indexed = challenge.pairs.map((p, idx) => ({
      originalIdx: idx,
      rightText: p.right,
    }));
    return deterministicShuffle(indexed, stepIdx + 5);
  }, [challenge, stepIdx]);

  const liveHerbWarnings = useMemo(() => {
    const ids = Object.values(roleSlots).flat();
    return detectHerbIncompatibilities(ids);
  }, [roleSlots]);

  const liveAcuWarnings = useMemo(() => {
    if (challenge.kind !== 'prescription_acu') return [];
    return detectAcuContraindications(
      selectedAcuPoints,
      challenge.prescription.isPregnantCase
    );
  }, [selectedAcuPoints, challenge]);

  const submitResult = (raw: ChallengeAttemptResult) => {
    const finalRes = onAttemptCommitted(raw);
    setAttemptResult(finalRes);
  };

  const handleQuizOptionClick = (optIdx: number) => {
    if (challenge.kind !== 'quiz' || attemptResult) return;
    setPickedQuizIdx(optIdx);
    const isCorrect = optIdx === challenge.answerIndex;
    submitResult({
      knowledgeIds: [challenge.knowledgeId],
      track: challenge.track,
      isCorrect,
      feedbackTitle: isCorrect
        ? '明辨秋毫 · 回答无误！'
        : `审题有失 · 正解为「${challenge.options[challenge.answerIndex]}」`,
      feedbackDetail: challenge.explanation,
    });
  };

  const handleEliminateTwo = () => {
    if (challenge.kind !== 'quiz' || eliminatedIndices.length > 0) return;
    const wrongIndices = challenge.options
      .map((_, i) => i)
      .filter((i) => i !== challenge.answerIndex);
    setEliminatedIndices(deterministicShuffle(wrongIndices, 3).slice(0, 2));
  };

  const handleMatchRightClick = (rightOriginalIdx: number) => {
    if (challenge.kind !== 'matching' || selectedLeftIdx === null || attemptResult) return;

    if (selectedLeftIdx === rightOriginalIdx) {
      const nextMatched = [...matchedLeftIndices, selectedLeftIdx];
      setMatchedLeftIndices(nextMatched);
      setSelectedLeftIdx(null);

      if (nextMatched.length === challenge.pairs.length) {
        const perfect = matchingMistakes === 0;
        submitResult({
          knowledgeIds: challenge.knowledgeIds,
          track: challenge.track,
          isCorrect: perfect,
          feedbackTitle: perfect
            ? '一气呵成 · 四组义理悉数贯通！'
            : `全部配通（中途误配 ${matchingMistakes} 次，已加入温习关注）`,
          feedbackDetail: challenge.explanation,
        });
      }
    } else {
      setMatchingMistakes((m) => m + 1);
      setSelectedLeftIdx(null);
    }
  };

  const handleHerbPick = (herbId: string) => {
    if (attemptResult || challenge.kind !== 'prescription_herb') return;
    const reqForActive = challenge.formula.composition.filter(
      (c) => c.role === activeRole
    ).length;

    const currentInActive = roleSlots[activeRole];
    const isRemoving = currentInActive.includes(herbId);

    const updated: Record<FormulaRole, string[]> = {
      君: roleSlots.君.filter((id) => id !== herbId),
      臣: roleSlots.臣.filter((id) => id !== herbId),
      佐: roleSlots.佐.filter((id) => id !== herbId),
      使: roleSlots.使.filter((id) => id !== herbId),
    };

    if (!isRemoving) {
      if (reqForActive === 1) {
        updated[activeRole] = [herbId];
      } else {
        updated[activeRole] = [...updated[activeRole], herbId];
      }
    }

    setRoleSlots(updated);

    if (!isRemoving && updated[activeRole].length >= reqForActive) {
      const nextIncomplete = ROLES.find((r) => {
        const req = challenge.formula.composition.filter((c) => c.role === r).length;
        return updated[r].length < req;
      });
      if (nextIncomplete) setActiveRole(nextIncomplete);
    }
  };

  const moveSequenceItem = (idx: number, dir: -1 | 1) => {
    if (attemptResult) return;
    const target = idx + dir;
    if (target < 0 || target >= sequenceItems.length) return;
    const next = [...sequenceItems];
    [next[idx], next[target]] = [next[target], next[idx]];
    setSequenceItems(next);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.5rem',
        }}
      >
        <span className="tag tag-indigo">{challenge.badge}</span>

        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap' }}>
          {challenge.kind === 'quiz' && hasEliminateSkill && !attemptResult && (
            <button
              type="button"
              className="btn btn-sm"
              disabled={eliminatedIndices.length > 0}
              onClick={handleEliminateTwo}
            >
              神农辨草镜：排二错项
            </button>
          )}
          {(challenge.kind === 'prescription_herb' ||
            challenge.kind === 'prescription_acu' ||
            (challenge.kind === 'quiz' && challenge.mnemonic)) &&
            hasSongSkill && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setShowMnemonic((v) => !v)}
              >
                {showMnemonic ? '收起歌诀' : '诵读歌诀提示'}
              </button>
            )}
        </div>
      </div>

      {challenge.kind === 'quiz' && challenge.meridianHint && hasMeridianSkill && (
        <div
          className="callout-box callout-amber"
          style={{ padding: '0.55rem 0.85rem', fontSize: '0.84rem' }}
        >
          【铜人循经提示】{challenge.meridianHint}
        </div>
      )}

      {showMnemonic && (
        <div
          className="callout-box callout-amber"
          style={{ padding: '0.65rem 0.9rem', fontFamily: 'var(--font-serif)' }}
        >
          {challenge.kind === 'prescription_herb' &&
            `【汤头歌诀】${challenge.formula.songMnemonic}`}
          {challenge.kind === 'prescription_acu' &&
            `【针灸穴歌】${challenge.prescription.songMnemonic}`}
          {challenge.kind === 'quiz' &&
            challenge.mnemonic &&
            `【临证心要】${challenge.mnemonic}`}
        </div>
      )}

      {/* MODE 1: QUIZ */}
      {challenge.kind === 'quiz' && (
        <>
          <div style={{ fontSize: '1.05rem', fontWeight: 600, lineHeight: 1.6 }}>
            {challenge.stem}
          </div>
          <div className="option-list">
            {challenge.options.map((opt, idx) => {
              const isEliminated = eliminatedIndices.includes(idx);
              let stateClass = '';
              if (attemptResult) {
                if (idx === challenge.answerIndex) stateClass = 'correct';
                else if (idx === pickedQuizIdx) stateClass = 'wrong';
              } else if (isEliminated) {
                stateClass = 'eliminated';
              }

              return (
                <button
                  key={idx}
                  type="button"
                  className={`option-btn ${stateClass}`}
                  disabled={Boolean(attemptResult) || isEliminated}
                  onClick={() => handleQuizOptionClick(idx)}
                >
                  <span className="tag">{String.fromCharCode(65 + idx)}</span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        </>
      )}

      {/* MODE 2: MATCHING */}
      {challenge.kind === 'matching' && (
        <>
          <p style={{ fontWeight: 600 }}>{challenge.prompt}</p>
          <div className="matching-columns">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {challenge.pairs.map((p, idx) => {
                const isMatched = matchedLeftIndices.includes(idx);
                const isActive = selectedLeftIdx === idx;
                return (
                  <button
                    key={p.knowledgeId}
                    type="button"
                    className={`match-card ${isMatched ? 'matched' : ''} ${isActive ? 'active' : ''}`}
                    disabled={isMatched || Boolean(attemptResult)}
                    onClick={() => setSelectedLeftIdx(idx)}
                  >
                    {p.left}
                  </button>
                );
              })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {shuffledRightPairs.map((rp) => {
                const isMatched = matchedLeftIndices.includes(rp.originalIdx);
                return (
                  <button
                    key={rp.originalIdx}
                    type="button"
                    className={`match-card ${isMatched ? 'matched' : ''}`}
                    disabled={isMatched || selectedLeftIdx === null || Boolean(attemptResult)}
                    onClick={() => handleMatchRightClick(rp.originalIdx)}
                  >
                    {rp.rightText}
                  </button>
                );
              })}
            </div>
          </div>
          {matchingMistakes > 0 && !attemptResult && (
            <span style={{ fontSize: '0.82rem', color: 'var(--danger)' }}>
              当前误配次数：{matchingMistakes}（请重选左侧词条再配右侧）
            </span>
          )}
        </>
      )}

      {/* MODE 3: HERB PRESCRIPTION BUILDER */}
      {challenge.kind === 'prescription_herb' && (
        <div className="prescription-paper">
          <div>
            <h3 style={{ fontSize: '1.12rem' }}>
              目标名方：《{challenge.formula.name}》（{challenge.formula.actions}）
            </h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
              {challenge.formula.syndromePrompt}
            </p>
          </div>

          <div className="role-slots-grid">
            {ROLES.map((role) => {
              const assignedIds = roleSlots[role];
              const reqCount = challenge.formula.composition.filter(
                (c) => c.role === role
              ).length;
              const assignedNames = assignedIds
                .map((id) => herbsById[id]?.name ?? id)
                .join('、');
              return (
                <button
                  key={role}
                  type="button"
                  className={`role-slot ${activeRole === role ? 'active-role' : ''}`}
                  style={{ textAlign: 'left' }}
                  disabled={Boolean(attemptResult)}
                  onClick={() => setActiveRole(role)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '0.25rem' }}>
                    <span className="tag tag-cinnabar">
                      {role}药 ({assignedIds.length}/{reqCount})
                    </span>
                    {activeRole === role && !attemptResult && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--cinnabar)' }}>当前拣入</span>
                    )}
                  </div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '0.96rem' }}>
                    {assignedNames || `需拣入 ${reqCount} 味`}
                  </div>
                </button>
              );
            })}
          </div>

          {liveHerbWarnings.length > 0 && (
            <div className="callout-box callout-danger">
              <strong>朱印警示（配伍冲突）：</strong>
              {liveHerbWarnings.join(' ')}
            </div>
          )}

          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
              百子药斗（先点选上方君/臣/佐/使槽，再点选饮片装入或移除）：
            </div>
            <div className="herb-drawer-grid">
              {challenge.candidateHerbIds.map((hid) => {
                const h = herbsById[hid];
                const assignedRole = ROLES.find((r) => roleSlots[r].includes(hid));
                return (
                  <button
                    key={hid}
                    type="button"
                    className={`herb-tile ${assignedRole ? 'picked' : ''}`}
                    disabled={Boolean(attemptResult)}
                    onClick={() => handleHerbPick(hid)}
                  >
                    <span>{h?.name ?? hid}</span>
                    {assignedRole && <span className="tag tag-cinnabar">{assignedRole}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {!attemptResult && (
            <div>
              <button
                type="button"
                className="btn btn-primary btn-mobile-full"
                disabled={ROLES.some((r) => roleSlots[r].length === 0)}
                onClick={() => submitResult(evaluateHerbPrescription(challenge, roleSlots))}
              >
                落印核验处方
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODE 4: ACUPOINT PRESCRIPTION BUILDER */}
      {challenge.kind === 'prescription_acu' && (
        <div className="prescription-paper">
          <div>
            <h3 style={{ fontSize: '1.12rem' }}>针灸处方：《{challenge.prescription.name}》</h3>
            <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
              {challenge.prescription.patientCasePrompt}
            </p>
          </div>

          {liveAcuWarnings.length > 0 && (
            <div className="callout-box callout-danger">
              <strong>针刺禁忌告警：</strong>
              {liveAcuWarnings.join(' ')}
            </div>
          )}

          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
              勾选主穴与配穴（注意甄别禁针穴与妊娠禁刺穴）：
            </div>
            <div className="herb-drawer-grid">
              {challenge.candidatePointIds.map((pid) => {
                const pt = acupointsById[pid];
                const picked = selectedAcuPoints.includes(pid);
                return (
                  <button
                    key={pid}
                    type="button"
                    className={`herb-tile ${picked ? 'picked' : ''}`}
                    disabled={Boolean(attemptResult)}
                    onClick={() =>
                      setSelectedAcuPoints((prev) =>
                        prev.includes(pid) ? prev.filter((x) => x !== pid) : [...prev, pid]
                      )
                    }
                  >
                    <span>{pt?.name ?? pid}</span>
                    {hasMeridianSkill && pt && (
                      <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
                        ({pt.meridian.replace(/手|足/g, '')})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
              选定刺灸补泻法度：
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              {challenge.techniqueOptions.map((tech) => (
                <button
                  key={tech}
                  type="button"
                  className={`btn btn-sm ${selectedTechnique === tech ? 'btn-indigo' : ''}`}
                  disabled={Boolean(attemptResult)}
                  onClick={() => setSelectedTechnique(tech)}
                >
                  {tech}
                </button>
              ))}
            </div>
          </div>

          {!attemptResult && (
            <div>
              <button
                type="button"
                className="btn btn-primary btn-mobile-full"
                disabled={selectedAcuPoints.length === 0}
                onClick={() =>
                  submitResult(
                    evaluateAcuPrescription(challenge, selectedAcuPoints, selectedTechnique)
                  )
                }
              >
                施针核验方案
              </button>
            </div>
          )}
        </div>
      )}

      {/* MODE 5: SEQUENCE ORDERING */}
      {challenge.kind === 'sequence' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <p style={{ fontWeight: 600 }}>{challenge.prompt}</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
            {sequenceItems.map((stepText, idx) => (
              <div key={stepText} className="sequence-step-row">
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem' }}>
                  <span className="tag tag-indigo" style={{ flexShrink: 0, marginTop: '0.15rem' }}>
                    第 {idx + 1} 步
                  </span>
                  <span style={{ fontSize: '0.9rem', lineHeight: 1.5 }}>
                    {stepText.replace(/^\d+\.\s*/, '')}
                  </span>
                </div>
                {!attemptResult && (
                  <div className="sequence-step-controls">
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={idx === 0}
                      onClick={() => moveSequenceItem(idx, -1)}
                    >
                      ↑ 上移
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      disabled={idx === sequenceItems.length - 1}
                      onClick={() => moveSequenceItem(idx, 1)}
                    >
                      ↓ 下移
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>

          {!attemptResult && (
            <div>
              <button
                type="button"
                className="btn btn-primary btn-mobile-full"
                onClick={() => submitResult(evaluateSequenceOrder(challenge, sequenceItems))}
              >
                确认临床操作次序
              </button>
            </div>
          )}
        </div>
      )}

      {/* Feedback & Next Button */}
      {attemptResult && (
        <div
          className={`callout-box ${
            attemptResult.isCorrect ? 'callout-success' : 'callout-danger'
          }`}
        >
          <div style={{ fontWeight: 700, marginBottom: '0.3rem', fontFamily: 'var(--font-serif)' }}>
            {attemptResult.feedbackTitle}
            {attemptResult.shieldUsed && ' （守神定志佩已触发，连击未中断！）'}
          </div>
          <p style={{ whiteSpace: 'pre-line', fontSize: '0.88rem' }}>
            {attemptResult.feedbackDetail}
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.75rem' }}>
            <button
              id="btn-next-challenge"
              type="button"
              className="btn btn-primary btn-mobile-full"
              onClick={onNext}
            >
              {stepIdx + 1 < totalSteps ? '下一题 →' : '查看本轮结算 →'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function PracticeSessionRunner({ session }: { session: PracticeSessionConfig }) {
  const { save, closePractice, recordSingleAttempt, completePracticeSession } = useGame();

  const [stepIdx, setStepIdx] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [combo, setCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [shieldAvailable, setShieldAvailable] = useState(() =>
    hasSkill(save, SKILL_IDS.COMBO_SHIELD)
  );
  const [tracksTouched, setTracksTouched] = useState<TrackId[]>([session.track]);
  const [finalSummary, setFinalSummary] = useState<RewardSummary | null>(null);

  const currentChallenge =
    stepIdx < session.challenges.length ? session.challenges[stepIdx] : null;

  const handleAttemptCommitted = (res: ChallengeAttemptResult): ChallengeAttemptResult => {
    recordSingleAttempt(res.knowledgeIds, res.track, res.isCorrect);
    setTracksTouched((prev) => (prev.includes(res.track) ? prev : [...prev, res.track]));

    if (res.isCorrect) {
      const nextCombo = combo + 1;
      setCorrectCount((c) => c + 1);
      setCombo(nextCombo);
      setMaxCombo((m) => Math.max(m, nextCombo));
      return res;
    }

    if (shieldAvailable) {
      setShieldAvailable(false);
      return { ...res, shieldUsed: true };
    }

    setCombo(0);
    return res;
  };

  const handleNextOrFinish = () => {
    if (stepIdx + 1 < session.challenges.length) {
      setStepIdx((s) => s + 1);
    } else {
      const summary = completePracticeSession({
        session,
        correctCount,
        totalCount: session.challenges.length,
        maxCombo,
        tracksTouched,
      });
      setFinalSummary(summary);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="sandbox-title">
      <div className="modal-sheet">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            borderBottom: '1px solid var(--border-hairline)',
            paddingBottom: '0.75rem',
            gap: '0.75rem',
            flexWrap: 'wrap',
          }}
        >
          <div>
            <h2 id="sandbox-title" style={{ fontSize: '1.22rem' }}>
              {session.title}
            </h2>
            {!finalSummary && (
              <div style={{ display: 'flex', gap: '0.45rem', marginTop: '0.3rem', flexWrap: 'wrap' }}>
                <span className="tag">
                  进度 {stepIdx + 1} / {session.challenges.length}
                </span>
                <span className="tag tag-cinnabar">连击 ×{combo}</span>
                {shieldAvailable && <span className="tag tag-indigo">守神护盾就绪</span>}
              </div>
            )}
          </div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={closePractice}>
            暂退沙盒
          </button>
        </div>

        {finalSummary ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="callout-box callout-success" style={{ textAlign: 'center', padding: '1.3rem' }}>
              <div style={{ fontSize: '1.35rem', fontFamily: 'var(--font-serif)', fontWeight: 700 }}>
                功课圆满 · 朱批结算单
              </div>
              <p style={{ marginTop: '0.35rem', color: 'var(--text-secondary)' }}>
                本轮正答率 {Math.round(finalSummary.accuracy * 100)}%（{correctCount}/
                {session.challenges.length}） ｜ 最高连击 ×{finalSummary.maxCombo}
              </p>
            </div>

            <div className="grid-3">
              <div className="role-slot">
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>总医阶历练</span>
                <strong style={{ fontSize: '1.3rem', color: 'var(--cinnabar)' }}>
                  +{finalSummary.globalExpGained} EXP
                </strong>
              </div>
              <div className="role-slot">
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>诊金与赏赐</span>
                <strong style={{ fontSize: '1.3rem', color: 'var(--amber-gold)' }}>
                  +{finalSummary.goldGained} 铜钱
                </strong>
              </div>
              <div className="role-slot">
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>各脉专精增长</span>
                <div style={{ fontSize: '0.9rem', fontWeight: 600 }}>
                  {Object.entries(finalSummary.trackExpGained)
                    .map(([tid, val]) => `${tracksById[tid as TrackId].sealChar}+${val}`)
                    .join(' · ')}
                </div>
              </div>
            </div>

            {finalSummary.rankUpTo && (
              <div className="callout-box callout-amber">
                <strong>医阶荣升！</strong>恭喜晋升为「
                {getGlobalRankMeta(finalSummary.rankUpTo).title}」，坐堂问诊行动点与接诊权限同步提升！
              </div>
            )}

            {finalSummary.trackLevelUps.length > 0 && (
              <div className="callout-box callout-amber">
                <strong>专科精进：</strong>
                {finalSummary.trackLevelUps
                  .map((u) => `${tracksById[u.track].name}升至 Lv.${u.newLevel}`)
                  .join('，')}
                ！
              </div>
            )}

            {finalSummary.newlyUnlockedChapters.length > 0 && (
              <div className="callout-box callout-success">
                <strong>新卷开启：</strong>已自动解锁{' '}
                {finalSummary.newlyUnlockedChapters
                  .map((cid) => `《${chaptersById[cid]?.title ?? cid}》`)
                  .join('、')}
                ！
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                id="btn-finish-sandbox"
                type="button"
                className="btn btn-primary btn-mobile-full"
                onClick={closePractice}
              >
                收卷归堂
              </button>
            </div>
          </div>
        ) : currentChallenge ? (
          <ChallengeStepView
            key={stepIdx}
            challenge={currentChallenge}
            stepIdx={stepIdx}
            totalSteps={session.challenges.length}
            save={save}
            shieldAvailable={shieldAvailable}
            onAttemptCommitted={handleAttemptCommitted}
            onNext={handleNextOrFinish}
          />
        ) : null}
      </div>
    </div>
  );
}

export function PracticeModal() {
  const { activePractice, practiceSessionNonce } = useGame();
  if (!activePractice) return null;
  return <PracticeSessionRunner key={practiceSessionNonce} session={activePractice} />;
}
