import { addDaysToDateStr, diffDaysBetween, getTodayDateStr } from '../storage/dateUtils';
import type { MasteryRecord, SaveDataV2, TrackId } from '../types/save';

const SRS_INTERVAL_STEPS = [1, 2, 4, 7, 15, 30];

export function recordMasteryAttempt(
  save: SaveDataV2,
  knowledgeIds: string[],
  track: TrackId,
  isCorrect: boolean,
  todayStr: string = getTodayDateStr()
): SaveDataV2 {
  const nextMastery: Record<string, MasteryRecord> = { ...save.mastery };

  for (const id of knowledgeIds) {
    if (!id) continue;
    const prev = nextMastery[id] ?? {
      track,
      correct: 0,
      wrong: 0,
      nextReview: todayStr,
    };

    const updatedCorrect = isCorrect ? prev.correct + 1 : prev.correct;
    const updatedWrong = isCorrect ? prev.wrong : prev.wrong + 1;

    let nextReview = todayStr;
    if (isCorrect) {
      const netMastery = Math.max(0, updatedCorrect - updatedWrong);
      const stepIndex = Math.min(SRS_INTERVAL_STEPS.length - 1, Math.max(0, netMastery - 1));
      const intervalDays = SRS_INTERVAL_STEPS[stepIndex];
      nextReview = addDaysToDateStr(todayStr, intervalDays);
    } else {
      // Wrong answers stay due today for immediate active recall reinforcement
      nextReview = todayStr;
    }

    nextMastery[id] = {
      track: prev.track ?? track,
      correct: updatedCorrect,
      wrong: updatedWrong,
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
  save: SaveDataV2,
  todayStr: string = getTodayDateStr()
): DueReviewEntry[] {
  const list: DueReviewEntry[] = [];

  for (const [id, record] of Object.entries(save.mastery)) {
    if (id.startsWith('case_')) continue;
    if (record.nextReview <= todayStr) {
      const errorWeight = record.wrong * 3 - record.correct * 0.5;
      const overdueDays = Math.max(0, diffDaysBetween(record.nextReview, todayStr));
      list.push({
        id,
        record,
        priorityScore: errorWeight + overdueDays,
      });
    }
  }

  return list.sort((a, b) => b.priorityScore - a.priorityScore);
}

export function hasCheckedInToday(
  save: SaveDataV2,
  todayStr: string = getTodayDateStr()
): boolean {
  return save.player.lastCheckIn === todayStr;
}

export function applyCheckInStamp(
  save: SaveDataV2,
  todayStr: string = getTodayDateStr()
): { nextSave: SaveDataV2; isNewToday: boolean; streakBroken: boolean } {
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

export function getMasteryStars(record?: MasteryRecord): number {
  if (!record || record.correct === 0) return 0;
  const net = record.correct - record.wrong;
  if (net >= 4 && record.correct >= 4) return 3;
  if (net >= 2 || record.correct >= 2) return 2;
  return 1;
}
