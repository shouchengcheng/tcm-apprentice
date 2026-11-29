import { chaptersById, curriculumData } from '../data';
import { addDaysToDateStr, diffDaysBetween, getTodayDateStr } from '../storage/dateUtils';
import type { MasteryRecord, SaveDataV3, TrackId } from '../types/save';

const SRS_INTERVAL_STEPS = [1, 2, 4, 7, 15, 30];

export function getEffectiveMasteryScore(
  record: MasteryRecord | undefined,
  todayStr: string = getTodayDateStr()
): number {
  if (!record || record.correct <= 0) return 0;
  const baseScore = record.score > 0 ? record.score : Math.min(100, record.correct * 25);
  if (record.nextReview >= todayStr) return baseScore;

  const overdueDays = Math.max(0, diffDaysBetween(record.nextReview, todayStr));
  return Math.max(10, baseScore - overdueDays * 10);
}

export function recordMasteryAttempt(
  save: SaveDataV3,
  knowledgeIds: string[],
  track: TrackId,
  isCorrect: boolean,
  todayStr: string = getTodayDateStr()
): SaveDataV3 {
  const nextMastery: Record<string, MasteryRecord> = { ...save.mastery };

  for (const id of knowledgeIds) {
    if (!id) continue;
    const prev = nextMastery[id] ?? {
      track,
      correct: 0,
      wrong: 0,
      score: 0,
      nextReview: todayStr,
    };

    const updatedCorrect = isCorrect ? prev.correct + 1 : prev.correct;
    const updatedWrong = isCorrect ? prev.wrong : prev.wrong + 1;
    const prevEffective = prev.correct > 0 ? getEffectiveMasteryScore(prev, todayStr) : 25;

    let nextScore = prevEffective;
    let nextReview = todayStr;

    if (isCorrect) {
      nextScore = Math.min(100, prevEffective + 28);
      const netMastery = Math.max(0, updatedCorrect - updatedWrong);
      const stepIndex = Math.min(SRS_INTERVAL_STEPS.length - 1, Math.max(0, netMastery - 1));
      const intervalDays = SRS_INTERVAL_STEPS[stepIndex];
      nextReview = addDaysToDateStr(todayStr, intervalDays);
    } else {
      nextScore = Math.max(12, prevEffective - 22);
      nextReview = todayStr;
    }

    nextMastery[id] = {
      track: prev.track ?? track,
      correct: updatedCorrect,
      wrong: updatedWrong,
      score: Math.round(nextScore),
      nextReview,
    };
  }

  return {
    ...save,
    mastery: nextMastery,
  };
}

export interface DueReviewEntry {
  id: string;
  record: MasteryRecord;
  priorityScore: number;
}

export function getDueReviewEntries(
  save: SaveDataV3,
  todayStr: string = getTodayDateStr()
): DueReviewEntry[] {
  const list: DueReviewEntry[] = [];

  for (const [id, record] of Object.entries(save.mastery)) {
    if (id.startsWith('case_')) continue;
    if (record.nextReview <= todayStr) {
      const errorWeight = record.wrong * 3 - record.correct * 0.4;
      const overdueDays = Math.max(0, diffDaysBetween(record.nextReview, todayStr));
      list.push({
        id,
        record,
        priorityScore: errorWeight + overdueDays * 2 + (100 - record.score) * 0.05,
      });
    }
  }

  return list.sort((a, b) => b.priorityScore - a.priorityScore);
}

export interface TrackProficiencySummary {
  track: TrackId;
  practicedCount: number;
  totalTrackItems: number;
  overdueCount: number;
  averageScore: number;
  efficiencyMultiplier: number; // 0.35 ~ 1.35
  decayWarning: boolean;
}

export function computeTrackProficiency(
  save: SaveDataV3,
  track: TrackId,
  todayStr: string = getTodayDateStr()
): TrackProficiencySummary {
  const trackChapters = curriculumData.chapters.filter((c) => c.track === track);
  const allItemIds = trackChapters.flatMap((c) => c.itemIds);
  const unlockedItemIds = trackChapters
    .filter((c) => save.abilities.unlockedChapters.includes(c.id))
    .flatMap((c) => c.itemIds);

  const denominator = Math.max(1, unlockedItemIds.length || allItemIds.length);

  let practicedCount = 0;
  let overdueCount = 0;
  let scoreSum = 0;

  for (const id of allItemIds) {
    const rec = save.mastery[id];
    if (!rec) continue;
    if (rec.correct > 0 || rec.wrong > 0) {
      practicedCount++;
      const eff = getEffectiveMasteryScore(rec, todayStr);
      scoreSum += eff;
      if (rec.nextReview <= todayStr) {
        overdueCount++;
      }
    }
  }

  const coverageRatio = Math.min(1, practicedCount / denominator);
  const averageScore = practicedCount > 0 ? Math.round(scoreSum / practicedCount) : 0;

  // Base efficiency scales with mastery score + coverage, penalized by unreviewed mistakes/overdue items
  let efficiency = 0.45 + (averageScore / 100) * 0.65 + coverageRatio * 0.25;
  if (overdueCount > 0) {
    efficiency -= Math.min(0.45, overdueCount * 0.12);
  }
  const clampedEfficiency = Number(Math.min(1.35, Math.max(0.3, efficiency)).toFixed(2));
  const decayWarning = overdueCount >= 2 || (practicedCount > 0 && averageScore < 48);

  return {
    track,
    practicedCount,
    totalTrackItems: allItemIds.length,
    overdueCount,
    averageScore,
    efficiencyMultiplier: clampedEfficiency,
    decayWarning,
  };
}

export function hasCheckedInToday(
  save: SaveDataV3,
  todayStr: string = getTodayDateStr()
): boolean {
  return save.player.lastCheckIn === todayStr;
}

export function applyCheckInStamp(
  save: SaveDataV3,
  todayStr: string = getTodayDateStr()
): { nextSave: SaveDataV3; isNewToday: boolean; streakBroken: boolean } {
  const prevDate = save.player.lastCheckIn;
  if (prevDate === todayStr) {
    return { nextSave: save, isNewToday: false, streakBroken: false };
  }

  let nextStreak = 1;
  let streakBroken = false;
  if (prevDate) {
    const gap = diffDaysBetween(prevDate, todayStr);
    if (gap === 1) {
      nextStreak = save.player.streakDays + 1;
    } else if (gap > 1) {
      nextStreak = 1;
      streakBroken = save.player.streakDays > 0;
    } else {
      nextStreak = Math.max(1, save.player.streakDays);
    }
  }

  return {
    nextSave: {
      ...save,
      player: {
        ...save.player,
        streakDays: nextStreak,
        lastCheckIn: todayStr,
      },
    },
    isNewToday: true,
    streakBroken,
  };
}

export function getMasteryStars(
  record?: MasteryRecord,
  todayStr: string = getTodayDateStr()
): number {
  if (!record || record.correct === 0) return 0;
  const eff = getEffectiveMasteryScore(record, todayStr);
  if (eff >= 80 && record.correct >= 3) return 3;
  if (eff >= 50 || record.correct >= 2) return 2;
  return 1;
}

export function getChapterTitleForItem(itemId: string): string {
  for (const ch of Object.values(chaptersById)) {
    if (ch.itemIds.includes(itemId)) return ch.title;
  }
  return '通识题库';
}
