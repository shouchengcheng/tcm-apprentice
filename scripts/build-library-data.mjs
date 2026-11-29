import fs from 'node:fs';
import path from 'node:path';

/**
 * ETL Builder for 《杏林学徒》 Public-Domain Classics Library
 * Generates lazy-loaded JSON datasets in public/data/library/:
 *  1. shanghan_398.json        — Song-edition《伤寒论》all 398 clauses
 *  2. jingfang_full.json       — 《伤寒论》111 classic formulas + 清·汪昂《汤头歌诀》200+ standard formulas
 *  3. bencao_index.json        — Searchable index of all 16 departments of 明·李时珍《本草纲目》
 *  4. bencao_chunks/*.json     — Per-department detail chunks (释名/气味/主治) for zero-bloat lazy loading
 */

const rootDir = process.cwd();
const rawDir =
  process.env.RAW_CLASSICS_DIR ||
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/8491695c-4e3f-4c41-9bb5-22a647bba408/scratch/raw_classics';
const outDir = path.join(rootDir, 'public', 'data', 'library');
const chunksDir = path.join(outDir, 'bencao_chunks');

fs.mkdirSync(chunksDir, { recursive: true });

const coreHerbsJson = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'data', 'herbs.json'), 'utf8')
);
const coreHerbByName = new Map(coreHerbsJson.herbs.map((h) => [h.name, h.id]));
const coreFormulasJson = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'data', 'formulas.json'), 'utf8')
);
const coreFormulaByName = new Map(
  coreFormulasJson.formulas.map((f) => [f.name.replace(/（.*）/, ''), f.id])
);
const classicsJson = JSON.parse(
  fs.readFileSync(path.join(rootDir, 'src', 'data', 'classics.json'), 'utf8')
);

function cleanWhitespace(str) {
  return String(str || '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n+/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function truncateText(str, maxLen) {
  const s = cleanWhitespace(str);
  if (s.length <= maxLen) return s;
  return `${s.slice(0, maxLen).replace(/[，、；：。]+$/, '')}……`;
}

// ============================================================================
// 1. Build shanghan_398.json (All 398 Song-edition《伤寒论》clauses)
// ============================================================================
function buildShanghan398() {
  const shText = JSON.parse(fs.readFileSync(path.join(rawDir, 'SH_text.json'), 'utf8'));
  const shRaw = fs
    .readFileSync(path.join(rawDir, '457-shanghanlun.txt'), 'utf8')
    .replace(/\r\n/g, '\n');

  // Map clause number -> exact Song-edition chapter title from 457-shanghanlun.txt
  const chapterByClause = new Map();
  const shParts = shRaw.split(/<篇名>/).slice(1);
  for (const part of shParts) {
    const firstNl = part.indexOf('\n');
    const title = part.slice(0, firstNl).trim();
    if (!title.startsWith('辨')) continue;
    const matches = part.matchAll(/(?:^|\n)(\d+)[．.]/g);
    for (const m of matches) {
      const num = Number(m[1]);
      if (Number.isInteger(num) && num >= 1 && num <= 398) {
        chapterByClause.set(num, title);
      }
    }
  }

  // Extract existing curated commentaries from classics.json shanghanQuotes by clause number
  const commentaryByClause = new Map();
  for (const q of classicsJson.shanghanQuotes ?? []) {
    const m = q.clauseLabel.match(/第\s*(\d+)\s*条/);
    if (m) {
      commentaryByClause.set(Number(m[1]), {
        category: q.category,
        commentary: q.commentary,
      });
    }
  }

  const SECTION_LABEL_MAP = {
    太阳: '辨太阳病脉证并治',
    阳明: '辨阳明病脉证并治',
    少阳: '辨少阳病脉证并治',
    太阴: '辨太阴病脉证并治',
    少阴: '辨少阴病脉证并治',
    厥阴: '辨厥阴病脉证并治',
    霍乱: '辨霍乱病脉证并治',
    阴阳: '辨阴阳易瘥后劳复病脉证并治',
  };

  const clauses = [];
  for (const [sectionKey, mapObj] of Object.entries(shText)) {
    for (const [numStr, rawClause] of Object.entries(mapObj)) {
      const clauseNumber = Number(numStr);
      const chapter =
        chapterByClause.get(clauseNumber) || SECTION_LABEL_MAP[sectionKey] || sectionKey;
      const cleaned = cleanWhitespace(rawClause)
        .replace(/。/g, '。')
        .replace(/\s+/g, '');
      const curated = commentaryByClause.get(clauseNumber);

      clauses.push({
        id: `sh_clause_${clauseNumber}`,
        clauseNumber,
        section: sectionKey,
        chapter,
        text: cleaned,
        ...(curated ? { category: curated.category, commentary: curated.commentary } : {}),
      });
    }
  }

  clauses.sort((a, b) => a.clauseNumber - b.clauseNumber);

  const output = {
    source: '汉·张仲景《伤寒论》（宋本 398 条全本，公有领域古籍）',
    total: clauses.length,
    sections: Object.keys(shText),
    clauses,
  };
  fs.writeFileSync(path.join(outDir, 'shanghan_398.json'), JSON.stringify(output), 'utf8');
  return output;
}

// ============================================================================
// 2. Build jingfang_full.json (《伤寒论》111 经方 + 清·汪昂《汤头歌诀》200+ 正方)
// ============================================================================
function buildJingfangFull() {
  const shTy = JSON.parse(fs.readFileSync(path.join(rawDir, 'SH_ty1.json'), 'utf8'));
  const ttRaw = fs
    .readFileSync(path.join(rawDir, '084-tangtougejue.txt'), 'utf8')
    .replace(/\r\n/g, '\n');

  // Parse Tangtou Gejue into map by normalized name
  const ttList = [];
  const ttByName = new Map();
  const ttBlocks = ttRaw.split(/<目录>/).slice(1);
  for (const blk of ttBlocks) {
    const nl = blk.indexOf('\n');
    const category = blk.slice(0, nl).trim();
    const nameMatch = blk.match(/<篇名>([^\n]+)/);
    if (!nameMatch || !category || !category.includes('之剂')) continue;
    const rawName = nameMatch[1].trim();
    const bodyMatch = blk.match(/属性：([\s\S]*)$/);
    if (!bodyMatch) continue;
    const rawBody = bodyMatch[1].trim();
    const cleanedBody = cleanWhitespace(rawBody);
    // Extract first couplet / song verse before parenthetical annotation
    const songLine = truncateText(
      cleanedBody.replace(/（[^）]{16,}）/g, '').replace(/\([^)]{16,}\)/g, ''),
      120
    );

    const entry = {
      name: rawName,
      category,
      source: '清·汪昂《汤头歌诀》',
      songMnemonic: songLine,
      originalNote: truncateText(cleanedBody, 240),
    };
    ttList.push(entry);
    ttByName.set(rawName, entry);
  }

  const formulas = [];
  const seenNames = new Set();

  // First add all 111《伤寒论》classic formulas with exact herb + dosage composition
  let idx = 1;
  for (const [name, data] of Object.entries(shTy)) {
    const normName = name.trim();
    seenNames.add(normName);
    const matchedTt =
      ttByName.get(normName) ||
      ttByName.get(normName.replace(/[汤散丸饮]$/, '')) ||
      null;

    const herbs = Object.entries(data['方'] || {}).map(([herbName, dosage]) => ({
      name: herbName,
      dosage: String(dosage || ''),
    }));
    const rawOrig = data['原文'] || {};
    const symptoms = (data['证']?.['体证'] || []).slice(0, 8);
    const pulses = (data['证']?.['脉证'] || []).slice(0, 4);

    formulas.push({
      id: `jf_sh_${String(idx++).padStart(3, '0')}`,
      name: normName,
      group: '伤寒论经方',
      category: matchedTt ? matchedTt.category : '《伤寒论》经方',
      source: '汉·张仲景《伤寒论》',
      herbs,
      originalComposition: cleanWhitespace(rawOrig['方剂原文'] || ''),
      usage: truncateText(rawOrig['服药原文'] || '', 160),
      indications:
        symptoms.length > 0
          ? `主症：${symptoms.join('、')}${pulses.length > 0 ? `；脉象：${pulses.join('、')}` : ''}`
          : truncateText((rawOrig['对应证原文'] || [])[0] || '', 140),
      songMnemonic: matchedTt ? matchedTt.songMnemonic : undefined,
      coreFormulaId: coreFormulaByName.get(normName),
    });
  }

  // Next add remaining《汤头歌诀》standard formulas across all 20 categories
  let ttIdx = 1;
  for (const tt of ttList) {
    // Skip if already covered by Shanghan Lun entry (e.g. 桂枝汤, 麻黄汤, 小柴胡汤)
    const alreadyExists =
      seenNames.has(tt.name) ||
      seenNames.has(`${tt.name}汤`) ||
      seenNames.has(`${tt.name}散`) ||
      seenNames.has(`${tt.name}丸`);
    if (alreadyExists) continue;
    seenNames.add(tt.name);

    formulas.push({
      id: `jf_tt_${String(ttIdx++).padStart(3, '0')}`,
      name: tt.name,
      group: '教材标准名方（汤头歌诀）',
      category: tt.category,
      source: tt.source,
      herbs: [],
      originalComposition: tt.originalNote,
      usage: '详参《方剂学》规划教材煎服法度。',
      indications: tt.songMnemonic,
      songMnemonic: tt.songMnemonic,
      coreFormulaId: coreFormulaByName.get(tt.name),
    });
  }

  const categories = Array.from(new Set(formulas.map((f) => f.category)));
  const output = {
    source: '汉·张仲景《伤寒论》111 经方 + 清·汪昂《汤头歌诀》标准正方全录（公有领域典籍）',
    total: formulas.length,
    shanghanCount: idx - 1,
    tangtouCount: ttIdx - 1,
    categories,
    formulas,
  };
  fs.writeFileSync(path.join(outDir, 'jingfang_full.json'), JSON.stringify(output), 'utf8');
  return output;
}

// ============================================================================
// 3. Build bencao_index.json & bencao_chunks/*.json (《本草纲目》全部十六部药材)
// ============================================================================
const DEPT_META = [
  { rawKey: '草', key: 'cao', label: '草部', historicalOnly: false },
  { rawKey: '木', key: 'mu', label: '木部', historicalOnly: false },
  { rawKey: '果', key: 'guo', label: '果部', historicalOnly: false },
  { rawKey: '菜', key: 'cai', label: '菜部', historicalOnly: false },
  { rawKey: '谷', key: 'gu', label: '谷部', historicalOnly: false },
  { rawKey: '金石', key: 'jinshi', label: '金石部', historicalOnly: false },
  { rawKey: '虫', key: 'chong', label: '虫部', historicalOnly: false },
  { rawKey: '鳞', key: 'lin', label: '鳞部', historicalOnly: false },
  { rawKey: '介', key: 'jie', label: '介部', historicalOnly: false },
  { rawKey: '禽', key: 'qin', label: '禽部', historicalOnly: true },
  { rawKey: '兽', key: 'shou', label: '兽部', historicalOnly: false },
  { rawKey: '水', key: 'shui', label: '水部', historicalOnly: true },
  { rawKey: '火', key: 'huo', label: '火部', historicalOnly: true },
  { rawKey: '土', key: 'tu', label: '土部', historicalOnly: true },
  { rawKey: '服器', key: 'fuqi', label: '服器部', historicalOnly: true },
  { rawKey: '人', key: 'ren', label: '人部', historicalOnly: true },
];

function extractTagSection(text, tagName) {
  const re = new RegExp(`【${tagName}】([\\s\\S]*?)(?=【[^】]+】|$)`);
  const m = text.match(re);
  return m ? cleanWhitespace(m[1]) : '';
}

function buildBencaoGangmu() {
  const bcRaw = fs
    .readFileSync(path.join(rawDir, '013-bencaogangmu.txt'), 'utf8')
    .replace(/\r\n/g, '\n');

  const parts = bcRaw.split(/<目录>/).slice(1);
  const indexItems = [];
  const chunksByDept = new Map();
  for (const d of DEPT_META) chunksByDept.set(d.key, []);

  let seq = 1;
  for (const block of parts) {
    const nl = block.indexOf('\n');
    const dirLine = block.slice(0, nl).trim();
    if (!dirLine.includes('\\')) continue;
    const [volPart, subPart] = dirLine.split('\\');
    if (subPart.startsWith('序例') || subPart.startsWith('百病主治药')) continue;

    const nameMatch = block.match(/<篇名>([^\n]+)/);
    if (!nameMatch) continue;
    const herbName = nameMatch[1].trim();
    if (!herbName) continue;

    // Normalize department rawKey
    let deptMeta = null;
    for (const d of DEPT_META) {
      if (subPart.startsWith(d.rawKey)) {
        deptMeta = d;
        break;
      }
    }
    if (!deptMeta) continue;

    const bodyMatch = block.match(/内容：([\s\S]*)$/);
    const body = bodyMatch ? bodyMatch[1] : block;

    const originMatch = body.match(/^\s*（([^）]{2,24})）/);
    const originNote = originMatch ? originMatch[1].trim() : '';
    const alias = truncateText(extractTagSection(body, '释名'), 100);
    const tasteNature = truncateText(extractTagSection(body, '气味'), 90);
    const indications = truncateText(extractTagSection(body, '主治'), 200);
    const isToxic = /大毒|剧毒|有毒/.test(tasteNature);
    const isHistoricalOnly = deptMeta.historicalOnly || isToxic;

    const id = `bc_${deptMeta.key}_${String(seq++).padStart(4, '0')}`;
    const coreHerbId = coreHerbByName.get(herbName);

    indexItems.push({
      id,
      name: herbName,
      deptKey: deptMeta.key,
      deptLabel: deptMeta.label,
      volume: `${volPart} · ${subPart}`,
      tasteNature: truncateText(tasteNature || '详参原典', 36),
      isHistoricalOnly,
      ...(coreHerbId ? { coreHerbId } : {}),
    });

    chunksByDept.get(deptMeta.key).push({
      id,
      name: herbName,
      deptKey: deptMeta.key,
      deptLabel: deptMeta.label,
      volume: `${volPart} · ${subPart}`,
      originNote,
      alias,
      tasteNature: tasteNature || '原典未单列气味，详参《本草纲目》集解。',
      indications: indications || truncateText(body, 180),
      isHistoricalOnly,
      ...(isToxic ? { toxicityNote: '古籍标注有毒/大毒，仅供文献考证学习，严禁自行服用！' } : {}),
      ...(coreHerbId ? { coreHerbId } : {}),
    });
  }

  const departments = DEPT_META.map((d) => ({
    key: d.key,
    label: d.label,
    count: chunksByDept.get(d.key).length,
    historicalOnly: d.historicalOnly,
    chunkFile: `bencao_chunks/${d.key}.json`,
  }));

  for (const [key, list] of chunksByDept.entries()) {
    fs.writeFileSync(
      path.join(chunksDir, `${key}.json`),
      JSON.stringify({ deptKey: key, count: list.length, items: list }),
      'utf8'
    );
  }

  const indexOutput = {
    source: '明·李时珍《本草纲目》（五十二卷十六部全录，公有领域古籍）',
    total: indexItems.length,
    departments,
    items: indexItems,
  };
  fs.writeFileSync(path.join(outDir, 'bencao_index.json'), JSON.stringify(indexOutput), 'utf8');
  return indexOutput;
}

const shOut = buildShanghan398();
const jfOut = buildJingfangFull();
const bcOut = buildBencaoGangmu();

const manifest = {
  version: '1.0.0',
  generatedAt: new Date().toISOString().slice(0, 10),
  shanghanTotal: shOut.total,
  jingfangTotal: jfOut.total,
  bencaoTotal: bcOut.total,
  bencaoDepartments: bcOut.departments,
};
fs.writeFileSync(path.join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');

console.log(
  `[build-library] Built public/data/library/: 伤寒论 ${shOut.total} 条 | 标准经方 ${jfOut.total} 首 (伤寒${jfOut.shanghanCount}+汤头${jfOut.tangtouCount}) | 本草纲目 ${bcOut.total} 味 (16部)`
);
