import { ALL_TRACK_IDS, type MasteryRecord, type SaveDataV2, type TrackId } from '../types/save';
import { getTodayDateStr, isValidDateStr } from './dateUtils';

export const CURRENT_SAVE_VERSION = '2.0.0';

export function createInitialSaveData(): SaveDataV2 {
  return {
    version: CURRENT_SAVE_VERSION,
    player: {
      globalRank: 1,
      globalExp: 0,
      gold: 60,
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
    abilities: {
      unlockedSkills: [],
      unlockedChapters: ['foundation_basic_1'],
    },
    mastery: {},
  };
}

function clampNonNegInt(val: unknown, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(0, Math.floor(val));
}

function isTrackId(val: unknown): val is TrackId {
  return typeof val === 'string' && (ALL_TRACK_IDS as readonly string[]).includes(val);
}

export function migrateAndValidateSave(raw: unknown): SaveDataV2 {
  if (!raw || typeof raw !== 'object') {
    throw new Error('存档数据格式无效：并非合法的 JSON 对象。');
  }

  const obj = raw as Record<string, unknown>;
  const defaults = createInitialSaveData();

  // Support v1 legacy structure or standard v2.0.0 structure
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

  const rawAbilities = (obj.abilities && typeof obj.abilities === 'object'
    ? obj.abilities
    : {}) as Record<string, unknown>;

  const unlockedSkills = Array.isArray(rawAbilities.unlockedSkills)
    ? Array.from(
        new Set(rawAbilities.unlockedSkills.filter((s): s is string => typeof s === 'string'))
      )
    : [];

  const rawChapters = Array.isArray(rawAbilities.unlockedChapters)
    ? rawAbilities.unlockedChapters.filter((s): s is string => typeof s === 'string')
    : [];
  const unlockedChapters = Array.from(new Set(['foundation_basic_1', ...rawChapters]));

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
    const nextReview = isValidDateStr(rec.nextReview) ? rec.nextReview : today;
    mastery[itemId] = { track, correct, wrong, nextReview };
  }

  return {
    version: CURRENT_SAVE_VERSION,
    player: {
      globalRank,
      globalExp,
      gold,
      streakDays,
      lastCheckIn,
    },
    tracks,
    abilities: {
      unlockedSkills,
      unlockedChapters,
    },
    mastery,
  };
}
