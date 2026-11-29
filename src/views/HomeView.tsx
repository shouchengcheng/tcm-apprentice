import { useGame } from '../context/useGame';
import { allKnowledgeCatalog, casesData, curriculumData, knowledgeCatalogById } from '../data';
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
    setSelectedTrackTab,
  } = useGame();

  const rankMeta = getGlobalRankMeta(save.player.globalRank);
  const nextRank = getNextGlobalRankMeta(save.player.globalRank);
  const classicsBonus = getClassicsBonusRate(save);
  const divisionOpen = isDivisionGateOpen(save);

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
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Hero Courtyard Banner */}
      <section className="folio-panel folio-panel-classic" aria-labelledby="home-hero-heading">
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: '1.25rem',
          }}
        >
          <div style={{ flex: '1 1 min(100%, 340px)', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
              <span className="tag tag-cinnabar">医阶 Lv.{rankMeta.rank} · {rankMeta.title}</span>
              <span className="tag tag-amber">连续晨课 {save.player.streakDays} 日</span>
              {classicsBonus > 0 && (
                <span className="tag tag-indigo">
                  医经涵泳增益 +{Math.round(classicsBonus * 100)}%
                </span>
              )}
            </div>
            <h1 id="home-hero-heading" style={{ fontSize: 'clamp(1.3rem, 4.5vw, 1.6rem)' }}>
              勤求古训，博采众方
            </h1>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>
              {rankMeta.perkDesc}
            </p>

            <div style={{ marginTop: '0.35rem', maxWidth: '480px' }}>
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
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.02rem' }}>
                今日晨课木牌
              </strong>
              <span className={checkedInToday ? 'tag tag-sage' : 'tag tag-cinnabar'}>
                {checkedInToday ? '今日已点卯' : '今日待打卡'}
              </span>
            </div>
            <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              {checkedInToday
                ? '今日晨课已完成，仍可随时加练巩固记忆或清扫到期错题。'
                : '每日抽取 5 道错题与已学新知主动回忆，完成即获晨课铜钱与连签奖励！'}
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

      {/* Two-Column Action Overview: SRS Queue + Quick Milestones */}
      <div className="grid-2">
        <section className="folio-panel" aria-labelledby="srs-panel-title">
          <div className="section-header">
            <div>
              <h2 id="srs-panel-title" className="section-title">
                艾宾浩斯待温习药签
              </h2>
              <p className="section-subtitle">
                答错词条将立刻重置复习窗口，连续答对则按 1→2→4→7→15→30 日推远间隔
              </p>
            </div>
            <span className="tag tag-amber">待温习 {dueReviewCount} 项</span>
          </div>

          {duePreview.length === 0 ? (
            <div className="callout-box callout-success">
              当前暂无逾期或错题积压！建议前往「杏林分科馆」修习新卷，或赴「坐堂问诊」临证检验。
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
                      <div style={{ fontWeight: 600, fontSize: '0.92rem' }}>
                        {meta?.title ?? entry.id}
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                        {meta?.subtitle ?? entry.record.track}
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '0.4rem', flexShrink: 0 }}>
                      <span className="tag tag-sage">对 {entry.record.correct}</span>
                      {entry.record.wrong > 0 && (
                        <span className="tag tag-danger">错 {entry.record.wrong}</span>
                      )}
                    </div>
                  </div>
                );
              })}
              <div style={{ marginTop: '0.35rem' }}>
                <button type="button" className="btn btn-sm btn-indigo" onClick={startSrsReview}>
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
                医馆修习脉络总览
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
                  <strong>分科兼修指引：</strong>
                  你已完成通识筑基，可随时在「杏林分科馆」用铜钱并行开启本草、针灸、推拿、养生、医经诸脉，并在「坐堂问诊」触发<strong>针药并用、内外合治</strong>高额赏金！
                </>
              ) : (
                <>
                  <strong>新人脚手架指引：</strong>
                  请先修习「通识底座脉 · 卷一」并将通识等级提升至 <strong>Lv.2</strong>（或习得 3 条以上中基词条解锁卷二），即可开启自由分科权限（首门选修专科仅需{' '}
                  {curriculumData.divisionGate.firstTrackDiscountGold} 铜钱）！
                </>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.6rem', marginTop: '0.2rem' }}>
              <button
                id="btn-go-tracks"
                type="button"
                className="btn btn-primary"
                onClick={() => setActiveTab('tracks')}
              >
                前往杏林分科馆修习
              </button>
              <button
                id="btn-go-clinic"
                type="button"
                className="btn btn-indigo"
                onClick={() => setActiveTab('clinic')}
              >
                升堂坐诊接患
              </button>
              <button
                id="btn-go-shop"
                type="button"
                className="btn"
                onClick={() => setActiveTab('shop')}
              >
                百宝阁购置秘技
              </button>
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
              不设排他职业锁死，通识筑基后诸脉皆可兼修，临床互参圆融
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
              <div
                key={trackId}
                className={`track-card ${state.unlocked ? '' : 'locked'}`}
              >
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
