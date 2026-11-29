import acuPrescriptionsJson from './acu_prescriptions.json';
import acupointsJson from './acupoints.json';
import casesJson from './cases.json';
import classicsJson from './classics.json';
import curriculumJson from './curriculum.json';
import formulasJson from './formulas.json';
import foundationJson from './foundation.json';
import herbsJson from './herbs.json';
import synergiesJson from './synergies.json';
import tuinaJson from './tuina.json';
import yangshengJson from './yangsheng.json';

import type {
  AcuPrescriptionItem,
  AcuPrescriptionsData,
  AcupointItem,
  AcupointsData,
  AuditTicketDef,
  CasesData,
  ChapterMeta,
  ClassicsData,
  ClassicsPassageItem,
  ClinicalCaseItem,
  CurriculumData,
  FormulaItem,
  FormulasData,
  FoundationData,
  FoundationItem,
  HerbItem,
  HerbsData,
  RogueCardDef,
  RogueEnemyDef,
  SkillShopItem,
  SynergiesData,
  TrackMeta,
  TuinaData,
  TuinaManipulationItem,
  TuinaSequenceItem,
  YangshengData,
  YangshengItem,
} from '../types/knowledge';
import type { TrackId } from '../types/save';

export const curriculumData = curriculumJson as CurriculumData;
export const foundationData = foundationJson as FoundationData;
export const herbsData = herbsJson as HerbsData;
export const formulasData = formulasJson as FormulasData;
export const acupointsData = acupointsJson as AcupointsData;
export const acuPrescriptionsData = acuPrescriptionsJson as AcuPrescriptionsData;
export const tuinaData = tuinaJson as TuinaData;
export const yangshengData = yangshengJson as YangshengData;
export const classicsData = classicsJson as ClassicsData;
export const casesData = casesJson as CasesData;
export const synergiesData = synergiesJson as SynergiesData;

export const rogueCardsById: Record<string, RogueCardDef> = Object.fromEntries(
  synergiesData.cards.map((c) => [c.id, c])
);

export const rogueEnemiesById: Record<string, RogueEnemyDef> = Object.fromEntries(
  synergiesData.enemies.map((e) => [e.id, e])
);

export const auditTicketsById: Record<string, AuditTicketDef> = Object.fromEntries(
  synergiesData.auditTickets.map((t) => [t.id, t])
);

export const tracksById: Record<TrackId, TrackMeta> = Object.fromEntries(
  curriculumData.tracksMeta.map((t) => [t.id, t])
) as Record<TrackId, TrackMeta>;

export const chaptersById: Record<string, ChapterMeta> = Object.fromEntries(
  curriculumData.chapters.map((c) => [c.id, c])
);

export const skillsById: Record<string, SkillShopItem> = Object.fromEntries(
  curriculumData.skills.map((s) => [s.id, s])
);

export const foundationById: Record<string, FoundationItem> = Object.fromEntries(
  foundationData.items.map((item) => [item.id, item])
);

export const herbsById: Record<string, HerbItem> = Object.fromEntries(
  herbsData.herbs.map((h) => [h.id, h])
);

export const formulasById: Record<string, FormulaItem> = Object.fromEntries(
  formulasData.formulas.map((f) => [f.id, f])
);

export const acupointsById: Record<string, AcupointItem> = Object.fromEntries(
  acupointsData.acupoints.map((a) => [a.id, a])
);

export const acuPrescriptionsById: Record<string, AcuPrescriptionItem> = Object.fromEntries(
  acuPrescriptionsData.prescriptions.map((p) => [p.id, p])
);

export const tuinaManipulationsById: Record<string, TuinaManipulationItem> = Object.fromEntries(
  tuinaData.manipulations.map((m) => [m.id, m])
);

export const tuinaSequencesById: Record<string, TuinaSequenceItem> = Object.fromEntries(
  tuinaData.sequences.map((s) => [s.id, s])
);

export const yangshengById: Record<string, YangshengItem> = Object.fromEntries(
  yangshengData.items.map((y) => [y.id, y])
);

export const classicsById: Record<string, ClassicsPassageItem> = Object.fromEntries(
  classicsData.passages.map((p) => [p.id, p])
);

export const casesById: Record<string, ClinicalCaseItem> = Object.fromEntries(
  casesData.cases.map((c) => [c.id, c])
);

export interface UnifiedKnowledgeMeta {
  id: string;
  track: TrackId;
  chapterId: string;
  title: string;
  subtitle: string;
  detail: string;
  mnemonicOrNote?: string;
}

export const allKnowledgeCatalog: UnifiedKnowledgeMeta[] = [
  ...foundationData.items.map((i) => ({
    id: i.id,
    track: 'foundation' as const,
    chapterId: i.chapterId,
    title: i.term,
    subtitle: i.category,
    detail: i.definition,
    mnemonicOrNote: i.clinicalPearl,
  })),
  ...herbsData.herbs.map((h) => ({
    id: h.id,
    track: 'herbal' as const,
    chapterId: h.chapterId,
    title: `${h.name} (${h.pinyin})`,
    subtitle: `${h.category} · ${h.nature} · ${h.flavors.join('/')} · 归${h.meridians.join('、')}经`,
    detail: `功效：${h.efficacy}。主治：${h.indications}。用量：${h.dosage}`,
    mnemonicOrNote:
      h.incompatibilities?.map((inc) => inc.warning).join(' ') ?? h.caution,
  })),
  ...formulasData.formulas.map((f) => ({
    id: f.id,
    track: 'herbal' as const,
    chapterId: f.chapterId,
    title: f.name,
    subtitle: `${f.category} · ${f.source}`,
    detail: `功用：${f.actions}。主治：${f.indications}。组成：${f.composition
      .map((c) => `${c.herbName}(${c.role})`)
      .join('、')}`,
    mnemonicOrNote: `【方歌】${f.songMnemonic}`,
  })),
  ...acupointsData.acupoints.map((a) => ({
    id: a.id,
    track: 'acupuncture' as const,
    chapterId: a.chapterId,
    title: `${a.name} (${a.code})`,
    subtitle: `${a.meridian} · ${a.specialTags.join(' / ')}`,
    detail: `定位：${a.location}。主治：${a.indications}。刺灸：${a.needling}`,
    mnemonicOrNote: a.contraindication
      ? `【禁忌：${a.contraindication.tags.join('、')}】${a.contraindication.reason}`
      : undefined,
  })),
  ...acuPrescriptionsData.prescriptions.map((p) => ({
    id: p.id,
    track: 'acupuncture' as const,
    chapterId: p.chapterId,
    title: p.name,
    subtitle: `${p.syndrome} · ${p.recommendedTechnique}`,
    detail: p.explanation,
    mnemonicOrNote: `【穴歌】${p.songMnemonic}`,
  })),
  ...tuinaData.manipulations.map((m) => ({
    id: m.id,
    track: 'tuina' as const,
    chapterId: m.chapterId,
    title: m.name,
    subtitle: m.category,
    detail: `要领：${m.keyPoints} 适应症：${m.indications}`,
    mnemonicOrNote: `【禁忌】${m.taboo}`,
  })),
  ...tuinaData.sequences.map((s) => ({
    id: s.id,
    track: 'tuina' as const,
    chapterId: s.chapterId,
    title: s.title,
    subtitle: '伤科理筋整复次序',
    detail: s.steps.join(' → '),
    mnemonicOrNote: s.explanation,
  })),
  ...yangshengData.items.map((y) => ({
    id: y.id,
    track: 'yangsheng' as const,
    chapterId: y.chapterId,
    title: y.name,
    subtitle: y.category,
    detail: `${y.traits} 调养：${y.principle}`,
    mnemonicOrNote: `宜食：${y.recommendedFoods.join('、')} ｜ 节气提示：${y.solarTermTip}`,
  })),
  ...classicsData.passages.map((c) => ({
    id: c.id,
    track: 'classics' as const,
    chapterId: c.chapterId,
    title: `${c.book} · ${c.system}`,
    subtitle: c.book,
    detail: `${c.originalText} —— ${c.interpretation}`,
    mnemonicOrNote: c.clinicalApplication,
  })),
];

export const knowledgeCatalogById: Record<string, UnifiedKnowledgeMeta> = Object.fromEntries(
  allKnowledgeCatalog.map((k) => [k.id, k])
);
