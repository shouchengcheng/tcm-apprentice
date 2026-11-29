import {
  acuPrescriptionsById,
  acupointsById,
  chaptersById,
  classicsById,
  formulasById,
  foundationById,
  herbsById,
  tracksById,
  tuinaManipulationsById,
  tuinaSequencesById,
  yangshengById,
} from '../data';
import type {
  AcuPrescriptionChallenge,
  ChallengeAttemptResult,
  HerbPrescriptionChallenge,
  MatchingChallenge,
  PracticeSessionConfig,
  QuizQuestionChallenge,
  SandboxChallenge,
  SequenceChallenge,
} from '../types/engine';
import type { FormulaRole, MiniGameMode, NeedlingTechnique } from '../types/knowledge';
import type { SaveDataV2 } from '../types/save';
import { getDueReviewEntries } from './srs';

export function deterministicShuffle<T>(arr: readonly T[], seedOffset = 0): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(((Math.sin(i * 9301 + seedOffset + Date.now() % 997) + 1) / 2) * (i + 1));
    const clampedJ = Math.min(i, Math.max(0, j));
    [copy[i], copy[clampedJ]] = [copy[clampedJ], copy[i]];
  }
  return copy;
}

export function buildSingleItemChallenge(itemId: string): SandboxChallenge | null {
  if (foundationById[itemId]) {
    const item = foundationById[itemId];
    const q: QuizQuestionChallenge = {
      kind: 'quiz',
      knowledgeId: item.id,
      track: 'foundation',
      badge: `通识 · ${item.category}`,
      title: item.term,
      stem: item.quiz.stem,
      options: item.quiz.options,
      answerIndex: item.quiz.answerIndex,
      explanation: `${item.quiz.explanation} 【临证心法】${item.clinicalPearl}`,
    };
    return q;
  }

  if (herbsById[itemId]) {
    const h = herbsById[itemId];
    return {
      kind: 'quiz',
      knowledgeId: h.id,
      track: 'herbal',
      badge: `本草 · ${h.category}`,
      title: `${h.name} (${h.pinyin})`,
      stem: h.quiz.stem,
      options: h.quiz.options,
      answerIndex: h.quiz.answerIndex,
      explanation: `${h.quiz.explanation} （性味归经：${h.nature}，${h.flavors.join('、')}，归${h.meridians.join('、')}经）`,
    };
  }

  if (formulasById[itemId]) {
    const f = formulasById[itemId];
    const allIds = deterministicShuffle(
      Array.from(new Set([...f.composition.map((c) => c.herbId), ...f.distractorHerbIds])),
      f.name.length
    );
    const ch: HerbPrescriptionChallenge = {
      kind: 'prescription_herb',
      knowledgeId: f.id,
      track: 'herbal',
      badge: `组方 · ${f.category}`,
      formula: f,
      candidateHerbIds: allIds,
    };
    return ch;
  }

  if (acupointsById[itemId]) {
    const a = acupointsById[itemId];
    return {
      kind: 'quiz',
      knowledgeId: a.id,
      track: 'acupuncture',
      badge: `腧穴 · ${a.code}`,
      title: `${a.name}穴`,
      stem: a.quiz.stem,
      options: a.quiz.options,
      answerIndex: a.quiz.answerIndex,
      explanation: `${a.quiz.explanation} 【定位】${a.location}`,
      meridianHint: `归属「${a.meridian}」｜ 特定穴：${a.specialTags.join('、')}`,
    };
  }

  if (acuPrescriptionsById[itemId]) {
    const rx = acuPrescriptionsById[itemId];
    const candidates = deterministicShuffle(
      Array.from(new Set([...rx.mainPointIds, ...rx.auxPointIds, ...rx.distractorPointIds])),
      rx.name.length
    );
    const ch: AcuPrescriptionChallenge = {
      kind: 'prescription_acu',
      knowledgeId: rx.id,
      track: 'acupuncture',
      badge: rx.isPregnantCase ? '针灸处方 · 妊娠安全红线' : '针灸处方 · 辨证配穴',
      prescription: rx,
      candidatePointIds: candidates,
      techniqueOptions: ['毫针泻法', '毫针补法', '平补平泻', '温灸/艾灸法'],
    };
    return ch;
  }

  if (tuinaManipulationsById[itemId]) {
    const m = tuinaManipulationsById[itemId];
    return {
      kind: 'quiz',
      knowledgeId: m.id,
      track: 'tuina',
      badge: `推拿 · ${m.category}`,
      title: m.name,
      stem: m.quiz.stem,
      options: m.quiz.options,
      answerIndex: m.quiz.answerIndex,
      explanation: `${m.quiz.explanation} 【禁忌】${m.taboo}`,
    };
  }

  if (tuinaSequencesById[itemId]) {
    const seq = tuinaSequencesById[itemId];
    let shuffled = deterministicShuffle(seq.steps, seq.id.length);
    if (shuffled.every((s, idx) => s === seq.steps[idx]) && shuffled.length > 1) {
      shuffled = [...shuffled.slice(1), shuffled[0]];
    }
    const ch: SequenceChallenge = {
      kind: 'sequence',
      knowledgeId: seq.id,
      track: 'tuina',
      badge: '正骨理筋 · 次序推演',
      title: seq.title,
      prompt: seq.conditionPrompt,
      correctSteps: seq.steps,
      shuffledSteps: shuffled,
      explanation: seq.explanation,
    };
    return ch;
  }

  if (yangshengById[itemId]) {
    const y = yangshengById[itemId];
    return {
      kind: 'quiz',
      knowledgeId: y.id,
      track: 'yangsheng',
      badge: `养生 · ${y.category}`,
      title: y.name,
      stem: y.quiz.stem,
      options: y.quiz.options,
      answerIndex: y.quiz.answerIndex,
      explanation: `${y.quiz.explanation} 【调养要诀】${y.principle}`,
    };
  }

  if (classicsById[itemId]) {
    const c = classicsById[itemId];
    return {
      kind: 'quiz',
      knowledgeId: c.id,
      track: 'classics',
      badge: `医经 · ${c.book}`,
      title: c.system,
      stem: c.quiz.stem,
      options: c.quiz.options,
      answerIndex: c.quiz.answerIndex,
      explanation: `【原典】${c.originalText}\n【释义】${c.quiz.explanation}`,
      mnemonic: c.quiz.hint,
    };
  }

  return null;
}

function buildMatchingForChapter(chapterId: string): MatchingChallenge | null {
  const ch = chaptersById[chapterId];
  if (!ch) return null;

  const pairs: { knowledgeId: string; left: string; right: string }[] = [];
  for (const id of ch.itemIds) {
    if (foundationById[id]) {
      const f = foundationById[id];
      pairs.push({ knowledgeId: f.id, left: f.pairLeft, right: f.pairRight });
    } else if (tuinaManipulationsById[id]) {
      const t = tuinaManipulationsById[id];
      pairs.push({ knowledgeId: t.id, left: t.pairLeft, right: t.pairRight });
    } else if (yangshengById[id]) {
      const y = yangshengById[id];
      pairs.push({ knowledgeId: y.id, left: y.pairLeft, right: y.pairRight });
    }
  }

  if (pairs.length < 3) return null;
  const picked = deterministicShuffle(pairs, 7).slice(0, Math.min(4, pairs.length));

  return {
    kind: 'matching',
    knowledgeIds: picked.map((p) => p.knowledgeId),
    track: ch.track,
    badge: `${tracksById[ch.track].name} · 概念配伍连线`,
    title: `${ch.title} — 义理配对`,
    prompt: '请依次点选左侧纲目与右侧对应病机/治法完成配对：',
    pairs: picked,
    explanation: '理法方药环环相扣，精准对应概念可筑牢临证辨析直觉。',
  };
}

export function buildChapterPracticeSession(
  chapterId: string,
  mode?: MiniGameMode
): PracticeSessionConfig | null {
  const ch = chaptersById[chapterId];
  if (!ch) return null;

  const challenges: SandboxChallenge[] = [];

  if (mode === 'matching') {
    const m1 = buildMatchingForChapter(chapterId);
    const m2 = buildMatchingForChapter(chapterId);
    if (m1) challenges.push(m1);
    if (m2) challenges.push(m2);
    return {
      sessionType: 'chapter_practice',
      title: `${ch.title}（配对特训）`,
      track: ch.track,
      chapterId,
      preferredMode: mode,
      challenges,
    };
  }

  if (mode === 'sequence' && ch.track === 'classics') {
    for (const id of ch.itemIds) {
      const cls = classicsById[id];
      if (cls?.sequenceChallenge) {
        let shuffled = deterministicShuffle(cls.sequenceChallenge.steps, 3);
        if (shuffled.every((s, idx) => s === cls.sequenceChallenge!.steps[idx])) {
          shuffled = [...shuffled.slice(1), shuffled[0]];
        }
        challenges.push({
          kind: 'sequence',
          knowledgeId: cls.id,
          track: 'classics',
          badge: `${cls.book} · 传变推演`,
          title: cls.system,
          prompt: cls.sequenceChallenge.prompt,
          correctSteps: cls.sequenceChallenge.steps,
          shuffledSteps: shuffled,
          explanation: cls.sequenceChallenge.explanation,
        });
      }
    }
    if (challenges.length > 0) {
      return {
        sessionType: 'chapter_practice',
        title: `${ch.title}（传变次序）`,
        track: ch.track,
        chapterId,
        preferredMode: mode,
        challenges,
      };
    }
  }

  const orderedIds = deterministicShuffle(ch.itemIds, 11).slice(0, 5);
  for (const id of orderedIds) {
    const built = buildSingleItemChallenge(id);
    if (built) challenges.push(built);
  }

  if (ch.supportedModes.includes('matching') && !mode) {
    const matchChallenge = buildMatchingForChapter(chapterId);
    if (matchChallenge) {
      challenges.push(matchChallenge);
    }
  }

  return {
    sessionType: 'chapter_practice',
    title: ch.title,
    track: ch.track,
    chapterId,
    preferredMode: mode,
    challenges,
  };
}

export function buildMorningCheckInSession(
  save: SaveDataV2,
  todayStr: string
): PracticeSessionConfig {
  const due = getDueReviewEntries(save, todayStr);
  const selectedIds: string[] = [];

  for (const entry of due.slice(0, 3)) {
    selectedIds.push(entry.id);
  }

  const unlockedPool: string[] = [];
  for (const chId of save.abilities.unlockedChapters) {
    const ch = chaptersById[chId];
    if (ch) unlockedPool.push(...ch.itemIds);
  }

  for (const id of deterministicShuffle(unlockedPool, 19)) {
    if (selectedIds.length >= 5) break;
    if (!selectedIds.includes(id)) {
      selectedIds.push(id);
    }
  }

  const challenges: SandboxChallenge[] = [];
  for (const id of selectedIds) {
    const c = buildSingleItemChallenge(id);
    if (c) challenges.push(c);
  }

  return {
    sessionType: 'morning_checkin',
    title: '杏林晨课 · 温故知新五题',
    track: 'foundation',
    challenges,
  };
}

export function buildSrsReviewSession(
  save: SaveDataV2,
  todayStr: string
): PracticeSessionConfig | null {
  const due = getDueReviewEntries(save, todayStr);
  if (due.length === 0) return null;

  const challenges: SandboxChallenge[] = [];
  for (const entry of due.slice(0, 6)) {
    const c = buildSingleItemChallenge(entry.id);
    if (c) challenges.push(c);
  }

  if (challenges.length === 0) return null;

  return {
    sessionType: 'srs_review',
    title: `艾宾浩斯错题温习（共 ${challenges.length} 题）`,
    track: challenges[0].track,
    challenges,
  };
}

export function detectHerbIncompatibilities(selectedHerbIds: string[]): string[] {
  const warnings: string[] = [];
  const seenPairs = new Set<string>();

  for (const id of selectedHerbIds) {
    const herb = herbsById[id];
    if (!herb?.incompatibilities) continue;

    for (const inc of herb.incompatibilities) {
      for (const targetId of inc.targetHerbIds) {
        if (selectedHerbIds.includes(targetId)) {
          const pairKey = [id, targetId].sort().join('--');
          if (!seenPairs.has(pairKey)) {
            seenPairs.add(pairKey);
            warnings.push(inc.warning);
          }
        }
      }
    }
  }

  return warnings;
}

export function evaluateHerbPrescription(
  challenge: HerbPrescriptionChallenge,
  roleAssignments: Record<FormulaRole, string[]>
): ChallengeAttemptResult {
  const pickedIds = Object.values(roleAssignments).flat();
  const warnings = detectHerbIncompatibilities(pickedIds);

  if (warnings.length > 0) {
    return {
      knowledgeIds: [challenge.knowledgeId, ...pickedIds],
      track: 'herbal',
      isCorrect: false,
      feedbackTitle: '配伍犯禁 · 触犯十八反/十九畏！',
      feedbackDetail: `${warnings.join(' ')} ${challenge.formula.analysis}`,
      warnings,
    };
  }

  const roles: FormulaRole[] = ['君', '臣', '佐', '使'];
  const mismatches: string[] = [];

  for (const r of roles) {
    const expectedComps = challenge.formula.composition.filter((c) => c.role === r);
    const expectedIds = new Set(expectedComps.map((c) => c.herbId));
    const actualIds = new Set(roleAssignments[r] ?? []);

    const sameSize = expectedIds.size === actualIds.size;
    const allMatch = sameSize && Array.from(expectedIds).every((id) => actualIds.has(id));

    if (!allMatch) {
      const expectedLabel = expectedComps.map((c) => c.herbName).join('、');
      mismatches.push(`${r}药应为「${expectedLabel}」`);
    }
  }

  const isCorrect = mismatches.length === 0;
  return {
    knowledgeIds: [challenge.knowledgeId],
    track: 'herbal',
    isCorrect,
    feedbackTitle: isCorrect
      ? `遣方精准 · 《${challenge.formula.name}》配伍合度！`
      : `君臣失序 · 尚差毫厘（${mismatches.join('；')}）`,
    feedbackDetail: `${challenge.formula.analysis}\n${challenge.formula.songMnemonic}`,
  };
}

export function detectAcuContraindications(
  selectedPointIds: string[],
  isPregnantCase = false
): string[] {
  const warnings: string[] = [];
  for (const id of selectedPointIds) {
    const pt = acupointsById[id];
    if (!pt?.contraindication) continue;
    if (pt.contraindication.tags.includes('禁针')) {
      warnings.push(`【禁针红线】${pt.name}穴：${pt.contraindication.reason}`);
    } else if (isPregnantCase && pt.contraindication.tags.includes('孕妇禁刺')) {
      warnings.push(`【妊娠禁刺红线】${pt.name}穴：${pt.contraindication.reason}`);
    }
  }
  return warnings;
}

export function evaluateAcuPrescription(
  challenge: AcuPrescriptionChallenge,
  selectedPointIds: string[],
  selectedTechnique: NeedlingTechnique
): ChallengeAttemptResult {
  const rx = challenge.prescription;
  const warnings = detectAcuContraindications(selectedPointIds, rx.isPregnantCase);

  if (warnings.length > 0) {
    return {
      knowledgeIds: [challenge.knowledgeId, ...selectedPointIds],
      track: 'acupuncture',
      isCorrect: false,
      feedbackTitle: '针刺犯禁 · 触及医疗安全红线！',
      feedbackDetail: `${warnings.join(' ')} ${rx.explanation}`,
      warnings,
    };
  }

  const expectedSet = new Set([...rx.mainPointIds, ...rx.auxPointIds]);
  const actualSet = new Set(selectedPointIds);

  const missing = Array.from(expectedSet).filter((id) => !actualSet.has(id));
  const extra = Array.from(actualSet).filter((id) => !expectedSet.has(id));
  const techOk = selectedTechnique === rx.recommendedTechnique;

  const isCorrect = missing.length === 0 && extra.length === 0 && techOk;
  const expectedNames = Array.from(expectedSet)
    .map((id) => acupointsById[id]?.name ?? id)
    .join('、');

  return {
    knowledgeIds: [challenge.knowledgeId],
    track: 'acupuncture',
    isCorrect,
    feedbackTitle: isCorrect
      ? `取穴精审 · 《${rx.name}》刺灸得法！`
      : `配穴或补泻欠妥（标准穴组：${expectedNames} ｜ 宜用：${rx.recommendedTechnique}）`,
    feedbackDetail: `${rx.explanation} 【穴歌】${rx.songMnemonic}`,
  };
}

export function evaluateSequenceOrder(
  challenge: SequenceChallenge,
  orderedSteps: string[]
): ChallengeAttemptResult {
  const isCorrect =
    orderedSteps.length === challenge.correctSteps.length &&
    orderedSteps.every((step, idx) => step === challenge.correctSteps[idx]);

  return {
    knowledgeIds: [challenge.knowledgeId],
    track: challenge.track,
    isCorrect,
    feedbackTitle: isCorrect ? '次序井然 · 深谙理筋传变法度！' : '先后倒置 · 临床次序尚需斟酌',
    feedbackDetail: challenge.explanation,
  };
}
