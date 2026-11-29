import { useMemo, useState } from 'react';
import { useGame } from '../context/useGame';
import { allKnowledgeCatalog, tracksById } from '../data';
import { SKILL_IDS, hasSkill } from '../engine/skills';
import { getMasteryStars } from '../engine/srs';
import { ALL_TRACK_IDS, type TrackId } from '../types/save';

export function CompendiumView() {
  const { save } = useGame();
  const [filterTrack, setFilterTrack] = useState<'all' | TrackId>('all');
  const [onlyLit, setOnlyLit] = useState(false);
  const [query, setQuery] = useState('');

  const songSkillOwned = hasSkill(save, SKILL_IDS.SONG_MNEMONIC);

  const filteredItems = useMemo(() => {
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

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.2rem' }}>
      <section className="folio-panel" aria-labelledby="compendium-heading">
        <div className="section-header">
          <div>
            <h1 id="compendium-heading" className="section-title" style={{ fontSize: '1.45rem' }}>
              万卷藏书 · 全科本草经络图鉴
            </h1>
            <p className="section-subtitle">
              在修习沙盒或问诊中答对词条即可点亮图鉴星级，随时检索性味归经、特定穴定位与歌诀禁忌
            </p>
          </div>
          <span className="tag tag-sage">
            已点亮 {totalLit} / {allKnowledgeCatalog.length}
          </span>
        </div>

        {/* Filter Controls */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '0.55rem',
            alignItems: 'center',
            marginBottom: '1rem',
          }}
        >
          <button
            type="button"
            className={`btn btn-sm ${filterTrack === 'all' ? 'btn-primary' : ''}`}
            onClick={() => setFilterTrack('all')}
          >
            全部科目
          </button>
          {ALL_TRACK_IDS.map((tid) => (
            <button
              key={tid}
              type="button"
              className={`btn btn-sm ${filterTrack === tid ? 'btn-primary' : ''}`}
              onClick={() => setFilterTrack(tid)}
            >
              {tracksById[tid].name}
            </button>
          ))}

          <label
            style={{
              marginLeft: 'auto',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              fontSize: '0.85rem',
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
            placeholder="检索中药、方剂、穴位、条文…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{
              padding: '0.36rem 0.7rem',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-strong)',
              background: 'var(--bg-surface-elevated)',
              minWidth: '210px',
              fontSize: '0.86rem',
            }}
          />
        </div>

        {/* Entries Grid */}
        <div className="grid-2">
          {filteredItems.map((item) => {
            const rec = save.mastery[item.id];
            const stars = getMasteryStars(rec);
            const isLit = stars > 0;
            const isSongEntry = item.mnemonicOrNote?.startsWith('【方歌】') || item.mnemonicOrNote?.startsWith('【穴歌】');

            return (
              <article
                key={item.id}
                className={`track-card ${isLit ? '' : 'locked'}`}
                style={{ gap: '0.5rem' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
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
                        累计答对 {rec.correct} 次 / 失误 {rec.wrong} 次 ｜ 下次复习日：{rec.nextReview}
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
      </section>
    </div>
  );
}
