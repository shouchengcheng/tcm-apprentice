import { createContext, useContext } from 'react';
import type { AuditRunOptions, AuditSettlementResult } from '../engine/prescriptionAudit';
import type { RogueExpeditionState } from '../engine/roguelikeDeck';
import type { TimeIntegrityReport, TrustedTimeSnapshot } from '../engine/timeGuard';
import type { ThemeMode } from '../storage/saveManager';
import type {
  ConsultationEvaluation,
  ConsultationSessionState,
  PracticeSessionConfig,
  RewardSummary,
} from '../types/engine';
import type { AuditTicketDef, MiniGameMode } from '../types/knowledge';
import type { ConsumablesState, FacilityId, SaveDataV3, TrackId } from '../types/save';

export type NavTabKey =
  | 'home'
  | 'tracks'
  | 'audit'
  | 'roguelike'
  | 'clinic'
  | 'archive';

export type ArchiveSubTab = 'compendium' | 'shop';

export interface GameContextValue {
  save: SaveDataV3;
  todayStr: string;
  timeSnapshot: TrustedTimeSnapshot;
  timeIntegrity: TimeIntegrityReport;
  resyncTime: () => Promise<void>;
  theme: ThemeMode;
  toggleTheme: () => void;
  activeTab: NavTabKey;
  setActiveTab: (tab: NavTabKey) => void;
  archiveSubTab: ArchiveSubTab;
  setArchiveSubTab: (sub: ArchiveSubTab) => void;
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
  claimIdleGold: () => void;
  upgradeFacility: (facilityId: FacilityId) => boolean;
  upgradeMainClinicHall: () => boolean;
  commitAuditSettlement: (
    records: { ticket: AuditTicketDef; isCorrect: boolean }[],
    maxCombo: number,
    options?: AuditRunOptions
  ) => AuditSettlementResult;
  commitRogueSettlement: (expedition: RogueExpeditionState) => RewardSummary;
  submitConsultation: (session: ConsultationSessionState) => ConsultationEvaluation;
  importSaveText: (rawText: string) => void;
  resetAllProgress: () => void;
  toast: string | null;
  notify: (msg: string) => void;
  shareModalOpen: boolean;
  openShareModal: () => void;
  closeShareModal: () => void;
  performCharity: (tier: 'standard' | 'grand') => boolean;
  purchaseConsumable: (itemKey: keyof ConsumablesState) => boolean;
  payDeposit: (costGold: number, label: string) => boolean;
  submitRevivalExam: (correctCount: number, totalCount: number) => boolean;
  unlockCaseViaExam: (caseId: string) => void;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const ctx = useContext(GameContext);
  if (!ctx) {
    throw new Error('useGame 必须在 GameProvider 内调用');
  }
  return ctx;
}
