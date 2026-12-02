# AGENTS.md — 《杏林学徒》(tcm-apprentice) 开发与演进守则

本文档面向参与 `tcm-apprentice` 开发的 AI Coding Agents 与人类贡献者。在修改任何代码、扩展新玩法或调整数据结构前，**必须严格遵守本文件规定的「先出设计方案确认再编码」流程、架构边界、教材严谨性红线与存档向下兼容铁律**。

---

## 0. 新功能开发「先设计、确认后再编码」铁律（Mandatory Plan-First Workflow）

> **强制前置流程**：每当添加新功能、新玩法模式、新专业/题库模块或涉及核心机制与存档结构调整时，**严禁直接动手改代码**！必须严格执行以下三步闭环：

1. **先做架构与教学设计，输出 `Plan` 文档**
   - 在动手修改任何业务代码或静态数据前，先完成需求调研与系统设计，输出结构化的设计方案文档（如 `implementation_plan.md` 方案工件或 `docs/plans/` 下的设计草案）。
   - `Plan` 文档必须明确包含：
     - **功能目标与中医教学价值**：如何体现主动回忆/脚手架/多科协同，是否严格符合高等中医药院校规划教材与经典原著。
     - **四层解耦变更清单**：明确列出拟新增或修改的 `src/data/`、`src/engine/`、`src/storage/`、`src/views/` 文件及核心接口。
     - **存档向下兼容评估**：是否涉及 `SaveData` 字段变更，如何保证历史存档 `100%` 无损迁移。
     - **验证与回归测试计划**：静态交叉引用校验、单测及响应式 UI 验证项。
2. **等待用户审阅并明确确认**
   - 输出 `Plan` 文档后立即暂停编码，向用户展示设计要点与待决问题，**必须等待用户明确确认（确认/同意/Proceed）后，方可进入代码实现阶段**。
   - 若用户在评审中提出修改意见，须先更新 `Plan` 文档对齐共识，再开始编码。
3. **按确认方案实施并同步文档**
   - 严格按已确认的 `Plan` 执行代码修改、运行全套校验脚本，并同步更新 `docs/` 下的正式架构与玩法文档。

---

## 1. 核心设计与学术红线（不可逾越）

1. **严禁纯数值碾压知识（No Pay-to-Win / Stat-Crushing）**
   - 铜钱（`gold`）、医馆扩建（`clinic`）与百宝阁被动秘技（`unlockedSkills`）**只能提供「信息提示」或「容错缓冲」**（例如：筛除干扰项、展示归经提示、延长审方时间 +25s、每战免费重抽手牌 1 次、坐堂免费切脉、首次答错护连击）。
   - **严禁**设计“花金币直接跳过辨证过关”“堆叠攻击力无视十八反/寒热误治强杀病机 BOSS”或“无脑乱点也能拿高额审方连击奖”的机制。最终决定胜负与评级的唯一核心永远是玩家对中医理法方药穴知识的准确提取。
2. **中医教材与原典严谨性红线（Zero Fabricated Medical Content）**
   - 本项目用于中医教学辅助，所有中药性味归经、方剂君臣佐使组成、腧穴定位与特定穴归属、刺灸禁忌及经典条文引述，**必须严格依据全国高等中医药院校规划教材与历代权威原典（如《黄帝内经》《伤寒论》《金匮要略》《温热论》《温病条辨》《汤头歌诀》《针灸大成》）**。
   - **严禁**因题库缺味而私自篡改经方药物组成、张冠李戴经典出处或生造方名与顺口溜；若现有词库缺药/缺穴，必须先在 `herbs.json` / `acupoints.json` 中补齐真实词条后再行引用。
3. **四层解耦边界（Four-Layer Decoupling）**
   - `src/data/*.json`（静态知识层）：只存放纯 JSON 题库、医案、卡牌与课程配置，禁止混入运行时逻辑。
   - `src/engine/*.ts`（核心引擎层）：纯 TypeScript 领域函数，**严禁导入 React 组件、DOM API 或 `window.localStorage`**，确保引擎可独立在 Node 环境下做确定性单测。
   - `src/storage/*.ts`（持久化层）：唯一允许读写 `LocalStorage`（后续扩容可扩展 `IndexedDB`）、执行版本迁移与编解码 Base64/JSON 存档的模块。
   - `src/views/*.tsx` & `src/styles/*.css`（表现层）：负责响应式渲染与用户交互，通过 `useGame()` 调用引擎能力。

---

## 2. 存档向下兼容与版本迁移铁律（Mandatory Backward Compatibility）

> **强制要求**：任何后续功能扩展、字段新增、结构重构或版本升级（如 `v3.0.0 -> v3.1.0 -> v4.0.0`），**100% 必须兼容之前所有已发布版本的本地存储数据与导出存档**，绝不允许因发版导致老玩家进度丢失、白屏或导入报错！

每次涉及存档结构变更时，必须同步落实以下 5 项检查：

1. **历史 LocalStorage 键名链式回退读取（`src/storage/saveManager.ts`）**
   - 当前主存储键名为 `tcm_apprentice_save_v3`。
   - 若未来升级为 `v4` 新键名，必须在 `LEGACY_SAVE_STORAGE_KEYS` 顶部追加 `'tcm_apprentice_save_v3'`（保留 `v2`、`v1`），当新键为空时按从新到旧顺序自动探测旧键并无损迁移写入新键。
2. **防御式宽进严出迁移管道（`src/storage/migration.ts`）**
   - `migrateAndValidateSave(raw)` 必须兼容所有旧版 JSON 结构（`v1.x`、`v2.0.0`、`v3.0.0` 及未来版本）。
   - 新增顶层对象或子字段（例如 `v3.0` 新增的 `meta.lastActiveTimestamp`、`clinic`、`mastery[id].score`）在面对缺失该字段的旧存档时，**必须提供合理默认值或确定性推导函数**（如从 `correct`/`wrong` 推导初始 `score`，而非粗暴清零或抛错）。
   - 已解锁的专业（`tracks`）、章节（`unlockedChapters`）、被动技能（`unlockedSkills`）、铜钱与经验必须原样保留。
3. **多代 Base64 口令与 JSON 导入兼容（`src/storage/archiveCodec.ts`）**
   - `parseImportedSave(input)` 必须同时识别并解码所有历史前缀（`TCM_SAVE_V3:`、`TCM_SAVE_V2:`、裸 Base64 以及纯 JSON 文本）。
   - 默认导出的 JSON 文件命名格式固定为：`tcm-apprentice-save-YYYYMMDD.json`。
4. **静态 ID 稳定性约定**
   - `curriculum.json`、`herbs.json`、`acupoints.json` 等文件中的既有条目 `id`（如 `herb_guizhi`、`acu_st36`、`foundation_basic_1`）一旦发布即视为存档外键，**严禁随意重命名已发布的 ID**；如需废弃旧词条，在迁移器中映射或保留兼容。
5. **自动化验证脚本必跑**
   - 提交代码前必须运行 `npm run verify && npm run lint && npm run build`，确保旧版 `v2.0.0` 存档迁移断言与静态题库交叉引用校验全部通过。

---

## 3. 工程技术栈与响应式 UI 规范

- **构建栈**：Vite + React 19 + TypeScript (`strict: true`, `verbatimModuleSyntax: true`) + 原生 CSS 设计令牌（`tokens.css` / `base.css` / `components.css`）。不使用 TailwindCSS。
- **双主题适配**：所有颜色必须走 `tokens.css` 中定义的语义变量（如 `var(--bg-surface)`、`var(--cinnabar)`、`var(--text-primary)`），同时验证 `data-theme="xuan"`（宣纸日间）与 `data-theme="night"`（书斋夜读）下的对比度。
- **移动端优先（Mobile UI First-Class）**：
  - `<= 768px` 下采用固定底部六栏导航（`.nav-tabs`）+ 顶部双行紧凑状态栏，适配 `env(safe-area-inset-*)`。
  - 网格统一使用 `minmax(min(100%, ...), 1fr)` 严防 `360px` 窄屏横向溢出。
  - 弹窗（`.modal-sheet`）在 `<= 680px` 下自动转为 `92dvh` 底部抽屉（Bottom Sheet）。
  - 所有文本输入框（`input`, `textarea`）在移动端字号须 `>= 16px`，防止 iOS Safari 聚焦时自动放大页面。

---

## 4. 文档同步维护要求

所有架构设计、玩法规则、文本生产规范与数据契约文档统一维护在 [`docs/`](./docs/) 目录下：
- [`docs/architecture.md`](./docs/architecture.md)：四层解耦架构、目录职责与部署流水线说明。
- [`docs/gameplay-and-systems.md`](./docs/gameplay-and-systems.md)：六脉成长、极速审方官、医馆放置经营、游方卡牌羁绊与坐堂问诊机制详解。
- [`docs/data-and-save-spec.md`](./docs/data-and-save-spec.md)：`v3.0.0` 存档规范、向下兼容迁移表及 11 个静态 JSON 题库扩展指南。
- [`docs/content-authoring-rules.md`](./docs/content-authoring-rules.md)：**游戏文本与中医知识内容生产规范**（教材依据、零杜撰红线、ID 前缀契约、移动端字数与题目解析标准及自动化门禁）。
- [`docs/study-guide-compendium.md`](./docs/study-guide-compendium.md)：**学生教材与三基执医核心知识复习总纲**（由 `npm run docs:sync` 从 `src/data/` 实时同步生成，方便学生系统学习与考前复习）。

**规则**：每当新增玩法模块、调整经济公式或扩展存档/题库字段时，**必须在同一次提交中同步更新 `docs/` 下对应文档**；**每当向 `src/data/*.json` 新增或修改任何教材知识点、方剂、腧穴、审方单或医案时，必须立即运行 `npm run docs:sync` 实时同步 [`docs/study-guide-compendium.md`](./docs/study-guide-compendium.md)**（`npm run verify` 已内置强制防漂移门禁）；扩写题库与游戏文本前必须严格遵守 [`docs/content-authoring-rules.md`](./docs/content-authoring-rules.md)。

---

## 5. 常用开发与校验命令

```bash
npm install          # 安装依赖
npm run dev          # 启动本地开发服务器
npm run docs:sync    # 实时同步 src/data/ 全部教材知识到 docs/study-guide-compendium.md
npm run verify       # 运行静态题库引用完整性、复习总纲同步校验 & v2->v3 存档迁移回归测试
npm run lint         # 运行 oxlint 静态检查（要求 0 warnings, 0 errors）
npm run build        # 运行 tsc -b 严格类型检查与生产静态构建（输出至 dist/）
```

## 6. 开源与数据许可

- **源代码**：遵循 `MIT License`（详见根目录 [`LICENSE`](./LICENSE)）。
- **静态中医题库数据（`src/data/*.json`）**：遵循 `CC BY-NC-SA 4.0`（详见 [`src/data/LICENSE.md`](./src/data/LICENSE.md)）。
