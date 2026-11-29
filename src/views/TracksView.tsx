import { useGame } from '../context/useGame';
import { curriculumData, tracksById } from '../data';
import { getTrackNextLevelExp } from '../engine/progression';
import {
  checkChapterUnlockEligibility,
  countUnlockedSpecialties,
  getEffectiveTrackUnlockCost,
  isDivisionGateOpen,
} from '../engine/skills';
import type { MiniGameMode } from '../types/knowledge';
import { ALL_TRACK_IDS } from '../types/save';

const MODE_LABELS: Record<MiniGameMode, string> = {
  quiz: '辨识速断',
  matching: '概念配对',
  prescription_herb: '君臣组方台',
  prescription_acu: '辨证配穴台',
  sequence: '次序推演',
};

export function TracksView() {
  const {
    save,
    selectedTrackTab,
    setSelectedTrackTab,
    unlockTrack,
    unlockChapter,
    startChapterPractice,
  } = useGame();

  const divisionOpen = isDivisionGateOpen(save);
  const unlockedSpecialtyCount = countUnlockedSpecialties(save);
  const currentMeta = tracksById[selectedTrackTab];
  const currentState = save.tracks[selectedTrackTab];
  const currentChapters = curriculumData.chapters
    .filter((c) => c.track === selectedTrackTab)
    .sort((a, b) => a.order - b.order);

  const nextLevelExp = currentState.unlocked ? getTrackNextLevelExp(currentState.level) : null;
  const unlockCost = getEffectiveTrackUnlockCost(save, selectedTrackTab);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {/* Scaffolding Banner */}
      <section className="folio-panel" aria-labelledby="tracks-hall-title">
        <div className="section-header" style={{ marginBottom: '0.75rem' }}>
          <div>
            <h1 id="tracks-hall-title" className="section-title" style={{ fontSize: '1.45rem' }}>
              杏林分科修习馆
            </h1>
            <p className="section-subtitle">
              先固《中基》《中诊》通识根基，再随心兼修本草、针灸、推拿、养生、医经五脉
            </p>
          </div>
          {unlockedSpecialtyCount === 0 && (
            <span className="tag tag-cinnabar">
              首门分科特惠：仅需 {curriculumData.divisionGate.firstTrackDiscountGold} 铜钱
            </span>
          )}
        </div>

        {/* Six Track Selector Strip */}
        <div className="scroll-strip">
          {ALL_TRACK_IDS.map((tid) => {
            const meta = tracksById[tid];
            const st = save.tracks[tid];
            const isSelected = tid === selectedTrackTab;
            return (
              <button
                key={tid}
                id={`track-selector-${tid}`}
                type="button"
                className={`btn btn-sm ${isSelected ? 'btn-primary' : ''}`}
                onClick={() => setSelectedTrackTab(tid)}
              >
                <span>【{meta.sealChar}】{meta.name}</span>
                <span
                  style={{
                    fontSize: '0.75rem',
                    opacity: 0.9,
                  }}
                >
                  {st.unlocked ? `Lv.${st.level}` : '待启'}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Selected Track Detail & Chapters */}
      <section className="folio-panel folio-panel-classic" aria-labelledby="selected-track-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1rem',
            paddingBottom: '1rem',
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', maxWidth: '680px', minWidth: 0 }}>
            <div className="seal-stamp">{currentMeta.sealChar}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                <h2 id="selected-track-heading" style={{ fontSize: '1.22rem' }}>
                  {currentMeta.name}
                </h2>
                <span className="tag tag-indigo">{currentMeta.subtitle}</span>
                {currentState.unlocked ? (
                  <span className="tag tag-sage">
                    专精 Lv.{currentState.level}（{currentState.exp}
                    {nextLevelExp ? ` / ${nextLevelExp}` : ''} EXP）
                  </span>
                ) : (
                  <span className="tag tag-amber">尚未开脉</span>
                )}
              </div>
              <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                {currentMeta.description}
              </p>
              <p style={{ fontSize: '0.84rem', color: 'var(--cinnabar)', fontWeight: 500 }}>
                ★ 脉络特性：{currentMeta.specialtyNote}
              </p>
            </div>
          </div>

          {!currentState.unlocked && (
            <div
              style={{
                flex: '1 1 min(100%, 240px)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                gap: '0.4rem',
              }}
            >
              <button
                id={`btn-unlock-track-${selectedTrackTab}`}
                type="button"
                className="btn btn-primary btn-mobile-full"
                disabled={!divisionOpen || save.player.gold < unlockCost}
                onClick={() => unlockTrack(selectedTrackTab)}
              >
                消耗 {unlockCost} 铜钱拜入此脉
              </button>
              {!divisionOpen && (
                <span style={{ fontSize: '0.78rem', color: 'var(--danger)' }}>
                  需先将《通识底座脉》升至 Lv.2 或开启通识卷二
                </span>
              )}
              {divisionOpen && save.player.gold < unlockCost && (
                <span style={{ fontSize: '0.78rem', color: 'var(--danger)' }}>
                  当前铜钱（{save.player.gold}）不足，可通过晨课或通识修习获取
                </span>
              )}
            </div>
          )}
        </div>

        {/* Chapters List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', marginTop: '1rem' }}>
          {currentChapters.map((ch) => {
            const isUnlocked = save.abilities.unlockedChapters.includes(ch.id);
            const eligibility = checkChapterUnlockEligibility(save, ch.id);

            const masteredInChapter = ch.itemIds.filter(
              (id) => (save.mastery[id]?.correct ?? 0) > 0
            ).length;

            return (
              <div key={ch.id} className="chapter-row">
                <div style={{ flex: '1 1 min(100%, 320px)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <h3 style={{ fontSize: '1.04rem' }}>{ch.title}</h3>
                    <span className="tag">{ch.subtitle}</span>
                    {isUnlocked ? (
                      <span className="tag tag-sage">
                        已点亮 {masteredInChapter} / {ch.itemIds.length} 词条
                      </span>
                    ) : (
                      <span className="tag tag-amber">需专精 Lv.{ch.requiredTrackLevel}</span>
                    )}
                  </div>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                    {ch.summary}
                  </p>
                </div>

                <div className="chapter-actions">
                  {isUnlocked ? (
                    <>
                      <button
                        id={`btn-practice-default-${ch.id}`}
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => startChapterPractice(ch.id)}
                      >
                        综合研习
                      </button>
                      {ch.supportedModes.length > 1 &&
                        ch.supportedModes.map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            className="btn btn-sm"
                            onClick={() => startChapterPractice(ch.id, mode)}
                          >
                            专项：{MODE_LABELS[mode]}
                          </button>
                        ))}
                    </>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.28rem' }}>
                      <button
                        id={`btn-unlock-chapter-${ch.id}`}
                        type="button"
                        className="btn btn-sm"
                        disabled={!eligibility.canUnlock}
                        onClick={() => unlockChapter(ch.id)}
                      >
                        {ch.unlockCostGold > 0
                          ? `解锁书卷 (${ch.unlockCostGold} 铜钱)`
                          : '满足前置自动解锁'}
                      </button>
                      {eligibility.reason && (
                        <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                          {eligibility.reason}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
