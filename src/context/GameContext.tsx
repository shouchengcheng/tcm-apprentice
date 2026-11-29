import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { evaluateConsultationSession } from '../engine/consultation';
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
import { parseImportedSave } from '../storage/archiveCodec';
import { getTodayDateStr } from '../storage/dateUtils';
import {
  loadSaveFromStorage,
  loadThemeFromStorage,
  persistSaveToStorage,
  persistThemeToStorage,
  resetSaveInStorage,
  type ThemeMode,
} from '../storage/saveManager';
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
  const [save, setSave] = useState<SaveDataV3>(() => {
    const loaded = loadSaveFromStorage();
    const today = getTodayDateStr();
    const { nextSave: accrued } = accrueIdleClinicGold(loaded, Date.now(), today);
    const { nextSave: evaluated } = evaluateAcademicNeglectDemotion(accrued, today);
    return evaluated;
  });
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemeFromStorage());
  const [activeTab, setActiveTab] = useState<NavTabKey>('home');
  const [archiveSubTab, setArchiveSubTab] = useState<ArchiveSubTab>('compendium');
  const [selectedTrackTab, setSelectedTrackTab] = useState<TrackId>('foundation');
  const [activePractice, setActivePractice] = useState<PracticeSessionConfig | null>(null);
  const [practiceSessionNonce, setPracticeSessionNonce] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [shareModalOpen, setShareModalOpen] = useState(false);

  const todayStr = getTodayDateStr();

  useEffect(() => {
    persistThemeToStorage(theme);
  }, [theme]);

  useEffect(() => {
    persistSaveToStorage(save);
  }, [save]);

  // Periodic 60s check for idle clinic gold accrual while page stays open
  useEffect(() => {
    const timer = window.setInterval(() => {
      setSave((prev) => {
        const { nextSave, newlyAccrued } = accrueIdleClinicGold(
          prev,
          Date.now(),
          getTodayDateStr()
        );
        return newlyAccrued > 0 ? nextSave : prev;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const notify = useCallback((msg: string) => {
    setToast(msg);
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

  const recordSingleAttempt = useCallback(
    (knowledgeIds: string[], track: TrackId, isCorrect: boolean) => {
      setSave((prev) => ({
        ...recordMasteryAttempt(prev, knowledgeIds, track, isCorrect, todayStr),
        meta: { ...prev.meta, lastActiveTimestamp: Date.now() },
      }));
    },
    [todayStr]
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

      let workingSave: SaveDataV3 = {
        ...save,
        meta: { ...save.meta, lastActiveTimestamp: Date.now() },
      };
      let checkInBonusGold = 0;
      let checkInBonusExp = 0;

      if (session.sessionType === 'morning_checkin') {
        const stamped = applyCheckInStamp(workingSave, todayStr);
        workingSave = stamped.nextSave;
        if (stamped.isNewToday) {
          checkInBonusGold = 25 + Math.min(35, workingSave.player.streakDays * 5);
          checkInBonusExp = 25;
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
    [save, todayStr]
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
    const synced = accrueIdleClinicGold(save, Date.now(), todayStr).nextSave;
    const res = claimClinicPendingGold(synced, Date.now());
    notify(res.message);
    if (res.ok) {
      setSave(res.nextSave);
    }
  }, [save, todayStr, notify]);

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
      maxCombo: number
    ): AuditSettlementResult => {
      const { nextSave, result } = settlePrescriptionAuditRun(save, records, maxCombo, todayStr);
      setSave({
        ...nextSave,
        meta: { ...nextSave.meta, lastActiveTimestamp: Date.now() },
      });
      return result;
    },
    [save, todayStr]
  );

  const commitRogueSettlement = useCallback(
    (expedition: RogueExpeditionState): RewardSummary => {
      const { nextSave, summary } = settleRoguelikeExpedition(save, expedition, todayStr);
      setSave({
        ...nextSave,
        meta: { ...nextSave.meta, lastActiveTimestamp: Date.now() },
      });
      return summary;
    },
    [save, todayStr]
  );

  const submitConsultation = useCallback(
    (session: ConsultationSessionState): ConsultationEvaluation => {
      const { nextSave, evaluation } = evaluateConsultationSession(save, session, todayStr);
      setSave({
        ...nextSave,
        meta: { ...nextSave.meta, lastActiveTimestamp: Date.now() },
      });
      return evaluation;
    },
    [save, todayStr]
  );

  const importSaveText = useCallback(
    (rawText: string) => {
      const validated = parseImportedSave(rawText, Date.now());
      const { nextSave } = accrueIdleClinicGold(validated, Date.now(), todayStr);
      setSave(nextSave);
      notify('度牒存档核验与版本迁移完成，已成功恢复修习与医馆进度！');
    },
    [notify, todayStr]
  );

  const resetAllProgress = useCallback(() => {
    const fresh = resetSaveInStorage(Date.now());
    setSave(fresh);
    setSelectedTrackTab('foundation');
    setActiveTab('home');
    notify('已重置本地度牒，回归初入杏林药童之身。');
  }, [notify]);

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

  const value = useMemo<GameContextValue>(
    () => ({
      save,
      todayStr,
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
    }),
    [
      save,
      todayStr,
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
    ]
  );

  return <GameContext.Provider value={value}>{children}</GameContext.Provider>;
}
