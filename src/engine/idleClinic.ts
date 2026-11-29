import { tracksById } from '../data';
import { getTodayDateStr } from '../storage/dateUtils';
import { ALL_FACILITY_IDS, type FacilityId, type SaveDataV3, type TrackId } from '../types/save';
import { applyGoldSoftCap, getClinicUpkeepRate } from './governance';
import { getClassicsBonusRate } from './skills';
import { computeTrackProficiency } from './srs';

export interface FacilityMeta {
  id: FacilityId;
  name: string;
  sealChar: string;
  linkedTrack: TrackId;
  baseGoldPerHour: number;
  baseUpgradeCost: number;
  description: string;
  decayEventText: string;
}

export const FACILITY_META_MAP: Record<FacilityId, FacilityMeta> = {
  herbGarden: {
    id: 'herbGarden',
    name: '灵枢百草园',
    sealChar: '圃',
    linkedTrack: 'foundation',
    baseGoldPerHour: 14,
    baseUpgradeCost: 65,
    description: '栽种道地药材供给医馆，产出效率直接受《通识底座脉》熟练度加成。',
    decayEventText: '通识记忆生疏，药农采收时节失准，药圃收益折损！',
  },
  pharmacy: {
    id: 'pharmacy',
    name: '百子抓药房',
    sealChar: '房',
    linkedTrack: 'herbal',
    baseGoldPerHour: 18,
    baseUpgradeCost: 85,
    description: '司掌饮片称量与汤剂煎煮，产出效率挂钩《本草方药脉》知识熟练度。',
    decayEventText: '本草错题积压未温习，药童险些抓混相反饮片，药房诊金大跌！',
  },
  acuRoom: {
    id: 'acuRoom',
    name: '铜人针灸堂',
    sealChar: '灸',
    linkedTrack: 'acupuncture',
    baseGoldPerHour: 20,
    baseUpgradeCost: 95,
    description: '设铜人经络图接诊外治病患，产出效率挂钩《经络针灸脉》熟练度。',
    decayEventText: '腧穴定位久未复习，针灸堂行针迟疑，外治诊金下滑！',
  },
  apprentice: {
    id: 'apprentice',
    name: '侍诊药童舍',
    sealChar: '童',
    linkedTrack: 'yangsheng',
    baseGoldPerHour: 16,
    baseUpgradeCost: 80,
    description: '雇佣伶俐药童宣教节气食疗与导引，产出挂钩《食疗养生脉》熟练度。',
    decayEventText: '体质食疗生疏，药童嘱错寒热忌口，回访诊金衰减！',
  },
};

export interface FacilityYieldDetail {
  id: FacilityId;
  meta: FacilityMeta;
  level: number;
  upgradeCost: number;
  trackUnlocked: boolean;
  efficiencyMultiplier: number;
  averageMasteryScore: number;
  overdueCount: number;
  effectiveGoldPerHour: number;
  hasDecayIncident: boolean;
}

export interface ClinicYieldReport {
  clinicLevel: number;
  clinicUpgradeCost: number;
  totalGoldPerHour: number;
  pendingGold: number;
  maxStorageCap: number;
  facilityDetails: FacilityYieldDetail[];
  activeIncidents: string[];
}

const MAX_OFFLINE_MS = 12 * 60 * 60 * 1000; // 12 hours max offline accrual

export function getClinicHallUpgradeCost(currentLevel: number): number {
  return 110 + (currentLevel - 1) * 90;
}

export function getFacilityUpgradeCost(id: FacilityId, currentLevel: number): number {
  const base = FACILITY_META_MAP[id].baseUpgradeCost;
  return Math.round(base * Math.pow(1.55, currentLevel));
}

export function computeClinicYieldReport(
  save: SaveDataV3,
  todayStr: string = getTodayDateStr()
): ClinicYieldReport {
  const classicsBonus = 1 + getClassicsBonusRate(save);
  const clinicHallFactor = 1 + (save.clinic.level - 1) * 0.15;

  const facilityDetails: FacilityYieldDetail[] = [];
  const activeIncidents: string[] = [];
  let totalGoldPerHour = save.clinic.level * 6; // Base outpatient registration fee

  for (const fid of ALL_FACILITY_IDS) {
    const meta = FACILITY_META_MAP[fid];
    const fState = save.clinic.facilities[fid] ?? {
      level: 0,
      linkedTrack: meta.linkedTrack,
    };
    const prof = computeTrackProficiency(save, fState.linkedTrack, todayStr);
    const trackUnlocked = save.tracks[fState.linkedTrack].unlocked;

    // If facility is built (>0) but player hasn't unlocked or studied its track, efficiency drops sharply
    const effectiveMultiplier = trackUnlocked ? prof.efficiencyMultiplier : 0.35;
    const hasDecayIncident =
      fState.level > 0 &&
      (prof.decayWarning || (!trackUnlocked && fid !== 'herbGarden'));

    const rawHourly =
      fState.level > 0
        ? fState.level * meta.baseGoldPerHour * effectiveMultiplier * clinicHallFactor * classicsBonus
        : 0;
    const effectiveGoldPerHour = Math.round(rawHourly);

    totalGoldPerHour += effectiveGoldPerHour;

    if (hasDecayIncident) {
      activeIncidents.push(
        !trackUnlocked
          ? `【${meta.name}】尚未拜入《${tracksById[fState.linkedTrack].name}》，药童缺乏师承指引，仅维持 35% 基础微薄产出！`
          : `【${meta.name}】${meta.decayEventText}`
      );
    }

    facilityDetails.push({
      id: fid,
      meta,
      level: fState.level,
      upgradeCost: getFacilityUpgradeCost(fid, fState.level),
      trackUnlocked,
      efficiencyMultiplier: effectiveMultiplier,
      averageMasteryScore: prof.averageScore,
      overdueCount: prof.overdueCount,
      effectiveGoldPerHour,
      hasDecayIncident,
    });
  }

  const maxStorageCap = 180 + save.clinic.level * 140;

  return {
    clinicLevel: save.clinic.level,
    clinicUpgradeCost: getClinicHallUpgradeCost(save.clinic.level),
    totalGoldPerHour: Math.round(totalGoldPerHour),
    pendingGold: save.clinic.pendingGold,
    maxStorageCap,
    facilityDetails,
    activeIncidents,
  };
}

/**
 * Settles offline / elapsed time诊金 based on `nowMs - save.meta.lastActiveTimestamp`.
 * Only advances `lastActiveTimestamp` by the consumed time quantum so sub-minute ticks aren't lost!
 */
export function accrueIdleClinicGold(
  save: SaveDataV3,
  nowMs: number = Date.now(),
  todayStr: string = getTodayDateStr()
): { nextSave: SaveDataV3; newlyAccrued: number } {
  if (save.governance.isSuspended) {
    return { nextSave: save, newlyAccrued: 0 };
  }
  const prevTs = save.meta.lastActiveTimestamp || nowMs;
  const rawDeltaMs = Math.max(0, nowMs - prevTs);
  if (rawDeltaMs < 60_000) {
    return { nextSave: save, newlyAccrued: 0 };
  }

  const effectiveDeltaMs = Math.min(MAX_OFFLINE_MS, rawDeltaMs);
  const report = computeClinicYieldReport(save, todayStr);
  const earnedExact = (report.totalGoldPerHour * effectiveDeltaMs) / (60 * 60 * 1000);
  const earnedWhole = Math.floor(earnedExact);

  if (earnedWhole <= 0) {
    return { nextSave: save, newlyAccrued: 0 };
  }

  const updatedPending = Math.min(report.maxStorageCap, save.clinic.pendingGold + earnedWhole);
  const newlyAccrued = Math.max(0, updatedPending - save.clinic.pendingGold);

  return {
    nextSave: {
      ...save,
      meta: {
        ...save.meta,
        lastActiveTimestamp: nowMs,
      },
      clinic: {
        ...save.clinic,
        pendingGold: updatedPending,
      },
    },
    newlyAccrued,
  };
}

export function claimClinicPendingGold(
  save: SaveDataV3,
  nowMs: number = Date.now()
): { ok: boolean; nextSave: SaveDataV3; claimed: number; message: string } {
  if (save.governance.isSuspended) {
    return {
      ok: false,
      nextSave: save,
      claimed: 0,
      message: '医馆正值太医署封馆整顿期间，账房暂封，须先通过「复业考核」揭封！',
    };
  }
  const gross = save.clinic.pendingGold;
  if (gross <= 0) {
    return {
      ok: false,
      nextSave: save,
      claimed: 0,
      message: '账房匣中暂无待结诊金，继续修习或稍后再来领取。',
    };
  }

  const upkeepRate = getClinicUpkeepRate(save.clinic.level);
  const upkeepFee = Math.round(gross * upkeepRate);
  const afterUpkeep = Math.max(1, gross - upkeepFee);
  const { effectiveGain, taxedAmount } = applyGoldSoftCap(save.player.gold, afterUpkeep);

  return {
    ok: true,
    claimed: effectiveGain,
    nextSave: {
      ...save,
      meta: {
        ...save.meta,
        lastActiveTimestamp: nowMs,
      },
      player: {
        ...save.player,
        gold: save.player.gold + effectiveGain,
      },
      clinic: {
        ...save.clinic,
        pendingGold: 0,
      },
    },
    message:
      taxedAmount > 0
        ? `已结算诊金 ${gross} 铜钱，扣除饮片工钱折耗 -${upkeepFee} 及济贫义捐 -${taxedAmount}，净入库 +${effectiveGain} 铜钱！`
        : `已结算诊金 ${gross} 铜钱，扣除饮片工钱折耗 -${upkeepFee}（${Math.round(upkeepRate * 100)}%），净入库 +${effectiveGain} 铜钱！`,
  };
}

export function upgradeFacilityLevel(
  save: SaveDataV3,
  facilityId: FacilityId
): { ok: boolean; nextSave: SaveDataV3; message: string } {
  const meta = FACILITY_META_MAP[facilityId];
  const current = save.clinic.facilities[facilityId] ?? {
    level: 0,
    linkedTrack: meta.linkedTrack,
  };

  if (!save.tracks[current.linkedTrack].unlocked) {
    return {
      ok: false,
      nextSave: save,
      message: `请先在「杏林分科」拜入《${tracksById[current.linkedTrack].name}》，习得医理后再开设「${meta.name}」！`,
    };
  }

  if (current.level >= 5) {
    return { ok: false, nextSave: save, message: `「${meta.name}」已扩建至最高规制（Lv.5）！` };
  }

  const cost = getFacilityUpgradeCost(facilityId, current.level);
  if (save.player.gold < cost) {
    return { ok: false, nextSave: save, message: `铜钱不足，扩建需 ${cost} 铜钱。` };
  }

  const nextLevel = current.level + 1;
  return {
    ok: true,
    nextSave: {
      ...save,
      player: {
        ...save.player,
        gold: save.player.gold - cost,
      },
      clinic: {
        ...save.clinic,
        facilities: {
          ...save.clinic.facilities,
          [facilityId]: {
            ...current,
            level: nextLevel,
          },
        },
      },
    },
    message: `「${meta.name}」已扩建至 Lv.${nextLevel}！保持对应教材熟练度可享满额诊金。`,
  };
}

export function upgradeClinicHall(
  save: SaveDataV3
): { ok: boolean; nextSave: SaveDataV3; message: string } {
  if (save.clinic.level >= 5) {
    return { ok: false, nextSave: save, message: '医馆正堂已达最高五进大堂规制！' };
  }
  const cost = getClinicHallUpgradeCost(save.clinic.level);
  if (save.player.gold < cost) {
    return { ok: false, nextSave: save, message: `铜钱不足，升堂扩建需 ${cost} 铜钱。` };
  }

  const nextLevel = save.clinic.level + 1;
  return {
    ok: true,
    nextSave: {
      ...save,
      player: {
        ...save.player,
        gold: save.player.gold - cost,
      },
      clinic: {
        ...save.clinic,
        level: nextLevel,
      },
    },
    message: `医馆正堂已扩建至 Lv.${nextLevel}，全科室产出与账房储金上限同步提升！`,
  };
}
