import { knowledgeCatalogById, rogueCardsById, rogueEnemiesById, synergiesData } from '../data';
import type { RewardSummary } from '../types/engine';
import type {
  RogueCardDef,
  RogueEnemyDef,
  RogueSynergyRule,
  RogueTabooCombo,
} from '../types/knowledge';
import type { SaveDataV3, TrackId } from '../types/save';
import { applyClinicalConsequence } from './governance';
import { deterministicShuffle } from './miniGames';
import { settleRewards } from './progression';
import { SKILL_IDS, hasSkill } from './skills';
import { recordMasteryAttempt } from './srs';

export type RogueNodeType = 'battle_normal' | 'herb_garden' | 'battle_elite' | 'camp_rest' | 'battle_boss';

export interface RogueMapNode {
  index: number;
  type: RogueNodeType;
  title: string;
  subtitle: string;
  enemyId?: string;
}

export interface RogueBattleState {
  enemy: RogueEnemyDef;
  enemyHp: number;
  turn: number;
  playerAp: number;
  playerMaxAp: number;
  playerShield: number;
  activeDebuff: string | null;
  drawPile: string[];
  hand: string[];
  discardPile: string[];
  mulliganAvailable: boolean;
  battleLogs: string[];
}

export interface RogueExpeditionState {
  playerHp: number;
  playerMaxHp: number;
  deck: string[];
  nodes: RogueMapNode[];
  currentNodeIdx: number;
  activeBattle: RogueBattleState | null;
  draftOptions: string[];
  synergiesTriggeredCount: number;
  tabooMistakesCount: number;
  touchedKnowledgeIds: string[];
  status: 'in_progress' | 'victory' | 'defeat';
  settlement?: RewardSummary;
}

export interface ComboPreviewResult {
  totalApCost: number;
  baseQuxie: number;
  baseFuzheng: number;
  matchedSynergies: RogueSynergyRule[];
  matchedTaboos: RogueTabooCombo[];
  totalQuxie: number;
  totalFuzheng: number;
  willCleanse: boolean;
  healHp: number;
}

export function createInitialDeck(): string[] {
  // Balanced starter deck of single herbs & basic acupoints
  return [
    'card_guizhi',
    'card_mahuang',
    'card_baishao',
    'card_gancao',
    'card_ganjiang',
    'card_st36',
    'card_li4',
    'card_lr3',
  ];
}

export function createRoguelikeExpedition(): RogueExpeditionState {
  const tier1 = deterministicShuffle(
    synergiesData.enemies.filter((e) => e.tier === 1),
    Date.now() % 500
  );
  const tier2 = deterministicShuffle(
    synergiesData.enemies.filter((e) => e.tier === 2),
    (Date.now() + 17) % 500
  );
  const boss = synergiesData.enemies.find((e) => e.tier === 3) ?? synergiesData.enemies[0];

  const nodes: RogueMapNode[] = [
    {
      index: 0,
      type: 'battle_normal',
      title: '第一驿 · 乡野初诊',
      subtitle: `遭遇常见病机：${tier1[0].name}`,
      enemyId: tier1[0].id,
    },
    {
      index: 1,
      type: 'herb_garden',
      title: '第二驿 · 山涧药圃',
      subtitle: '采撷道地饮片或习得新穴位扩充牌组',
    },
    {
      index: 2,
      type: 'battle_elite',
      title: '第三驿 · 州府急症',
      subtitle: `迎战深重病邪：${tier2[0].name}`,
      enemyId: tier2[0].id,
    },
    {
      index: 3,
      type: 'camp_rest',
      title: '第四驿 · 杏林医庐',
      subtitle: '调息培补正气，并再添一味核心配伍良方',
    },
    {
      index: 4,
      type: 'battle_boss',
      title: '第五驿 · 疫疠平乱',
      subtitle: `决战终极重症：${boss.name}`,
      enemyId: boss.id,
    },
  ];

  const initialDeck = createInitialDeck();

  return {
    playerHp: 68,
    playerMaxHp: 68,
    deck: initialDeck,
    nodes,
    currentNodeIdx: 0,
    activeBattle: null,
    draftOptions: [],
    synergiesTriggeredCount: 0,
    tabooMistakesCount: 0,
    touchedKnowledgeIds: [],
    status: 'in_progress',
  };
}

function drawCardsFromPiles(
  drawPile: string[],
  discardPile: string[],
  count: number
): { hand: string[]; nextDraw: string[]; nextDiscard: string[] } {
  const hand: string[] = [];
  let currentDraw = [...drawPile];
  let currentDiscard = [...discardPile];

  while (hand.length < count) {
    if (currentDraw.length === 0) {
      if (currentDiscard.length === 0) break;
      currentDraw = deterministicShuffle(currentDiscard, Date.now() % 733);
      currentDiscard = [];
    }
    const top = currentDraw.shift();
    if (top) hand.push(top);
  }

  return { hand, nextDraw: currentDraw, nextDiscard: currentDiscard };
}

export function startNodeEncounter(
  state: RogueExpeditionState,
  save: SaveDataV3
): RogueExpeditionState {
  const node = state.nodes[state.currentNodeIdx];
  if (!node) return state;

  if (node.type === 'herb_garden' || node.type === 'camp_rest') {
    const pool = synergiesData.cards.filter((c) => !c.starter || !state.deck.includes(c.id));
    const draftOptions = deterministicShuffle(pool, Date.now() % 811)
      .slice(0, 3)
      .map((c) => c.id);

    const healedHp =
      node.type === 'camp_rest'
        ? Math.min(state.playerMaxHp, state.playerHp + 22)
        : state.playerHp;

    return {
      ...state,
      playerHp: healedHp,
      draftOptions,
      activeBattle: null,
    };
  }

  const enemy = rogueEnemiesById[node.enemyId ?? ''] ?? synergiesData.enemies[0];
  const shuffledDeck = deterministicShuffle(state.deck, Date.now() % 977);
  const { hand, nextDraw, nextDiscard } = drawCardsFromPiles(shuffledDeck, [], 5);

  return {
    ...state,
    activeBattle: {
      enemy,
      enemyHp: enemy.maxHp,
      turn: 1,
      playerAp: 3,
      playerMaxAp: 3,
      playerShield: 0,
      activeDebuff: null,
      drawPile: nextDraw,
      hand,
      discardPile: nextDiscard,
      mulliganAvailable: hasSkill(save, SKILL_IDS.ROGUE_MULLIGAN),
      battleLogs: [`遭遇「${enemy.name}」！${enemy.traitDesc}`],
    },
  };
}

export function previewSelectedCombo(selectedCardIds: string[]): ComboPreviewResult {
  const cards: RogueCardDef[] = selectedCardIds
    .map((id) => rogueCardsById[id])
    .filter((c): c is RogueCardDef => Boolean(c));

  const totalApCost = cards.reduce((acc, c) => acc + c.apCost, 0);
  const baseQuxie = cards.reduce((acc, c) => acc + c.quxie, 0);
  const baseFuzheng = Math.max(0, cards.reduce((acc, c) => acc + c.fuzheng, 0));

  const idSet = new Set(selectedCardIds);

  const matchedTaboos = synergiesData.tabooCombos.filter((taboo) =>
    taboo.cardIds.every((cid) => idSet.has(cid))
  );

  if (matchedTaboos.length > 0) {
    return {
      totalApCost,
      baseQuxie,
      baseFuzheng,
      matchedSynergies: [],
      matchedTaboos,
      totalQuxie: 0,
      totalFuzheng: 0,
      willCleanse: false,
      healHp: 0,
    };
  }

  const matchedSynergies = synergiesData.synergies.filter((syn) =>
    syn.cardIds.every((cid) => idSet.has(cid))
  );

  const synQuxie = matchedSynergies.reduce((s, r) => s + r.bonusQuxie, 0);
  const synFuzheng = matchedSynergies.reduce((s, r) => s + r.bonusFuzheng, 0);
  const healHp = matchedSynergies.reduce((s, r) => s + (r.healPlayerHp ?? 0), 0);
  const willCleanse =
    cards.some((c) => c.cleanse) || matchedSynergies.some((r) => r.cleanseDebuff);

  return {
    totalApCost,
    baseQuxie,
    baseFuzheng,
    matchedSynergies,
    matchedTaboos: [],
    totalQuxie: baseQuxie + synQuxie,
    totalFuzheng: Math.max(0, baseFuzheng + synFuzheng),
    willCleanse,
    healHp,
  };
}

export function playSelectedCardsInBattle(
  state: RogueExpeditionState,
  selectedIndicesInHand: number[]
): RogueExpeditionState {
  const battle = state.activeBattle;
  if (!battle || selectedIndicesInHand.length === 0) return state;

  const uniqueSortedIndices = Array.from(new Set(selectedIndicesInHand)).sort((a, b) => a - b);
  const playedCardIds = uniqueSortedIndices
    .map((idx) => battle.hand[idx])
    .filter((id): id is string => Boolean(id));

  const preview = previewSelectedCombo(playedCardIds);
  if (preview.totalApCost > battle.playerAp) return state;

  const remainingHand = battle.hand.filter((_, idx) => !uniqueSortedIndices.includes(idx));
  const nextDiscard = [...battle.discardPile, ...playedCardIds];
  const nextAp = battle.playerAp - preview.totalApCost;
  const newLogs = [...battle.battleLogs];

  let nextPlayerHp = state.playerHp;
  let nextEnemyHp = battle.enemyHp;
  let nextShield = battle.playerShield;
  let nextDebuff = battle.activeDebuff;
  let nextSynergyCount = state.synergiesTriggeredCount;
  let nextTabooCount = state.tabooMistakesCount;

  const newKnowledge = playedCardIds
    .map((cid) => rogueCardsById[cid]?.knowledgeId)
    .filter((k): k is string => Boolean(k));
  const mergedKnowledge = Array.from(new Set([...state.touchedKnowledgeIds, ...newKnowledge]));

  // 1. Check 18-incompatibility taboo backlash!
  if (preview.matchedTaboos.length > 0) {
    const taboo = preview.matchedTaboos[0];
    nextPlayerHp = Math.max(0, nextPlayerHp - taboo.selfDamage);
    nextTabooCount += 1;
    newLogs.unshift(`【配伍犯禁】${taboo.warning}`);
  } else {
    // 2. Check Hot/Cold mistreatment against pure Cold/Hot syndromes!
    const playedDefs = playedCardIds
      .map((id) => rogueCardsById[id])
      .filter((c): c is RogueCardDef => Boolean(c));
    const allMistreat =
      Boolean(battle.enemy.mistreatNature) &&
      playedDefs.length > 0 &&
      playedDefs.every(
        (c) => c.track === 'herbal' && c.thermalNature === battle.enemy.mistreatNature
      );

    if (allMistreat) {
      const healEnemy = battle.enemy.mistreatHeal ?? 8;
      nextEnemyHp = Math.min(battle.enemy.maxHp, nextEnemyHp + healEnemy);
      newLogs.unshift(
        `【寒热误治】对「${battle.enemy.name}」纯投相反寒热中药，反助病邪回血 +${healEnemy}！`
      );
    } else {
      let damage = preview.totalQuxie;
      // Bonus when thermal nature opposes enemy syndrome!
      if (
        battle.enemy.syndromeType === 'cold' &&
        playedDefs.some((c) => c.thermalNature === 'warm')
      ) {
        damage += 4;
      } else if (
        battle.enemy.syndromeType === 'hot' &&
        playedDefs.some((c) => c.thermalNature === 'cold')
      ) {
        damage += 4;
      }

      nextEnemyHp = Math.max(0, nextEnemyHp - damage);
      nextShield += preview.totalFuzheng;
      if (preview.healHp > 0) {
        nextPlayerHp = Math.min(state.playerMaxHp, nextPlayerHp + preview.healHp);
      }
      if (preview.willCleanse && nextDebuff) {
        newLogs.unshift(`【涤荡气机】已清除负面状态「${nextDebuff}」！`);
        nextDebuff = null;
      }

      if (preview.matchedSynergies.length > 0) {
        nextSynergyCount += preview.matchedSynergies.length;
        const synNames = preview.matchedSynergies.map((s) => `【${s.name}】`).join(' ');
        newLogs.unshift(
          `激发羁绊 ${synNames}！共造成祛邪 ${damage} 点，固护卫气 +${preview.totalFuzheng}！`
        );
      } else {
        const cardNames = playedDefs.map((c) => c.name).join('、');
        newLogs.unshift(
          `施用「${cardNames}」：祛邪 ${damage} 点${
            preview.totalFuzheng > 0 ? `，护卫 +${preview.totalFuzheng}` : ''
          }。`
        );
      }
    }
  }

  // Check player defeat from taboo self-damage
  if (nextPlayerHp <= 0) {
    return {
      ...state,
      playerHp: 0,
      status: 'defeat',
      tabooMistakesCount: nextTabooCount,
      touchedKnowledgeIds: mergedKnowledge,
      activeBattle: {
        ...battle,
        playerAp: nextAp,
        hand: remainingHand,
        discardPile: nextDiscard,
        battleLogs: newLogs.slice(0, 6),
      },
    };
  }

  // Check enemy defeated!
  if (nextEnemyHp <= 0) {
    const isFinalNode = state.currentNodeIdx >= state.nodes.length - 1;
    if (isFinalNode) {
      return {
        ...state,
        playerHp: nextPlayerHp,
        synergiesTriggeredCount: nextSynergyCount,
        tabooMistakesCount: nextTabooCount,
        touchedKnowledgeIds: mergedKnowledge,
        activeBattle: null,
        status: 'victory',
      };
    }

    return {
      ...state,
      playerHp: nextPlayerHp,
      synergiesTriggeredCount: nextSynergyCount,
      tabooMistakesCount: nextTabooCount,
      touchedKnowledgeIds: mergedKnowledge,
      currentNodeIdx: state.currentNodeIdx + 1,
      activeBattle: null,
    };
  }

  return {
    ...state,
    playerHp: nextPlayerHp,
    synergiesTriggeredCount: nextSynergyCount,
    tabooMistakesCount: nextTabooCount,
    touchedKnowledgeIds: mergedKnowledge,
    activeBattle: {
      ...battle,
      enemyHp: nextEnemyHp,
      playerAp: nextAp,
      playerShield: nextShield,
      activeDebuff: nextDebuff,
      hand: remainingHand,
      discardPile: nextDiscard,
      battleLogs: newLogs.slice(0, 6),
    },
  };
}

export function endPlayerTurnInBattle(state: RogueExpeditionState): RogueExpeditionState {
  const battle = state.activeBattle;
  if (!battle) return state;

  const incomingDamage = battle.enemy.attack;
  const blocked = Math.min(battle.playerShield, incomingDamage);
  const netDamage = Math.max(0, incomingDamage - blocked);
  const nextPlayerHp = Math.max(0, state.playerHp - netDamage);

  const nextTurn = battle.turn + 1;
  let nextDebuff = battle.activeDebuff;
  const newLogs = [...battle.battleLogs];

  newLogs.unshift(
    `「${battle.enemy.name}」病势发作冲击 ${incomingDamage} 点（护卫抵御 ${blocked}，正气受损 -${netDamage}）。`
  );

  if (battle.enemy.apDrainEvery && nextTurn % battle.enemy.apDrainEvery === 0) {
    nextDebuff = battle.enemy.debuffName;
    newLogs.unshift(
      `病邪施加「${battle.enemy.debuffName}」：未净化前每回合行医精力 -1！`
    );
  }

  if (nextPlayerHp <= 0) {
    return {
      ...state,
      playerHp: 0,
      status: 'defeat',
      activeBattle: {
        ...battle,
        battleLogs: newLogs.slice(0, 6),
      },
    };
  }

  const allDiscarded = [...battle.discardPile, ...battle.hand];
  const { hand, nextDraw, nextDiscard } = drawCardsFromPiles(battle.drawPile, allDiscarded, 5);
  const nextTurnAp = nextDebuff ? Math.max(2, battle.playerMaxAp - 1) : battle.playerMaxAp;

  return {
    ...state,
    playerHp: nextPlayerHp,
    activeBattle: {
      ...battle,
      turn: nextTurn,
      playerAp: nextTurnAp,
      playerShield: 0,
      activeDebuff: nextDebuff,
      drawPile: nextDraw,
      hand,
      discardPile: nextDiscard,
      battleLogs: newLogs.slice(0, 6),
    },
  };
}

export function mulliganBattleHand(state: RogueExpeditionState): RogueExpeditionState {
  const battle = state.activeBattle;
  if (!battle || !battle.mulliganAvailable) return state;

  const combined = [...battle.drawPile, ...battle.hand];
  const reshuffled = deterministicShuffle(combined, Date.now() % 613);
  const { hand, nextDraw, nextDiscard } = drawCardsFromPiles(reshuffled, battle.discardPile, 5);

  return {
    ...state,
    activeBattle: {
      ...battle,
      hand,
      drawPile: nextDraw,
      discardPile: nextDiscard,
      mulliganAvailable: false,
      battleLogs: ['启用「游方易牌囊」重新摸取 5 张手牌！', ...battle.battleLogs].slice(0, 6),
    },
  };
}

export function pickDraftCardAndAdvance(
  state: RogueExpeditionState,
  pickedCardId: string | null
): RogueExpeditionState {
  const updatedDeck = pickedCardId ? [...state.deck, pickedCardId] : state.deck;
  const isLast = state.currentNodeIdx >= state.nodes.length - 1;

  return {
    ...state,
    deck: updatedDeck,
    draftOptions: [],
    currentNodeIdx: isLast ? state.currentNodeIdx : state.currentNodeIdx + 1,
    status: isLast ? 'victory' : 'in_progress',
  };
}

export function settleRoguelikeExpedition(
  save: SaveDataV3,
  expedition: RogueExpeditionState,
  todayStr: string
): { nextSave: SaveDataV3; summary: RewardSummary } {
  const won = expedition.status === 'victory';
  const clearedNodes = won ? expedition.nodes.length : expedition.currentNodeIdx;

  let workingSave = save;
  for (const kid of expedition.touchedKnowledgeIds.slice(0, 8)) {
    const itemTrack = knowledgeCatalogById[kid]?.track ?? 'foundation';
    if (workingSave.tracks[itemTrack].unlocked) {
      workingSave = recordMasteryAttempt(
        workingSave,
        [kid],
        itemTrack,
        won || clearedNodes >= 2,
        todayStr
      );
    }
  }

  const baseGlobalExp =
    (won ? 75 : Math.max(12, clearedNodes * 14)) + expedition.synergiesTriggeredCount * 8;
  const baseGold =
    (won ? 68 : Math.max(8, clearedNodes * 10)) + expedition.synergiesTriggeredCount * 7;

  const herbalShare = won ? 45 : 15;
  const acuShare = won ? 45 : 15;
  const fallbackToFoundation =
    (workingSave.tracks.herbal.unlocked ? 0 : Math.round(herbalShare * 0.5)) +
    (workingSave.tracks.acupuncture.unlocked ? 0 : Math.round(acuShare * 0.5));

  const baseTrackExp: Partial<Record<TrackId, number>> = {
    foundation: (won ? 30 : 10) + fallbackToFoundation,
    herbal: workingSave.tracks.herbal.unlocked ? herbalShare : 0,
    acupuncture: workingSave.tracks.acupuncture.unlocked ? acuShare : 0,
  };

  const { nextSave: rewardedSave, summary } = settleRewards(workingSave, {
    baseGlobalExp,
    baseTrackExp,
    baseGold,
    accuracy: won ? 1 : clearedNodes / expedition.nodes.length,
    maxCombo: expedition.synergiesTriggeredCount + 1,
  });

  const tabooPenaltyRep = expedition.tabooMistakesCount * 10;
  const repDelta = tabooPenaltyRep > 0 ? -tabooPenaltyRep : won ? 8 : 0;
  const { nextSave } = applyClinicalConsequence(rewardedSave, {
    reputationDelta: repDelta,
    goldFine: expedition.tabooMistakesCount * 15,
    expPenalty: expedition.tabooMistakesCount >= 2 ? 20 : 0,
    todayStr,
    clearProbationOnGoodPerformance: won && expedition.tabooMistakesCount === 0,
  });

  return { nextSave, summary };
}
