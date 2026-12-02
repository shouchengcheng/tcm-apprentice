import { useMemo, useState } from 'react';
import { useGame } from '../context/useGame';
import { rogueCardsById, synergiesData } from '../data';
import { ROGUELIKE_DEPOSIT_GOLD } from '../engine/governance';
import {
  createRoguelikeExpedition,
  endPlayerTurnInBattle,
  mulliganBattleHand,
  pickDraftCardAndAdvance,
  playSelectedCardsInBattle,
  previewSelectedCombo,
  purgeDeckCardAndAdvance,
  startNodeEncounter,
  type RogueExpeditionState,
} from '../engine/roguelikeDeck';
import { isDivisionGateOpen } from '../engine/skills';
import type { RewardSummary } from '../types/engine';

export function RoguelikeView() {
  const { save, commitRogueSettlement, setActiveTab, payDeposit } = useGame();

  const rogueUnlocked =
    isDivisionGateOpen(save) &&
    (save.tracks.herbal.unlocked || save.tracks.acupuncture.unlocked);

  const [expedition, setExpedition] = useState<RogueExpeditionState | null>(null);
  const [selectedHandIndices, setSelectedHandIndices] = useState<number[]>([]);
  const [showSynergyCodex, setShowSynergyCodex] = useState(false);
  const [showPurgeMode, setShowPurgeMode] = useState(false);
  const [finalReward, setFinalReward] = useState<RewardSummary | null>(null);

  const startNewExpedition = () => {
    if (!payDeposit(ROGUELIKE_DEPOSIT_GOLD, '游方五驿药囊补给')) {
      return;
    }
    const fresh = createRoguelikeExpedition();
    const entered = startNodeEncounter(fresh, save);
    setExpedition(entered);
    setSelectedHandIndices([]);
    setFinalReward(null);
  };

  const handleEnterCurrentNode = () => {
    if (!expedition) return;
    setSelectedHandIndices([]);
    setExpedition(startNodeEncounter(expedition, save));
  };

  const toggleHandCard = (idx: number) => {
    setSelectedHandIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  const activeBattle = expedition?.activeBattle ?? null;

  const comboPreview = useMemo(() => {
    if (!activeBattle || selectedHandIndices.length === 0) return null;
    const ids = selectedHandIndices
      .map((i) => activeBattle.hand[i])
      .filter((id): id is string => Boolean(id));
    return previewSelectedCombo(ids);
  }, [activeBattle, selectedHandIndices]);

  const finalizeIfEnded = (nextState: RogueExpeditionState) => {
    if (nextState.status === 'victory' || nextState.status === 'defeat') {
      const reward = commitRogueSettlement(nextState);
      setFinalReward(reward);
    }
    setExpedition(nextState);
  };

  const handlePlaySelected = () => {
    if (!expedition || !activeBattle || selectedHandIndices.length === 0) return;
    const nextState = playSelectedCardsInBattle(expedition, selectedHandIndices);
    setSelectedHandIndices([]);
    finalizeIfEnded(nextState);
  };

  const handleEndTurn = () => {
    if (!expedition || !activeBattle) return;
    setSelectedHandIndices([]);
    const nextState = endPlayerTurnInBattle(expedition);
    finalizeIfEnded(nextState);
  };

  const handleMulligan = () => {
    if (!expedition || !activeBattle || !activeBattle.mulliganAvailable) return;
    setSelectedHandIndices([]);
    setExpedition(mulliganBattleHand(expedition));
  };

  const handleDraftPick = (cardId: string | null) => {
    if (!expedition) return;
    const nextState = pickDraftCardAndAdvance(expedition, cardId);
    setExpedition(startNodeEncounter(nextState, save));
  };

  // Intro Screen
  if (!expedition) {
    return (
      <section className="folio-panel folio-panel-classic" aria-labelledby="rogue-intro-title">
        <div className="section-header">
          <div>
            <h1 id="rogue-intro-title" className="section-title" style={{ fontSize: '1.45rem' }}>
              游方平乱 · 中医卡牌配伍构筑
            </h1>
            <p className="section-subtitle">
              背负药囊银针游历五驿，同回合打出药对、配穴或「针药并用」激发强力羁绊，慎防十八反与寒热误治反噬！
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setShowSynergyCodex((v) => !v)}
          >
            {showSynergyCodex ? '收起羁绊谱' : `查阅 ${synergiesData.synergies.length} 种羁绊谱`}
          </button>
        </div>

        {showSynergyCodex && (
          <div className="grid-2" style={{ marginBottom: '1rem' }}>
            {synergiesData.synergies.map((syn) => (
              <div key={syn.id} className="callout-box" style={{ padding: '0.7rem 0.85rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.4rem' }}>
                  <strong>{syn.name}</strong>
                  <span className="tag tag-cinnabar">{syn.tag}</span>
                </div>
                <div style={{ fontSize: '0.82rem', color: 'var(--indigo-ink)', marginTop: '0.2rem' }}>
                  组合：{syn.cardIds.map((id) => rogueCardsById[id]?.name ?? id).join(' + ')} → 额外祛邪 +
                  {syn.bonusQuxie} / 护卫 +{syn.bonusFuzheng}
                </div>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                  {syn.description}
                </p>
              </div>
            ))}
          </div>
        )}

        <div className="grid-2" style={{ marginBottom: '1.1rem' }}>
          <div className="callout-box">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>出牌制胜法则：</strong>
            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
              <li>单打散牌收益有限；<strong>同回合勾选特定药对或配穴一齐打出</strong>即可激发经方/配穴羁绊倍增威力（如<strong>柴胡 + 黄芩</strong>和解少阳）！</li>
              <li><strong>合谷 + 太冲（开四关）</strong>可清空自身气机郁结负面状态；<strong>桂枝 + 风池</strong>、<strong>干姜 + 足三里</strong>可触发跨科「针药并用」！</li>
            </ul>
          </div>
          <div className="callout-box callout-danger">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>配伍与辨证铁律：</strong>
            <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.2rem', fontSize: '0.88rem' }}>
              <li>同回合误出<strong>甘草 + 甘遂</strong>或<strong>附子 + 半夏</strong>将触发十八反剧毒，重创自身正气！</li>
              <li>对纯寒病机误投寒凉中药、或对阳明燥热误投温热中药，将触发<strong>寒热误治</strong>反给病邪回血！</li>
            </ul>
          </div>
        </div>

        {!rogueUnlocked ? (
          <div className="callout-box callout-amber">
            <strong style={{ fontFamily: 'var(--font-serif)' }}>
              脚手架准入提示（先习方穴，再出山游历）：
            </strong>
            <p style={{ marginTop: '0.4rem', fontSize: '0.9rem' }}>
              游方平乱需运用经方药对、十四经特定穴及「针药并用」羁绊对治病机。请先完成《通识底座脉》开启「医馆分科」，并至少拜入<strong>「本草方药脉」</strong>或<strong>「经络针灸脉」</strong>其一后再下山历练！
            </p>
            <div style={{ marginTop: '0.75rem' }}>
              <button
                id="btn-rogue-goto-tracks"
                type="button"
                className="btn btn-primary btn-mobile-full"
                onClick={() => setActiveTab('tracks')}
              >
                前往杏林分科修习馆筑基拜师
              </button>
            </div>
          </div>
        ) : (
          <button
            id="btn-start-roguelike"
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={startNewExpedition}
          >
            背负药囊 · 启程游方五驿（需 {ROGUELIKE_DEPOSIT_GOLD} 铜钱路费）
          </button>
        )}
      </section>
    );
  }

  // Victory / Defeat Settlement Screen
  if (expedition.status === 'victory' || expedition.status === 'defeat') {
    const won = expedition.status === 'victory';
    return (
      <section className="folio-panel folio-panel-classic">
        <div
          className={`callout-box ${won ? 'callout-success' : 'callout-danger'}`}
          style={{ marginBottom: '1rem' }}
        >
          <h1 style={{ fontSize: '1.35rem' }}>
            {won ? '疫疠荡平 · 游方功成归馆！' : '正气不支 · 暂返医馆休整'}
          </h1>
          <p style={{ marginTop: '0.35rem', fontSize: '0.9rem' }}>
            本程共激发配伍/配穴羁绊 <strong>{expedition.synergiesTriggeredCount}</strong> 次 ｜ 十八反失误{' '}
            {expedition.tabooMistakesCount} 次
          </p>
        </div>

        {finalReward && (
          <div className="grid-3" style={{ marginBottom: '1rem' }}>
            <div className="role-slot">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>总医阶历练</span>
              <strong style={{ fontSize: '1.25rem', color: 'var(--cinnabar)' }}>
                +{finalReward.globalExpGained} EXP
              </strong>
            </div>
            <div className="role-slot">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>游方诊金赏赐</span>
              <strong style={{ fontSize: '1.25rem', color: 'var(--amber-gold)' }}>
                +{finalReward.goldGained} 铜钱
              </strong>
            </div>
            <div className="role-slot">
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>本局牌组规模</span>
              <strong style={{ fontSize: '1.1rem' }}>共 {expedition.deck.length} 味药穴牌</strong>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={startNewExpedition}
          >
            再度启程游方
          </button>
          <button
            type="button"
            className="btn btn-mobile-full"
            onClick={() => setExpedition(null)}
          >
            返回游方行医总览
          </button>
        </div>
      </section>
    );
  }

  const currentNode = expedition.nodes[expedition.currentNodeIdx];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Expedition Node Strip */}
      <section className="folio-panel">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '0.5rem',
            marginBottom: '0.65rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <span className="tag tag-sage">
              医者正气：{expedition.playerHp} / {expedition.playerMaxHp}
            </span>
            <span className="tag tag-amber">
              累计羁绊：{expedition.synergiesTriggeredCount} 次
            </span>
            <span className="tag">行医囊：{expedition.deck.length} 张牌</span>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setShowSynergyCodex((v) => !v)}
          >
            {showSynergyCodex ? '收起羁绊速查' : '羁绊速查'}
          </button>
        </div>

        <div className="scroll-strip">
          {expedition.nodes.map((n) => {
            const done = n.index < expedition.currentNodeIdx;
            const current = n.index === expedition.currentNodeIdx;
            return (
              <span
                key={n.index}
                className={`tag ${
                  current ? 'tag-cinnabar' : done ? 'tag-sage' : ''
                }`}
                style={{ padding: '0.3rem 0.65rem' }}
              >
                {done ? '✓ ' : current ? '● ' : ''}
                {n.title}
              </span>
            );
          })}
        </div>

        {showSynergyCodex && (
          <div className="callout-box" style={{ marginTop: '0.75rem', fontSize: '0.82rem' }}>
            <strong>常用羁绊口诀：</strong>
            麻黄+桂枝（麻桂发汗）｜ 桂枝+白芍（调和营卫）｜ 附子+干姜（回阳救逆）｜ 人参+白术（四君培土）｜ 合谷+太冲（开四关清负面）｜ 列缺+合谷（原络宣肺）｜ 内关+足三里（宽胸安胃）｜ 桂枝+风池 / 干姜+足三里 / 柴胡+太冲（针药并用）！
          </div>
        )}
      </section>

      {/* Herb Garden / Camp Rest Draft Node */}
      {expedition.draftOptions.length > 0 && !activeBattle && (
        <section className="folio-panel folio-panel-classic">
          <div className="section-header">
            <div>
              <h2 className="section-title">{currentNode.title}</h2>
              <p className="section-subtitle">
                {currentNode.type === 'camp_rest'
                  ? '医庐小憩已为你调息回复正气！可再择一味良药或要穴纳入行医囊：'
                  : '山涧药圃灵气充沛，请拣选一张新卡牌构筑羁绊（或跳过保持精简牌组）：'}
              </p>
            </div>
          </div>

          <div className="grid-3" style={{ marginBottom: '0.9rem' }}>
            {expedition.draftOptions.map((cid) => {
              const card = rogueCardsById[cid];
              if (!card) return null;
              return (
                <div key={cid} className="track-card">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span className="tag tag-indigo">{card.categoryLabel}</span>
                      <span className="tag tag-amber">精力 {card.apCost} AP</span>
                    </div>
                    <h3 style={{ fontSize: '1.1rem' }}>{card.name}</h3>
                    <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--cinnabar)' }}>
                      祛邪 {card.quxie} ｜ 扶正护卫 {card.fuzheng >= 0 ? `+${card.fuzheng}` : card.fuzheng}
                      {card.cleanse ? ' ｜ 净化郁滞' : ''}
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                      {card.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => handleDraftPick(cid)}
                  >
                    收入行医囊
                  </button>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                setShowPurgeMode(false);
                handleDraftPick(null);
              }}
            >
              不添新牌，直接前行 →
            </button>
            {currentNode.type === 'camp_rest' && expedition.deck.length > 6 && (
              <button
                type="button"
                className="btn btn-sm btn-indigo"
                onClick={() => setShowPurgeMode((v) => !v)}
              >
                {showPurgeMode ? '收起精炼药囊' : `精炼药囊：剔除 1 张旧牌（当前 ${expedition.deck.length} 张）`}
              </button>
            )}
          </div>

          {showPurgeMode && currentNode.type === 'camp_rest' && (
            <div className="callout-box callout-amber" style={{ marginTop: '0.85rem' }}>
              <strong>精炼药囊（点击剔除 1 张冗余旧牌以提高核心羁绊抽牌率，最低保留 6 张）：</strong>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginTop: '0.55rem' }}>
                {expedition.deck.map((cid, idx) => {
                  const c = rogueCardsById[cid];
                  if (!c) return null;
                  return (
                    <button
                      key={`${cid}-${idx}`}
                      type="button"
                      className="btn btn-sm"
                      onClick={() => {
                        setShowPurgeMode(false);
                        setExpedition(purgeDeckCardAndAdvance(expedition, idx));
                      }}
                    >
                      ✕ {c.name}（{c.categoryLabel}）
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Waiting to Enter Next Battle Node */}
      {!activeBattle && expedition.draftOptions.length === 0 && (
        <section className="folio-panel folio-panel-classic" style={{ textAlign: 'center' }}>
          <h2 style={{ fontSize: '1.25rem' }}>已抵达：{currentNode.title}</h2>
          <p style={{ color: 'var(--text-secondary)', margin: '0.4rem 0 1rem' }}>
            {currentNode.subtitle}
          </p>
          <button
            type="button"
            className="btn btn-primary btn-mobile-full"
            onClick={handleEnterCurrentNode}
          >
            迎战病机
          </button>
        </section>
      )}

      {/* Active Turn-Based Syndrome Battle */}
      {activeBattle && (
        <section className="folio-panel folio-panel-classic">
          {/* Enemy Status Panel */}
          <div className="prescription-paper" style={{ marginBottom: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
              <div>
                <span className="tag tag-danger" style={{ marginRight: '0.45rem' }}>
                  第 {activeBattle.turn} 回合 · 敌方病机
                </span>
                <strong style={{ fontFamily: 'var(--font-serif)', fontSize: '1.18rem' }}>
                  {activeBattle.enemy.name}
                </strong>
              </div>
              <span className={`tag ${activeBattle.enemyIntent.disrupted ? 'tag-sage' : 'tag-cinnabar'}`}>
                下回合冲击：
                {activeBattle.enemyIntent.disrupted
                  ? `${Math.floor(activeBattle.enemyIntent.damage * 0.5)} 点（已截断减半）`
                  : `${activeBattle.enemyIntent.damage} 点`}
              </span>
            </div>

            {/* Deterministic Enemy Intent Telegraph */}
            <div
              className={`callout-box ${
                activeBattle.enemyIntent.disrupted
                  ? 'callout-success'
                  : activeBattle.enemyIntent.isCharged
                    ? 'callout-danger'
                    : 'callout-amber'
              }`}
              style={{ padding: '0.55rem 0.75rem', fontSize: '0.84rem' }}
            >
              <strong>
                【明牌意图】{activeBattle.enemyIntent.label}
                {activeBattle.enemyIntent.appliesDebuff && !activeBattle.enemyIntent.disrupted
                  ? `（附加：${activeBattle.enemy.debuffName} -1 AP）`
                  : ''}
                ：
              </strong>
              {activeBattle.enemyIntent.disrupted
                ? '✓ 蓄力传变已被成功截断，本回合冲击减半且免疫郁滞！'
                : activeBattle.enemyIntent.counterHint}
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', marginBottom: '0.25rem' }}>
                <span>病势深重度：{activeBattle.enemyHp} / {activeBattle.enemy.maxHp}</span>
                <span>病性：{activeBattle.enemy.syndromeType}</span>
              </div>
              <div className="exp-bar-track">
                <div
                  className="exp-bar-fill"
                  style={{
                    width: `${Math.round((activeBattle.enemyHp / activeBattle.enemy.maxHp) * 100)}%`,
                  }}
                />
              </div>
            </div>

            <p style={{ fontSize: '0.83rem', color: 'var(--text-secondary)' }}>
              {activeBattle.enemy.traitDesc}
            </p>
          </div>

          {/* Player Combat Status Strip */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.55rem',
              marginBottom: '0.85rem',
            }}
          >
            <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="stat-chip stat-chip-rank">
                本回合精力：<strong>{activeBattle.playerAp} / {activeBattle.playerMaxAp} AP</strong>
              </span>
              <span className="stat-chip">
                卫气护盾：<strong>{activeBattle.playerShield}</strong>
              </span>
              <span className={`tag ${activeBattle.oneMoreUsedThisTurn ? '' : 'tag-sage'}`}>
                {activeBattle.oneMoreUsedThisTurn
                  ? '✓ 已触发 1 More'
                  : '★ 1 More 就绪（截断/羁绊 +1AP 抽1牌）'}
              </span>
              {activeBattle.activeDebuff && (
                <span className="tag tag-danger">受困：{activeBattle.activeDebuff} (-1 AP)</span>
              )}
            </div>

            <div style={{ display: 'flex', gap: '0.45rem' }}>
              {activeBattle.mulliganAvailable && (
                <button type="button" className="btn btn-sm" onClick={handleMulligan}>
                  易牌重抽 (免费1次)
                </button>
              )}
              <button type="button" className="btn btn-sm" onClick={handleEndTurn}>
                结束本回合
              </button>
            </div>
          </div>

          {/* Live Combo Preview Banner */}
          {comboPreview && (
            <div
              className={`callout-box ${
                comboPreview.matchedTaboos.length > 0
                  ? 'callout-danger'
                  : comboPreview.matchedSynergies.length > 0
                    ? 'callout-amber'
                    : ''
              }`}
              style={{ marginBottom: '0.85rem', padding: '0.7rem 0.9rem' }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <div>
                  <strong>
                    拟出组合（耗费 {comboPreview.totalApCost} AP）：预计祛邪{' '}
                    {comboPreview.totalQuxie} ｜ 护卫 +{comboPreview.totalFuzheng}
                  </strong>
                  {comboPreview.matchedSynergies.length > 0 && (
                    <div style={{ color: 'var(--cinnabar)', fontWeight: 600, fontSize: '0.86rem', marginTop: '0.15rem' }}>
                      ★ 激活羁绊：
                      {comboPreview.matchedSynergies.map((s) => `【${s.name}】`).join(' ')}
                    </div>
                  )}
                  {comboPreview.matchedTaboos.length > 0 && (
                    <div style={{ color: 'var(--danger)', fontWeight: 700, fontSize: '0.86rem', marginTop: '0.15rem' }}>
                      ⚠ 警觉：所选药味隐含配伍冲突，强行同出恐遭剧烈反噬！
                    </div>
                  )}
                </div>

                <button
                  id="btn-play-rogue-cards"
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={comboPreview.totalApCost > activeBattle.playerAp}
                  onClick={handlePlaySelected}
                >
                  {comboPreview.totalApCost > activeBattle.playerAp
                    ? `精力不足 (${comboPreview.totalApCost}/${activeBattle.playerAp} AP)`
                    : '合方施治出牌！'}
                </button>
              </div>
            </div>
          )}

          {/* Hand Cards Grid */}
          <div style={{ marginBottom: '0.85rem' }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.45rem' }}>
              当前手牌（可点选多张卡牌凑齐药对/配穴羁绊后一齐打出）：
            </div>
            <div className="grid-3">
              {activeBattle.hand.map((cid, idx) => {
                const card = rogueCardsById[cid];
                if (!card) return null;
                const selected = selectedHandIndices.includes(idx);
                return (
                  <button
                    key={`${cid}-${idx}`}
                    type="button"
                    className={`track-card ${selected ? 'active-card' : ''}`}
                    style={{
                      textAlign: 'left',
                      padding: '0.85rem',
                      gap: '0.35rem',
                      borderColor: selected ? 'var(--cinnabar)' : undefined,
                      background: selected ? 'var(--cinnabar-soft)' : undefined,
                    }}
                    onClick={() => toggleHandCard(idx)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                      <span className="tag tag-indigo">{card.categoryLabel}</span>
                      <span className="tag tag-amber">{card.apCost} AP</span>
                    </div>
                    <div style={{ fontFamily: 'var(--font-serif)', fontWeight: 700, fontSize: '1.05rem' }}>
                      {selected ? '✓ ' : ''}
                      {card.name}
                    </div>
                    <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                      祛邪 {card.quxie} · 护卫 {card.fuzheng >= 0 ? `+${card.fuzheng}` : card.fuzheng}
                      {card.cleanse ? ' · 净化' : ''}
                    </div>
                    <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)' }}>
                      {card.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Battle Logs */}
          <div className="callout-box" style={{ fontSize: '0.82rem' }}>
            <strong>临证战报：</strong>
            <ul style={{ margin: '0.25rem 0 0', paddingLeft: '1.15rem' }}>
              {activeBattle.battleLogs.map((log, i) => (
                <li key={i}>{log}</li>
              ))}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
}
