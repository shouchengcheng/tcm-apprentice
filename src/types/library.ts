export interface ShanghanClause {
  id: string;
  clauseNumber: number;
  section: string;
  chapter: string;
  text: string;
  category?: string;
  commentary?: string;
}

export interface Shanghan398Data {
  source: string;
  total: number;
  sections: string[];
  clauses: ShanghanClause[];
}

export interface JingfangHerbDose {
  name: string;
  dosage: string;
}

export interface JingfangEntry {
  id: string;
  name: string;
  group: string;
  category: string;
  source: string;
  herbs: JingfangHerbDose[];
  originalComposition: string;
  usage: string;
  indications: string;
  songMnemonic?: string;
  coreFormulaId?: string;
}

export interface JingfangFullData {
  source: string;
  total: number;
  shanghanCount: number;
  tangtouCount: number;
  categories: string[];
  formulas: JingfangEntry[];
}

export interface BencaoDeptMeta {
  key: string;
  label: string;
  count: number;
  historicalOnly: boolean;
  chunkFile: string;
}

export interface BencaoIndexItem {
  id: string;
  name: string;
  deptKey: string;
  deptLabel: string;
  volume: string;
  tasteNature: string;
  isHistoricalOnly: boolean;
  coreHerbId?: string;
}

export interface BencaoIndexData {
  source: string;
  total: number;
  departments: BencaoDeptMeta[];
  items: BencaoIndexItem[];
}

export interface BencaoDetailItem extends BencaoIndexItem {
  originNote: string;
  alias: string;
  indications: string;
  toxicityNote?: string;
}

export interface BencaoDeptChunkData {
  deptKey: string;
  count: number;
  items: BencaoDetailItem[];
}
