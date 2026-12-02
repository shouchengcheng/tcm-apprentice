import {
  acupointsById,
  casesById,
  foundationById,
  foundationData,
  herbsById,
  yangshengById,
} from '../data';
import type {
  ConsultationEvaluation,
  ConsultationGrade,
  ConsultationSessionState,
} from '../types/engine';
import type { ClinicalCaseItem, FourExamKey, QuizBlock } from '../types/knowledge';
import type { SaveDataV2, TrackId } from '../types/save';
import { applyClinicalConsequence } from './governance';
import { settleRewards } from './progression';
import { SKILL_IDS, getMaxConsultationAp, hasSkill } from './skills';
import { recordMasteryAttempt } from './srs';

export interface CaseBypassQuestion {
  id: string;
  tag: string;
  quiz: QuizBlock;
}

/**
 * Pure Knowledge-Gating helper: a case is unlocked either by globalRank OR by passing its 3-question bypass exam.
 */
export function isCaseUnlockedForPlayer(save: SaveDataV2, c: ClinicalCaseItem): boolean {
  if (save.player.globalRank >= c.requiredRank) return true;
  return (save.abilities.unlockedCases ?? []).includes(c.id);
}

/**
 * Spatial/Ability Re-read adapted for TCM:
 * Returns the synergy name if the player previously cured this case without synergy,
 * and has now unlocked all tracks required for a higher-tier multi-track synergy!
 */
export function getNewSynergyHintForCase(save: SaveDataV2, c: ClinicalCaseItem): string | null {
  const curedBefore = (save.mastery[c.id]?.correct ?? 0) > 0;
  if (!curedBefore) return null;
  if ((save.abilities.synergySolvedCases ?? []).includes(c.id)) return null;

  for (const rule of c.synergyRules) {
    if (rule.requiredTracks.length >= 2 && rule.requiredTracks.every((t) => save.tracks[t].unlocked)) {
      return rule.name;
    }
  }
  return null;
}

/**
 * Builds 3 authentic no-hint questions for pure knowledge-gated case bypass (3/3 required to unlock).
 */
export function buildCaseBypassQuestions(caseId: string): CaseBypassQuestion[] {
  const c = casesById[caseId];
  const pool: CaseBypassQuestion[] = [];
  const seen = new Set<string>();

  const tryPushById = (kid: string) => {
    if (seen.has(kid)) return;
    const f = foundationById[kid];
    if (f) {
      seen.add(kid);
      pool.push({ id: f.id, tag: f.category, quiz: f.quiz });
      return;
    }
    const h = herbsById[kid];
    if (h) {
      seen.add(kid);
      pool.push({ id: h.id, tag: `本草 · ${h.name}`, quiz: h.quiz });
      return;
    }
    const a = acupointsById[kid];
    if (a) {
      seen.add(kid);
      pool.push({ id: a.id, tag: `腧穴 · ${a.name}`, quiz: a.quiz });
      return;
    }
    const y = yangshengById[kid];
    if (y) {
      seen.add(kid);
      pool.push({ id: y.id, tag: `养生 · ${y.name}`, quiz: y.quiz });
    }
  };

  if (c) {
    for (const kid of c.relatedKnowledgeIds) {
      tryPushById(kid);
      if (pool.length >= 3) break;
    }
  }

  // Top up from clinical pitfalls & Sanji items if fewer than 3 quiz-bearing items were linked
  if (pool.length < 3) {
    const pitfallItems = foundationData.items.filter(
      (i) => i.id.startsWith('found_pit_') || i.id.startsWith('found_sj_')
    );
    for (const item of pitfallItems) {
      if (pool.length >= 3) break;
      tryPushById(item.id);
    }
  }

  return pool.slice(0, 3);
}

export function unlockCaseByKnowledge(save: SaveDataV2, caseId: string): SaveDataV2 {
  const current = save.abilities.unlockedCases ?? [];
  if (current.includes(caseId)) return save;
  return {
    ...save,
    abilities: {
      ...save.abilities,
      unlockedCases: [...current, caseId],
    },
  };
}

export function createConsultationSession(
  save: SaveDataV2,
  caseId: string
): ConsultationSessionState {
  const maxAp = getMaxConsultationAp(save);
  return {
    caseId,
    apRemaining: maxAp,
    apMax: maxAp,
    revealedExams: [],
    contradictionChoiceId: null,
    contradictionResolved: false,
    selectedSyndromeId: null,
    syndromeConfirmed: false,
    selectedTreatments: {},
    submitted: false,
  };
}

export function getExamEffectiveCost(
  save: SaveDataV2,
  caseId: string,
  examKey: FourExamKey
): number {
  const clinicalCase = casesById[caseId];
  if (!clinicalCase) return 1;
  if (examKey === 'palpation' && hasSkill(save, SKILL_IDS.FREE_PULSE)) {
    return 0;
  }
  return clinicalCase.fourExams[examKey].cost;
}

export function evaluateConsultationSession(
  save: SaveDataV2,
  session: ConsultationSessionState,
  todayStr: string
): { nextSave: SaveDataV2; evaluation: ConsultationEvaluation } {
  const clinicalCase = casesById[session.caseId];
  if (!clinicalCase) {
    throw new Error(`未找到临床医案: ${session.caseId}`);
  }

  const chosenSyndrome = clinicalCase.syndromeOptions.find(
    (s) => s.id === session.selectedSyndromeId
  );
  const syndromeCorrect = Boolean(chosenSyndrome?.isCorrect);
  let totalScore = syndromeCorrect ? 40 : 0;

  // Contradiction Aha-loop evaluation (if case has contradictionChallenge and player resolved it)
  let contradictionResult: ConsultationEvaluation['contradictionResult'];
  let contradictionGoldBonus = 0;
  if (clinicalCase.contradictionChallenge && session.contradictionChoiceId) {
    const ch = clinicalCase.contradictionChallenge;
    const picked = ch.evidenceOptions.find((e) => e.id === session.contradictionChoiceId);
    if (picked) {
      if (picked.isCorrect) {
        totalScore += ch.bonusScore;
        contradictionGoldBonus = ch.bonusGold;
        contradictionResult = {
          hit: true,
          bonusScore: ch.bonusScore,
          bonusGold: ch.bonusGold,
          feedback: picked.feedback,
          ahaReveal: ch.ahaReveal,
        };
      } else {
        contradictionResult = {
          hit: false,
          bonusScore: 0,
          bonusGold: 0,
          feedback: picked.feedback,
        };
      }
    }
  }

  const modalityFeedbacks: ConsultationEvaluation['modalityFeedbacks'] = [];
  const selectedOptionIdSet = new Set<string>();
  const participatingTracks = new Set<TrackId>(['foundation']);
  let hasContraindication = false;

  const modalityKeys = ['herbal', 'acupuncture', 'tuina', 'yangsheng'] as const;
  for (const modKey of modalityKeys) {
    const selectedOptionId = session.selectedTreatments[modKey];
    if (!selectedOptionId || !save.tracks[modKey].unlocked) continue;

    const options = clinicalCase.modalities[modKey] ?? [];
    const opt = options.find((o) => o.id === selectedOptionId);
    if (!opt) continue;

    selectedOptionIdSet.add(opt.id);
    participatingTracks.add(modKey);
    totalScore += opt.score;
    if (opt.isContraindicated) {
      hasContraindication = true;
    }

    modalityFeedbacks.push({
      track: modKey,
      optionLabel: opt.label,
      score: opt.score,
      isContraindicated: opt.isContraindicated,
      feedback: opt.feedback,
    });
  }

  // Fallback for pure foundation beginners before unlocking any specialty:
  // Accurate syndrome differentiation + at least 3 four-exam clues allows passing basic clinic!
  const anySpecialtyUnlocked = modalityKeys.some((k) => save.tracks[k].unlocked);
  if (!anySpecialtyUnlocked && syndromeCorrect && session.revealedExams.length >= 3) {
    totalScore += 45;
  }

  // AP-saving "见微知著" risk-reward leverage:
  // - Conserving AP while accurately differentiating & avoiding contraindications grants insight bonus.
  // - Rushing diagnosis (< 2 exams) and getting the syndrome wrong incurs extra malpractice penalty.
  const apSaved = Math.max(0, session.apRemaining);
  let apSavedBonusScore = 0;
  let apSavedBonusGold = 0;
  if (syndromeCorrect && !hasContraindication && session.revealedExams.length >= 1 && apSaved > 0) {
    apSavedBonusScore = Math.min(18, apSaved * 6);
    apSavedBonusGold = Math.min(18, apSaved * 6);
    totalScore += apSavedBonusScore;
  }
  const rushedWrongPenalty = !syndromeCorrect && session.revealedExams.length < 2;

  const triggeredSynergies: ConsultationEvaluation['triggeredSynergies'] = [];
  let synergyGoldBonus = 0;

  if (syndromeCorrect && !hasContraindication) {
    for (const rule of clinicalCase.synergyRules) {
      const tracksReady = rule.requiredTracks.every((t) => save.tracks[t].unlocked);
      const optionsMatched = rule.requiredOptionIds.every((id) => selectedOptionIdSet.has(id));
      if (tracksReady && optionsMatched) {
        totalScore += rule.bonusScore;
        synergyGoldBonus += rule.bonusGold;
        triggeredSynergies.push({
          name: rule.name,
          bonusScore: rule.bonusScore,
          bonusGold: rule.bonusGold,
          rationale: rule.rationale,
        });
      }
    }
  }

  let grade: ConsultationGrade = 'C';
  let gradeTitle = '辨治失准 · 尚需温书';

  if (hasContraindication) {
    grade = 'C';
    gradeTitle = '触犯禁忌 · 悬壶警钟';
  } else if (totalScore >= 135) {
    grade = 'S';
    gradeTitle = '妙手回春 · 多科圆融';
  } else if (totalScore >= 95) {
    grade = 'A';
    gradeTitle = '明察秋毫 · 方证相应';
  } else if (totalScore >= 75) {
    grade = 'B';
    gradeTitle = '谨守法度 · 药到病减';
  }

  const passed = grade !== 'C';

  // Mastery update for case and related knowledge items
  const saveAfterMastery = recordMasteryAttempt(
    save,
    [clinicalCase.id, ...clinicalCase.relatedKnowledgeIds.slice(0, 3)],
    'foundation',
    passed,
    todayStr
  );

  const difficultyFactor = clinicalCase.difficulty;
  const baseGlobalExp = passed
    ? (grade === 'S' ? 48 : grade === 'A' ? 34 : 24) * difficultyFactor
    : 8;
  const baseGold = passed
    ? (grade === 'S' ? 42 : grade === 'A' ? 28 : 18) * difficultyFactor +
      synergyGoldBonus +
      contradictionGoldBonus +
      apSavedBonusGold
    : 4;

  const baseTrackExp: Partial<Record<TrackId, number>> = {
    foundation: passed ? 20 * difficultyFactor : 6,
  };
  for (const t of participatingTracks) {
    if (t !== 'foundation') {
      baseTrackExp[t] = passed ? 26 * difficultyFactor : 6;
    }
  }

  const { nextSave: rewardedSave, summary } = settleRewards(saveAfterMastery, {
    baseGlobalExp,
    baseTrackExp,
    baseGold,
    accuracy: passed ? 1 : 0,
    maxCombo: triggeredSynergies.length + 1,
  });

  const baseRepDelta = hasContraindication
    ? -25
    : grade === 'C'
      ? -12
      : grade === 'S'
        ? 8
        : grade === 'A'
          ? 5
          : 2;
  const repDelta = rushedWrongPenalty ? baseRepDelta - 5 : baseRepDelta;
  const goldFine = hasContraindication
    ? 20 + save.player.globalRank * 10
    : grade === 'C'
      ? 15
      : 0;
  const expPenalty = hasContraindication ? 30 : grade === 'C' ? 15 : 0;

  const { nextSave: postGovSave } = applyClinicalConsequence(rewardedSave, {
    reputationDelta: repDelta,
    goldFine,
    expPenalty,
    trackPenalties: hasContraindication ? { foundation: 20 } : undefined,
    todayStr,
    clearProbationOnGoodPerformance: grade === 'S' || grade === 'A',
  });

  const existingSynCases = postGovSave.abilities.synergySolvedCases ?? [];
  const nextSave: SaveDataV2 =
    passed && triggeredSynergies.length > 0 && !existingSynCases.includes(clinicalCase.id)
      ? {
          ...postGovSave,
          abilities: {
            ...postGovSave.abilities,
            synergySolvedCases: [...existingSynCases, clinicalCase.id],
          },
        }
      : postGovSave;

  return {
    nextSave,
    evaluation: {
      grade,
      gradeTitle,
      passed,
      totalScore,
      syndromeCorrect,
      syndromeFeedback:
        chosenSyndrome?.analysis ?? '未选定明确证型，临证须先议病机再议方药。',
      contradictionResult,
      apSavedBonusScore,
      apSavedBonusGold,
      rushedWrongPenalty,
      modalityFeedbacks,
      triggeredSynergies,
      rewards: summary,
    },
  };
}
