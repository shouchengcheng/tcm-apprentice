import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const rootDir = process.cwd();
const readJson = (relPath) =>
  JSON.parse(fs.readFileSync(path.join(rootDir, relPath), 'utf8'));

// 1. Static JSON Knowledge Base Cross-Reference Verification
const curr = readJson('src/data/curriculum.json');
const found = readJson('src/data/foundation.json');
const herbs = readJson('src/data/herbs.json');
const formulas = readJson('src/data/formulas.json');
const acus = readJson('src/data/acupoints.json');
const acurx = readJson('src/data/acu_prescriptions.json');
const tuina = readJson('src/data/tuina.json');
const ys = readJson('src/data/yangsheng.json');
const cls = readJson('src/data/classics.json');
const cases = readJson('src/data/cases.json');
const syn = readJson('src/data/synergies.json');

const PLACEHOLDER_RE = /\b(TODO|TBD|FIXME)\b|待补充|测试文案/;
const assertCleanText = (text, ctx) => {
  assert(typeof text === 'string' && text.trim().length > 0, `${ctx}: empty text`);
  assert(!PLACEHOLDER_RE.test(text), `${ctx}: forbidden placeholder detected in "${text}"`);
};
const assertQuizValid = (quiz, ctx) => {
  assert(quiz && typeof quiz === 'object', `${ctx}: missing quiz object`);
  assertCleanText(quiz.stem, `${ctx}.quiz.stem`);
  assert(Array.isArray(quiz.options) && quiz.options.length === 4, `${ctx}: quiz must have exactly 4 options`);
  for (let i = 0; i < quiz.options.length; i++) {
    assertCleanText(quiz.options[i], `${ctx}.quiz.options[${i}]`);
  }
  assert(
    Number.isInteger(quiz.answerIndex) && quiz.answerIndex >= 0 && quiz.answerIndex < 4,
    `${ctx}: invalid answerIndex ${quiz.answerIndex}`
  );
  assertCleanText(quiz.explanation, `${ctx}.quiz.explanation`);
};
const assertPrefixAndUnique = (items, prefixOrList, label) => {
  const prefixes = Array.isArray(prefixOrList) ? prefixOrList : [prefixOrList];
  const seen = new Set();
  for (const item of items) {
    assert(
      typeof item.id === 'string' && prefixes.some((p) => item.id.startsWith(p)),
      `${label}: id "${item.id}" must start with ${prefixes.join(' or ')}`
    );
    assert(!seen.has(item.id), `${label}: duplicate id "${item.id}"`);
    seen.add(item.id);
  }
  return seen;
};

assertPrefixAndUnique(found.items, 'found_', 'foundation.json');
const herbIds = assertPrefixAndUnique(herbs.herbs, 'herb_', 'herbs.json');
assertPrefixAndUnique(formulas.formulas, 'form_', 'formulas.json');
const acuIds = assertPrefixAndUnique(acus.acupoints, 'acu_', 'acupoints.json');
assertPrefixAndUnique(acurx.prescriptions, 'acurx_', 'acu_prescriptions.json');
assertPrefixAndUnique(tuina.manipulations, 'tuina_', 'tuina.json(manipulations)');
assertPrefixAndUnique(tuina.sequences, 'tuina_seq_', 'tuina.json(sequences)');
assertPrefixAndUnique(ys.items, 'ys_', 'yangsheng.json');
assertPrefixAndUnique(cls.passages, 'cls_', 'classics.json(passages)');
assertPrefixAndUnique(cases.cases, 'case_', 'cases.json');

for (const item of found.items) assertQuizValid(item.quiz, item.id);
for (const h of herbs.herbs) assertQuizValid(h.quiz, h.id);
for (const a of acus.acupoints) assertQuizValid(a.quiz, a.id);
for (const m of tuina.manipulations) assertQuizValid(m.quiz, m.id);
for (const y of ys.items) assertQuizValid(y.quiz, y.id);
for (const p of cls.passages) assertQuizValid(p.quiz, p.id);

const allKnowledgeIds = new Set([
  ...found.items.map((x) => x.id),
  ...herbs.herbs.map((x) => x.id),
  ...formulas.formulas.map((x) => x.id),
  ...acus.acupoints.map((x) => x.id),
  ...acurx.prescriptions.map((x) => x.id),
  ...tuina.manipulations.map((x) => x.id),
  ...tuina.sequences.map((x) => x.id),
  ...ys.items.map((x) => x.id),
  ...cls.passages.map((x) => x.id),
]);

for (const ch of curr.chapters) {
  const seenInChapter = new Set();
  for (const id of ch.itemIds) {
    assert(allKnowledgeIds.has(id), `Chapter ${ch.id} references missing itemId: ${id}`);
    assert(!seenInChapter.has(id), `Chapter ${ch.id} has duplicate itemId: ${id}`);
    seenInChapter.add(id);
  }
}

for (const h of herbs.herbs) {
  for (const inc of h.incompatibilities ?? []) {
    for (const tid of inc.targetHerbIds) {
      assert(
        herbIds.has(tid),
        `Herb ${h.id} incompatibility references missing targetHerbId: ${tid}`
      );
    }
  }
}
for (const f of formulas.formulas) {
  assertCleanText(f.songMnemonic, `${f.id}.songMnemonic`);
  const seenComp = new Set();
  for (const c of f.composition) {
    assert(herbIds.has(c.herbId), `Formula ${f.id} references missing herbId: ${c.herbId}`);
    assert(!seenComp.has(c.herbId), `Formula ${f.id} has duplicate composition herbId: ${c.herbId}`);
    seenComp.add(c.herbId);
  }
  for (const d of f.distractorHerbIds) {
    assert(herbIds.has(d), `Formula ${f.id} references missing distractor herbId: ${d}`);
    assert(!seenComp.has(d), `Formula ${f.id} distractor ${d} overlaps with composition!`);
  }
}

const acuById = new Map(acus.acupoints.map((x) => [x.id, x]));
for (const p of acurx.prescriptions) {
  assertCleanText(p.songMnemonic, `${p.id}.songMnemonic`);
  for (const id of [...p.mainPointIds, ...p.auxPointIds, ...p.distractorPointIds]) {
    assert(acuIds.has(id), `AcuPrescription ${p.id} references missing acupoint: ${id}`);
  }
  if (p.isPregnantCase) {
    for (const id of [...p.mainPointIds, ...p.auxPointIds]) {
      const point = acuById.get(id);
      const isPregForbidden = point?.contraindication?.tags?.some((t) => t.includes('孕妇'));
      assert(
        !isPregForbidden,
        `Pregnant-safe AcuPrescription ${p.id} must not include pregnancy-contraindicated acupoint ${id}`
      );
    }
  }
}

const cardIds = assertPrefixAndUnique(syn.cards, 'card_', 'synergies.json(cards)');
assertPrefixAndUnique(syn.synergies, 'syn_', 'synergies.json(synergies)');
assertPrefixAndUnique(syn.tabooCombos, 'taboo_', 'synergies.json(tabooCombos)');
assertPrefixAndUnique(syn.enemies, ['enemy_', 'boss_'], 'synergies.json(enemies)');
assertPrefixAndUnique(syn.auditTickets, 'audit_', 'synergies.json(auditTickets)');
for (const card of syn.cards) {
  assertCleanText(card.desc, `${card.id}.desc`);
  assert(
    allKnowledgeIds.has(card.knowledgeId),
    `RogueCard ${card.id} references missing knowledgeId: ${card.knowledgeId}`
  );
  if (card.track === 'acupuncture') {
    assert.equal(
      card.thermalNature,
      'neutral',
      `Acupoint card ${card.id} must have neutral thermalNature (bidirectional regulation)`
    );
  }
}
for (const rule of syn.synergies) {
  for (const cid of rule.cardIds) {
    assert(cardIds.has(cid), `Synergy ${rule.id} references missing cardId: ${cid}`);
  }
}
for (const taboo of syn.tabooCombos) {
  for (const cid of taboo.cardIds) {
    assert(cardIds.has(cid), `TabooCombo ${taboo.id} references missing cardId: ${cid}`);
  }
}
for (const ticket of syn.auditTickets) {
  assertCleanText(ticket.itemsText, `${ticket.id}.itemsText`);
  assertCleanText(ticket.explanation, `${ticket.id}.explanation`);
  for (const kid of ticket.relatedKnowledgeIds) {
    assert(
      allKnowledgeIds.has(kid),
      `AuditTicket ${ticket.id} references missing relatedKnowledgeId: ${kid}`
    );
  }
}
for (const c of cases.cases) {
  assertCleanText(c.chiefComplaint, `${c.id}.chiefComplaint`);
  for (const rel of c.relatedKnowledgeIds) {
    assert(allKnowledgeIds.has(rel), `ClinicalCase ${c.id} references missing knowledgeId: ${rel}`);
  }
}

console.log(
  `[verify] Static JSON & Content Rules OK: ${allKnowledgeIds.size} knowledge items, ${herbs.herbs.length} herbs, ${formulas.formulas.length} formulas, ${acus.acupoints.length} acupoints, ${syn.cards.length} cards, ${syn.synergies.length} synergies, ${syn.auditTickets.length} audit slips, ${cases.cases.length} cases.`
);

// 2. Compile Storage Layer & Execute Backward-Compatibility Save Migration Regression Tests
const tmpOutDir = path.join(rootDir, 'node_modules', '.tmp', 'verify-storage');
fs.rmSync(tmpOutDir, { recursive: true, force: true });

execSync(
  `npx tsc --ignoreConfig src/storage/archiveCodec.ts src/storage/migration.ts src/storage/dateUtils.ts src/types/save.ts src/engine/timeGuard.ts --target es2022 --module esnext --moduleResolution bundler --outDir "${tmpOutDir}" --skipLibCheck`,
  { cwd: rootDir, stdio: 'inherit' }
);

// Rewrite extensionless relative imports in emitted JS for direct Node ESM execution
for (const subdir of ['storage', 'types', 'engine']) {
  const dirPath = path.join(tmpOutDir, subdir);
  if (!fs.existsSync(dirPath)) continue;
  for (const file of fs.readdirSync(dirPath)) {
    if (!file.endsWith('.js')) continue;
    const full = path.join(dirPath, file);
    const patched = fs
      .readFileSync(full, 'utf8')
      .replace(/from '(\.\.?\/[^']+)'/g, (m, p1) => (p1.endsWith('.js') ? m : `from '${p1}.js'`));
    fs.writeFileSync(full, patched, 'utf8');
  }
}

const codecMod = await import(
  pathToFileURL(path.join(tmpOutDir, 'storage', 'archiveCodec.js')).href
);
const migMod = await import(
  pathToFileURL(path.join(tmpOutDir, 'storage', 'migration.js')).href
);
const timeGuardMod = await import(
  pathToFileURL(path.join(tmpOutDir, 'engine', 'timeGuard.js')).href
);

// Test A: Legacy v2.0.0 JSON Save -> v3.0.0 SaveDataV3 lossless migration
const legacyV2Save = {
  version: '2.0.0',
  player: {
    globalRank: 3,
    globalExp: 510,
    gold: 275,
    streakDays: 6,
    lastCheckIn: '2026-11-28',
  },
  tracks: {
    foundation: { unlocked: true, level: 3, exp: 260 },
    herbal: { unlocked: true, level: 2, exp: 140 },
    acupuncture: { unlocked: true, level: 2, exp: 110 },
    tuina: { unlocked: false, level: 0, exp: 0 },
    yangsheng: { unlocked: false, level: 0, exp: 0 },
    classics: { unlocked: false, level: 0, exp: 0 },
  },
  abilities: {
    unlockedSkills: ['skill_herb_eliminate', 'skill_free_pulse'],
    unlockedChapters: ['foundation_basic_1', 'foundation_diag_2', 'herbal_bencao_1'],
  },
  mastery: {
    herb_guizhi: { track: 'herbal', correct: 3, wrong: 0, nextReview: '2026-12-05' },
    acu_st36: { track: 'acupuncture', correct: 1, wrong: 1, nextReview: '2026-11-29' },
  },
};

const fixedNow = 1764412800000;
const migratedFromV2Json = codecMod.parseImportedSave(JSON.stringify(legacyV2Save), fixedNow);

assert.equal(migratedFromV2Json.version, '3.0.0');
assert.equal(migratedFromV2Json.meta.lastActiveTimestamp, fixedNow);
assert.equal(migratedFromV2Json.meta.lastNtpSyncTimestamp, 0);
assert.equal(migratedFromV2Json.player.gold, 275);
assert.equal(migratedFromV2Json.player.globalRank, 3);
assert.equal(migratedFromV2Json.tracks.herbal.unlocked, true);
assert.equal(migratedFromV2Json.tracks.acupuncture.level, 2);
assert.equal(migratedFromV2Json.clinic.level, 1);
assert.equal(migratedFromV2Json.clinic.facilities.pharmacy.level, 1);
assert.equal(migratedFromV2Json.clinic.facilities.acuRoom.level, 1);
assert(migratedFromV2Json.mastery.herb_guizhi.score > 60, 'v2 mastery score must be derived > 60');
assert.equal(migratedFromV2Json.mastery.herb_guizhi.nextReview, '2026-12-05');
assert.equal(migratedFromV2Json.governance.reputation, 100, 'legacy v2 save must default reputation to 100');
assert.equal(migratedFromV2Json.governance.isSuspended, false, 'legacy v2 save must not be suspended');
assert.equal(migratedFromV2Json.governance.meritPoints, 0);
assert.deepEqual(migratedFromV2Json.abilities.unlockedCases, []);
assert.deepEqual(migratedFromV2Json.abilities.synergySolvedCases, []);

// Test B: Legacy TCM_SAVE_V2:<base64> token -> v3.0.0 SaveDataV3 lossless migration
const v2Base64Token = `TCM_SAVE_V2:${Buffer.from(JSON.stringify(legacyV2Save), 'utf8').toString('base64')}`;
const migratedFromV2Base64 = codecMod.parseImportedSave(v2Base64Token, fixedNow);
assert.equal(migratedFromV2Base64.version, '3.0.0');
assert.deepEqual(migratedFromV2Base64.abilities.unlockedSkills, [
  'skill_herb_eliminate',
  'skill_free_pulse',
]);

// Test C: v3.0.0 Base64 round-trip, fresh clinic facilities, & filename format check
const v3Fresh = migMod.createInitialSaveData(fixedNow);
assert.equal(v3Fresh.clinic.facilities.herbGarden.level, 1);
assert.equal(v3Fresh.clinic.facilities.pharmacy.level, 0);
const v3Encoded = codecMod.exportSaveToBase64(v3Fresh);
assert(v3Encoded.startsWith('TCM_SAVE_V3:'));
const v3Decoded = codecMod.parseImportedSave(v3Encoded, fixedNow);
assert.deepEqual(v3Decoded, v3Fresh);

const fname = codecMod.getDefaultSaveFilename(new Date(2026, 10, 29));
assert.equal(fname, 'tcm-apprentice-save-20261129.json');

// Test D: Anti-tamper NTP timeGuard assertions
const syncedOk = timeGuardMod.evaluateTimeIntegrity(v3Fresh, {
  status: 'synced',
  nowMs: fixedNow + 120_000,
  todayStr: '2026-11-29',
  source: 'TimeAPI (公共 NTP)',
  skewMs: 1200,
  syncedAtMs: fixedNow + 120_000,
});
assert.equal(syncedOk.canSettleTimeRewards, true);
assert.equal(syncedOk.rollbackDetected, false);
assert.equal(syncedOk.localClockSkewDetected, false);

const offlineBlocked = timeGuardMod.evaluateTimeIntegrity(v3Fresh, {
  status: 'offline',
  nowMs: fixedNow + 86_400_000,
  todayStr: '2026-11-30',
  source: 'local-unverified',
  skewMs: 0,
  syncedAtMs: 0,
});
assert.equal(offlineBlocked.canSettleTimeRewards, false, 'offline clock must block time-sensitive rewards');

const rollbackBlocked = timeGuardMod.evaluateTimeIntegrity(v3Fresh, {
  status: 'synced',
  nowMs: fixedNow - 300_000,
  todayStr: '2026-11-29',
  source: 'TimeAPI (公共 NTP)',
  skewMs: 0,
  syncedAtMs: fixedNow - 300_000,
});
assert.equal(rollbackBlocked.rollbackDetected, true);
assert.equal(rollbackBlocked.canSettleTimeRewards, false, 'clock rollback must block settlement');

const skewWarn = timeGuardMod.evaluateTimeIntegrity(v3Fresh, {
  status: 'synced',
  nowMs: fixedNow + 60_000,
  todayStr: '2026-11-29',
  source: 'TimeAPI (公共 NTP)',
  skewMs: 12 * 60_000,
  syncedAtMs: fixedNow + 60_000,
});
assert.equal(skewWarn.canSettleTimeRewards, true);
assert.equal(skewWarn.localClockSkewDetected, true);
assert.equal(timeGuardMod.advanceMonotonicTimestamp(fixedNow, fixedNow - 5000), fixedNow);
assert.equal(timeGuardMod.advanceMonotonicTimestamp(fixedNow, fixedNow + 5000), fixedNow + 5000);

// 3. Verify Daily Share Shanghan Lun Quotes & WeChat QR Asset
assert(
  Array.isArray(cls.shanghanQuotes) && cls.shanghanQuotes.length >= 15,
  'classics.json must provide at least 15 authentic Shanghan Lun daily quotes'
);
const seenShanghanIds = new Set();
for (const sq of cls.shanghanQuotes) {
  assert(sq.id && !seenShanghanIds.has(sq.id), `Duplicate or missing shanghanQuote id: ${sq.id}`);
  seenShanghanIds.add(sq.id);
  assert(sq.clauseLabel && sq.quote && sq.commentary, `Incomplete shanghanQuote entry: ${sq.id}`);
}

const qrAssetPath = path.join(rootDir, 'src', 'assets', 'wechat-exchange-qr.jpg');
assert(fs.existsSync(qrAssetPath), 'Missing WeChat exchange QR asset: src/assets/wechat-exchange-qr.jpg');
assert(fs.statSync(qrAssetPath).size > 10_000, 'WeChat QR asset file appears truncated or empty');

const dailyShareSrc = fs.readFileSync(path.join(rootDir, 'src', 'engine', 'dailyShare.ts'), 'utf8');
assert(
  dailyShareSrc.includes('https://shouchengcheng.github.io/tcm-apprentice/'),
  'dailyShare.ts must define canonical OFFICIAL_GAME_URL fallback'
);

console.log(
  `[verify] Backward-compatibility migration & Daily Share OK: ${cls.shanghanQuotes.length}《伤寒论》curated quotes, v2.0.0 JSON, TCM_SAVE_V2 Base64, v3.0.0 round-trip, and WeChat QR verified!`
);

// 4. Verify Lazy-Loaded Full Classics Library Datasets (public/data/library/)
const sh398 = readJson('public/data/library/shanghan_398.json');
assert.equal(sh398.total, 398, 'shanghan_398.json must contain all 398 Song-edition clauses');
assert.equal(sh398.clauses.length, 398);
assert.equal(sh398.clauses[0].clauseNumber, 1);
assert.equal(sh398.clauses[397].clauseNumber, 398);

const jfFull = readJson('public/data/library/jingfang_full.json');
assert(jfFull.total >= 250, `jingfang_full.json must contain >= 250 formulas, got ${jfFull.total}`);
assert.equal(jfFull.formulas.length, jfFull.total);

const bcIdx = readJson('public/data/library/bencao_index.json');
assert(bcIdx.total >= 1600, `bencao_index.json must contain >= 1600 Bencao Gangmu entries, got ${bcIdx.total}`);
assert.equal(bcIdx.departments.length, 16, 'bencao_index.json must cover all 16 departments of《本草纲目》');
let chunkSum = 0;
for (const dept of bcIdx.departments) {
  const chunk = readJson(`public/data/library/${dept.chunkFile}`);
  assert.equal(chunk.count, dept.count, `Chunk count mismatch for ${dept.key}`);
  assert.equal(chunk.items.length, dept.count);
  chunkSum += chunk.count;
}
assert.equal(chunkSum, bcIdx.total, 'Sum of 16 Bencao department chunks must equal index total');

console.log(
  `[verify] Lazy-Loaded Classics Library OK: 伤寒论 ${sh398.total} 条 | 标准经方 ${jfFull.total} 首 | 本草纲目 ${bcIdx.total} 味 (16 部全分片).`
);

// 5. Verify Student Study Guide Compendium is 100% synced with src/data/
execSync('node scripts/generate-study-guide.mjs --check', { cwd: rootDir, stdio: 'inherit' });
