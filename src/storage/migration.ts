import {
  ALL_FACILITY_IDS,
  ALL_TRACK_IDS,
  type ClinicState,
  type FacilityId,
  type FacilityState,
  type GovernanceState,
  type MasteryRecord,
  type SaveDataV3,
  type TrackId,
} from '../types/save';
import { getTodayDateStr, isValidDateStr } from './dateUtils';

export const CURRENT_SAVE_VERSION = '3.0.0';

export const DEFAULT_FACILITY_TRACK_MAP: Record<FacilityId, TrackId> = {
  pharmacy: 'herbal',
  acuRoom: 'acupuncture',
  herbGarden: 'foundation',
  apprentice: 'yangsheng',
};

export function createInitialClinicState(): ClinicState {
  return {
    level: 1,
    facilities: {
      pharmacy: { level: 0, linkedTrack: 'herbal' },
      acuRoom: { level: 0, linkedTrack: 'acupuncture' },
      herbGarden: { level: 1, linkedTrack: 'foundation' },
      apprentice: { level: 0, linkedTrack: 'yangsheng' },
    },
    pendingGold: 0,
  };
}

export function createInitialGovernanceState(): GovernanceState {
  return {
    reputation: 100,
    meritPoints: 0,
    isSuspended: false,
    suspensionCount: 0,
    probationWarning: false,
    probationStartedDate: '',
    demotionCount: 0,
    consumables: {
      hintScroll: 0,
      demotionShield: 0,
    },
  };
}

export function createInitialSaveData(nowMs: number = Date.now()): SaveDataV3 {
  return {
    version: CURRENT_SAVE_VERSION,
    meta: {
      lastActiveTimestamp: nowMs,
      lastNtpSyncTimestamp: 0,
    },
    player: {
      globalRank: 1,
      globalExp: 0,
      gold: 80,
      streakDays: 0,
      lastCheckIn: '',
    },
    tracks: {
      foundation: { unlocked: true, level: 1, exp: 0 },
      herbal: { unlocked: false, level: 0, exp: 0 },
      acupuncture: { unlocked: false, level: 0, exp: 0 },
      tuina: { unlocked: false, level: 0, exp: 0 },
      yangsheng: { unlocked: false, level: 0, exp: 0 },
      classics: { unlocked: false, level: 0, exp: 0 },
    },
    clinic: createInitialClinicState(),
    abilities: {
      unlockedSkills: [],
      unlockedChapters: ['foundation_basic_1'],
      unlockedCases: [],
      synergySolvedCases: [],
    },
    mastery: {},
    governance: createInitialGovernanceState(),
  };
}

function clampNonNegInt(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

function isTrackId(val: unknown): val is TrackId {
  return typeof val === 'string' && (ALL_TRACK_IDS as readonly string[]).includes(val);
}

/**
 * Derive initial 0~100 mastery score when migrating legacy v1/v2 records
 * that only stored `correct` and `wrong`.
 */
export function deriveMasteryScoreFromCounts(correct: number, wrong: number): number {
  if (correct <= 0 && wrong <= 0) return 0;
  const net = correct - wrong;
  const base = Math.min(100, Math.max(15, correct * 24 - wrong * 12 + (net > 0 ? 18 : 0)));
  return Math.round(base);
}

/**
 * Migrates any v1.x, v2.0.0, or v3.0.0 save payload into a strictly validated SaveDataV3 object.
 * Guarantees backward compatibility so players never lose progress across updates.
 */
export function migrateAndValidateSave(raw: unknown, nowMs: number = Date.now()): SaveDataV3 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('存档数据格式无效：并非合法的 JSON 对象。');
  }

  const obj = raw as Record<string, unknown>;
  const defaults = createInitialSaveData(nowMs);

  // 1. Meta (introduced in v3.0.0; gracefully defaults to nowMs for v2.0.0 saves)
  const rawMeta = (obj.meta && typeof obj.meta === 'object' ? obj.meta : {}) as Record<
    string,
    unknown
  >;
  const lastActiveTimestamp =
    typeof rawMeta.lastActiveTimestamp === 'number' &&
    Number.isFinite(rawMeta.lastActiveTimestamp) &&
    rawMeta.lastActiveTimestamp > 0
      ? Math.floor(rawMeta.lastActiveTimestamp)
      : nowMs;
  const lastNtpSyncTimestamp = clampNonNegInt(rawMeta.lastNtpSyncTimestamp, 0);

  // 2. Player (compatible with v1, v2, v3)
  const rawPlayer = (obj.player && typeof obj.player === 'object'
    ? obj.player
    : {}) as Record<string, unknown>;

  const globalRank = Math.min(5, Math.max(1, clampNonNegInt(rawPlayer.globalRank, 1)));
  const globalExp = clampNonNegInt(rawPlayer.globalExp ?? obj.exp, 0);
  const gold = clampNonNegInt(rawPlayer.gold ?? obj.coins, defaults.player.gold);
  const streakDays = clampNonNegInt(rawPlayer.streakDays, 0);
  const lastCheckIn =
    rawPlayer.lastCheckIn === '' || isValidDateStr(rawPlayer.lastCheckIn)
      ? rawPlayer.lastCheckIn
      : '';

  // 3. Tracks (compatible with v2 & v3)
  const rawTracks = (obj.tracks && typeof obj.tracks === 'object'
    ? obj.tracks
    : {}) as Record<string, unknown>;

  const tracks = { ...defaults.tracks };
  for (const trackId of ALL_TRACK_IDS) {
    const t = rawTracks[trackId];
    if (t && typeof t === 'object') {
      const rec = t as Record<string, unknown>;
      const unlocked = trackId === 'foundation' ? true : Boolean(rec.unlocked);
      const minLevel = unlocked ? 1 : 0;
      const level = Math.min(5, Math.max(minLevel, clampNonNegInt(rec.level, minLevel)));
      const exp = unlocked ? clampNonNegInt(rec.exp, 0) : 0;
      tracks[trackId] = { unlocked, level, exp };
    }
  }

  // 4. Clinic Idle Management (introduced in v3.0.0; initialized cleanly for v2.0.0 saves)
  const rawClinic = (obj.clinic && typeof obj.clinic === 'object'
    ? obj.clinic
    : {}) as Record<string, unknown>;
  const clinicLevel = Math.min(5, Math.max(1, clampNonNegInt(rawClinic.level, 1)));
  const pendingGold = clampNonNegInt(rawClinic.pendingGold, 0);

  const rawFacilities = (rawClinic.facilities && typeof rawClinic.facilities === 'object'
    ? rawClinic.facilities
    : {}) as Record<string, unknown>;

  const facilities: Record<FacilityId, FacilityState> = {
    ...defaults.clinic.facilities,
  };
  for (const fid of ALL_FACILITY_IDS) {
    const f = rawFacilities[fid];
    if (f && typeof f === 'object') {
      const rec = f as Record<string, unknown>;
      const defaultLevel = defaults.clinic.facilities[fid].level;
      const level = Math.min(5, clampNonNegInt(rec.level, defaultLevel));
      const linkedTrack = isTrackId(rec.linkedTrack)
        ? rec.linkedTrack
        : DEFAULT_FACILITY_TRACK_MAP[fid];
      facilities[fid] = { level, linkedTrack };
    } else if (fid === 'pharmacy' && tracks.herbal.unlocked && !obj.clinic) {
      facilities[fid] = { level: 1, linkedTrack: 'herbal' };
    } else if (fid === 'acuRoom' && tracks.acupuncture.unlocked && !obj.clinic) {
      // Bonus convenience when migrating an advanced v2 save that already unlocked acupuncture
      facilities[fid] = { level: 1, linkedTrack: 'acupuncture' };
    }
  }

  // 5. Abilities (compatible with v2 & v3)
  const rawAbilities = (obj.abilities && typeof obj.abilities === 'object'
    ? obj.abilities
    : {}) as Record<string, unknown>;

  const unlockedSkills = Array.from(
    new Set(
      Array.isArray(rawAbilities.unlockedSkills)
        ? rawAbilities.unlockedSkills.filter((s): s is string => typeof s === 'string')
        : []
    )
  );

  const rawChapters = Array.isArray(rawAbilities.unlockedChapters)
    ? rawAbilities.unlockedChapters.filter((s): s is string => typeof s === 'string')
    : [];
  const unlockedChapters = Array.from(new Set(['foundation_basic_1', ...rawChapters]));

  const unlockedCases = Array.from(
    new Set(
      Array.isArray(rawAbilities.unlockedCases)
        ? rawAbilities.unlockedCases.filter((s): s is string => typeof s === 'string')
        : []
    )
  );

  const synergySolvedCases = Array.from(
    new Set(
      Array.isArray(rawAbilities.synergySolvedCases)
        ? rawAbilities.synergySolvedCases.filter((s): s is string => typeof s === 'string')
        : []
    )
  );

  // 6. Mastery (adds score 0~100 in v3.0.0, derived seamlessly from v2 correct/wrong if absent)
  const rawMastery = (obj.mastery && typeof obj.mastery === 'object'
    ? obj.mastery
    : {}) as Record<string, unknown>;
  const mastery: Record<string, MasteryRecord> = {};
  const today = getTodayDateStr();

  for (const [itemId, entry] of Object.entries(rawMastery)) {
    if (!itemId || !entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const track: TrackId = isTrackId(rec.track) ? rec.track : 'foundation';
    const correct = clampNonNegInt(rec.correct, 0);
    const wrong = clampNonNegInt(rec.wrong, 0);
    const fallbackScore = deriveMasteryScoreFromCounts(correct, wrong);
    const score =
      typeof rec.score === 'number' && Number.isFinite(rec.score)
        ? Math.min(100, Math.max(0, Math.round(rec.score)))
        : fallbackScore;
    const nextReview = isValidDateStr(rec.nextReview) ? rec.nextReview : today;
    mastery[itemId] = { track, correct, wrong, score, nextReview };
  }

  // 7. Governance (reputation, meritPoints, suspension, probation/demotion, consumables; defaults seamlessly for legacy saves)
  const rawGov = (obj.governance && typeof obj.governance === 'object'
    ? obj.governance
    : {}) as Record<string, unknown>;
  const rawCons = (rawGov.consumables && typeof rawGov.consumables === 'object'
    ? rawGov.consumables
    : {}) as Record<string, unknown>;

  const reputation =
    typeof rawGov.reputation === 'number' && Number.isFinite(rawGov.reputation)
      ? Math.min(100, Math.max(0, Math.round(rawGov.reputation)))
      : 100;
  const meritPoints = clampNonNegInt(rawGov.meritPoints, 0);
  const isSuspended = Boolean(rawGov.isSuspended);
  const suspensionCount = clampNonNegInt(rawGov.suspensionCount, 0);
  const probationWarning = Boolean(rawGov.probationWarning);
  const probationStartedDate =
    rawGov.probationStartedDate === '' || isValidDateStr(rawGov.probationStartedDate)
      ? rawGov.probationStartedDate
      : '';
  const demotionCount = clampNonNegInt(rawGov.demotionCount, 0);
  const hintScroll = Math.min(5, clampNonNegInt(rawCons.hintScroll, 0));
  const demotionShield = Math.min(2, clampNonNegInt(rawCons.demotionShield, 0));

  return {
    version: CURRENT_SAVE_VERSION,
    meta: {
      lastActiveTimestamp,
      lastNtpSyncTimestamp,
    },
    player: {
      globalRank,
      globalExp,
      gold,
      streakDays,
      lastCheckIn,
    },
    tracks,
    clinic: {
      level: clinicLevel,
      facilities,
      pendingGold,
    },
    abilities: {
      unlockedSkills,
      unlockedChapters,
      unlockedCases,
      synergySolvedCases,
    },
    mastery,
    governance: {
      reputation,
      meritPoints,
      isSuspended,
      suspensionCount,
      probationWarning,
      probationStartedDate,
      demotionCount,
      consumables: {
        hintScroll,
        demotionShield,
      },
    },
  };
}
