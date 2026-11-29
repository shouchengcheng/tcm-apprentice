import { chaptersById, curriculumData, skillsById } from '../data';
import type { RewardSummary } from '../types/engine';
import { ALL_TRACK_IDS, type SaveDataV2, type TrackId } from '../types/save';
import { applyGoldSoftCap } from './governance';
import {
  SKILL_IDS,
  checkChapterUnlockEligibility,
  checkSkillPurchaseEligibility,
  getClassicsBonusRate,
  getEffectiveTrackUnlockCost,
  isDivisionGateOpen,
} from './skills';

export function computeGlobalRankFromExp(exp: number): number {
  let rank = 1;
  for (const meta of curriculumData.globalRanks) {
    if (exp >= meta.minExp) {
      rank = meta.rank;
    }
  }
  return rank;
}

export function computeTrackLevelFromExp(exp: number): number {
  const thresholds = curriculumData.trackLevelExpThresholds;
  let level = 1;
  for (let i = 0; i < thresholds.length; i++) {
    if (exp >= thresholds[i]) {
      level = i + 1;
    }
  }
  return level;
}

export function getTrackNextLevelExp(level: number): number | null {
  const thresholds = curriculumData.trackLevelExpThresholds;
  if (level >= thresholds.length) return null;
  return thresholds[level];
}

function autoUnlockZeroCostChapters(save: SaveDataV2): {
  updatedChapters: string[];
  newlyUnlocked: string[];
} {
  const current = new Set(save.abilities.unlockedChapters);
  const newlyUnlocked: string[] = [];

  let changed = true;
  while (changed) {
    changed = false;
    for (const ch of curriculumData.chapters) {
      if (current.has(ch.id) || ch.unlockCostGold > 0) continue;
      const trackState = save.tracks[ch.track];
      if (!trackState.unlocked || trackState.level < ch.requiredTrackLevel) continue;
      if (ch.prerequisiteChapterId && !current.has(ch.prerequisiteChapterId)) continue;

      // Special rule for foundation_diag_2: unlock automatically once at least 3 foundation items practiced or Lv.2
      if (ch.id === 'foundation_diag_2') {
        const practicedFoundation = Object.values(save.mastery).filter(
          (m) => m.track === 'foundation' && m.correct > 0
        ).length;
        if (practicedFoundation < 3 && trackState.level < 2) continue;
      }

      current.add(ch.id);
      newlyUnlocked.push(ch.id);
      changed = true;
    }
  }

  return {
    updatedChapters: Array.from(current),
    newlyUnlocked,
  };
}

export function settleRewards(
  save: SaveDataV2,
  rawInput: {
    baseGlobalExp: number;
    baseTrackExp: Partial<Record<TrackId, number>>;
    baseGold: number;
    accuracy: number;
    maxCombo: number;
  }
): { nextSave: SaveDataV2; summary: RewardSummary } {
  const classicsBonus = getClassicsBonusRate(save);
  const masterGoldMultiplier = save.player.globalRank >= 5 ? 1.2 : 1;
  const comboFactor = 1 + Math.min(0.35, Math.max(0, rawInput.maxCombo - 1) * 0.05);

  const totalMultiplier = (1 + classicsBonus) * comboFactor;
  const globalExpGained = Math.max(1, Math.round(rawInput.baseGlobalExp * totalMultiplier));
  const rawGoldGained = Math.max(
    1,
    Math.round(rawInput.baseGold * (1 + classicsBonus) * masterGoldMultiplier)
  );
  const { effectiveGain: goldGained } = applyGoldSoftCap(save.player.gold, rawGoldGained);

  const nextGlobalExp = save.player.globalExp + globalExpGained;
  const nextRank = computeGlobalRankFromExp(nextGlobalExp);
  const rankUpTo = nextRank > save.player.globalRank ? nextRank : undefined;

  const nextTracks = { ...save.tracks };
  const trackExpGained: Partial<Record<TrackId, number>> = {};
  const trackLevelUps: { track: TrackId; newLevel: number }[] = [];

  for (const trackId of ALL_TRACK_IDS) {
    const rawTExp = rawInput.baseTrackExp[trackId] ?? 0;
    if (rawTExp <= 0 || !nextTracks[trackId].unlocked) continue;

    const gained = Math.max(1, Math.round(rawTExp * (1 + classicsBonus)));
    trackExpGained[trackId] = gained;

    const prevLevel = nextTracks[trackId].level;
    const updatedExp = nextTracks[trackId].exp + gained;
    const updatedLevel = computeTrackLevelFromExp(updatedExp);

    nextTracks[trackId] = {
      ...nextTracks[trackId],
      exp: updatedExp,
      level: updatedLevel,
    };

    if (updatedLevel > prevLevel) {
      trackLevelUps.push({ track: trackId, newLevel: updatedLevel });
    }
  }

  const draftSave: SaveDataV2 = {
    ...save,
    player: {
      ...save.player,
      globalExp: nextGlobalExp,
      globalRank: nextRank,
      gold: save.player.gold + goldGained,
    },
    tracks: nextTracks,
  };

  const { updatedChapters, newlyUnlocked } = autoUnlockZeroCostChapters(draftSave);

  const finalSave: SaveDataV2 = {
    ...draftSave,
    abilities: {
      ...draftSave.abilities,
      unlockedChapters: updatedChapters,
    },
  };

  return {
    nextSave: finalSave,
    summary: {
      globalExpGained,
      trackExpGained,
      goldGained,
      accuracy: rawInput.accuracy,
      maxCombo: rawInput.maxCombo,
      classicsBonusApplied: classicsBonus,
      rankUpTo,
      trackLevelUps,
      newlyUnlockedChapters: newlyUnlocked,
    },
  };
}

export function unlockTrackBranch(
  save: SaveDataV2,
  trackId: TrackId
): { ok: boolean; nextSave: SaveDataV2; message: string } {
  if (save.tracks[trackId].unlocked) {
    return { ok: false, nextSave: save, message: '该专科脉已开启。' };
  }
  if (!isDivisionGateOpen(save)) {
    return {
      ok: false,
      nextSave: save,
      message: '请先修习《通识底座脉》达 Lv.2 或解锁卷二《四诊八纲》后再开启分科！',
    };
  }
  const cost = getEffectiveTrackUnlockCost(save, trackId);
  if (save.player.gold < cost) {
    return {
      ok: false,
      nextSave: save,
      message: `铜钱不足，开启此脉需 ${cost} 铜钱。`,
    };
  }

  const firstChapter = curriculumData.chapters.find(
    (c) => c.track === trackId && c.order === 1
  );
  const nextChapters = new Set(save.abilities.unlockedChapters);
  if (firstChapter) {
    nextChapters.add(firstChapter.id);
  }

  const nextSave: SaveDataV2 = {
    ...save,
    player: {
      ...save.player,
      gold: save.player.gold - cost,
    },
    tracks: {
      ...save.tracks,
      [trackId]: {
        unlocked: true,
        level: 1,
        exp: 0,
      },
    },
    abilities: {
      ...save.abilities,
      unlockedChapters: Array.from(nextChapters),
    },
  };

  return {
    ok: true,
    nextSave,
    message: `已成功拜入新科，并自动开启首卷教材！`,
  };
}

export function unlockChapterByGold(
  save: SaveDataV2,
  chapterId: string
): { ok: boolean; nextSave: SaveDataV2; message: string } {
  const check = checkChapterUnlockEligibility(save, chapterId);
  if (!check.canUnlock) {
    return { ok: false, nextSave: save, message: check.reason ?? '暂未满足解锁条件' };
  }
  const ch = chaptersById[chapterId];
  const nextSave: SaveDataV2 = {
    ...save,
    player: {
      ...save.player,
      gold: save.player.gold - check.costGold,
    },
    abilities: {
      ...save.abilities,
      unlockedChapters: Array.from(new Set([...save.abilities.unlockedChapters, chapterId])),
    },
  };
  return {
    ok: true,
    nextSave,
    message: `已解锁新篇章《${ch.title}》！`,
  };
}

export function buyShopSkill(
  save: SaveDataV2,
  skillId: string
): { ok: boolean; nextSave: SaveDataV2; message: string } {
  const check = checkSkillPurchaseEligibility(save, skillId);
  if (!check.canBuy) {
    return { ok: false, nextSave: save, message: check.reason ?? '无法购入' };
  }
  const skill = skillsById[skillId];

  if (skillId === SKILL_IDS.RECHECKIN_CHARM) {
    return {
      ok: true,
      nextSave: {
        ...save,
        player: {
          ...save.player,
          gold: save.player.gold - skill.costGold,
          streakDays: save.player.streakDays + 1,
        },
      },
      message: '已启用「杏林补签符」，连续晨课记录 +1 天！',
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      player: {
        ...save.player,
        gold: save.player.gold - skill.costGold,
      },
      abilities: {
        ...save.abilities,
        unlockedSkills: Array.from(new Set([...save.abilities.unlockedSkills, skillId])),
      },
    },
    message: `已习得秘技「${skill.name}」！`,
  };
}
