import { acupointsData, curriculumData, foundationData, herbsData, tracksById } from '../data';
import { diffDaysBetween } from '../storage/dateUtils';
import type { QuizBlock } from '../types/knowledge';
import { ALL_TRACK_IDS, type ConsumablesState, type SaveDataV3, type TrackId } from '../types/save';
import { computeTrackProficiency } from './srs';

export const GOLD_SOFT_CAP = 2000;
export const ROGUELIKE_DEPOSIT_GOLD = 20;

export const CONSUMABLE_CATALOG: Record<
  keyof ConsumablesState,
  {
    key: keyof ConsumablesState;
    name: string;
    costGold: number;
    maxStack: number;
    description: string;
    usageHint: string;
  }
> = {
  hintScroll: {
    key: 'hintScroll',
    name: '本草验方笺（单次消耗）',
    costGold: 40,
    maxStack: 5,
    description: '经方组方或配穴实训遇阻时可随时展阅，直接点明一味核心君药或主穴（仅作提示，不代判过关）。',
    usageHint: '最多持有 5 枚 · 可于百宝阁随时补购',
  },
  demotionShield: {
    key: 'demotionShield',
    name: '考绩申辩牒（单次消耗）',
    costGold: 140,
    maxStack: 2,
    description: '处于「考绩留察」边缘触发降级时，自动呈交太医署免除一次降级并延续观察期（无法抵消声誉归零封馆）。',
    usageHint: '最多持有 2 枚 · 危急护衔缓冲',
  },
};

export interface MeritPlaqueInfo {
  title: string;
  minMerit: number;
  nextTitle?: string;
  nextMinMerit?: number;
}

const MERIT_PLAQUES: { title: string; minMerit: number }[] = [
  { title: '悬壶初心', minMerit: 0 },
  { title: '杏林春暖', minMerit: 40 },
  { title: '橘井泉香', minMerit: 120 },
  { title: '大医精诚', minMerit: 280 },
  { title: '济世圣手', minMerit: 550 },
];

export function getMeritPlaque(meritPoints: number): MeritPlaqueInfo {
  let current = MERIT_PLAQUES[0];
  let next: { title: string; minMerit: number } | undefined;
  for (let i = 0; i < MERIT_PLAQUES.length; i++) {
    if (meritPoints >= MERIT_PLAQUES[i].minMerit) {
      current = MERIT_PLAQUES[i];
      next = MERIT_PLAQUES[i + 1];
    }
  }
  return {
    title: current.title,
    minMerit: current.minMerit,
    nextTitle: next?.title,
    nextMinMerit: next?.minMerit,
  };
}

/**
 * Clinic upkeep / herb depreciation rate when claiming idle gold:
 * Lv.1 = 15%, Lv.2 = 18%, Lv.3 = 21%, Lv.4 = 24%, Lv.5 = 27%.
 */
export function getClinicUpkeepRate(clinicLevel: number): number {
  const clamped = Math.max(1, Math.min(5, Math.floor(clinicLevel)));
  return 0.15 + (clamped - 1) * 0.03;
}

/**
 * Anti-inflation soft cap: once player holds >= 2000 gold,
 * excess gold inflow is taxed at 50% (太医署济贫义捐).
 */
export function applyGoldSoftCap(
  currentGold: number,
  rawGain: number
): { effectiveGain: number; taxedAmount: number } {
  if (rawGain <= 0) return { effectiveGain: 0, taxedAmount: 0 };
  if (currentGold >= GOLD_SOFT_CAP) {
    const effectiveGain = Math.max(1, Math.round(rawGain * 0.5));
    return { effectiveGain, taxedAmount: Math.max(0, rawGain - effectiveGain) };
  }
  if (currentGold + rawGain > GOLD_SOFT_CAP) {
    const underCap = GOLD_SOFT_CAP - currentGold;
    const overCap = rawGain - underCap;
    const taxedOver = Math.round(overCap * 0.5);
    const effectiveGain = underCap + (overCap - taxedOver);
    return { effectiveGain, taxedAmount: taxedOver };
  }
  return { effectiveGain: rawGain, taxedAmount: 0 };
}

export function getConsultationDepositCost(difficulty: number): number {
  if (difficulty <= 1) return 0;
  return difficulty * 10;
}

export function getCharityCost(globalRank: number, tier: 'standard' | 'grand'): number {
  if (tier === 'grand') return 250;
  return 60 + Math.max(0, globalRank - 1) * 30;
}

export function performCharityClinic(
  save: SaveDataV3,
  tier: 'standard' | 'grand'
): { ok: boolean; nextSave: SaveDataV3; message: string } {
  if (save.governance.isSuspended) {
    return {
      ok: false,
      nextSave: save,
      message: '医馆正值太医署封馆整顿期间，须先通过「复业考核」揭封后方可行义诊！',
    };
  }
  const cost = getCharityCost(save.player.globalRank, tier);
  if (save.player.gold < cost) {
    return {
      ok: false,
      nextSave: save,
      message: `铜钱不足！本次施药义诊需 ${cost} 铜钱，当前仅有 ${save.player.gold} 铜钱。`,
    };
  }

  const repGain = tier === 'grand' ? 40 : 15;
  const baseMerit = tier === 'grand' ? 50 : 15;
  const prevRep = save.governance.reputation;
  const nextRep = Math.min(100, prevRep + repGain);
  const actualRepAdded = nextRep - prevRep;
  const overflowMerit = Math.max(0, repGain - actualRepAdded);
  const totalMeritGain = baseMerit + overflowMerit;
  const nextMerit = save.governance.meritPoints + totalMeritGain;

  const nextSave: SaveDataV3 = {
    ...save,
    player: {
      ...save.player,
      gold: save.player.gold - cost,
    },
    governance: {
      ...save.governance,
      reputation: nextRep,
      meritPoints: nextMerit,
    },
  };

  return {
    ok: true,
    nextSave,
    message:
      actualRepAdded > 0
        ? `悬壶义诊施药济世！消耗 ${cost} 铜钱，悬壶声誉 +${actualRepAdded}（现 ${nextRep}），济世功德 +${totalMeritGain}！`
        : `声誉已满盈！大医施药消耗 ${cost} 铜钱，全额化作济世功德 +${totalMeritGain}（现「${getMeritPlaque(nextMerit).title}」）！`,
  };
}

export function buyConsumableItem(
  save: SaveDataV3,
  itemKey: keyof ConsumablesState
): { ok: boolean; nextSave: SaveDataV3; message: string } {
  const meta = CONSUMABLE_CATALOG[itemKey];
  const curCount = save.governance.consumables[itemKey];
  if (curCount >= meta.maxStack) {
    return {
      ok: false,
      nextSave: save,
      message: `【${meta.name}】已达携带上限（${meta.maxStack} 枚），请消耗后再购。`,
    };
  }
  if (save.player.gold < meta.costGold) {
    return {
      ok: false,
      nextSave: save,
      message: `铜钱不足！购置【${meta.name}】需 ${meta.costGold} 铜钱。`,
    };
  }

  return {
    ok: true,
    nextSave: {
      ...save,
      player: {
        ...save.player,
        gold: save.player.gold - meta.costGold,
      },
      governance: {
        ...save.governance,
        consumables: {
          ...save.governance.consumables,
          [itemKey]: curCount + 1,
        },
      },
    },
    message: `已购置【${meta.name}】×1（消耗 ${meta.costGold} 铜钱，现持 ${curCount + 1}/${meta.maxStack}）。`,
  };
}

export function chargeActivityDeposit(
  save: SaveDataV3,
  costGold: number,
  label: string
): { ok: boolean; nextSave: SaveDataV3; message: string } {
  if (save.governance.isSuspended) {
    return {
      ok: false,
      nextSave: save,
      message: '医馆正处于封馆整顿状态，请先完成复业考核！',
    };
  }
  if (costGold <= 0) {
    return { ok: true, nextSave: save, message: '' };
  }
  if (save.player.gold < costGold) {
    return {
      ok: false,
      nextSave: save,
      message: `铜钱不足！${label}需预备药资盘缠 ${costGold} 铜钱（当前 ${save.player.gold}），可先完成晨课打卡或领取医馆诊金。`,
    };
  }
  return {
    ok: true,
    nextSave: {
      ...save,
      player: {
        ...save.player,
        gold: save.player.gold - costGold,
      },
    },
    message: `已支取${label}药资 ${costGold} 铜钱。`,
  };
}

function getRankThreshold(rank: number): number {
  const found = curriculumData.globalRanks.find((r) => r.rank === rank);
  return found ? found.minExp : 0;
}

export interface ClinicalConsequenceReport {
  reputationDelta: number;
  goldFine: number;
  expPenalty: number;
  triggeredProbation: boolean;
  demotedToRank?: number;
  shieldConsumed: boolean;
  triggeredSuspension: boolean;
  notice?: string;
}

/**
 * Applies clinical reputation shifts, malpractice fines, buffered demotion,
 * and Game Over (Clinic Suspension) when reputation drops to 0.
 */
export function applyClinicalConsequence(
  save: SaveDataV3,
  params: {
    reputationDelta: number;
    goldFine?: number;
    expPenalty?: number;
    trackPenalties?: Partial<Record<TrackId, number>>;
    todayStr: string;
    clearProbationOnGoodPerformance?: boolean;
  }
): { nextSave: SaveDataV3; report: ClinicalConsequenceReport } {
  let nextGold = Math.max(0, save.player.gold - Math.max(0, Math.round(params.goldFine ?? 0)));
  const goldFine = save.player.gold - nextGold;

  const prevRep = save.governance.reputation;
  let nextRep = Math.min(100, Math.max(0, prevRep + Math.round(params.reputationDelta)));

  let nextGlobalExp = Math.max(0, save.player.globalExp - Math.max(0, Math.round(params.expPenalty ?? 0)));
  const expPenalty = save.player.globalExp - nextGlobalExp;
  let nextRank = save.player.globalRank;
  let nextStreak = save.player.streakDays;

  let nextProbation = save.governance.probationWarning;
  let nextProbationDate = save.governance.probationStartedDate;
  let nextDemotionCount = save.governance.demotionCount;
  let nextShields = save.governance.consumables.demotionShield;
  let nextSuspended = save.governance.isSuspended;
  let nextSuspensionCount = save.governance.suspensionCount;

  const nextTracks = { ...save.tracks };
  let triggeredProbation = false;
  let demotedToRank: number | undefined;
  let shieldConsumed = false;
  let triggeredSuspension = false;
  const notices: string[] = [];

  if (params.clearProbationOnGoodPerformance && nextProbation && params.reputationDelta >= 0) {
    nextProbation = false;
    nextProbationDate = '';
    notices.push('医术精进表现优异，太医署已撤销「考绩留察」警告！');
  }

  // Apply track EXP penalties (buffered: demotes track level only if already on probation)
  if (params.trackPenalties) {
    const thresholds = curriculumData.trackLevelExpThresholds;
    for (const tid of ALL_TRACK_IDS) {
      const pen = params.trackPenalties[tid] ?? 0;
      if (pen <= 0 || !nextTracks[tid].unlocked) continue;
      const tState = nextTracks[tid];
      const updatedExp = Math.max(0, tState.exp - pen);
      let updatedLevel = tState.level;
      if (tState.level > 1 && updatedExp < thresholds[tState.level - 1] && nextProbation) {
        updatedLevel = Math.max(1, tState.level - 1);
        notices.push(`《${tracksById[tid].name}》考绩黜落至 Lv.${updatedLevel}！`);
      }
      nextTracks[tid] = { ...tState, exp: updatedExp, level: updatedLevel };
    }
  }

  // Check Global Rank buffered demotion when EXP falls below current rank threshold
  const curRankFloor = getRankThreshold(nextRank);
  if (expPenalty > 0 && nextRank > 1 && nextGlobalExp < curRankFloor) {
    if (!nextProbation) {
      // First strike: yellow-card probation warning instead of immediate demotion
      nextProbation = true;
      nextProbationDate = params.todayStr;
      nextGlobalExp = curRankFloor; // Clamp at floor during grace window
      triggeredProbation = true;
      notices.push('历练跌至本阶红线，已进入「考绩留察」警告！若再犯重大误治将触发降级！');
    } else if (nextShields > 0) {
      nextShields -= 1;
      shieldConsumed = true;
      nextGlobalExp = curRankFloor;
      notices.push('已自动呈交【考绩申辩牒】×1，免除本次医阶降级！');
    } else {
      nextRank = Math.max(1, nextRank - 1);
      demotedToRank = nextRank;
      nextDemotionCount += 1;
      nextProbation = false;
      nextProbationDate = '';
      const lowerFloor = getRankThreshold(nextRank);
      const upperFloor = getRankThreshold(nextRank + 1);
      nextGlobalExp = Math.round(lowerFloor + (upperFloor - lowerFloor) * 0.45);
      notices.push(`屡次误治触犯考绩，总医阶已黜落降级为 Lv.${nextRank}！`);
    }
  }

  // Game Over Check: Reputation dropped to 0 -> Clinic Suspension!
  if (nextRep <= 0 && !nextSuspended) {
    nextRep = 0;
    nextSuspended = true;
    nextSuspensionCount += 1;
    triggeredSuspension = true;
    nextStreak = 0;
    nextProbation = false;
    nextProbationDate = '';

    // 30% gold forfeiture for patient restitution (floor 30 gold)
    const keepGold = nextGold > 30 ? Math.max(30, Math.round(nextGold * 0.7)) : nextGold;
    nextGold = keepGold;

    // Mandatory -1 rank demotion if above Lv.1
    if (nextRank > 1) {
      nextRank = Math.max(1, nextRank - 1);
      demotedToRank = nextRank;
      nextDemotionCount += 1;
      const lowerFloor = getRankThreshold(nextRank);
      const upperFloor = getRankThreshold(nextRank + 1);
      nextGlobalExp = Math.round(lowerFloor + (upperFloor - lowerFloor) * 0.3);
    }

    notices.push('悬壶声誉归零！太医署已下达「封馆整顿令（Game Over）」，请完成复业重考揭封！');
  }

  const nextSave: SaveDataV3 = {
    ...save,
    player: {
      ...save.player,
      globalRank: nextRank,
      globalExp: nextGlobalExp,
      gold: nextGold,
      streakDays: nextStreak,
    },
    tracks: nextTracks,
    governance: {
      ...save.governance,
      reputation: nextRep,
      isSuspended: nextSuspended,
      suspensionCount: nextSuspensionCount,
      probationWarning: nextProbation,
      probationStartedDate: nextProbationDate,
      demotionCount: nextDemotionCount,
      consumables: {
        ...save.governance.consumables,
        demotionShield: nextShields,
      },
    },
  };

  return {
    nextSave,
    report: {
      reputationDelta: nextRep - prevRep,
      goldFine,
      expPenalty,
      triggeredProbation,
      demotedToRank,
      shieldConsumed,
      triggeredSuspension,
      notice: notices.length > 0 ? notices.join(' ') : undefined,
    },
  };
}

/**
 * Time-based academic neglect evaluation (runs on load / daily check):
 * If a Lv.2+ player hasn't checked in for > 3 days and unlocked track proficiency < 45,
 * first issues Probation Warning; if still neglected for >= 2 more days, demotes 1 track level (min Lv.1).
 */
export function evaluateAcademicNeglectDemotion(
  save: SaveDataV3,
  todayStr: string
): { nextSave: SaveDataV3; notice?: string } {
  if (save.governance.isSuspended) return { nextSave: save };
  if (!save.player.lastCheckIn) return { nextSave: save };

  const daysSinceCheckIn = diffDaysBetween(save.player.lastCheckIn, todayStr);
  if (daysSinceCheckIn <= 3) return { nextSave: save };

  const neglectedTracks: TrackId[] = [];
  for (const tid of ALL_TRACK_IDS) {
    const t = save.tracks[tid];
    if (!t.unlocked || t.level <= 1) continue;
    const prof = computeTrackProficiency(save, tid, todayStr);
    if (prof.practicedCount >= 2 && prof.averageScore < 45) {
      neglectedTracks.push(tid);
    }
  }

  if (neglectedTracks.length === 0) return { nextSave: save };

  if (!save.governance.probationWarning) {
    return {
      nextSave: {
        ...save,
        governance: {
          ...save.governance,
          probationWarning: true,
          probationStartedDate: todayStr,
        },
      },
      notice: `已逾 ${daysSinceCheckIn} 日未行晨课，部分科目熟练度滑坡，太医署已亮「考绩留察」黄牌，请尽快温习！`,
    };
  }

  const daysOnProbation = save.governance.probationStartedDate
    ? diffDaysBetween(save.governance.probationStartedDate, todayStr)
    : 0;
  if (daysOnProbation < 2) {
    return { nextSave: save };
  }

  // Demote the most neglected Lv.2+ track by 1 level (min Lv.1; never re-locks track or chapters)
  const targetTrack = neglectedTracks[0];
  const curTrack = save.tracks[targetTrack];
  const newLevel = Math.max(1, curTrack.level - 1);
  const lowerFloor = curriculumData.trackLevelExpThresholds[newLevel - 1] ?? 0;

  return {
    nextSave: {
      ...save,
      tracks: {
        ...save.tracks,
        [targetTrack]: {
          ...curTrack,
          level: newLevel,
          exp: Math.min(curTrack.exp, lowerFloor + 20),
        },
      },
      governance: {
        ...save.governance,
        probationWarning: false,
        probationStartedDate: '',
        demotionCount: save.governance.demotionCount + 1,
      },
    },
    notice: `留察期满仍疏于温习，《${tracksById[targetTrack].name}》考绩降级至 Lv.${newLevel}（已开卷册永久保留，温习即可复升）！`,
  };
}

export interface RevivalExamQuestion {
  id: string;
  tag: string;
  quiz: QuizBlock;
}

/**
 * Builds a 5-question safety redline & wrong-answer revival exam to lift Clinic Suspension.
 */
export function buildRevivalExamQuestions(save: SaveDataV3): RevivalExamQuestion[] {
  const safetyPool: RevivalExamQuestion[] = [];

  for (const h of herbsData.herbs) {
    if ((h.incompatibilities && h.incompatibilities.length > 0) || h.id === 'herb_fuzi' || h.id === 'herb_dahuang') {
      safetyPool.push({ id: h.id, tag: `本草红线 · ${h.name}`, quiz: h.quiz });
    }
  }
  for (const a of acupointsData.acupoints) {
    if (a.contraindication) {
      safetyPool.push({ id: a.id, tag: `刺灸禁忌 · ${a.name}`, quiz: a.quiz });
    }
  }
  for (const f of foundationData.items) {
    if (f.category === '八纲辨证') {
      safetyPool.push({ id: f.id, tag: `辨证纲领 · ${f.term}`, quiz: f.quiz });
    }
  }

  // Prioritize items the player got wrong before
  const sorted = [...safetyPool].sort((a, b) => {
    const wa = save.mastery[a.id]?.wrong ?? 0;
    const wb = save.mastery[b.id]?.wrong ?? 0;
    if (wb !== wa) return wb - wa;
    return a.id.localeCompare(b.id);
  });

  // Pick 5 diverse questions
  return sorted.slice(0, 5);
}

export function completeRevivalExam(
  save: SaveDataV3,
  correctCount: number,
  totalCount: number
): { passed: boolean; nextSave: SaveDataV3; message: string } {
  const passed = totalCount > 0 && correctCount >= Math.min(4, totalCount);
  if (!passed) {
    return {
      passed: false,
      nextSave: save,
      message: `复业考核答对 ${correctCount}/${totalCount} 题（须达 4 题以上），请仔细复盘红线禁忌后再试！`,
    };
  }

  return {
    passed: true,
    nextSave: {
      ...save,
      governance: {
        ...save.governance,
        isSuspended: false,
        reputation: 60,
        probationWarning: false,
        probationStartedDate: '',
      },
    },
    message: `太医署复业考核通过（${correctCount}/${totalCount}）！医馆已揭封复业，悬壶声誉恢复至 60 点！`,
  };
}
