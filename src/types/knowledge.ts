import type { TrackId } from './save';

export type MiniGameMode =
  | 'quiz'
  | 'matching'
  | 'prescription_herb'
  | 'prescription_acu'
  | 'sequence';

export interface GlobalRankMeta {
  rank: number;
  title: string;
  sealText: string;
  minExp: number;
  maxAp: number;
  maxCaseDifficulty: number;
  perkDesc: string;
}

export interface TrackMeta {
  id: TrackId;
  name: string;
  subtitle: string;
  sealChar: string;
  unlockCostGold: number;
  description: string;
  specialtyNote: string;
  passiveBonusDesc: string;
}

export interface ChapterMeta {
  id: string;
  track: TrackId;
  order: number;
  title: string;
  subtitle: string;
  requiredTrackLevel: number;
  prerequisiteChapterId?: string;
  unlockCostGold: number;
  supportedModes: MiniGameMode[];
  itemIds: string[];
  summary: string;
}

export interface SkillShopItem {
  id: string;
  name: string;
  category: 'general' | 'herbal' | 'acupuncture' | 'clinic';
  costGold: number;
  requiredRank: number;
  requiredTrack?: TrackId;
  consumable?: boolean;
  description: string;
  usageHint: string;
}

export interface CurriculumData {
  globalRanks: GlobalRankMeta[];
  trackLevelExpThresholds: number[];
  divisionGate: {
    requiredFoundationLevel: number;
    requiredChapterId: string;
    firstTrackDiscountGold: number;
  };
  tracksMeta: TrackMeta[];
  chapters: ChapterMeta[];
  skills: SkillShopItem[];
}

export interface QuizBlock {
  stem: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  hint?: string;
}

export interface FoundationItem {
  id: string;
  chapterId: string;
  category: '阴阳五行' | '藏象气血' | '八纲辨证' | '四诊舌脉';
  term: string;
  definition: string;
  clinicalPearl: string;
  pairLeft: string;
  pairRight: string;
  quiz: QuizBlock;
}

export interface FoundationData {
  items: FoundationItem[];
}

export interface HerbIncompatibility {
  type: '十八反' | '十九畏';
  targetHerbIds: string[];
  targetNames: string[];
  warning: string;
}

export interface HerbItem {
  id: string;
  chapterId: string;
  name: string;
  pinyin: string;
  category: string;
  nature: string;
  flavors: string[];
  meridians: string[];
  efficacy: string;
  indications: string;
  dosage: string;
  caution?: string;
  incompatibilities?: HerbIncompatibility[];
  quiz: QuizBlock;
}

export interface HerbsData {
  herbs: HerbItem[];
}

export type FormulaRole = '君' | '臣' | '佐' | '使';

export interface FormulaIngredient {
  herbId: string;
  herbName: string;
  role: FormulaRole;
  note: string;
}

export interface FormulaItem {
  id: string;
  chapterId: string;
  name: string;
  category: string;
  source: string;
  songMnemonic: string;
  actions: string;
  indications: string;
  syndromePrompt: string;
  composition: FormulaIngredient[];
  distractorHerbIds: string[];
  analysis: string;
}

export interface FormulasData {
  formulas: FormulaItem[];
}

export type AcuContraindicationTag =
  | '禁针'
  | '禁深刺'
  | '禁灸'
  | '孕妇禁刺';

export interface AcupointItem {
  id: string;
  chapterId: string;
  code: string;
  name: string;
  meridian: string;
  location: string;
  specialTags: string[];
  indications: string;
  needling: string;
  contraindication?: {
    tags: AcuContraindicationTag[];
    reason: string;
  };
  quiz: QuizBlock;
}

export interface AcupointsData {
  acupoints: AcupointItem[];
}

export type NeedlingTechnique =
  | '毫针泻法'
  | '毫针补法'
  | '平补平泻'
  | '温灸/艾灸法';

export interface AcuPrescriptionItem {
  id: string;
  chapterId: string;
  name: string;
  syndrome: string;
  patientCasePrompt: string;
  isPregnantCase?: boolean;
  mainPointIds: string[];
  auxPointIds: string[];
  distractorPointIds: string[];
  recommendedTechnique: NeedlingTechnique;
  songMnemonic: string;
  explanation: string;
}

export interface AcuPrescriptionsData {
  prescriptions: AcuPrescriptionItem[];
}

export interface TuinaManipulationItem {
  id: string;
  chapterId: string;
  name: string;
  category: string;
  keyPoints: string;
  indications: string;
  taboo: string;
  pairLeft: string;
  pairRight: string;
  quiz: QuizBlock;
}

export interface TuinaSequenceItem {
  id: string;
  chapterId: string;
  title: string;
  conditionPrompt: string;
  steps: string[];
  explanation: string;
}

export interface TuinaData {
  manipulations: TuinaManipulationItem[];
  sequences: TuinaSequenceItem[];
}

export interface YangshengItem {
  id: string;
  chapterId: string;
  category: '九种体质' | '药食同源' | '节气调摄';
  name: string;
  traits: string;
  principle: string;
  recommendedFoods: string[];
  avoidFoods: string[];
  solarTermTip: string;
  pairLeft: string;
  pairRight: string;
  quiz: QuizBlock;
}

export interface YangshengData {
  items: YangshengItem[];
}

export interface ClassicsPassageItem {
  id: string;
  chapterId: string;
  book: '《黄帝内经》' | '《伤寒论》' | '《金匮要略》' | '《温热论》' | '《温病条辨》';
  system: string;
  originalText: string;
  interpretation: string;
  clinicalApplication: string;
  quiz: QuizBlock;
  sequenceChallenge?: {
    prompt: string;
    steps: string[];
    explanation: string;
  };
}

export interface ShanghanQuoteItem {
  id: string;
  clauseLabel: string;
  category: string;
  quote: string;
  commentary: string;
}

export interface ClassicsData {
  passages: ClassicsPassageItem[];
  shanghanQuotes: ShanghanQuoteItem[];
}

export type FourExamKey = 'inspection' | 'auscultation' | 'inquiry' | 'palpation';

export interface ExamDetail {
  cost: number;
  label: string;
  summary: string;
  keyClues: string[];
}

export interface CaseSyndromeOption {
  id: string;
  name: string;
  isCorrect: boolean;
  analysis: string;
}

export interface CaseTreatmentOption {
  id: string;
  label: string;
  sublabel: string;
  score: number;
  isContraindicated?: boolean;
  feedback: string;
}

export interface CaseSynergyRule {
  id: string;
  name: string;
  requiredTracks: TrackId[];
  requiredOptionIds: string[];
  bonusScore: number;
  bonusGold: number;
  rationale: string;
}

export interface ContradictionEvidenceOption {
  id: string;
  label: string;
  isCorrect: boolean;
  feedback: string;
}

export interface ContradictionChallenge {
  surfaceClaim: string;
  prompt: string;
  requiredExam: FourExamKey;
  evidenceOptions: ContradictionEvidenceOption[];
  bonusScore: number;
  bonusGold: number;
  ahaReveal: string;
}

export interface ClinicalCaseItem {
  id: string;
  title: string;
  difficulty: 1 | 2 | 3 | 4;
  requiredRank: number;
  patientProfile: {
    name: string;
    gender: '男' | '女';
    age: number;
    occupation: string;
    solarTerm: string;
    note?: string;
  };
  chiefComplaint: string;
  fourExams: Record<FourExamKey, ExamDetail>;
  contradictionChallenge?: ContradictionChallenge;
  syndromeOptions: CaseSyndromeOption[];
  modalities: Partial<Record<'herbal' | 'acupuncture' | 'tuina' | 'yangsheng', CaseTreatmentOption[]>>;
  synergyRules: CaseSynergyRule[];
  masterComment: string;
  relatedKnowledgeIds: string[];
}

export interface CasesData {
  cases: ClinicalCaseItem[];
}

export type ThermalNature = 'warm' | 'cold' | 'neutral';

export interface RogueCardDef {
  id: string;
  knowledgeId: string;
  track: TrackId;
  name: string;
  categoryLabel: string;
  thermalNature: ThermalNature;
  apCost: 1 | 2;
  quxie: number;
  fuzheng: number;
  cleanse: boolean;
  starter: boolean;
  desc: string;
}

export interface RogueSynergyRule {
  id: string;
  name: string;
  cardIds: string[];
  bonusQuxie: number;
  bonusFuzheng: number;
  healPlayerHp?: number;
  cleanseDebuff: boolean;
  tag: string;
  description: string;
}

export interface RogueTabooCombo {
  id: string;
  name: string;
  cardIds: string[];
  selfDamage: number;
  warning: string;
}

export interface RogueEnemyDef {
  id: string;
  tier: 1 | 2 | 3;
  name: string;
  syndromeType: 'cold' | 'hot' | 'stagnation' | 'mixed';
  maxHp: number;
  attack: number;
  debuffName: string;
  traitDesc: string;
  mistreatNature?: 'warm' | 'cold';
  mistreatHeal?: number;
  apDrainEvery?: number;
}

export interface AuditTicketDef {
  id: string;
  patient: string;
  diagnosis: string;
  rxType: string;
  itemsText: string;
  shouldApprove: boolean;
  violationCategory?: string;
  explanation: string;
  relatedKnowledgeIds: string[];
}

export interface SynergiesData {
  _license?: string;
  cards: RogueCardDef[];
  synergies: RogueSynergyRule[];
  tabooCombos: RogueTabooCombo[];
  enemies: RogueEnemyDef[];
  auditTickets: AuditTicketDef[];
}
