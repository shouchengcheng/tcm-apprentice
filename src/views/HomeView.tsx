import { useGame } from '../context/useGame';
import {
  allKnowledgeCatalog,
  casesData,
  curriculumData,
  knowledgeCatalogById,
  tracksById,
} from '../data';
import {
  getCharityCost,
  getClinicUpkeepRate,
  getMeritPlaque,
} from '../engine/governance';
import { computeClinicYieldReport } from '../engine/idleClinic';
import { getTrackNextLevelExp } from '../engine/progression';
import {
  getClassicsBonusRate,
  getGlobalRankMeta,
  getNextGlobalRankMeta,
  isDivisionGateOpen,
} from '../engine/skills';
import { getDueReviewEntries } from '../engine/srs';
import { ALL_TRACK_IDS } from '../types/save';

export function HomeView() {
  const {
    save,
    todayStr,
    checkedInToday,
    dueReviewCount,
    startMorningCheckIn,
    startSrsReview,
    setActiveTab,
    setArchiveSubTab,
    setSelectedTrackTab,
    claimIdleGold,
    upgradeFacility,
    upgradeMainClinicHall,
    openShareModal,
    performCharity,
    timeSnapshot,
    timeIntegrity,
    resyncTime,
  } = useGame();

  const rankMeta = getGlobalRankMeta(save.player.globalRank);
  const nextRank = getNextGlobalRankMeta(save.player.globalRank);
  const classicsBonus = getClassicsBonusRate(save);
  const divisionOpen = isDivisionGateOpen(save);
  const clinicReport = computeClinicYieldReport(save, todayStr);
  const upkeepPct = Math.round(getClinicUpkeepRate(save.clinic.level) * 100);
  const meritPlaque = getMeritPlaque(save.governance.meritPoints);
  const standardCharityCost = getCharityCost(save.player.globalRank, 'standard');
  const grandCharityCost = getCharityCost(save.player.globalRank, 'grand');

  const expProgressPct = nextRank
    ? Math.min(
        100,
        Math.round(
          ((save.player.globalExp - rankMeta.minExp) /
            Math.max(1, nextRank.minExp - rankMeta.minExp)) *
            100
        )
      )
    : 100;

  const masteredCount = Object.entries(save.mastery).filter(
    ([id, m]) => !id.startsWith('case_') && m.correct > 0
  ).length;
  const solvedCasesCount = casesData.cases.filter(
    (c) => (save.mastery[c.id]?.correct ?? 0) > 0
  ).length;

  const duePreview = getDueReviewEntries(save, todayStr).slice(0, 4);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      {(!timeIntegrity.canSettleTimeRewards || timeIntegrity.localClockSkewDetected) &&
        timeSnapshot.status !== 'syncing' && (
          <div
            className="alert-banner"
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.65rem',
            }}
          >
            <span style={{ fontSize: '0.86rem' }}>
              <strong>
                {timeSnapshot.status === 'offline'
                  ? '离线未校时：'
                  : timeIntegrity.rollbackDetected
                    ? '时间防篡改保护：'
                    : '公共授时已自动纠偏：'}
              </strong>
              {timeIntegrity.reason}
            </span>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => void resyncTime()}
            >
              重新校时
            </button>
          </div>
        )}

      {/* Hero Courtyard Banner */}
      <section className="folio-panel folio-panel-classic" aria-labelledby="home-hero-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1.15rem',
          }}
        >
          <div
            style={{
              flex: '1 1 min(100%, 340px)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.6rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span className="tag tag-cinnabar">
                医阶 Lv.{rankMeta.rank} · {rankMeta.title}
              </span>
              <span className="tag tag-amber">连续晨课 {save.player.streakDays} 日</span>
              {classicsBonus > 0 && (
                <span className="tag tag-indigo">
                  医经增益 +{Math.round(classicsBonus * 100)}%
                </span>
              )}
            </div>
            <h1 id="home-hero-heading" style={{ fontSize: 'clamp(1.3rem, 4.5vw, 1.6rem)' }}>
              勤求古训，博采众方
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {rankMeta.perkDesc}
            </p>

            <div style={{ marginTop: '0.3rem', maxWidth: '480px' }}>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: '0.25rem',
                  fontSize: '0.8rem',
                  color: 'var(--text-secondary)',
                  marginBottom: '0.3rem',
                }}
              >
                <span>总历练：{save.player.globalExp} EXP</span>
                <span>
                  {nextRank
                    ? `距「${nextRank.title}」差 ${nextRank.minExp - save.player.globalExp} EXP`
                    : '已臻最高医阶'}
                </span>
              </div>
              <div className="exp-bar-track" role="progressbar" aria-valuenow={expProgressPct}>
                <div className="exp-bar-fill" style={{ width: `${expProgressPct}%` }} />
              </div>
            </div>

            {/* Quick Mode Entry Strip */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.35rem' }}>
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => setActiveTab('audit')}
              >
                极速审方官 (120s)
              </button>
              <button
                type="button"
                className="btn btn-sm btn-indigo"
                onClick={() => setActiveTab('roguelike')}
              >
                游方卡牌平乱
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setActiveTab('clinic')}
              >
                坐堂多科问诊
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setArchiveSubTab('shop');
                  setActiveTab('archive');
                }}
              >
                百宝阁秘技
              </button>
              <button
                id="btn-home-daily-share"
                type="button"
                className="btn btn-sm"
                onClick={openShareModal}
              >
                每日分享 · 同行交流
              </button>
            </div>
          </div>

          {/* Daily Check-in & SRS Action Box */}
          <div
            style={{
              flex: '1 1 min(100%, 300px)',
              padding: '0.95rem 1rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-canvas-subtle)',
              border: '1px solid var(--border-hairline)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.68rem',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.5rem',
              }}
            >
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.02rem' }}>
                今日晨课木牌
              </strong>
              <span className={checkedInToday ? 'tag tag-sage' : 'tag tag-cinnabar'}>
                {checkedInToday ? '今日已点卯' : '今日待打卡'}
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {checkedInToday
                ? '今日晨课已完成，及时清扫错题可防止医馆各科室挂机熟练度衰减！'
                : '每日抽取 5 道错题与新知主动回忆，完成即获晨课诊金并稳固医馆产出！'}
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
              <button
                id="btn-morning-checkin"
                type="button"
                className="btn btn-primary"
                style={{ flex: '1 1 auto' }}
                onClick={startMorningCheckIn}
              >
                {checkedInToday ? '再习一轮晨课' : '开启今日晨课打卡'}
              </button>
              <button
                id="btn-srs-review"
                type="button"
                className="btn"
                style={{ flex: '1 1 auto' }}
                disabled={dueReviewCount === 0}
                onClick={startSrsReview}
              >
                温习错题 ({dueReviewCount})
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Idle Clinic Management Panel (v3 Meta-Game Bound to Mastery) */}
      <section className="folio-panel" aria-labelledby="idle-clinic-heading">
        <div className="section-header">
          <div>
            <h2 id="idle-clinic-heading" className="section-title">
              杏林医馆经营 · 科室放置账房（Lv.{clinicReport.clinicLevel}）
            </h2>
            <p className="section-subtitle">
              基于本地时间戳累积离线诊金（结算扣除 {upkeepPct}% 饮片工钱折耗；铜钱满 2000 触发济贫义捐防通胀）
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', alignItems: 'center' }}>
            <span className="stat-chip stat-chip-gold">
              总产出：<strong>{clinicReport.totalGoldPerHour} 铜钱/时</strong>
            </span>
            <button
              id="btn-claim-idle-gold"
              type="button"
              className="btn btn-sm btn-primary"
              disabled={clinicReport.pendingGold <= 0}
              onClick={claimIdleGold}
            >
              领取账房诊金 ({clinicReport.pendingGold}/{clinicReport.maxStorageCap})
            </button>
            {clinicReport.clinicLevel < 5 && (
              <button
                type="button"
                className="btn btn-sm"
                disabled={save.player.gold < clinicReport.clinicUpgradeCost}
                onClick={upgradeMainClinicHall}
              >
                扩建正堂 ({clinicReport.clinicUpgradeCost} 铜钱)
              </button>
            )}
          </div>
        </div>

        {/* Reputation, Probation Warning & Charity Clinic Gold Sink */}
        <div
          className={`callout-box ${
            save.governance.probationWarning || save.governance.reputation <= 40
              ? 'callout-danger'
              : 'callout-amber'
          }`}
          style={{
            marginBottom: '0.95rem',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ flex: '1 1 280px' }}>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <strong>悬壶声誉：{save.governance.reputation} / 100</strong>
              <span className="tag tag-sage">济世匾额：{meritPlaque.title}（功德 {save.governance.meritPoints}）</span>
              {save.governance.probationWarning && (
                <span className="tag tag-danger">考绩留察警告：再犯误治或荒疏将降级</span>
              )}
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', marginTop: '0.3rem', marginBottom: 0 }}>
              临床重大误治（妊娠禁刺/十八反/审方漏毒）将扣声誉与历练，声誉归零触发「太医署封馆整顿（Game Over）」。日常施药义诊可修补声誉并累积济世功德（纯荣誉匾额，绝不替代辨证）。
            </p>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem' }}>
            <button
              id="btn-charity-standard"
              type="button"
              className="btn btn-sm"
              disabled={save.player.gold < standardCharityCost}
              onClick={() => performCharity('standard')}
            >
              日常义诊 +15声誉 ({standardCharityCost}铜钱)
            </button>
            <button
              id="btn-charity-grand"
              type="button"
              className="btn btn-sm btn-indigo"
              disabled={save.player.gold < grandCharityCost}
              onClick={() => performCharity('grand')}
            >
              大医施粥 +40声誉/功德 ({grandCharityCost}铜钱)
            </button>
          </div>
        </div>

        {/* Mastery Decay Incident Alerts */}
        {clinicReport.activeIncidents.length > 0 && (
          <div
            className="callout-box callout-danger"
            style={{
              marginBottom: '0.95rem',
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.65rem',
            }}
          >
            <div style={{ flex: '1 1 280px' }}>
              <strong>医馆经营折损警报（学业荒疏预警）：</strong>
              <ul style={{ margin: '0.3rem 0 0', paddingLeft: '1.15rem', fontSize: '0.85rem' }}>
                {clinicReport.activeIncidents.map((inc) => (
                  <li key={inc}>{inc}</li>
                ))}
              </ul>
            </div>
            {dueReviewCount > 0 ? (
              <button type="button" className="btn btn-sm btn-primary" onClick={startSrsReview}>
                立即回炉温习恢复产出
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-indigo"
                onClick={() => setActiveTab('tracks')}
              >
                前往分科馆精进熟练度
              </button>
            )}
          </div>
        )}

        <div className="grid-2">
          {clinicReport.facilityDetails.map((f) => {
            const trackName = tracksById[f.meta.linkedTrack].name;
            const efficiencyPct = Math.round(f.efficiencyMultiplier * 100);
            return (
              <div
                key={f.id}
                className={`track-card ${f.level === 0 ? 'locked' : ''}`}
                style={{ gap: '0.6rem', padding: '0.95rem 1.05rem' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                    <span className="seal-stamp seal-stamp-sm">{f.meta.sealChar}</span>
                    <div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700 }}>
                        {f.meta.name} {f.level > 0 ? `Lv.${f.level}` : '(未营建)'}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        绑定科目：{trackName}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`tag ${
                      f.hasDecayIncident
                        ? 'tag-danger'
                        : f.level > 0
                          ? 'tag-sage'
                          : ''
                    }`}
                  >
                    {f.level > 0 ? `+${f.effectiveGoldPerHour} 铜钱/时` : '待扩建'}
                  </span>
                </div>

                <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
                  {f.meta.description}
                </p>

                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '0.5rem',
                    fontSize: '0.78rem',
                  }}
                >
                  <span style={{ color: f.hasDecayIncident ? 'var(--danger)' : 'var(--text-muted)' }}>
                    熟练度效率：{efficiencyPct}%（均分 {f.averageMasteryScore}
                    {f.overdueCount > 0 ? ` · 待复习 ${f.overdueCount}` : ''}）
                  </span>

                  {f.level < 5 ? (
                    <button
                      id={`btn-upgrade-facility-${f.id}`}
                      type="button"
                      className="btn btn-sm"
                      disabled={!f.trackUnlocked || save.player.gold < f.upgradeCost}
                      onClick={() => upgradeFacility(f.id)}
                    >
                      {!f.trackUnlocked
                        ? `需先拜入${trackName}`
                        : `${f.level === 0 ? '营建科室' : '扩建升级'} (${f.upgradeCost} 铜钱)`}
                    </button>
                  ) : (
                    <span className="tag tag-amber">最高规制</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Two-Column Action Overview: SRS Queue + Quick Milestones */}
      <div className="grid-2">
        <section className="folio-panel" aria-labelledby="srs-panel-title">
          <div className="section-header">
            <div>
              <h2 id="srs-panel-title" className="section-title">
                艾宾浩斯待温习药签
              </h2>
              <p className="section-subtitle">
                逾期不温习将按日扣减熟练度分值，连带拉低医馆对应科室收益
              </p>
            </div>
            <span className="tag tag-amber">待温习 {dueReviewCount} 项</span>
          </div>

          {duePreview.length === 0 ? (
            <div className="callout-box callout-success">
              当前暂无逾期或错题积压，各科室药童运转井然！可挑战「极速审方官」或「游方卡牌」。
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
              {duePreview.map((entry) => {
                const meta = knowledgeCatalogById[entry.id];
                return (
                  <div
                    key={entry.id}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '0.6rem 0.8rem',
                      borderRadius: 'var(--radius-xs)',
                      background: 'var(--bg-surface-muted)',
                      border: '1px solid var(--border-hairline)',
                      gap: '0.5rem',
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                        {meta?.title ?? entry.id}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        熟练分 {entry.record.score} ｜ {meta?.subtitle ?? entry.record.track}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem', flexShrink: 0 }}>
                      <span className="tag tag-sage">对 {entry.record.correct}</span>
                      {entry.record.wrong > 0 && (
                        <span className="tag tag-danger">错 {entry.record.wrong}</span>
                      )}
                    </div>
                  </div>
                );
              })}
              <div style={{ marginTop: '0.3rem' }}>
                <button
                  type="button"
                  className="btn btn-sm btn-indigo btn-mobile-full"
                  onClick={startSrsReview}
                >
                  立即专场清扫待复习词条
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="folio-panel" aria-labelledby="hall-progress-title">
          <div className="section-header">
            <div>
              <h2 id="hall-progress-title" className="section-title">
                修习脉络与教育平衡准则
              </h2>
              <p className="section-subtitle">
                已点亮图鉴 {masteredCount} / {allKnowledgeCatalog.length} 条 ｜ 已勘破医案{' '}
                {solvedCasesCount} / {casesData.cases.length} 宗
              </p>
            </div>
            <span className={divisionOpen ? 'tag tag-sage' : 'tag tag-amber'}>
              {divisionOpen ? '杏林分科已开放' : '通识筑基期'}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
            <div className="callout-box">
              {divisionOpen ? (
                <>
                  <strong>多科兼修指引：</strong>
                  你已完成通识筑基，可并行修习本草、针灸、推拿、养生、医经诸脉。在「游方卡牌」与「坐堂问诊」中触发<strong>针药并用、开四关</strong>等羁绊将获丰厚奖励！
                </>
              ) : (
                <>
                  <strong>新人脚手架指引：</strong>
                  请先修习「通识底座脉 · 卷一」并将通识升至 <strong>Lv.2</strong>（或习得 3 条以上中基词条解锁卷二），即可开启自由分科（首科特惠仅{' '}
                  {curriculumData.divisionGate.firstTrackDiscountGold} 铜钱）！
                </>
              )}
            </div>

            <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              ※ 杏林铁律：铜钱与法器仅提供排错提示、审方延刻或重抽缓冲，绝不可数值碾压替代辨证真知。
            </div>
          </div>
        </section>
      </div>

      {/* Six-Track Parallel Progress Matrix */}
      <section className="folio-panel" aria-labelledby="six-tracks-heading">
        <div className="section-header">
          <div>
            <h2 id="six-tracks-heading" className="section-title">
              六脉并行造诣榜
            </h2>
            <p className="section-subtitle">
              不设排他职业锁死，通识筑基后诸脉皆可兼修
            </p>
          </div>
        </div>

        <div className="grid-3">
          {ALL_TRACK_IDS.map((trackId) => {
            const meta = curriculumData.tracksMeta.find((t) => t.id === trackId)!;
            const state = save.tracks[trackId];
            const nextExp = state.unlocked ? getTrackNextLevelExp(state.level) : null;
            const pct =
              state.unlocked && nextExp
                ? Math.min(100, Math.round((state.exp / nextExp) * 100))
                : state.unlocked
                  ? 100
                  : 0;

            return (
              <div key={trackId} className={`track-card ${state.unlocked ? '' : 'locked'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                    <span className="seal-stamp seal-stamp-sm">{meta.sealChar}</span>
                    <div>
                      <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700 }}>
                        {meta.name}
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {meta.subtitle}
                      </div>
                    </div>
                  </div>
                  <span className={state.unlocked ? 'tag tag-sage' : 'tag'}>
                    {state.unlocked ? `Lv.${state.level}` : '未开启'}
                  </span>
                </div>

                {state.unlocked ? (
                  <div>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: '0.78rem',
                        color: 'var(--text-secondary)',
                        marginBottom: '0.25rem',
                      }}
                    >
                      <span>专精经验：{state.exp} EXP</span>
                      <span>{nextExp ? `下级 ${nextExp} EXP` : '已满级'}</span>
                    </div>
                    <div className="exp-bar-track">
                      <div className="exp-bar-fill exp-bar-fill-sage" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                ) : (
                  <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                    {meta.passiveBonusDesc}
                  </p>
                )}

                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    setSelectedTrackTab(trackId);
                    setActiveTab('tracks');
                  }}
                >
                  {state.unlocked ? '进入本脉书卷' : '查看拜入条件'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
