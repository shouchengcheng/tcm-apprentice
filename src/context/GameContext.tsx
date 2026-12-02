import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { evaluateConsultationSession, unlockCaseByKnowledge } from '../engine/consultation';
import {
  buyConsumableItem,
  chargeActivityDeposit,
  completeRevivalExam,
  evaluateAcademicNeglectDemotion,
  performCharityClinic,
} from '../engine/governance';
import {
  accrueIdleClinicGold,
  claimClinicPendingGold,
  upgradeClinicHall,
  upgradeFacilityLevel,
} from '../engine/idleClinic';
import {
  buildChapterPracticeSession,
  buildMorningCheckInSession,
  buildSrsReviewSession,
} from '../engine/miniGames';
import {
  settlePrescriptionAuditRun,
  type AuditRunOptions,
  type AuditSettlementResult,
} from '../engine/prescriptionAudit';
import {
  buyShopSkill,
  settleRewards,
  unlockChapterByGold,
  unlockTrackBranch,
} from '../engine/progression';
import {
  settleRoguelikeExpedition,
  type RogueExpeditionState,
} from '../engine/roguelikeDeck';
import {
  applyCheckInStamp,
  getDueReviewEntries,
  hasCheckedInToday,
  recordMasteryAttempt,
} from '../engine/srs';
import {
  advanceMonotonicTimestamp,
  evaluateTimeIntegrity,
  type TrustedTimeSnapshot,
} from '../engine/timeGuard';
import { parseImportedSave } from '../storage/archiveCodec';
import {
  loadSaveFromStorage,
  loadThemeFromStorage,
  persistSaveToStorage,
  persistThemeToStorage,
  resetSaveInStorage,
  type ThemeMode,
} from '../storage/saveManager';
import { getTrustedTimeSnapshot, syncTrustedTime } from '../storage/timeService';
import type {
  ConsultationEvaluation,
  ConsultationSessionState,
  PracticeSessionConfig,
  RewardSummary,
} from '../types/engine';
import type { AuditTicketDef, MiniGameMode } from '../types/knowledge';
import type { ConsumablesState, FacilityId, SaveDataV3, TrackId } from '../types/save';
import {
  GameContext,
  type ArchiveSubTab,
  type GameContextValue,
  type NavTabKey,
} from './useGame';

export function GameProvider({ children }: { children: ReactNode }) {
  const [save, setSave] = useState<SaveDataV3>(() => loadSaveFromStorage());
  const [timeSnapshot, setTimeSnapshot] = useState<TrustedTimeSnapshot>(() =>
    getTrustedTimeSnapshot()
  );
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeFromStorage());
  const [activeTab, setActiveTab] = useState<NavTabKey>('home');
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>('compendium');
  const [selectedTrackTab, setSelectedTrackTab] = useState<TrackId>('foundation');
  const [activePractice, setActivePractice] = useState<PracticeSessionConfig | null>(null);
  const [practiceSessionNonce, setPracticeSessionNonce] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const todayStr = timeSnapshot.todayStr;
  const timeIntegrity = useMemo(
    () => evaluateTimeIntegrity(save, timeSnapshot),
    [save, timeSnapshot]
  );

  const notify = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  const performNtpSync = useCallback(
    async (silent: boolean) => {
      const snap = await syncTrustedTime();
      setTimeSnapshot(snap);

      let neglectNotice: string | undefined;
      setSave((prev) => {
        const integrity = evaluateTimeIntegrity(prev, snap);
        if (!integrity.canSettleTimeRewards) return prev;

        const { nextSave: accrued } = accrueIdleClinicGold(prev, snap.nowMs, snap.todayStr);
        const { nextSave: evaluated, notice } = evaluateAcademicNeglectDemotion(
          accrued,
          snap.todayStr
        );
        neglectNotice = notice;
        return {
          ...evaluated,
          meta: {
            lastActiveTimestamp: advanceMonotonicTimestamp(
              evaluated.meta.lastActiveTimestamp,
              snap.nowMs
            ),
            lastNtpSyncTimestamp: advanceMonotonicTimestamp(
              evaluated.meta.lastNtpSyncTimestamp ?? 0,
              snap.nowMs
            ),
          },
        };
      });

      if (neglectNotice) {
        notify(neglectNotice);
      } else if (!silent) {
        if (snap.status === 'synced') {
          const skewSec = Math.round(Math.abs(snap.skewMs) / 1000);
          notify(
            skewSec >= 60
              ? `公共授时已校准（来源：${snap.source}，本地偏差约 ${Math.round(skewSec / 60)} 分钟，已采用网络时间）`
              : `公共授时已校准（来源：${snap.source}，时间正常）`
          );
        } else {
          notify('暂无法连接公共 NTP 服务器，已保持离线学习模式（联网后自动校时）。');
        }
      }
    },
    [notify]
  );

  const resyncTime = useCallback(async () => {
    await performNtpSync(false);
  }, [performNtpSync]);

  useEffect(() => {
    persistThemeToStorage(theme);
  }, [theme]);

  useEffect(() => {
    persistSaveToStorage(save);
  }, [save]);

  // Initial NTP sync + 10-min periodic re-sync + visibility/online re-sync
  useEffect(() => {
    let cancelled = false;
    const initTimer = window.setTimeout(() => {
      if (!cancelled) {
        void performNtpSync(true);
      }
    }, 0);

    const ntpTimer = window.setInterval(() => {
      void performNtpSync(true);
    }, 10 * 60_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void performNtpSync(true);
      }
    };
    const handleOnline = () => {
      void performNtpSync(true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      cancelled = true;
      window.clearTimeout(initTimer);
      window.clearInterval(ntpTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
    };
  }, [performNtpSync]);

  // Periodic 60s check for idle clinic gold accrual using monotonic NTP-anchored clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      const liveSnap = getTrustedTimeSnapshot();
      setTimeSnapshot(liveSnap);
      setSave((prev) => {
        const integrity = evaluateTimeIntegrity(prev, liveSnap);
        if (!integrity.canSettleTimeRewards) return prev;
        const { nextSave, newlyAccrued } = accrueIdleClinicGold(
          prev,
          liveSnap.nowMs,
          liveSnap.todayStr
        );
        return newlyAccrued > 0 ? nextSave : prev;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const openShareModal = useCallback(() => {
    setShareModalOpen(true);
  }, []);

  const closeShareModal = useCallback(() => {
    setShareModalOpen(false);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'xuan' ? 'night' : 'xuan'));
  }, []);

  const dueReviewCount = useMemo(
    () => getDueReviewEntries(save, todayStr).length,
    [save, todayStr]
  );

  const checkedInToday = useMemo(
    () => hasCheckedInToday(save, todayStr),
    [save, todayStr]
  );

  const startMorningCheckIn = useCallback(() => {
    const session = buildMorningCheckInSession(save, todayStr);
    setPracticeSessionNonce((n) => n + 1);
    setActivePractice(session);
  }, [save, todayStr]);

  const startSrsReview = useCallback(() => {
    const session = buildSrsReviewSession(save, todayStr);
    if (!session) {
      notify('今日错题与待复习队列已全部肃清！');
      return;
    }
    setPracticeSessionNonce((n) => n + 1);
    setActivePractice(session);
  }, [save, todayStr, notify]);

  const startChapterPractice = useCallback(
    (chapterId: string, mode?: MiniGameMode) => {
      const session = buildChapterPracticeSession(chapterId, mode);
      if (!session || session.challenges.length === 0) {
        notify('该篇章暂未配置对应题型。');
        return;
      }
      setPracticeSessionNonce((n) => n + 1);
      setActivePractice(session);
    },
    [notify]
  );

  const closePractice = useCallback(() => {
    setActivePractice(null);
  }, []);

  const stampTrustedMeta = useCallback(
    (target: SaveDataV3, snap: TrustedTimeSnapshot): SaveDataV3 => {
      if (snap.status !== 'synced') return target;
      return {
        ...target,
        meta: {
          lastActiveTimestamp: advanceMonotonicTimestamp(
            target.meta.lastActiveTimestamp,
            snap.nowMs
          ),
          lastNtpSyncTimestamp: advanceMonotonicTimestamp(
            target.meta.lastNtpSyncTimestamp ?? 0,
            snap.nowMs
          ),
        },
      };
    },
    []
  );

  const recordSingleAttempt = useCallback(
    (knowledgeIds: string[], track: TrackId, isCorrect: boolean) => {
      const liveSnap = getTrustedTimeSnapshot();
      setSave((prev) =>
        stampTrustedMeta(
          recordMasteryAttempt(prev, knowledgeIds, track, isCorrect, liveSnap.todayStr),
          liveSnap
        )
      );
    },
    [stampTrustedMeta]
  );

  const completePracticeSession = useCallback(
    (params: {
      session: PracticeSessionConfig;
      correctCount: number;
      totalCount: number;
      maxCombo: number;
      tracksTouched: TrackId[];
    }): RewardSummary => {
      const { session, correctCount, totalCount, maxCombo, tracksTouched } = params;
      const accuracy = totalCount > 0 ? correctCount / totalCount : 0;
      const liveSnap = getTrustedTimeSnapshot();
      const integrity = evaluateTimeIntegrity(save, liveSnap);

      let workingSave: SaveDataV3 = stampTrustedMeta(save, liveSnap);
      let checkInBonusGold = 0;
      let checkInBonusExp = 0;

      if (session.sessionType === 'morning_checkin') {
        if (integrity.canSettleTimeRewards) {
          const stamped = applyCheckInStamp(workingSave, liveSnap.todayStr);
          workingSave = stamped.nextSave;
          if (stamped.isNewToday) {
            checkInBonusGold = 25 + Math.min(35, workingSave.player.streakDays * 5);
            checkInBonusExp = 25;
          }
        } else {
          notify('离线/未校时状态已记录练习收益；联网完成公共 NTP 校时后可正式计入晨课打卡。');
        }
      }

      const baseGlobalExp =
        Math.max(10, correctCount * 14 + (totalCount - correctCount) * 4) + checkInBonusExp;
      const baseGold =
        Math.max(6, correctCount * 9 + (accuracy >= 0.8 ? 12 : 0)) + checkInBonusGold;

      const baseTrackExp: Partial<Record<TrackId, number>> = {};
      const uniqueTracks = Array.from(new Set([session.track, ...tracksTouched]));
      for (const t of uniqueTracks) {
        baseTrackExp[t] = Math.max(12, correctCount * 16 + 6);
      }

      const settled = settleRewards(workingSave, {
        baseGlobalExp,
        baseTrackExp,
        baseGold,
        accuracy,
        maxCombo,
      });

      setSave(settled.nextSave);
      return settled.summary;
    },
    [save, stampTrustedMeta, notify]
  );

  const unlockTrack = useCallback(
    (trackId: TrackId): boolean => {
      const res = unlockTrackBranch(save, trackId);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
        setSelectedTrackTab(trackId);
      }
      return res.ok;
    },
    [save, notify]
  );

  const unlockChapter = useCallback(
    (chapterId: string): boolean => {
      const res = unlockChapterByGold(save, chapterId);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const purchaseSkill = useCallback(
    (skillId: string): boolean => {
      const res = buyShopSkill(save, skillId);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const claimIdleGold = useCallback(() => {
    const liveSnap = getTrustedTimeSnapshot();
    const integrity = evaluateTimeIntegrity(save, liveSnap);
    if (!integrity.canSettleTimeRewards) {
      notify(integrity.reason ?? '请先完成公共 NTP 网络授时再领取离线诊金。');
      return;
    }
    const synced = accrueIdleClinicGold(save, liveSnap.nowMs, liveSnap.todayStr).nextSave;
    const res = claimClinicPendingGold(synced, liveSnap.nowMs);
    notify(res.message);
    if (res.ok) {
      setSave(stampTrustedMeta(res.nextSave, liveSnap));
    }
  }, [save, notify, stampTrustedMeta]);

  const upgradeFacility = useCallback(
    (facilityId: FacilityId): boolean => {
      const res = upgradeFacilityLevel(save, facilityId);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const upgradeMainClinicHall = useCallback((): boolean => {
    const res = upgradeClinicHall(save);
    notify(res.message);
    if (res.ok) {
      setSave(res.nextSave);
    }
    return res.ok;
  }, [save, notify]);

  const commitAuditSettlement = useCallback(
    (
      records: { ticket: AuditTicketDef; isCorrect: boolean }[],
      maxCombo: number,
      options?: AuditRunOptions
    ): AuditSettlementResult => {
      const liveSnap = getTrustedTimeSnapshot();
      const { nextSave, result } = settlePrescriptionAuditRun(
        save,
        records,
        maxCombo,
        liveSnap.todayStr,
        options
      );
      setSave(stampTrustedMeta(nextSave, liveSnap));
      return result;
    },
    [save, stampTrustedMeta]
  );

  const commitRogueSettlement = useCallback(
    (expedition: RogueExpeditionState): RewardSummary => {
      const liveSnap = getTrustedTimeSnapshot();
      const { nextSave, summary } = settleRoguelikeExpedition(
        save,
        expedition,
        liveSnap.todayStr
      );
      setSave(stampTrustedMeta(nextSave, liveSnap));
      return summary;
    },
    [save, stampTrustedMeta]
  );

  const submitConsultation = useCallback(
    (session: ConsultationSessionState): ConsultationEvaluation => {
      const liveSnap = getTrustedTimeSnapshot();
      const { nextSave, evaluation } = evaluateConsultationSession(
        save,
        session,
        liveSnap.todayStr
      );
      setSave(stampTrustedMeta(nextSave, liveSnap));
      return evaluation;
    },
    [save, stampTrustedMeta]
  );

  const importSaveText = useCallback(
    (rawText: string) => {
      const liveSnap = getTrustedTimeSnapshot();
      const validated = parseImportedSave(rawText, liveSnap.nowMs);
      const integrity = evaluateTimeIntegrity(validated, liveSnap);
      const nextSave = integrity.canSettleTimeRewards
        ? accrueIdleClinicGold(validated, liveSnap.nowMs, liveSnap.todayStr).nextSave
        : validated;
      setSave(nextSave);
      notify('度牒存档核验与版本迁移完成，已成功恢复修习与医馆进度！');
    },
    [notify]
  );

  const resetAllProgress = useCallback(() => {
    const liveSnap = getTrustedTimeSnapshot();
    const fresh = resetSaveInStorage(liveSnap.nowMs);
    setSave(stampTrustedMeta(fresh, liveSnap));
    setSelectedTrackTab('foundation');
    setActiveTab('home');
    notify('已重置本地度牒，回归初入杏林药童之身。');
  }, [notify, stampTrustedMeta]);

  const performCharity = useCallback(
    (tier: 'standard' | 'grand'): boolean => {
      const res = performCharityClinic(save, tier);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const purchaseConsumable = useCallback(
    (itemKey: keyof ConsumablesState): boolean => {
      const res = buyConsumableItem(save, itemKey);
      notify(res.message);
      if (res.ok) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const payDeposit = useCallback(
    (costGold: number, label: string): boolean => {
      const res = chargeActivityDeposit(save, costGold, label);
      if (res.message) notify(res.message);
      if (res.ok && costGold > 0) {
        setSave(res.nextSave);
      }
      return res.ok;
    },
    [save, notify]
  );

  const submitRevivalExam = useCallback(
    (correctCount: number, totalCount: number): boolean => {
      const res = completeRevivalExam(save, correctCount, totalCount);
      notify(res.message);
      if (res.passed) {
        setSave(res.nextSave);
      }
      return res.passed;
    },
    [save, notify]
  );

  const unlockCaseViaExam = useCallback(
    (caseId: string) => {
      setSave((prev) => unlockCaseByKnowledge(prev, caseId));
      notify('凭真知揭榜成功！已永久解锁该疑难医案接诊权限！');
    },
    [notify]
  );

  const value = useMemo<GameContextValue>(
    () => ({
      save,
      todayStr,
      timeSnapshot,
      timeIntegrity,
      resyncTime,
      theme,
      toggleTheme,
      activeTab,
      setActiveTab,
      archiveSubTab,
      setArchiveSubTab,
      selectedTrackTab,
      setSelectedTrackTab,
      dueReviewCount,
      checkedInToday,
      activePractice,
      practiceSessionNonce,
      startMorningCheckIn,
      startSrsReview,
      startChapterPractice,
      closePractice,
      recordSingleAttempt,
      completePracticeSession,
      unlockTrack,
      unlockChapter,
      purchaseSkill,
      claimIdleGold,
      upgradeFacility,
      upgradeMainClinicHall,
      commitAuditSettlement,
      commitRogueSettlement,
      submitConsultation,
      importSaveText,
      resetAllProgress,
      toast,
      notify,
      shareModalOpen,
      openShareModal,
      closeShareModal,
      performCharity,
      purchaseConsumable,
      payDeposit,
      submitRevivalExam,
      unlockCaseViaExam,
    }),
    [
      save,
      todayStr,
      timeSnapshot,
      timeIntegrity,
      resyncTime,
      theme,
      toggleTheme,
      activeTab,
      archiveSubTab,
      selectedTrackTab,
      dueReviewCount,
      checkedInToday,
      activePractice,
      practiceSessionNonce,
      startMorningCheckIn,
      startSrsReview,
      startChapterPractice,
      closePractice,
      recordSingleAttempt,
      completePracticeSession,
      unlockTrack,
      unlockChapter,
      purchaseSkill,
      claimIdleGold,
      upgradeFacility,
      upgradeMainClinicHall,
      commitAuditSettlement,
      commitRogueSettlement,
      submitConsultation,
      importSaveText,
      resetAllProgress,
      toast,
      notify,
      shareModalOpen,
      openShareModal,
      closeShareModal,
      performCharity,
      purchaseConsumable,
      payDeposit,
      submitRevivalExam,
      unlockCaseViaExam,
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
