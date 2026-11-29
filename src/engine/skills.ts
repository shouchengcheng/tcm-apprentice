import { chaptersById, curriculumData, skillsById, tracksById } from '../data';
import { ALL_TRACK_IDS, type SaveDataV2, type TrackId } from '../types/save';

export const SKILL_IDS = {
  HERB_ELIMINATE: 'skill_herb_eliminate',
  ACU_MERIDIAN_HINT: 'skill_acu_meridian_hint',
  SONG_MNEMONIC: 'skill_song_mnemonic',
  FREE_PULSE: 'skill_free_pulse',
  COMBO_SHIELD: 'skill_combo_shield',
  AUDIT_HOURGLASS: 'skill_audit_hourglass',
  ROGUE_MULLIGAN: 'skill_rogue_mulligan',
  RECHECKIN_CHARM: 'skill_recheckin_charm',
} as const;

export function hasSkill(save: SaveDataV2, skillId: string): boolean {
  return save.abilities.unlockedSkills.includes(skillId);
}

export function getGlobalRankMeta(rank: number) {
  return (
    curriculumData.globalRanks.find((r) => r.rank === rank) ??
    curriculumData.globalRanks[0]
  );
}

export function getNextGlobalRankMeta(rank: number) {
  return curriculumData.globalRanks.find((r) => r.rank === rank + 1) ?? null;
}

export function getClassicsBonusRate(save: SaveDataV2): number {
  const cls = save.tracks.classics;
  if (!cls.unlocked || cls.level <= 0) return 0;
  return cls.level * 0.08;
}

export function getMaxConsultationAp(save: SaveDataV2): number {
  return getGlobalRankMeta(save.player.globalRank).maxAp;
}

export function isDivisionGateOpen(save: SaveDataV2): boolean {
  const { requiredFoundationLevel, requiredChapterId } = curriculumData.divisionGate;
  const foundationLevelOk = save.tracks.foundation.level >= requiredFoundationLevel;
  const chapterUnlocked = save.abilities.unlockedChapters.includes(requiredChapterId);
  return foundationLevelOk || (chapterUnlocked && Object.keys(save.mastery).length >= 6);
}

export function countUnlockedSpecialties(save: SaveDataV2): number {
  return ALL_TRACK_IDS.filter(
    (id) => id !== 'foundation' && save.tracks[id].unlocked
  ).length;
}

export function getEffectiveTrackUnlockCost(save: SaveDataV2, trackId: TrackId): number {
  if (trackId === 'foundation') return 0;
  if (countUnlockedSpecialties(save) === 0) {
    return curriculumData.divisionGate.firstTrackDiscountGold;
  }
  return tracksById[trackId].unlockCostGold;
}

export function checkChapterUnlockEligibility(
  save: SaveDataV2,
  chapterId: string
): { canUnlock: boolean; reason?: string; costGold: number } {
  const chapter = chaptersById[chapterId];
  if (!chapter) return { canUnlock: false, reason: '未知章节', costGold: 0 };
  if (save.abilities.unlockedChapters.includes(chapterId)) {
    return { canUnlock: false, reason: '已解锁', costGold: 0 };
  }

  const trackState = save.tracks[chapter.track];
  if (!trackState.unlocked) {
    return { canUnlock: false, reason: '请先开启所属专科脉', costGold: chapter.unlockCostGold };
  }
  if (trackState.level < chapter.requiredTrackLevel) {
    return {
      canUnlock: false,
      reason: `需${tracksById[chapter.track].name}达到 Lv.${chapter.requiredTrackLevel}`,
      costGold: chapter.unlockCostGold,
    };
  }
  if (
    chapter.prerequisiteChapterId &&
    !save.abilities.unlockedChapters.includes(chapter.prerequisiteChapterId)
  ) {
    const pre = chaptersById[chapter.prerequisiteChapterId];
    return {
      canUnlock: false,
      reason: `需先修习前置篇章《${pre?.title ?? chapter.prerequisiteChapterId}》`,
      costGold: chapter.unlockCostGold,
    };
  }
  if (save.player.gold < chapter.unlockCostGold) {
    return {
      canUnlock: false,
      reason: `铜钱不足（需 ${chapter.unlockCostGold} 铜钱）`,
      costGold: chapter.unlockCostGold,
    };
  }

  return { canUnlock: true, costGold: chapter.unlockCostGold };
}

export function checkSkillPurchaseEligibility(
  save: SaveDataV2,
  skillId: string
): { canBuy: boolean; reason?: string } {
  const skill = skillsById[skillId];
  if (!skill) return { canBuy: false, reason: '未知秘技' };
  if (!skill.consumable && hasSkill(save, skillId)) {
    return { canBuy: false, reason: '已习得此能力' };
  }
  if (save.player.globalRank < skill.requiredRank) {
    const reqMeta = getGlobalRankMeta(skill.requiredRank);
    return { canBuy: false, reason: `需总医阶晋升至「${reqMeta.title}」` };
  }
  if (skill.requiredTrack && !save.tracks[skill.requiredTrack].unlocked) {
    return {
      canBuy: false,
      reason: `需先开启${tracksById[skill.requiredTrack].name}`,
    };
  }
  if (save.player.gold < skill.costGold) {
    return { canBuy: false, reason: `铜钱不足（需 ${skill.costGold} 铜钱）` };
  }
  return { canBuy: true };
}
