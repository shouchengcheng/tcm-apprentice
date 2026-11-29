export const ALL_TRACK_IDS = [
  'foundation',
  'herbal',
  'acupuncture',
  'tuina',
  'yangsheng',
  'classics',
] as const;

export type TrackId = (typeof ALL_TRACK_IDS)[number];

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

export interface AbilitiesState {
  unlockedSkills: string[];
  unlockedChapters: string[];
}

export interface MasteryRecord {
  track: TrackId;
  correct: number;
  wrong: number;
  nextReview: string;
}

export interface SaveDataV2 {
  version: string;
  player: PlayerState;
  tracks: Record<TrackId, TrackProgress>;
  abilities: AbilitiesState;
  mastery: Record<string, MasteryRecord>;
}
