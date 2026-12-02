/**
 * Deterministic Study Guide Generator & Sync Checker
 * Reads all static TCM knowledge datasets (`src/data/*.json`) and classics library metadata
 * (`public/data/library/`) to build `docs/study-guide-compendium.md` for student study & review.
 *
 * Usage:
 *   node scripts/generate-study-guide.mjs          # Write/update docs/study-guide-compendium.md
 *   node scripts/generate-study-guide.mjs --check  # Verify docs/study-guide-compendium.md is up to date
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function readJson(relPath) {
  return JSON.parse(fs.readFileSync(path.join(rootDir, relPath), 'utf8'));
}

function escCell(val) {
  if (val === null || val === undefined) return '—';
  return String(val)
    .replace(/\r?\n/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

export function renderStudyGuideMarkdown() {
  const curriculum = readJson('src/data/curriculum.json');
  const foundation = readJson('src/data/foundation.json');
  const herbs = readJson('src/data/herbs.json');
  const formulas = readJson('src/data/formulas.json');
  const acupoints = readJson('src/data/acupoints.json');
  const acuRx = readJson('src/data/acu_prescriptions.json');
  const tuina = readJson('src/data/tuina.json');
  const yangsheng = readJson('src/data/yangsheng.json');
  const classics = readJson('src/data/classics.json');
  const synergies = readJson('src/data/synergies.json');
  const cases = readJson('src/data/cases.json');

  const sh398 = readJson('public/data/library/shanghan_398.json');
  const jfFull = readJson('public/data/library/jingfang_full.json');
  const bcIdx = readJson('public/data/library/bencao_index.json');

  const herbById = Object.fromEntries(herbs.herbs.map((h) => [h.id, h]));
  const acuById = Object.fromEntries(acupoints.acupoints.map((a) => [a.id, a]));
  const foundById = Object.fromEntries(foundation.items.map((f) => [f.id, f]));

  const totalCoreItems =
    foundation.items.length +
    herbs.herbs.length +
    formulas.formulas.length +
    acupoints.acupoints.length +
    acuRx.prescriptions.length +
    tuina.manipulations.length +
    tuina.sequences.length +
    yangsheng.items.length +
    classics.passages.length;

  const lines = [];

  lines.push('# 《杏林学徒》中医教材、临床三基与执医核心知识复习总纲');
  lines.push('');
  lines.push(
    '> **自动同步说明**：本文档由 [`scripts/generate-study-guide.mjs`](../scripts/generate-study-guide.mjs) 直接基于 [`src/data/`](../src/data/) 全部权威题库与 [`public/data/library/`](../public/data/library/) 典籍索引确定性生成，供中医院校学生、规培医师与同道脱离游戏直接系统复习与考前速查。'
  );
  lines.push(
    '> **强制同步门禁**：凡新增或修订任何游戏内教材知识点、方剂、腧穴、审方单或医案，必须立即执行 `npm run docs:sync` 实时更新本文档，否则 `npm run verify` 将自动报错阻断。'
  );
  lines.push('');

  // Overview table
  lines.push('## 总览：当前收录知识规模');
  lines.push('');
  lines.push('| 知识模块 | 权威教材 / 典籍依据 | 当前收录规模 |');
  lines.push('| :--- | :--- | :--- |');
  lines.push(
    `| **通识、临床三基、执医考纲与易混案例** | 《中基》《中诊》《中医临床“三基”训练·医师分册》《中医执业医师资格考试通关题库》 | **${foundation.items.length} 条**（8 卷） |`
  );
  lines.push(
    `| **本草方药脉** | 《中药学》《中国药典》《方剂学》& 清·汪昂《汤头歌诀》 | **${herbs.herbs.length} 味饮片** + **${formulas.formulas.length} 首原方** |`
  );
  lines.push(
    `| **经络针灸脉** | 《经络腧穴学》《针灸治疗学》& 明·杨继洲《针灸大成》 | **${acupoints.acupoints.length} 个特定穴** + **${acuRx.prescriptions.length} 首辨证配穴** |`
  );
  lines.push(
    `| **推拿正骨脉** | 《推拿学》 | **${tuina.manipulations.length} 大手法** + **${tuina.sequences.length} 套理筋复位次序** |`
  );
  lines.push(
    `| **食疗养生脉** | 《中医养生学》& 王琦《中医体质分类与判定》 | **${yangsheng.items.length} 条**（九种体质全覆盖 + 药食节气） |`
  );
  lines.push(
    `| **医经经典脉** | 《内经》《伤寒论》《金匮要略》《温热论》《温病条辨》 | **${classics.passages.length} 篇精读** + **${classics.shanghanQuotes.length} 条日签** |`
  );
  lines.push(
    `| **临床实战沙盒** | 高压审方红线 & 多科协同坐堂医案 | **${synergies.auditTickets.length} 张审方单** + **${cases.cases.length} 则临床医案** |`
  );
  lines.push(
    `| **公有领域古籍典藏大库** | 宋本《伤寒论》/ 经方与《汤头歌诀》/ 明·李时珍《本草纲目》 | 伤寒论 **${sh398.total} 条** / 经方 **${jfFull.total} 首** / 本草 **${bcIdx.total} 味**（16 部） |`
  );
  lines.push('');
  lines.push(`**精编实训层核心词条总计：${totalCoreItems} 条**。`);
  lines.push('');
  lines.push('---');
  lines.push('');

  // Part 1: Foundation, Sanji, Exam, Pitfalls (grouped by curriculum chapters)
  lines.push('## 第一篇 · 通识底座、临床三基、执医考纲与易混案例');
  lines.push('');
  const foundationChapters = curriculum.chapters
    .filter((c) => c.track === 'foundation')
    .sort((a, b) => a.order - b.order);

  for (const ch of foundationChapters) {
    lines.push(`### ${ch.title}（${ch.itemIds.length} 条）`);
    lines.push(`> **依据/定位**：${ch.subtitle} — ${ch.summary}`);
    lines.push('');
    lines.push('| 词条 | 教材核心定义与考点 | 临床心法 / 易混速记 |');
    lines.push('| :--- | :--- | :--- |');
    for (const id of ch.itemIds) {
      const item = foundById[id];
      if (!item) continue;
      lines.push(
        `| **${escCell(item.term)}** | ${escCell(item.definition)} | ${escCell(item.clinicalPearl)}（速记：${escCell(item.pairLeft)} → ${escCell(item.pairRight)}） |`
      );
    }
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  // Part 2: Herbal & Formulas
  lines.push(`## 第二篇 · 本草方药脉（${herbs.herbs.length} 味核心饮片 + ${formulas.formulas.length} 首经典名方）`);
  lines.push('');
  lines.push('### 2.1 核心饮片性味归经与禁忌速查表');
  lines.push('');
  lines.push('| 药名 | 分类 | 四气五味 | 归经 | 核心功效 | 用量 | 禁忌与煎服红线 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const h of herbs.herbs) {
    const flavors = Array.isArray(h.flavors) ? h.flavors.join('、') : h.flavors;
    const meridians = Array.isArray(h.meridians) ? h.meridians.join('、') : h.meridians;
    lines.push(
      `| **${escCell(h.name)}** | ${escCell(h.category)} | ${escCell(h.nature)} · ${escCell(flavors)} | ${escCell(meridians)} | ${escCell(h.efficacy)} | ${escCell(h.dosage)} | ${escCell(h.caution)} |`
    );
  }
  lines.push('');

  lines.push('### 2.2 经方与名方君臣佐使及《汤头歌诀》');
  lines.push('');
  for (const f of formulas.formulas) {
    const roleMap = { jun: '君', chen: '臣', zuo: '佐', shi: '使' };
    const compStr = f.composition
      .map((c) => `${roleMap[c.role] ?? c.role}：**${herbById[c.herbId]?.name ?? c.herbId}**（${c.note}）`)
      .join('；');
    lines.push(`#### ${f.name}（${f.category} · 出处：${f.source}）`);
    lines.push(`- **功用主治**：${f.actions}；主治：${f.indications}`);
    lines.push(`- **君臣佐使**：${compStr}`);
    lines.push(`- **《汤头歌诀》**：${f.songMnemonic}`);
    lines.push(`- **配伍方解**：${f.analysis}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  // Part 3: Acupuncture
  lines.push(`## 第三篇 · 经络针灸脉（${acupoints.acupoints.length} 个特定要穴 + ${acuRx.prescriptions.length} 首辨证配穴）`);
  lines.push('');
  lines.push('### 3.1 高频特定穴定位、刺法与安全红线');
  lines.push('');
  lines.push('| 穴名（代码） | 归经 | 特定穴标签 | 精准定位 | 主治要点 | 刺灸法与禁忌红线 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- | :--- |');
  for (const a of acupoints.acupoints) {
    const tags = (a.specialTags ?? []).join('、') || '—';
    const taboo = a.contraindication
      ? `【红线】${a.contraindication.reason}`
      : '常规安全操作';
    lines.push(
      `| **${escCell(a.name)}** (${escCell(a.code)}) | ${escCell(a.meridian)} | ${escCell(tags)} | ${escCell(a.location)} | ${escCell(a.indications)} | ${escCell(a.needling)}；${escCell(taboo)} |`
    );
  }
  lines.push('');

  lines.push('### 3.2 辨证配穴标准处方与原典歌赋');
  lines.push('');
  for (const rx of acuRx.prescriptions) {
    const mains = rx.mainPointIds.map((id) => acuById[id]?.name ?? id).join('、');
    const auxs = rx.auxPointIds.map((id) => acuById[id]?.name ?? id).join('、');
    lines.push(
      `#### ${rx.name}（证型：${rx.syndrome}${rx.isPregnantCase ? ' · 妊娠安全专方' : ''}）`
    );
    lines.push(`- **主穴**：${mains} ｜ **配穴**：${auxs} ｜ **手法**：${rx.recommendedTechnique}`);
    lines.push(`- **经典歌赋**：${rx.songMnemonic}`);
    lines.push(`- **配穴方义**：${rx.explanation}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  // Part 4: Tuina
  lines.push(`## 第四篇 · 推拿正骨脉（${tuina.manipulations.length} 大手法 + ${tuina.sequences.length} 套理筋复位次序）`);
  lines.push('');
  lines.push('### 4.1 推拿基本手法要领与禁忌');
  lines.push('');
  lines.push('| 手法 | 分类 | 操作要领 | 适应症 | 骨伤禁忌 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- |');
  for (const m of tuina.manipulations) {
    lines.push(
      `| **${escCell(m.name)}** | ${escCell(m.category)} | ${escCell(m.keyPoints)} | ${escCell(m.indications)} | ${escCell(m.taboo)} |`
    );
  }
  lines.push('');

  lines.push('### 4.2 伤科理筋整复标准操作次序');
  lines.push('');
  for (const seq of tuina.sequences) {
    lines.push(`- **${seq.title}**：${seq.steps.map((s, idx) => `${idx + 1}. ${s}`).join(' → ')}（按语：${seq.explanation}）`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Part 5: Yangsheng
  lines.push(`## 第五篇 · 食疗养生脉（王琦九种体质 + 药食节气，共 ${yangsheng.items.length} 条）`);
  lines.push('');
  lines.push('| 名称 | 类别 | 核心特征 | 调摄原则 | 宜食 / 忌食与节气要点 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- |');
  for (const y of yangsheng.items) {
    const rec = Array.isArray(y.recommendedFoods) ? y.recommendedFoods.join('、') : '';
    const avd = Array.isArray(y.avoidFoods) ? y.avoidFoods.join('、') : '';
    lines.push(
      `| **${escCell(y.name)}** | ${escCell(y.category)} | ${escCell(y.traits)} | ${escCell(y.principle)} | 宜：${escCell(rec)}；忌：${escCell(avd)}；${escCell(y.solarTermTip)} |`
    );
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Part 6: Classics
  lines.push(`## 第六篇 · 医经经典脉（${classics.passages.length} 篇四大经典精读 + ${classics.shanghanQuotes.length} 条《伤寒论》日签）`);
  lines.push('');
  lines.push('### 6.1 四大经典精读原典');
  lines.push('');
  for (const p of classics.passages) {
    lines.push(`#### 《${p.book}》· ${p.system}`);
    lines.push(`> 原文：「${p.originalText}」`);
    lines.push(`- **经义释要**：${p.interpretation}`);
    lines.push(`- **临证应用**：${p.clinicalApplication}`);
    lines.push('');
  }

  lines.push('### 6.2 宋本《伤寒论》高频核心条文速览');
  lines.push('');
  lines.push('| 条号 / 篇目 | 原典经文 | 经义按语 |');
  lines.push('| :--- | :--- | :--- |');
  for (const q of classics.shanghanQuotes) {
    lines.push(`| ${escCell(q.clauseLabel)} | 「${escCell(q.quote)}」 | ${escCell(q.commentary)} |`);
  }
  lines.push('');
  lines.push('---');
  lines.push('');

  // Part 7: Clinical Audit Redlines & Consultation Cases
  lines.push(`## 第七篇 · 临床安全审方红线（${synergies.auditTickets.length} 单）与坐堂医案复盘（${cases.cases.length} 案）`);
  lines.push('');
  lines.push('### 7.1 高压审方红线要点速查');
  lines.push('');
  lines.push('| 编号 | 病证与患者 | 拟签处方 | 结论与红线类别 | 解析要点 |');
  lines.push('| :--- | :--- | :--- | :--- | :--- |');
  for (const t of synergies.auditTickets) {
    const verdict = t.shouldApprove
      ? '✓ 合规准予'
      : `✕ 驳回（${t.violationCategory ?? '违禁/误治'}）`;
    lines.push(
      `| \`${t.id}\` | ${escCell(t.patient)} · ${escCell(t.diagnosis)} | ${escCell(t.itemsText)} | **${escCell(verdict)}** | ${escCell(t.explanation)} |`
    );
  }
  lines.push('');

  lines.push('### 7.2 坐堂问诊多科协同医案复盘总览');
  lines.push('');
  for (const c of cases.cases) {
    const correctSyn = c.syndromeOptions.find((s) => s.isCorrect);
    lines.push(`#### ${c.title}（难度 ${'★'.repeat(c.difficulty)} · ${c.patientProfile.solarTerm}）`);
    lines.push(`- **主诉**：${c.chiefComplaint}`);
    if (correctSyn) {
      lines.push(`- **核心定证**：**${correctSyn.name}** — ${correctSyn.analysis}`);
    }
    if (c.contradictionChallenge) {
      lines.push(`- **辨假存真（矛盾指证）**：${c.contradictionChallenge.ahaReveal}`);
    }
    lines.push(`- **太医馆复盘按语**：${c.masterComment}`);
    lines.push('');
  }

  lines.push('---');
  lines.push('');

  // Part 8: Public Domain Classics Library Index
  lines.push('## 第八篇 · 全量公有领域古籍典藏库索引（`public/data/library/`）');
  lines.push('');
  lines.push(
    `除上述 ${totalCoreItems} 条精编实训考点外，游戏「万卷藏书」内还内置了按需懒加载的全量公有领域古籍库，支持多维检索：`
  );
  lines.push('');
  lines.push(`1. **宋本《伤寒论》全本**：共 **${sh398.total} 条**完整原文与六经篇目（\`public/data/library/shanghan_398.json\`）。`);
  lines.push(`2. **标准经方与名方大全**：共 **${jfFull.total} 首**（《伤寒论》111 首经方 + 清·汪昂《汤头歌诀》171 首正方，\`public/data/library/jingfang_full.json\`）。`);
  lines.push(
    `3. **明·李时珍《本草纲目》十六部全录**：共 **${bcIdx.total} 味药材**，覆盖全部 16 部（${bcIdx.departments.map((d) => `${d.name} ${d.count}`).join('、')}）。`
  );
  lines.push('');

  return lines.join('\n');
}

// Direct CLI execution
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const isCheck = process.argv.includes('--check');
  const outPath = path.join(rootDir, 'docs', 'study-guide-compendium.md');
  const generated = renderStudyGuideMarkdown();

  if (isCheck) {
    if (!fs.existsSync(outPath)) {
      console.error('[docs:check] Missing docs/study-guide-compendium.md! Run `npm run docs:sync`.');
      process.exit(1);
    }
    const existing = fs.readFileSync(outPath, 'utf8');
    if (existing !== generated) {
      console.error(
        '[docs:check] docs/study-guide-compendium.md is out of sync with src/data/! Run `npm run docs:sync` before committing.'
      );
      process.exit(1);
    }
    console.log('[docs:check] docs/study-guide-compendium.md is 100% synced with src/data/.');
  } else {
    fs.writeFileSync(outPath, generated, 'utf8');
    console.log(
      `[docs:sync] Generated docs/study-guide-compendium.md (${generated.split('\n').length} lines).`
    );
  }
}
