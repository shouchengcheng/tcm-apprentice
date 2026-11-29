import { useGame } from '../context/useGame';
import { curriculumData, tracksById } from '../data';
import { CONSUMABLE_CATALOG } from '../engine/governance';
import {
  checkSkillPurchaseEligibility,
  getEffectiveTrackUnlockCost,
  getGlobalRankMeta,
  hasSkill,
  isDivisionGateOpen,
} from '../engine/skills';
import { ALL_TRACK_IDS, type ConsumablesState } from '../types/save';

export function ShopSkillsView() {
  const { save, purchaseSkill, purchaseConsumable, unlockTrack } = useGame();
  const divisionOpen = isDivisionGateOpen(save);

  const lockedTracks = ALL_TRACK_IDS.filter((id) => !save.tracks[id].unlocked);
  const consumableKeys: (keyof ConsumablesState)[] = ['hintScroll', 'demotionShield'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Passive Skills & Charms */}
      <section className="folio-panel" aria-labelledby="shop-skills-heading">
        <div className="section-header">
          <div>
            <h1 id="shop-skills-heading" className="section-title" style={{ fontSize: '1.45rem' }}>
              杏林百宝阁 · 秘技与法器
            </h1>
            <p className="section-subtitle">
              以行医与晨课所积铜钱换取辨草排错、循经提示、免费切脉、守神护盾及歌诀集注
            </p>
          </div>
          <span className="stat-chip stat-chip-gold">
            囊中铜钱：<strong>{save.player.gold}</strong>
          </span>
        </div>

        <div className="grid-3">
          {curriculumData.skills.map((skill) => {
            const owned = !skill.consumable && hasSkill(save, skill.id);
            const eligibility = checkSkillPurchaseEligibility(save, skill.id);
            const reqRankMeta = getGlobalRankMeta(skill.requiredRank);

            return (
              <div key={skill.id} className="track-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span className={skill.consumable ? 'tag tag-amber' : 'tag tag-indigo'}>
                      {skill.consumable ? '消耗符箓' : '永久被动秘技'}
                    </span>
                    {owned ? (
                      <span className="tag tag-sage">已佩带生效</span>
                    ) : (
                      <span className="tag tag-cinnabar">{skill.costGold} 铜钱</span>
                    )}
                  </div>

                  <h2 style={{ fontSize: '1.1rem' }}>{skill.name}</h2>
                  <p style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                    {skill.description}
                  </p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    生效场景：{skill.usageHint}（需医阶：{reqRankMeta.title}）
                  </p>
                </div>

                <div>
                  <button
                    id={`btn-buy-skill-${skill.id}`}
                    type="button"
                    className={`btn btn-sm ${owned ? '' : 'btn-primary'}`}
                    style={{ width: '100%' }}
                    disabled={owned || !eligibility.canBuy}
                    onClick={() => purchaseSkill(skill.id)}
                  >
                    {owned
                      ? '已习得此能力'
                      : eligibility.canBuy
                        ? `购置 (${skill.costGold} 铜钱)`
                        : eligibility.reason}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Repeatable Consumable Pouches (Gold Sink · Info Hint & Demotion Buffer) */}
      <section className="folio-panel" aria-labelledby="shop-consumables-heading">
        <div className="section-header">
          <div>
            <h2 id="shop-consumables-heading" className="section-title">
              行医锦囊 · 单次消耗补给（防通胀日常耗材）
            </h2>
            <p className="section-subtitle">
              仅提供提示或考绩降级缓冲，绝不代判对错；可随时消耗铜钱补购
            </p>
          </div>
        </div>

        <div className="grid-2">
          {consumableKeys.map((ckey) => {
            const meta = CONSUMABLE_CATALOG[ckey];
            const held = save.governance.consumables[ckey];
            const isFull = held >= meta.maxStack;
            const canBuy = !isFull && save.player.gold >= meta.costGold;

            return (
              <div key={ckey} className="track-card">
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem' }}>
                    <span className="tag tag-amber">
                      现持 {held} / {meta.maxStack} 枚
                    </span>
                    <span className="tag tag-cinnabar">{meta.costGold} 铜钱</span>
                  </div>
                  <h3 style={{ fontSize: '1.08rem' }}>{meta.name}</h3>
                  <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary)' }}>
                    {meta.description}
                  </p>
                  <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {meta.usageHint}
                  </p>
                </div>
                <button
                  id={`btn-buy-consumable-${ckey}`}
                  type="button"
                  className={`btn btn-sm ${canBuy ? 'btn-primary' : ''}`}
                  disabled={!canBuy}
                  onClick={() => purchaseConsumable(ckey)}
                >
                  {isFull
                    ? '已达携带上限'
                    : save.player.gold < meta.costGold
                      ? `铜钱不足 (${meta.costGold})`
                      : `补购 1 枚 (${meta.costGold} 铜钱)`}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Parallel Track Unlock Counter */}
      <section className="folio-panel" aria-labelledby="shop-tracks-heading">
        <div className="section-header">
          <div>
            <h2 id="shop-tracks-heading" className="section-title">
              医馆分科拜师帖（并行兼修无排他限制）
            </h2>
            <p className="section-subtitle">
              每多修一门专科，坐堂问诊即多开一页施治手段，其中「医经经典脉」每级永久提供 +8% 全局经验与铜钱增益
            </p>
          </div>
        </div>

        {lockedTracks.length === 0 ? (
          <div className="callout-box callout-success">
            全科六脉皆已尽数拜入！请赴「杏林分科馆」精研各脉书卷。
          </div>
        ) : (
          <div className="grid-3">
            {lockedTracks.map((tid) => {
              const meta = tracksById[tid];
              const cost = getEffectiveTrackUnlockCost(save, tid);
              const canUnlock = divisionOpen && save.player.gold >= cost;

              return (
                <div key={tid} className="track-card">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span className="seal-stamp seal-stamp-sm">{meta.sealChar}</span>
                      <span className="tag tag-amber">{cost} 铜钱</span>
                    </div>
                    <h3 style={{ fontSize: '1.08rem' }}>{meta.name}</h3>
                    <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                      {meta.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-sm btn-indigo"
                    disabled={!canUnlock}
                    onClick={() => unlockTrack(tid)}
                  >
                    {!divisionOpen
                      ? '需通识脉 Lv.2 开启分科'
                      : save.player.gold < cost
                        ? `铜钱不足 (${cost})`
                        : `拜入${meta.name} (${cost} 铜钱)`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
