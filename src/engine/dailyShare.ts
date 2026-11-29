import { classicsData } from '../data';
import type { ShanghanQuoteItem } from '../types/knowledge';

export const OFFICIAL_GAME_URL = 'https://shouchengcheng.github.io/tcm-apprentice/';

/**
 * Deterministic 32-bit FNV-1a hash from date string (e.g. "2026-11-29")
 * so each calendar day picks a distinct random clause from《伤寒论》,
 * while offset allows randomly cycling through additional《伤寒论》sentences.
 */
export function hashDailySeed(seedText: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

export function getShanghanQuotePoolSize(): number {
  return classicsData.shanghanQuotes.length;
}

export function pickDailyShanghanQuote(
  todayStr: string,
  offset: number = 0
): ShanghanQuoteItem {
  const pool = classicsData.shanghanQuotes;
  const poolLen = pool.length;
  const baseIdx = hashDailySeed(`shanghan-daily-${todayStr}`) % poolLen;
  const normalizedOffset = ((offset % poolLen) + poolLen) % poolLen;
  return pool[(baseIdx + normalizedOffset) % poolLen];
}

/**
 * Picks a random different index offset in the《伤寒论》pool so clicking
 * "随机换一句" jumps unpredictably to another authentic《伤寒论》clause.
 */
export function pickNextRandomOffset(currentOffset: number, rand: number = Math.random()): number {
  const poolLen = classicsData.shanghanQuotes.length;
  if (poolLen <= 1) return 0;
  const step = 1 + Math.floor(rand * (poolLen - 1));
  return (currentOffset + step) % poolLen;
}

/**
 * Resolves a publicly reachable URL for sharing with friends.
 * Falls back to OFFICIAL_GAME_URL when running on localhost / private dev addresses.
 */
export function resolveShareableGameUrl(currentHref?: string): string {
  if (!currentHref) return OFFICIAL_GAME_URL;
  try {
    const parsed = new URL(currentHref);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return OFFICIAL_GAME_URL;
    }
    const host = parsed.hostname.toLowerCase();
    const isLocalOrPrivate =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '[::1]' ||
      host.endsWith('.local') ||
      /^192\.168\.\d+\.\d+$/.test(host) ||
      /^10\.\d+\.\d+\.\d+$/.test(host);

    if (isLocalOrPrivate) {
      return OFFICIAL_GAME_URL;
    }
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return OFFICIAL_GAME_URL;
  }
}

export function buildShareCopyText(
  item: ShanghanQuoteItem,
  shareUrl: string,
  mode: 'full' | 'minimal' = 'full'
): string {
  if (mode === 'minimal') {
    return `推荐一款纯正教材风中医学习文字小游戏《杏林学徒》（辨药·配伍·寻穴·审方·卡牌·问诊），点开即玩：${shareUrl}`;
  }

  return [
    `【杏林学徒 · 每日《伤寒论》一签】`,
    `▸ ${item.clauseLabel}（${item.category}）`,
    `${item.quote}`,
    `按语：${item.commentary}`,
    `——`,
    `邀你同修《杏林学徒》中医文字教学小游戏（网页直玩）：`,
    shareUrl,
  ].join('\n');
}
