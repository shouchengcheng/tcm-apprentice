import { useEffect, useMemo, useState } from 'react';
import { useGame } from '../context/useGame';
import { allKnowledgeCatalog, tracksById } from '../data';
import {
  filterBencaoItems,
  filterJingfangEntries,
  filterShanghanClauses,
  paginateList,
} from '../engine/libraryService';
import { SKILL_IDS, hasSkill } from '../engine/skills';
import { getMasteryStars } from '../engine/srs';
import {
  loadBencaoDeptChunk,
  loadBencaoIndex,
  loadJingfangFull,
  loadShanghan398,
} from '../storage/libraryLoader';
import type {
  BencaoDetailItem,
  BencaoIndexData,
  JingfangFullData,
  Shanghan398Data,
} from '../types/library';
import { ALL_TRACK_IDS, type TrackId } from '../types/save';

type LibraryTab = 'core' | 'bencao' | 'jingfang' | 'shanghan';

const PAGE_SIZE = 20;

export function CompendiumView() {
  const { save } = useGame();
  const [libraryTab, setLibraryTab] = useState<LibraryTab>('core');

  // Core Curriculum Compendium State
  const [filterTrack, setFilterTrack] = useState<'all' | TrackId>('all');
  const [onlyLit, setOnlyLit] = useState(false);
  const [query, setQuery] = useState('');

  // Lazy-Loaded Classics Library State
  const [bencaoData, setBencaoData] = useState<BencaoIndexData | null>(null);
  const [bencaoDept, setBencaoDept] = useState<string>('all');
  const [hideHistoricalOnly, setHideHistoricalOnly] = useState(false);
  const [bencaoDetailsById, setBencaoDetailsById] = useState<Record<string, BencaoDetailItem>>({});
  const [expandedBencaoId, setExpandedBencaoId] = useState<string | null>(null);
  const [loadingDeptKey, setLoadingDeptKey] = useState<string | null>(null);

  const [jingfangData, setJingfangData] = useState<JingfangFullData | null>(null);
  const [jfGroup, setJfGroup] = useState<string>('all');
  const [jfCategory, setJfCategory] = useState<string>('all');

  const [shanghanData, setShanghanData] = useState<Shanghan398Data | null>(null);
  const [shSection, setShSection] = useState<string>('all');

  const [libQuery, setLibQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loadError, setLoadError] = useState<string | null>(null);

  const songSkillOwned = hasSkill(save, SKILL_IDS.SONG_MNEMONIC);

  useEffect(() => {
    let active = true;
    if (libraryTab === 'bencao' && !bencaoData) {
      loadBencaoIndex()
        .then((d) => {
          if (active) {
            setBencaoData(d);
            setLoadError(null);
          }
        })
        .catch((err) => {
          if (active) setLoadError(err instanceof Error ? err.message : '加载《本草纲目》索引失败');
        });
    } else if (libraryTab === 'jingfang' && !jingfangData) {
      loadJingfangFull()
        .then((d) => {
          if (active) {
            setJingfangData(d);
            setLoadError(null);
          }
        })
        .catch((err) => {
          if (active) setLoadError(err instanceof Error ? err.message : '加载标准经方库失败');
        });
    } else if (libraryTab === 'shanghan' && !shanghanData) {
      loadShanghan398()
        .then((d) => {
          if (active) {
            setShanghanData(d);
            setLoadError(null);
          }
        })
        .catch((err) => {
          if (active) setLoadError(err instanceof Error ? err.message : '加载《伤寒论》全本失败');
        });
    }
    return () => {
      active = false;
    };
  }, [libraryTab, bencaoData, jingfangData, shanghanData]);

  const handleToggleBencaoDetail = async (id: string, deptKey: string) => {
    if (expandedBencaoId === id) {
      setExpandedBencaoId(null);
      return;
    }
    setExpandedBencaoId(id);
    if (bencaoDetailsById[id]) return;

    setLoadingDeptKey(deptKey);
    try {
      const chunk = await loadBencaoDeptChunk(deptKey);
      setBencaoDetailsById((prev) => {
        const next = { ...prev };
        for (const item of chunk.items) {
          next[item.id] = item;
        }
        return next;
      });
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : '加载本草详情分片失败');
    } finally {
      setLoadingDeptKey(null);
    }
  };

  const switchLibraryTab = (next: LibraryTab) => {
    setLibraryTab(next);
    setLibQuery('');
    setPage(1);
    setLoadError(null);
  };

  // Filtered Core Curriculum Catalog
  const filteredCoreItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allKnowledgeCatalog.filter((item) => {
      if (filterTrack !== 'all' && item.track !== filterTrack) return false;
      const record = save.mastery[item.id];
      const lit = (record?.correct ?? 0) > 0;
      if (onlyLit && !lit) return false;
      if (q) {
        const hay = `${item.title} ${item.subtitle} ${item.detail}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filterTrack, onlyLit, query, save.mastery]);

  const totalLit = allKnowledgeCatalog.filter(
    (item) => (save.mastery[item.id]?.correct ?? 0) > 0
  ).length;

  // Paginated Classics Library Views
  const bencaoPage = useMemo(() => {
    if (!bencaoData) return null;
    const filtered = filterBencaoItems(bencaoData.items, bencaoDept, hideHistoricalOnly, libQuery);
    return paginateList(filtered, page, PAGE_SIZE);
  }, [bencaoData, bencaoDept, hideHistoricalOnly, libQuery, page]);

  const jingfangPage = useMemo(() => {
    if (!jingfangData) return null;
    const filtered = filterJingfangEntries(jingfangData.formulas, jfGroup, jfCategory, libQuery);
    return paginateList(filtered, page, PAGE_SIZE);
  }, [jingfangData, jfGroup, jfCategory, libQuery, page]);

  const shanghanPage = useMemo(() => {
    if (!shanghanData) return null;
    const filtered = filterShanghanClauses(shanghanData.clauses, shSection, libQuery);
    return paginateList(filtered, page, PAGE_SIZE);
  }, [shanghanData, shSection, libQuery, page]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <section className="folio-panel" aria-labelledby="compendium-heading">
        <div className="section-header">
          <div>
            <h1 id="compendium-heading" className="section-title" style={{ fontSize: '1.45rem' }}>
              万卷藏书 · 精编图鉴与古籍典藏大库
            </h1>
            <p className="section-subtitle">
              含六脉精编实训图鉴，以及按需加载的《本草纲目》十六部全录、标准经方大全与宋本《伤寒论》398 条全本
            </p>
          </div>
          <span className="tag tag-sage">
            精编已点亮 {totalLit} / {allKnowledgeCatalog.length}
          </span>
        </div>

        {/* Top 4-Tab Library Switcher */}
        <div className="scroll-strip" style={{ marginBottom: '1rem' }}>
          <button
            id="btn-lib-tab-core"
            type="button"
            className={`btn btn-sm ${libraryTab === 'core' ? 'btn-primary' : ''}`}
            onClick={() => switchLibraryTab('core')}
          >
            精编教学图鉴 ({allKnowledgeCatalog.length})
          </button>
          <button
            id="btn-lib-tab-bencao"
            type="button"
            className={`btn btn-sm ${libraryTab === 'bencao' ? 'btn-primary' : ''}`}
            onClick={() => switchLibraryTab('bencao')}
          >
            《本草纲目》全录 ({bencaoData ? bencaoData.total : '1690'})
          </button>
          <button
            id="btn-lib-tab-jingfang"
            type="button"
            className={`btn btn-sm ${libraryTab === 'jingfang' ? 'btn-primary' : ''}`}
            onClick={() => switchLibraryTab('jingfang')}
          >
            标准经方大全 ({jingfangData ? jingfangData.total : '282'})
          </button>
          <button
            id="btn-lib-tab-shanghan"
            type="button"
            className={`btn btn-sm ${libraryTab === 'shanghan' ? 'btn-primary' : ''}`}
            onClick={() => switchLibraryTab('shanghan')}
          >
            《伤寒论》全本 ({shanghanData ? shanghanData.total : '398'}条)
          </button>
        </div>

        {loadError && (
          <div className="callout-box callout-danger" style={{ marginBottom: '1rem' }}>
            {loadError}
          </div>
        )}

        {/* TAB 1: Core Curated Mastery Compendium */}
        {libraryTab === 'core' && (
          <>
            <div className="compendium-toolbar">
              <div className="scroll-strip" style={{ flex: '1 1 auto' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${filterTrack === 'all' ? 'btn-indigo' : ''}`}
                  onClick={() => setFilterTrack('all')}
                >
                  全部科目
                </button>
                {ALL_TRACK_IDS.map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    className={`btn btn-sm ${filterTrack === tid ? 'btn-indigo' : ''}`}
                    onClick={() => setFilterTrack(tid)}
                  >
                    {tracksById[tid].name}
                  </button>
                ))}
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '0.6rem',
                }}
              >
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.86rem',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={onlyLit}
                    onChange={(e) => setOnlyLit(e.target.checked)}
                  />
                  仅看已点亮词条
                </label>

                <input
                  id="compendium-search-input"
                  type="search"
                  placeholder="检索精编中药、方剂、穴位、条文…"
                  className="search-input"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            </div>

            <div className="grid-2">
              {filteredCoreItems.map((item) => {
                const rec = save.mastery[item.id];
                const stars = getMasteryStars(rec);
                const isLit = stars > 0;
                const isSongEntry =
                  item.mnemonicOrNote?.startsWith('【方歌】') ||
                  item.mnemonicOrNote?.startsWith('【穴歌】');

                return (
                  <article
                    key={item.id}
                    className={`track-card ${isLit ? '' : 'locked'}`}
                    style={{ gap: '0.5rem' }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.5rem',
                      }}
                    >
                      <span className="tag tag-indigo">
                        {tracksById[item.track].sealChar} · {item.subtitle}
                      </span>
                      <span className={isLit ? 'tag tag-amber' : 'tag'}>
                        {isLit ? `熟练 ${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '未习得'}
                      </span>
                    </div>

                    <h2 style={{ fontSize: '1.08rem' }}>{item.title}</h2>

                    {isLit ? (
                      <>
                        <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                          {item.detail}
                        </p>
                        {item.mnemonicOrNote && (
                          <div
                            style={{
                              fontSize: '0.82rem',
                              padding: '0.45rem 0.65rem',
                              borderRadius: 'var(--radius-xs)',
                              background: 'var(--bg-surface-muted)',
                              color: 'var(--cinnabar)',
                            }}
                          >
                            {isSongEntry && !songSkillOwned
                              ? '【歌诀待启】前往百宝阁购置《汤头针灸歌诀集》即可随时阅览速记口诀'
                              : item.mnemonicOrNote}
                          </div>
                        )}
                        {rec && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                            累计答对 {rec.correct} 次 / 失误 {rec.wrong} 次 ｜ 下次复习日：
                            {rec.nextReview}
                          </div>
                        )}
                      </>
                    ) : (
                      <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                        尚未在习医沙盒或晨课中勘破此词条，前往对应篇章主动回忆后即可点亮完整释义。
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        )}

        {/* TAB 2: Bencao Gangmu Full 16 Departments (Lazy Loaded) */}
        {libraryTab === 'bencao' && (
          <>
            {!bencaoData || !bencaoPage ? (
              <div className="callout-box">正在按需加载《本草纲目》十六部索引……</div>
            ) : (
              <>
                <div className="callout-box callout-amber" style={{ marginBottom: '0.85rem' }}>
                  <strong>典籍阅读提示：</strong>
                  收录明·李时珍《本草纲目》十六部共 <strong>{bencaoData.total}</strong> 种药材原典词条（按部懒加载详录）。其中水、火、土、服器、人部及古注有毒诸品仅作中医药文献史料学习，<strong>绝非现代临床用药建议</strong>。
                </div>

                <div className="compendium-toolbar">
                  <div className="scroll-strip" style={{ flex: '1 1 auto' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${bencaoDept === 'all' ? 'btn-indigo' : ''}`}
                      onClick={() => {
                        setBencaoDept('all');
                        setPage(1);
                      }}
                    >
                      全部十六部 ({bencaoData.total})
                    </button>
                    {bencaoData.departments.map((d) => (
                      <button
                        key={d.key}
                        type="button"
                        className={`btn btn-sm ${bencaoDept === d.key ? 'btn-indigo' : ''}`}
                        onClick={() => {
                          setBencaoDept(d.key);
                          setPage(1);
                        }}
                      >
                        {d.label} ({d.count})
                      </button>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '0.6rem',
                    }}
                  >
                    <label
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        fontSize: '0.85rem',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={hideHistoricalOnly}
                        onChange={(e) => {
                          setHideHistoricalOnly(e.target.checked);
                          setPage(1);
                        }}
                      />
                      隐藏古籍文献备考/有毒部类
                    </label>

                    <input
                      type="search"
                      placeholder="检索《本草纲目》药名、气味、卷次…"
                      className="search-input"
                      value={libQuery}
                      onChange={(e) => {
                        setLibQuery(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                </div>

                <div className="grid-2">
                  {bencaoPage.items.map((item) => {
                    const isOpen = expandedBencaoId === item.id;
                    const detail = bencaoDetailsById[item.id];
                    return (
                      <article key={item.id} className="track-card" style={{ gap: '0.5rem' }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '0.45rem',
                            flexWrap: 'wrap',
                          }}
                        >
                          <span className="tag tag-indigo">
                            {item.deptLabel} · {item.volume}
                          </span>
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                            {item.coreHerbId && <span className="tag tag-sage">教材精编核心</span>}
                            {item.isHistoricalOnly && (
                              <span className="tag tag-danger">文献备考/慎毒</span>
                            )}
                          </div>
                        </div>

                        <h2 style={{ fontSize: '1.08rem' }}>{item.name}</h2>
                        <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                          气味摘录：{item.tasteNature}
                        </p>

                        {isOpen && (
                          <div
                            style={{
                              marginTop: '0.35rem',
                              padding: '0.65rem 0.75rem',
                              borderRadius: 'var(--radius-xs)',
                              background: 'var(--bg-canvas-subtle)',
                              fontSize: '0.84rem',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '0.4rem',
                            }}
                          >
                            {!detail ? (
                              <span style={{ color: 'var(--text-muted)' }}>
                                {loadingDeptKey === item.deptKey
                                  ? `正在加载${item.deptLabel}原典详录……`
                                  : '加载原典详情中…'}
                              </span>
                            ) : (
                              <>
                                {detail.originNote && (
                                  <div>
                                    <strong>本经品第：</strong>
                                    {detail.originNote}
                                  </div>
                                )}
                                {detail.alias && (
                                  <div>
                                    <strong>【释名】</strong>
                                    {detail.alias}
                                  </div>
                                )}
                                <div>
                                  <strong>【气味】</strong>
                                  {detail.tasteNature}
                                </div>
                                <div>
                                  <strong>【主治】</strong>
                                  {detail.indications}
                                </div>
                                {detail.toxicityNote && (
                                  <div style={{ color: 'var(--danger)', fontWeight: 600 }}>
                                    {detail.toxicityNote}
                                  </div>
                                )}
                              </>
                            )}
                          </div>
                        )}

                        <div style={{ marginTop: '0.2rem' }}>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleToggleBencaoDetail(item.id, item.deptKey)}
                          >
                            {isOpen ? '收起原典详录' : '查阅《本草纲目》原典'}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                <PaginationBar
                  page={bencaoPage.page}
                  totalPages={bencaoPage.totalPages}
                  total={bencaoPage.total}
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        )}

        {/* TAB 3: Full Classic & Standard Formulas (282) */}
        {libraryTab === 'jingfang' && (
          <>
            {!jingfangData || !jingfangPage ? (
              <div className="callout-box">正在按需加载《伤寒论》经方与标准名方全库……</div>
            ) : (
              <>
                <div className="compendium-toolbar">
                  <div className="scroll-strip" style={{ flex: '1 1 auto' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${jfGroup === 'all' ? 'btn-indigo' : ''}`}
                      onClick={() => {
                        setJfGroup('all');
                        setJfCategory('all');
                        setPage(1);
                      }}
                    >
                      全部标准方 ({jingfangData.total})
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${jfGroup === '伤寒论经方' ? 'btn-indigo' : ''}`}
                      onClick={() => {
                        setJfGroup('伤寒论经方');
                        setJfCategory('all');
                        setPage(1);
                      }}
                    >
                      《伤寒论》经方 ({jingfangData.shanghanCount})
                    </button>
                    <button
                      type="button"
                      className={`btn btn-sm ${
                        jfGroup === '教材标准名方（汤头歌诀）' ? 'btn-indigo' : ''
                      }`}
                      onClick={() => {
                        setJfGroup('教材标准名方（汤头歌诀）');
                        setJfCategory('all');
                        setPage(1);
                      }}
                    >
                      《汤头歌诀》正方 ({jingfangData.tangtouCount})
                    </button>
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', width: '100%' }}>
                    <select
                      className="search-input"
                      style={{ flex: '0 1 200px' }}
                      value={jfCategory}
                      aria-label="按治法门类筛选方剂"
                      onChange={(e) => {
                        setJfCategory(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="all">全部治法门类</option>
                      {jingfangData.categories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>

                    <input
                      type="search"
                      placeholder="检索方名、组成药味（如桂枝、柴胡）或主治…"
                      className="search-input"
                      style={{ flex: '1 1 220px' }}
                      value={libQuery}
                      onChange={(e) => {
                        setLibQuery(e.target.value);
                        setPage(1);
                      }}
                    />
                  </div>
                </div>

                <div className="grid-2">
                  {jingfangPage.items.map((f) => (
                    <article key={f.id} className="track-card" style={{ gap: '0.55rem' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.45rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="tag tag-cinnabar">{f.category}</span>
                        <span className="tag tag-indigo">{f.source}</span>
                      </div>

                      <h2 style={{ fontSize: '1.1rem' }}>{f.name}</h2>

                      {f.herbs.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                          {f.herbs.map((h) => (
                            <span key={`${f.id}_${h.name}`} className="tag">
                              {h.name} {h.dosage}
                            </span>
                          ))}
                        </div>
                      )}

                      <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', margin: 0 }}>
                        <strong>原文组成/方解：</strong>
                        {f.originalComposition}
                      </p>

                      {f.herbs.length > 0 && f.indications && (
                        <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', margin: 0 }}>
                          {f.indications}
                        </p>
                      )}

                      {f.songMnemonic && (
                        <div
                          style={{
                            fontSize: '0.82rem',
                            padding: '0.45rem 0.65rem',
                            borderRadius: 'var(--radius-xs)',
                            background: 'var(--bg-surface-muted)',
                            color: 'var(--cinnabar)',
                          }}
                        >
                          【方歌】{f.songMnemonic}
                        </div>
                      )}

                      {f.usage && f.herbs.length > 0 && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          煎服法：{f.usage}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                <PaginationBar
                  page={jingfangPage.page}
                  totalPages={jingfangPage.totalPages}
                  total={jingfangPage.total}
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        )}

        {/* TAB 4: Full Song-Edition Shanghan Lun 398 Clauses */}
        {libraryTab === 'shanghan' && (
          <>
            {!shanghanData || !shanghanPage ? (
              <div className="callout-box">正在按需加载宋本《伤寒论》398 条全本……</div>
            ) : (
              <>
                <div className="compendium-toolbar">
                  <div className="scroll-strip" style={{ flex: '1 1 auto' }}>
                    <button
                      type="button"
                      className={`btn btn-sm ${shSection === 'all' ? 'btn-indigo' : ''}`}
                      onClick={() => {
                        setShSection('all');
                        setPage(1);
                      }}
                    >
                      全本 ({shanghanData.total}条)
                    </button>
                    {shanghanData.sections.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        className={`btn btn-sm ${shSection === sec ? 'btn-indigo' : ''}`}
                        onClick={() => {
                          setShSection(sec);
                          setPage(1);
                        }}
                      >
                        {sec}篇
                      </button>
                    ))}
                  </div>

                  <input
                    type="search"
                    placeholder="检索条号（如 12、96）或经文关键词（如 桂枝汤、往来寒热）…"
                    className="search-input"
                    style={{ width: '100%' }}
                    value={libQuery}
                    onChange={(e) => {
                      setLibQuery(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>

                <div className="grid-2">
                  {shanghanPage.items.map((c) => (
                    <article key={c.id} className="track-card" style={{ gap: '0.5rem' }}>
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '0.45rem',
                          flexWrap: 'wrap',
                        }}
                      >
                        <span className="tag tag-cinnabar">第 {c.clauseNumber} 条</span>
                        <span className="tag tag-indigo">{c.chapter}</span>
                      </div>

                      <p
                        style={{
                          fontFamily: 'var(--font-serif)',
                          fontSize: '0.96rem',
                          lineHeight: 1.68,
                          color: 'var(--text-primary)',
                          margin: 0,
                        }}
                      >
                        「{c.text}」
                      </p>

                      {c.commentary && (
                        <div
                          style={{
                            fontSize: '0.82rem',
                            padding: '0.45rem 0.65rem',
                            borderRadius: 'var(--radius-xs)',
                            background: 'var(--bg-surface-muted)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <strong>精编按语（{c.category}）：</strong>
                          {c.commentary}
                        </div>
                      )}
                    </article>
                  ))}
                </div>

                <PaginationBar
                  page={shanghanPage.page}
                  totalPages={shanghanPage.totalPages}
                  total={shanghanPage.total}
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        )}
      </section>
    </div>
  );
}

function PaginationBar({
  page,
  totalPages,
  total,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  total: number;
  onPageChange: (nextPage: number) => void;
}) {
  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.6rem',
        marginTop: '1rem',
        paddingTop: '0.85rem',
        borderTop: '1px solid var(--border-hairline)',
        fontSize: '0.85rem',
        color: 'var(--text-secondary)',
      }}
    >
      <span>
        共匹配 <strong>{total}</strong> 条 ｜ 第 {page} / {totalPages} 页
      </span>
      <div style={{ display: 'flex', gap: '0.45rem' }}>
        <button
          type="button"
          className="btn btn-sm"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          上一页
        </button>
        <button
          type="button"
          className="btn btn-sm"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          下一页
        </button>
      </div>
    </div>
  );
}
