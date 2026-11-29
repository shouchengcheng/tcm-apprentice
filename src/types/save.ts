export const ALL_TRACK_IDS = [
  'foundation',
  'herbal',
  'acupuncture',
  'tuina',
  'yangsheng',
  'classics',
] as const;

export type TrackId = (typeof ALL_TRACK_IDS)[number];

export const ALL_FACILITY_IDS = [
  'pharmacy',
  'acuRoom',
  'herbGarden',
  'apprentice',
] as const;

export type FacilityId = (typeof ALL_FACILITY_IDS)[number];

export interface SaveMeta {
  lastActiveTimestamp: number;
}

export interface PlayerState {
  globalRank: number;
  globalExp: number;
  gold: number;
  streakDays: number;
  lastCheckIn: string;
}

export interface TrackProgress {
  unlocked: boolean;
  level: number;
  exp: number;
}

export interface FacilityState {
  level: number;
  linkedTrack: TrackId;
}

export interface ClinicState {
  level: number;
  facilities: Record<FacilityId, FacilityState>;
  pendingGold: number;
}

export interface AbilitiesState {
  unlockedSkills: string[];
  unlockedChapters: string[];
}

export interface MasteryRecord {
  track: TrackId;
  correct: number;
  wrong: number;
  score: number;
  nextReview: string;
}

export interface SaveDataV3 {
  version: string;
  meta: SaveMeta;
  player: PlayerState;
  tracks: Record<TrackId, TrackProgress>;
  clinic: ClinicState;
  abilities: AbilitiesState;
  mastery: Record<string, MasteryRecord>;
}

/** Aliases kept for seamless compatibility across v2 and v3 modules */
export type SaveData = SaveDataV3;
export type SaveDataV2 = SaveDataV3;
