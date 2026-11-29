import type { TimeSyncStatus, TrustedTimeSnapshot } from '../engine/timeGuard';
import { getTodayDateStr } from './dateUtils';

const MIN_VALID_EPOCH_MS = 1_700_000_000_000; // 2023-11-14T22:13:20Z sanity floor
const FETCH_TIMEOUT_MS = 4000;

interface AnchorState {
  status: TimeSyncStatus;
  anchorServerMs: number;
  anchorPerfNow: number;
  source: string;
  syncedAtMs: number;
}

const state: AnchorState = {
  status: 'syncing',
  anchorServerMs: 0,
  anchorPerfNow: 0,
  source: 'local-unverified',
  syncedAtMs: 0,
};

let inflightSync: Promise<TrustedTimeSnapshot> | null = null;

function nowPerf(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs: number = FETCH_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

interface NtpSource {
  label: string;
  fetchServerMs: () => Promise<number>;
}

function buildNtpSources(): NtpSource[] {
  const sources: NtpSource[] = [
    {
      label: 'TimeAPI (公共 NTP)',
      fetchServerMs: async () => {
        const res = await fetchWithTimeout(
          'https://timeapi.io/api/time/current/zone?timeZone=UTC'
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { dateTime?: string };
        if (!data.dateTime) throw new Error('missing dateTime');
        const iso = data.dateTime.endsWith('Z') ? data.dateTime : `${data.dateTime}Z`;
        const parsed = Date.parse(iso);
        if (!Number.isFinite(parsed)) throw new Error('invalid dateTime');
        return parsed;
      },
    },
    {
      label: 'WorldTimeAPI (公共 NTP)',
      fetchServerMs: async () => {
        const res = await fetchWithTimeout('https://worldtimeapi.org/api/timezone/Etc/UTC');
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { unixtime?: number; datetime?: string };
        if (typeof data.unixtime === 'number' && Number.isFinite(data.unixtime)) {
          return data.unixtime * 1000;
        }
        if (data.datetime) {
          const parsed = Date.parse(data.datetime);
          if (Number.isFinite(parsed)) return parsed;
        }
        throw new Error('invalid worldtimeapi payload');
      },
    },
    {
      label: 'GitHub Edge (NTP 授时)',
      fetchServerMs: async () => {
        const res = await fetchWithTimeout('https://api.github.com/', { method: 'HEAD' });
        const dateHeader = res.headers.get('date');
        if (!dateHeader) throw new Error('missing Date header');
        const parsed = Date.parse(dateHeader);
        if (!Number.isFinite(parsed)) throw new Error('invalid Date header');
        return parsed;
      },
    },
  ];

  // Fallback to same-origin CDN HTTP Date header (only on real HTTPS hosts, not localhost dev)
  if (
    typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    sources.push({
      label: '站点边缘节点 (NTP 授时)',
      fetchServerMs: async () => {
        const res = await fetchWithTimeout(`./?ntp_t=${Date.now()}`, { method: 'HEAD' });
        const dateHeader = res.headers.get('date');
        if (!dateHeader) throw new Error('missing origin Date header');
        const parsed = Date.parse(dateHeader);
        if (!Number.isFinite(parsed)) throw new Error('invalid origin Date header');
        return parsed;
      },
    });
  }

  return sources;
}

/**
 * Returns the live trusted time snapshot anchored to `performance.now()`.
 * Changing the OS system clock after sync will NOT alter `nowMs` or `todayStr`.
 */
export function getTrustedTimeSnapshot(): TrustedTimeSnapshot {
  const localNowMs = Date.now();
  if (state.status === 'synced' && state.anchorServerMs > MIN_VALID_EPOCH_MS) {
    const elapsed = Math.max(0, Math.floor(nowPerf() - state.anchorPerfNow));
    const nowMs = state.anchorServerMs + elapsed;
    return {
      status: 'synced',
      nowMs,
      todayStr: getTodayDateStr(new Date(nowMs)),
      source: state.source,
      skewMs: nowMs - localNowMs,
      syncedAtMs: state.syncedAtMs,
    };
  }

  return {
    status: state.status,
    nowMs: localNowMs,
    todayStr: getTodayDateStr(new Date(localNowMs)),
    source: state.source,
    skewMs: 0,
    syncedAtMs: state.syncedAtMs,
  };
}

/**
 * Queries public NTP-backed HTTPS endpoints in priority order with RTT/2 compensation.
 * Deduplicates concurrent calls.
 */
export function syncTrustedTime(): Promise<TrustedTimeSnapshot> {
  if (inflightSync) return inflightSync;

  inflightSync = (async () => {
    const sources = buildNtpSources();
    for (const src of sources) {
      try {
        const t0 = nowPerf();
        const serverMs = await src.fetchServerMs();
        const t1 = nowPerf();
        if (!Number.isFinite(serverMs) || serverMs < MIN_VALID_EPOCH_MS) {
          continue;
        }
        const halfRtt = Math.max(0, Math.round((t1 - t0) / 2));
        const adjustedMs = serverMs + halfRtt;

        state.status = 'synced';
        state.anchorServerMs = adjustedMs;
        state.anchorPerfNow = t1;
        state.source = src.label;
        state.syncedAtMs = adjustedMs;
        return getTrustedTimeSnapshot();
      } catch {
        // Try next public NTP source
      }
    }

    // All sources unreachable: keep prior synced anchor if we already synced earlier in this tab,
    // otherwise transition to 'offline' so time-sensitive rewards stay protected.
    if (state.status !== 'synced') {
      state.status = 'offline';
      state.source = 'local-unverified';
    }
    return getTrustedTimeSnapshot();
  })().finally(() => {
    inflightSync = null;
  });

  return inflightSync;
}
