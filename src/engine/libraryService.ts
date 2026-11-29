import type {
  BencaoIndexItem,
  JingfangEntry,
  ShanghanClause,
} from '../types/library';
import { hashDailySeed } from './dailyShare';

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  totalPages: number;
}

export function paginateList<T>(list: T[], page: number, pageSize: number): PaginatedResult<T> {
  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(totalPages, Math.max(1, page));
  const start = (safePage - 1) * pageSize;
  return {
    items: list.slice(start, start + pageSize),
    total,
    page: safePage,
    totalPages,
  };
}

export function filterShanghanClauses(
  clauses: ShanghanClause[],
  section: string,
  query: string
): ShanghanClause[] {
  const q = query.trim().toLowerCase();
  return clauses.filter((c) => {
    if (section !== 'all' && c.section !== section) return false;
    if (!q) return true;
    const hay = `第${c.clauseNumber}条 ${c.clauseNumber} ${c.chapter} ${c.text} ${c.category ?? ''} ${c.commentary ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function filterJingfangEntries(
  formulas: JingfangEntry[],
  group: string,
  category: string,
  query: string
): JingfangEntry[] {
  const q = query.trim().toLowerCase();
  return formulas.filter((f) => {
    if (group !== 'all' && f.group !== group) return false;
    if (category !== 'all' && f.category !== category) return false;
    if (!q) return true;
    const herbText = f.herbs.map((h) => h.name).join(' ');
    const hay = `${f.name} ${f.category} ${f.source} ${herbText} ${f.originalComposition} ${f.indications} ${f.songMnemonic ?? ''}`.toLowerCase();
    return hay.includes(q);
  });
}

export function filterBencaoItems(
  items: BencaoIndexItem[],
  deptKey: string,
  hideHistoricalOnly: boolean,
  query: string
): BencaoIndexItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (deptKey !== 'all' && item.deptKey !== deptKey) return false;
    if (hideHistoricalOnly && item.isHistoricalOnly) return false;
    if (!q) return true;
    const hay = `${item.name} ${item.deptLabel} ${item.volume} ${item.tasteNature}`.toLowerCase();
    return hay.includes(q);
  });
}

export function pickDailyShanghan398Clause(
  clauses: ShanghanClause[],
  todayStr: string,
  offset: number = 0
): ShanghanClause | null {
  if (clauses.length === 0) return null;
  const baseIdx = hashDailySeed(`shanghan398-daily-${todayStr}`) % clauses.length;
  const normOffset = ((offset % clauses.length) + clauses.length) % clauses.length;
  return clauses[(baseIdx + normOffset) % clauses.length];
}

export function pickRandomIndexOffset(
  poolSize: number,
  currentOffset: number,
  rand: number = Math.random()
): number {
  if (poolSize <= 1) return 0;
  const step = 1 + Math.floor(rand * (poolSize - 1));
  return (currentOffset + step) % poolSize;
}
