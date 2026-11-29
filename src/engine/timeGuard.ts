import type { SaveDataV3 } from '../types/save';

export type TimeSyncStatus = 'syncing' | 'synced' | 'offline';

export interface TrustedTimeSnapshot {
  status: TimeSyncStatus;
  nowMs: number;
  todayStr: string;
  source: string;
  /** trustedNowMs - localDateNowMs */
  skewMs: number;
  /** Epoch ms when the last NTP sync succeeded (0 if not yet synced) */
  syncedAtMs: number;
}

export interface TimeIntegrityReport {
  canSettleTimeRewards: boolean;
  rollbackDetected: boolean;
  localClockSkewDetected: boolean;
  skewMinutes: number;
  reason?: string;
}

/** Allow up to 60s tolerance for minor CDN/NTP jitter before flagging clock rollback */
export const CLOCK_ROLLBACK_TOLERANCE_MS = 60_000;

/** Warn player if local OS clock differs from public NTP by more than 5 minutes */
export const LOCAL_SKEW_WARNING_THRESHOLD_MS = 5 * 60_000;

/**
 * Pure deterministic anti-tamper evaluation.
 * - Requires public NTP sync (`status === 'synced'`) before settling offline idle gold,
 *   daily check-in streaks, or neglect demotion.
 * - Detects clock rollback against the save's monotonic high-water timestamp.
 * - Detects significant local OS clock skew (> 5 min) while seamlessly keeping NTP time.
 */
export function evaluateTimeIntegrity(
  save: SaveDataV3,
  snapshot: TrustedTimeSnapshot
): TimeIntegrityReport {
  const absSkewMs = Math.abs(snapshot.skewMs);
  const localClockSkewDetected =
    snapshot.status === 'synced' && absSkewMs > LOCAL_SKEW_WARNING_THRESHOLD_MS;
  const skewMinutes = Math.round(absSkewMs / 60_000);

  const highWaterMs = Math.max(
    save.meta.lastActiveTimestamp || 0,
    save.meta.lastNtpSyncTimestamp || 0
  );
  const rollbackDetected =
    highWaterMs > 0 && snapshot.nowMs < highWaterMs - CLOCK_ROLLBACK_TOLERANCE_MS;

  if (snapshot.status === 'syncing') {
    return {
      canSettleTimeRewards: false,
      rollbackDetected: false,
      localClockSkewDetected: false,
      skewMinutes: 0,
      reason: '正在连接公共 NTP 服务器校时，请稍候…',
    };
  }

  if (snapshot.status === 'offline') {
    return {
      canSettleTimeRewards: false,
      rollbackDetected,
      localClockSkewDetected: false,
      skewMinutes: 0,
      reason: rollbackDetected
        ? '检测到本地时间早于历史存档记录，请联网完成公共 NTP 授时。'
        : '当前处于离线模式，学习与藏书不受影响；离线诊金结算与晨课打卡需联网完成公共 NTP 校时。',
    };
  }

  if (rollbackDetected) {
    return {
      canSettleTimeRewards: false,
      rollbackDetected: true,
      localClockSkewDetected,
      skewMinutes,
      reason:
        '存档历史时间戳超前于当前公共 NTP 标准时间（可能曾导入未来时间存档），已暂停离线诊金异常结算，待真实时间追平后自动恢复。',
    };
  }

  return {
    canSettleTimeRewards: true,
    rollbackDetected: false,
    localClockSkewDetected,
    skewMinutes,
    reason: localClockSkewDetected
      ? `检测到本地设备时钟与公共 NTP 偏差约 ${skewMinutes} 分钟，已自动采用公共网络授时。`
      : undefined,
  };
}

/**
 * Guarantees `meta.lastActiveTimestamp` never moves backward even on jitter or tamper attempts.
 */
export function advanceMonotonicTimestamp(
  prevTimestamp: number,
  candidateNowMs: number
): number {
  const safePrev = Number.isFinite(prevTimestamp) && prevTimestamp > 0 ? Math.floor(prevTimestamp) : 0;
  const safeCandidate =
    Number.isFinite(candidateNowMs) && candidateNowMs > 0 ? Math.floor(candidateNowMs) : safePrev;
  return Math.max(safePrev, safeCandidate);
}
