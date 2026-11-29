import { knowledgeCatalogById, synergiesData } from '../data';
import type { RewardSummary } from '../types/engine';
import type { AuditTicketDef } from '../types/knowledge';
import type { SaveDataV3, TrackId } from '../types/save';
import { applyClinicalConsequence } from './governance';
import { deterministicShuffle } from './miniGames';
import { settleRewards } from './progression';
import { SKILL_IDS, hasSkill } from './skills';
import { recordMasteryAttempt } from './srs';

export const BASE_AUDIT_DURATION_SEC = 120;
export const HOURGLASS_BONUS_SEC = 25;

export interface AuditFeedbackRecord {
  ticketId: string;
  diagnosis: string;
  isCorrect: boolean;
  violationCategory?: string;
  explanation: string;
}

export interface AuditSettlementResult {
  totalReviewed: number;
  correctCount: number;
  wrongCount: number;
  maxCombo: number;
  accuracy: number;
  passedKnowledgeThreshold: boolean;
  rewards: RewardSummary;
}

export function getAuditInitialSeconds(save: SaveDataV3): number {
  return hasSkill(save, SKILL_IDS.AUDIT_HOURGLASS)
    ? BASE_AUDIT_DURATION_SEC + HOURGLASS_BONUS_SEC
    : BASE_AUDIT_DURATION_SEC;
}

export function buildShuffledAuditDeck(seed = Date.now()): AuditTicketDef[] {
  return deterministicShuffle(synergiesData.auditTickets, seed % 991);
}

export function evaluateAuditChoice(
  ticket: AuditTicketDef,
  approvedByPlayer: boolean
): AuditFeedbackRecord {
  const isCorrect = approvedByPlayer === ticket.shouldApprove;
  return {
    ticketId: ticket.id,
    diagnosis: ticket.diagnosis,
    isCorrect,
    violationCategory: ticket.violationCategory,
    explanation: ticket.explanation,
  };
}

export function settlePrescriptionAuditRun(
  save: SaveDataV3,
  records: { ticket: AuditTicketDef; isCorrect: boolean }[],
  maxCombo: number,
  todayStr: string
): { nextSave: SaveDataV3; result: AuditSettlementResult } {
  let workingSave = save;
  let correctCount = 0;
  let wrongCount = 0;

  for (const entry of records) {
    if (entry.isCorrect) correctCount++;
    else wrongCount++;

    for (const kid of entry.ticket.relatedKnowledgeIds) {
      const itemTrack = knowledgeCatalogById[kid]?.track ?? 'foundation';
      if (workingSave.tracks[itemTrack].unlocked) {
        workingSave = recordMasteryAttempt(
          workingSave,
          [kid],
          itemTrack,
          entry.isCorrect,
          todayStr
        );
      }
    }
  }

  const totalReviewed = records.length;
  const accuracy = totalReviewed > 0 ? correctCount / totalReviewed : 0;

  // Anti-blind-mashing educational redline:
  // Random 50/50 guessing yields minimal consolation EXP/gold; true accuracy >= 70% unlocks combo bounty!
  const passedKnowledgeThreshold = totalReviewed >= 4 && accuracy >= 0.7;

  const baseGlobalExp = passedKnowledgeThreshold
    ? correctCount * 11 + maxCombo * 4
    : Math.max(4, correctCount * 3);

  const baseGold = passedKnowledgeThreshold
    ? correctCount * 8 + maxCombo * 5
    : Math.max(2, correctCount * 2);

  const specShare = passedKnowledgeThreshold ? correctCount * 9 : 4;
  const fallbackBonus =
    (workingSave.tracks.herbal.unlocked ? 0 : Math.round(specShare * 0.5)) +
    (workingSave.tracks.acupuncture.unlocked ? 0 : Math.round(specShare * 0.5));

  const baseTrackExp: Partial<Record<TrackId, number>> = {
    foundation: (passedKnowledgeThreshold ? correctCount * 6 : 4) + fallbackBonus,
    herbal: workingSave.tracks.herbal.unlocked ? specShare : 0,
    acupuncture: workingSave.tracks.acupuncture.unlocked ? specShare : 0,
  };

  const { nextSave: rewardedSave, summary } = settleRewards(workingSave, {
    baseGlobalExp,
    baseTrackExp,
    baseGold,
    accuracy,
    maxCombo: passedKnowledgeThreshold ? maxCombo : 1,
  });

  // Count severe malpractice leaks: approving a contraindicated prescription (!shouldApprove && !isCorrect)
  const leakedDangerousCount = records.filter(
    (r) => !r.ticket.shouldApprove && !r.isCorrect
  ).length;
  const repDelta =
    leakedDangerousCount > 0
      ? -Math.min(36, leakedDangerousCount * 12)
      : passedKnowledgeThreshold
        ? 6
        : 0;
  const goldFine = leakedDangerousCount * 10;
  const expPenalty = totalReviewed >= 4 && accuracy < 0.4 ? 25 : 0;

  const { nextSave } = applyClinicalConsequence(rewardedSave, {
    reputationDelta: repDelta,
    goldFine,
    expPenalty,
    todayStr,
    clearProbationOnGoodPerformance: passedKnowledgeThreshold && leakedDangerousCount === 0,
  });

  return {
    nextSave,
    result: {
      totalReviewed,
      correctCount,
      wrongCount,
      maxCombo,
      accuracy,
      passedKnowledgeThreshold,
      rewards: summary,
    },
  };
}
