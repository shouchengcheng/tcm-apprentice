import { createContext, useContext } from 'react';
import type { ThemeMode } from '../storage/saveManager';
import type {
  ConsultationEvaluation,
  ConsultationSessionState,
  PracticeSessionConfig,
  RewardSummary,
} from '../types/engine';
import type { MiniGameMode } from '../types/knowledge';
import type { SaveDataV2, TrackId } from '../types/save';

export type NavTabKey = 'home' | 'tracks' | 'clinic' | 'shop' | 'compendium';

export interface GameContextValue {
  save: SaveDataV2;
  todayStr: string;
  theme: ThemeMode;
  toggleTheme: () => void;
  activeTab: NavTabKey;
  setActiveTab: (tab: NavTabKey) => void;
  selectedTrackTab: TrackId;
  setSelectedTrackTab: (track: TrackId) => void;
  dueReviewCount: number;
  checkedInToday: boolean;
  activePractice: PracticeSessionConfig | null;
  practiceSessionNonce: number;
  startMorningCheckIn: () => void;
  startSrsReview: () => void;
  startChapterPractice: (chapterId: string, mode?: MiniGameMode) => void;
  closePractice: () => void;
  recordSingleAttempt: (knowledgeIds: string[], track: TrackId, isCorrect: boolean) => void;
  completePracticeSession: (params: {
    session: PracticeSessionConfig;
    correctCount: number;
    totalCount: number;
    maxCombo: number;
    tracksTouched: TrackId[];
  }) => RewardSummary;
  unlockTrack: (trackId: TrackId) => boolean;
  unlockChapter: (chapterId: string) => boolean;
  purchaseSkill: (skillId: string) => boolean;
  submitConsultation: (session: ConsultationSessionState) => ConsultationEvaluation;
  importSaveText: (rawText: string) => void;
  resetAllProgress: () => void;
  toast: string | null;
  notify: (msg: string) => void;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame 必须在 GameProvider 内调用');
  }
  return ctx;
}
