# 游戏文本与中医知识内容生产规范 (`content-authoring-rules.md`)

本文档固化《杏林学徒》（`tcm-apprentice`）全部静态 JSON 知识库、题库、方剂、腧穴、卡牌、审方单与临床医案的**文本编写标准、学术严谨性红线与自动化质检规则**。凡向 [`src/data/`](../src/data/) 新增或扩写任何内容，必须严格遵守本规范并通过 `npm run verify` 自动化门禁。

---

## 1. 学术严谨性与教材基准红线（Zero Fabrication）

本项目服务于中医教学与主动回忆训练，对学生和同道负学术责任：

1. **权威依据标准**
   - 基础与临床知识必须严格依据全国高等中医药院校「十三五 / 十四五」规划教材：《中医基础理论》《中医诊断学》《中药学》《方剂学》《经络腧穴学》《针灸治疗学》《推拿学》《中医养生学》、《中华人民共和国药典》，以及《中医临床“三基”训练·医师分册》（湖南科学技术出版社）与国家中医执业医师资格考试大纲（含西医诊断、传染病、《中医药法》《医师法》等法规）。
   - 经典原典与歌赋必须核对权威版本：宋本《伤寒论》、王冰本《黄帝内经·素问》、《金匮要略》、清·叶天士《温热论》、清·吴鞠通《温病条辨》、清·汪昂《汤头歌诀》、明·杨继洲《针灸大成》及历代经典针灸歌赋（《四总穴歌》《席弘赋》《玉龙歌》《八脉交会八穴歌》）。
2. **四条不可逾越的内容红线**
   - **红线一：严禁缺味代药凑方**。编写 `formulas.json` 时，组成必须与教材原方完全一致；若 `herbs.json` 缺少某味药，必须先在 `herbs.json` 与 `curriculum.json` 中补齐真实词条后再引用，严禁拿茯苓代杏仁、拿干姜代生姜、拿黄连代黄芩。
   - **红线二：严禁杜撰方名、穴名或顺口溜**。临床医案（`cases.json`）与针灸处方（`acu_prescriptions.json`）不得生造混搭方名或自编口诀；歌诀字段（`songMnemonic`）必须采用经典原典歌赋并注明出处。
   - **红线三：原典出处准确且注明校勘**。不得将《温热论》误标为《温病条辨》；如古本原文与现代教材表述存在演变（例如《素问》王冰本「热因寒用、寒因热用」与现代《中基》「热因热用、寒因寒用」），必须在释义中如实加注文献校勘说明。
   - **红线四：经穴双向调节与安全禁忌一致**。游方卡牌中所有腧穴卡（`track: "acupuncture"`）的 `thermalNature` 必须统一为 `"neutral"`，不得给腧穴硬贴寒热标签触发寒热误治；任何 `isPregnantCase: true` 的妊娠安全针灸方，其 `mainPointIds` 与 `auxPointIds` 严禁包含 `acupoints.json` 中标有「孕妇禁刺」的穴位。

---

## 2. 静态 ID 命名规范与不可变契约

已发布词条的 `id` 直接作为玩家本地存档（`SaveDataV3.mastery` 与 `unlockedChapters`）的外键，**一旦发布永久禁止重命名或删除**。新增条目必须严格遵循以下全小写下划线前缀约定：

| 静态 JSON 文件 | 对应数组字段 | 强制 ID 前缀 | 示例 |
| :--- | :--- | :--- | :--- |
| `foundation.json` | `items` | `found_` | `found_yy_01`, `found_bg_04` |
| `herbs.json` | `herbs` | `herb_` | `herb_guizhi`, `herb_zhimu` |
| `formulas.json` | `formulas` | `form_` | `form_baihutang`, `form_siwutang` |
| `acupoints.json` | `acupoints` | `acu_` | `acu_st36`, `acu_bl40` |
| `acu_prescriptions.json` | `prescriptions` | `acurx_` | `acurx_yaotong`, `acurx_xiexie` |
| `tuina.json` | `manipulations` / `sequences` | `tuina_` / `tuina_seq_` | `tuina_dianfa`, `tuina_seq_huainiushang` |
| `yangsheng.json` | `items` | `ys_` | `ys_shire`, `ys_xueyu`, `ys_tebing` |
| `classics.json` | `passages` / `shanghanQuotes` | `cls_` / `sh_quote_` | `cls_jg_02`, `sh_quote_18` |
| `synergies.json` | `cards` / `synergies` / `tabooCombos` / `enemies` / `auditTickets` | `card_` / `syn_` / `taboo_` / `enemy_`（或 `boss_`） / `audit_` | `card_zhimu`, `syn_baihu`, `audit_15` |
| `cases.json` | `cases` | `case_` | `case_yangming_baihu` |

---

## 3. 文风、标点与移动端可读性规范

1. **文风与标点**
   - 保持「宣纸古籍雅致风 + 现代教材临床精准表述」，避免网络流行语、戏谑口吻或模糊俗称。
   - 正文统一使用中文全角标点，引用古籍原文、证候关键词与方名强调统一使用中文直角引号 `「」` 或书名号 `《》`。
   - 剂量、穴位国际代码与现代度量单位使用半角数字与规范符号（如 `ST36`、`BL40`、`3~9g`、`0.5~1寸`）。
2. **移动端（`360px` 窄屏）文本长度建议**
   - 单选题题干（`quiz.stem`）：建议 `20~72` 字，清晰交代病机/症状/考点，不堆砌无关长句。
   - 单选题选项（`quiz.options[i]`）：建议 `4~38` 字，4 个选项长度尽量均衡，避免「最长选项即答案」的应试破绽。
   - 游方卡牌描述（`card.desc`）：建议 `<= 45` 字，明确说明主功与可触发羁绊或禁忌。
   - 极速审方单（`auditTicket.itemsText`）：采用「方名/治法：药味剂量（或穴位刺法）」紧凑格式，方便 120 秒高压速览。
3. **禁用占位符**
   - 严禁在任何面向用户的字段中残留 `TODO`、`TBD`、`FIXME`、`测试文案`、`待补充` 等占位字符串。

---

## 4. 主动回忆题目与解析编写标准

1. **四选一结构强制要求**：所有 `quiz` 块必须恰好包含 `4` 个非空选项，`answerIndex` 为 `0` 至 `3` 的整数。
2. **高质量临床干扰项**：严禁使用「以上皆对」「以上皆错」「纯属无稽之谈」等无效干扰项；干扰项必须取材于真实中医易错点（如：同名异方「四逆汤 vs 四逆散」、反治四法混淆、表实与表虚针刺补泻颠倒、十八反十九畏与妊娠禁针穴）。
3. **三段式解析（`explanation`）**：每条解析须说明 **「正确结论 + 中医理法依据 + 易错对比/禁忌提醒」**，确保学生答错一次即可真正掌握原理。

---

## 5. 跨文件联动与每日分享内容规则

1. **章节挂载闭环**：向 `foundation.json`、`herbs.json`、`formulas.json`、`acupoints.json`、`acu_prescriptions.json`、`tuina.json`、`yangsheng.json`、`classics.json` 新增词条后，必须将新 `id` 挂入 [`curriculum.json`](../src/data/curriculum.json) 对应章节的 `itemIds`（且不得重复挂载）。
2. **每日《伤寒论》分享条文规则**：`classics.json` 中的 `shanghanQuotes` 专供「每日分享」弹窗随机抽取，每条须满足：
   - `clauseLabel` 标注准确宋本《伤寒论》条号及篇目（或《伤寒杂病论·自序》）；
   - `quote` 为逐字核对的原典文字；
   - `commentary` 为精炼严谨的经义按语（`40~90` 字）。
3. **复习总纲实时同步铁律**：凡向 `src/data/*.json` 新增、修订或扩充任何教材知识点、中药、方剂、腧穴、推拿、养生、经典、审方单或临床医案，**必须立即运行 `npm run docs:sync`** 将最新内容实时同步输出至 [`docs/study-guide-compendium.md`](./study-guide-compendium.md)，方便学生随时查阅复习。

---

## 6. 自动化文本规则校验清单（`npm run verify`）

[`scripts/verify-integrity.mjs`](../scripts/verify-integrity.mjs) 已将上述可机检规则固化为 CI 阻断门禁，每次扩写内容后必须运行：

```bash
npm run docs:sync && npm run verify && npm run lint && npm run build
```

自动校验项包括：
- 全部静态 ID 唯一性与强制前缀校验；
- 全部 `quiz` 四选项、`answerIndex` 合法性及空串/占位符阻断校验；
- 方剂 `composition` 与 `distractorHerbIds` 外键及无重复校验；
- 妊娠安全针灸方（`isPregnantCase: true`）严禁含「孕妇禁刺」穴位校验；
- 全部腧穴游方卡 `thermalNature === 'neutral'` 校验；
- `curriculum.json` 章节 `itemIds` 无断链、无重复校验；
- 宋本《伤寒论》日签池、`synergies.json`、`cases.json` 全外键闭环与旧版存档迁移回归测试；
- [`docs/study-guide-compendium.md`](./study-guide-compendium.md) 与 `src/data/` 100% 实时同步校验（`generate-study-guide.mjs --check`）。
