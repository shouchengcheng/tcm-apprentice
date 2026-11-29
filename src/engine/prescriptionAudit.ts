import { synergiesData } from '../data';
import type { RewardSummary } from '../types/engine';
import type { AuditTicketDef } from '../types/knowledge';
import type { SaveDataV3, TrackId } from '../types/save';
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

    const primaryTrack: TrackId = entry.ticket.rxType.includes('针灸')
      ? 'acupuncture'
      : 'herbal';
    workingSave = recordMasteryAttempt(
      workingSave,
      entry.ticket.relatedKnowledgeIds,
      primaryTrack,
      entry.isCorrect,
      todayStr
    );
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

  const baseTrackExp: Partial<Record<TrackId, number>> = {
    foundation: passedKnowledgeThreshold ? correctCount * 6 : 4,
    herbal: passedKnowledgeThreshold ? correctCount * 9 : 4,
    acupuncture: passedKnowledgeThreshold ? correctCount * 9 : 4,
  };

  const { nextSave, summary } = settleRewards(workingSave, {
    baseGlobalExp,
    baseTrackExp,
    baseGold,
    accuracy,
    maxCombo: passedKnowledgeThreshold ? maxCombo : 1,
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
