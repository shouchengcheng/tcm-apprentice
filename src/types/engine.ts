import type {
  AcuPrescriptionItem,
  FormulaItem,
  FourExamKey,
  MiniGameMode,
  NeedlingTechnique,
} from './knowledge';
import type { TrackId } from './save';

export interface QuizQuestionChallenge {
  kind: 'quiz';
  knowledgeId: string;
  track: TrackId;
  badge: string;
  title: string;
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  meridianHint?: string;
  mnemonic?: string;
}

export interface MatchingPairEntry {
  knowledgeId: string;
  left: string;
  right: string;
}

export interface MatchingChallenge {
  kind: 'matching';
  knowledgeIds: string[];
  track: TrackId;
  badge: string;
  title: string;
  prompt: string;
  pairs: MatchingPairEntry[];
  explanation: string;
}

export interface HerbPrescriptionChallenge {
  kind: 'prescription_herb';
  knowledgeId: string;
  track: 'herbal';
  badge: string;
  formula: FormulaItem;
  candidateHerbIds: string[];
}

export interface AcuPrescriptionChallenge {
  kind: 'prescription_acu';
  knowledgeId: string;
  track: 'acupuncture';
  badge: string;
  prescription: AcuPrescriptionItem;
  candidatePointIds: string[];
  techniqueOptions: NeedlingTechnique[];
}

export interface SequenceChallenge {
  kind: 'sequence';
  knowledgeId: string;
  track: TrackId;
  badge: string;
  title: string;
  prompt: string;
  correctSteps: string[];
  shuffledSteps: string[];
  explanation: string;
}

export type SandboxChallenge =
  | QuizQuestionChallenge
  | MatchingChallenge
  | HerbPrescriptionChallenge
  | AcuPrescriptionChallenge
  | SequenceChallenge;

export interface PracticeSessionConfig {
  sessionType: 'morning_checkin' | 'srs_review' | 'chapter_practice';
  title: string;
  track: TrackId;
  chapterId?: string;
  preferredMode?: MiniGameMode;
  challenges: SandboxChallenge[];
}

export interface ChallengeAttemptResult {
  knowledgeIds: string[];
  track: TrackId;
  isCorrect: boolean;
  shieldUsed?: boolean;
  feedbackTitle: string;
  feedbackDetail: string;
  warnings?: string[];
}

export interface RewardSummary {
  globalExpGained: number;
  trackExpGained: Partial<Record<TrackId, number>>;
  goldGained: number;
  accuracy: number;
  maxCombo: number;
  classicsBonusApplied: number;
  rankUpTo?: number;
  trackLevelUps: { track: TrackId; newLevel: number }[];
  newlyUnlockedChapters: string[];
}

export type ConsultationGrade = 'S' | 'A' | 'B' | 'C';

export interface ConsultationSessionState {
  caseId: string;
  apRemaining: number;
  apMax: number;
  revealedExams: FourExamKey[];
  contradictionChoiceId: string | null;
  contradictionResolved: boolean;
  selectedSyndromeId: string | null;
  syndromeConfirmed: boolean;
  selectedTreatments: Partial<Record<'herbal' | 'acupuncture' | 'tuina' | 'yangsheng', string>>;
  submitted: boolean;
}

export interface ConsultationEvaluation {
  grade: ConsultationGrade;
  gradeTitle: string;
  passed: boolean;
  totalScore: number;
  syndromeCorrect: boolean;
  syndromeFeedback: string;
  contradictionResult?: {
    hit: boolean;
    bonusScore: number;
    bonusGold: number;
    feedback: string;
    ahaReveal?: string;
  };
  apSavedBonusScore: number;
  apSavedBonusGold: number;
  rushedWrongPenalty: boolean;
  modalityFeedbacks: {
    track: TrackId;
    optionLabel: string;
    score: number;
    isContraindicated?: boolean;
    feedback: string;
  }[];
  triggeredSynergies: {
    name: string;
    bonusScore: number;
    bonusGold: number;
    rationale: string;
  }[];
  rewards: RewardSummary;
}
