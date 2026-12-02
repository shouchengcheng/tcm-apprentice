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
export const AUDIT_WAVE_SIZE = 5;

export type AuditGameMode = 'wave' | 'classic';

export interface AuditRunOptions {
  mode?: AuditGameMode;
  wavesCleared?: number;
  riskMultiplier?: number;
  bustedByLeak?: boolean;
}

export function getWaveTimeLimitPerSlip(wave: number, hasHourglass: boolean): number {
  const baseTable = [18, 14, 11, 8];
  const base = baseTable[Math.min(baseTable.length - 1, Math.max(0, wave - 1))];
  return hasHourglass ? base + 3 : base;
}

export function getWaveRiskMultiplier(wave: number): number {
  const multTable = [1.0, 1.5, 2.2, 3.0];
  return multTable[Math.min(multTable.length - 1, Math.max(0, wave - 1))];
}

export interface AuditFeedbackRecord {
  ticketId: string;
  diagnosis: string;
  isCorrect: boolean;
  violationCategory?: string;
  explanation: string;
}

export interface AuditSettlementResult {
  mode: AuditGameMode;
  wavesCleared: number;
  riskMultiplier: number;
  bustedByLeak: boolean;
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
  todayStr: string,
  options: AuditRunOptions = {}
): { nextSave: SaveDataV3; result: AuditSettlementResult } {
  const mode: AuditGameMode = options.mode ?? 'classic';
  const wavesCleared = Math.max(0, options.wavesCleared ?? 0);
  const bustedByLeak = Boolean(options.bustedByLeak);
  const effectiveMultiplier = bustedByLeak
    ? 0
    : mode === 'wave'
      ? Math.max(1, options.riskMultiplier ?? getWaveRiskMultiplier(Math.max(1, wavesCleared)))
      : 1;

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
  const passedKnowledgeThreshold =
    !bustedByLeak && totalReviewed >= 4 && accuracy >= 0.7;

  const rawGlobalExp = passedKnowledgeThreshold
    ? correctCount * 11 + maxCombo * 4
    : Math.max(4, correctCount * 3);
  const baseGlobalExp = Math.round(
    rawGlobalExp * (mode === 'wave' && !bustedByLeak ? Math.min(2.2, 1 + wavesCleared * 0.25) : 1)
  );

  const rawGold = passedKnowledgeThreshold
    ? correctCount * 8 + maxCombo * 5
    : Math.max(2, correctCount * 2);
  const baseGold = bustedByLeak ? 0 : Math.round(rawGold * effectiveMultiplier);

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
        ? mode === 'wave' && wavesCleared >= 2
          ? 8
          : 6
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
      mode,
      wavesCleared,
      riskMultiplier: effectiveMultiplier,
      bustedByLeak,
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
