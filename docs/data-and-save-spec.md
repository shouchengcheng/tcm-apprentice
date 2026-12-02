# 静态知识库与本地存档规范文档 (`data-and-save-spec.md`)

## 1. 本地存档数据结构规范 (`v3.0.0`)

- **LocalStorage 主键名**：`tcm_apprentice_save_v3`
- **导出 JSON 默认文件名**：`tcm-apprentice-save-YYYYMMDD.json`
- **导出 Base64 口令前缀**：`TCM_SAVE_V3:`（导入解析器同时兼容 `TCM_SAVE_V2:`、裸 Base64 与纯 JSON）

### 1.1 标准 `SaveDataV3` JSON 示例

```json
{
  "version": "3.0.0",
  "meta": {
    "lastActiveTimestamp": 1764412800000,
    "lastNtpSyncTimestamp": 1764412800000
  },
  "player": {
    "globalRank": 1,
    "globalExp": 0,
    "gold": 80,
    "streakDays": 0,
    "lastCheckIn": "2026-11-29"
  },
  "tracks": {
    "foundation": { "unlocked": true, "level": 1, "exp": 0 },
    "herbal": { "unlocked": false, "level": 0, "exp": 0 },
    "acupuncture": { "unlocked": false, "level": 0, "exp": 0 },
    "tuina": { "unlocked": false, "level": 0, "exp": 0 },
    "yangsheng": { "unlocked": false, "level": 0, "exp": 0 },
    "classics": { "unlocked": false, "level": 0, "exp": 0 }
  },
  "clinic": {
    "level": 1,
    "facilities": {
      "pharmacy": { "level": 0, "linkedTrack": "herbal" },
      "acuRoom": { "level": 0, "linkedTrack": "acupuncture" },
      "herbGarden": { "level": 1, "linkedTrack": "foundation" },
      "apprentice": { "level": 0, "linkedTrack": "yangsheng" }
    },
    "pendingGold": 0
  },
  "abilities": {
    "unlockedSkills": [],
    "unlockedChapters": ["foundation_basic_1"],
    "unlockedCases": [],
    "synergySolvedCases": []
  },
  "governance": {
    "reputation": 100,
    "isSuspended": false,
    "suspensionCount": 0,
    "probationWarning": false,
    "probationStartedDate": "",
    "meritPoints": 0,
    "consumables": {
      "hintScroll": 0,
      "appealParchment": 0
    },
    "totalGoldSunk": 0
  },
  "mastery": {
    "herb_guizhi": {
      "track": "herbal",
      "correct": 3,
      "wrong": 0,
      "score": 84,
      "nextReview": "2026-12-03"
    },
    "acu_st36": {
      "track": "acupuncture",
      "correct": 2,
      "wrong": 1,
      "score": 54,
      "nextReview": "2026-11-30"
    }
  }
}
```

---

## 2. 跨版本存档向下兼容迁移映射表

`src/storage/saveManager.ts` 与 `src/storage/migration.ts` 保证任何历史版本玩家升级后零数据丢失：

| 存档来源版本 | LocalStorage 键 / 口令头 | 迁移至 `v3.0.0` 时的自动补全与推导策略 |
| :--- | :--- | :--- |
| **v1.x 早期原型** | `tcm_apprentice_save_v1` | 将旧字段 `exp` / `coins` 映射至 `player.globalExp` / `player.gold`，初始化六脉、医馆、医政声誉（默认 `reputation: 100, isSuspended: false`）与默认首章 `foundation_basic_1` |
| **v2.0.0 正式版** | `tcm_apprentice_save_v2` / `TCM_SAVE_V2:` | 1. 完整保留 `player`、`tracks`、`abilities`；<br>2. 自动补全 `meta.lastActiveTimestamp = Date.now()` 与 `governance` 默认态（声誉 `100`、未封馆、消耗品归零）；<br>3. 自动补全 `clinic` 设施（若原存档已解锁 `herbal` / `acupuncture` 脉，自动赠送 `pharmacy.level = 1` / `acuRoom.level = 1`）；<br>4. 遍历旧 `mastery` 中无 `score` 的记录，通过 `deriveMasteryScoreFromCounts(correct, wrong)` 精确折算 `0~100` 初始熟练分并保留原 `nextReview` 日期 |
| **早期 v3.0.0 存档** | `tcm_apprentice_save_v3` / `TCM_SAVE_V3:` | 无损保留全部原有进度，对缺失 `governance` 的存档自动补全默认医政结构（`reputation: 100`, `isSuspended: false`, `meritPoints: 0`） |
| **未来 v3.x / v4.x** | 新增键名或字段 | 必须遵循根目录 [`AGENTS.md`](../AGENTS.md) 第 2 节规范，将 `tcm_apprentice_save_v3` 与 `TCM_SAVE_V3:` 纳入向下兼容回退链 |

---

## 3. 静态 JSON 知识库模块契约（`CC BY-NC-SA 4.0`）

所有静态题库位于 `src/data/`，严格对齐高等中医药院校规划教材与经典原著，无需改动任何 TypeScript 逻辑即可按 Schema 增补内容：

1. **`curriculum.json`**：配置 `globalRanks`（5 阶医衔）、`trackLevelExpThresholds`、`divisionGate`（分科门槛）、`tracksMeta`（六脉描述）、`chapters`（章节树及包含的 `itemIds` 数组）与 `skills`（百宝阁辅助秘技）。
2. **`foundation.json`**：通识、临床三基与中医执医高频理论词条（覆盖《中医基础理论》《中医诊断学》《中医临床“三基”训练·医师分册》及《中医执业医师资格考试通关题库》考纲，含 `term`, `definition`, `clinicalPearl`, `pairLeft`, `pairRight`, `quiz`）。
3. **`herbs.json`**：中药词条（含 `nature`, `flavors`, `meridians`, `efficacy`, `dosage`, `incompatibilities` 十八反/十九畏目标药 ID 列表与 `quiz`）。
4. **`formulas.json`**：方剂词条（含清·汪昂《汤头歌诀》原句 `songMnemonic`、`composition` 完整原方君臣佐使映射——支持同一君/臣/佐/使角色配置多味 `herbId`，以及 `distractorHerbIds` 干扰药 ID）。
5. **`acupoints.json`**：腧穴词条（含 `code`, `meridian`, `location`, `specialTags` 特定穴标签、`contraindication` 禁针/禁深刺/孕妇禁刺原因与 `quiz`）。
6. **`acu_prescriptions.json`**：针灸处方词条（含 `isPregnantCase`, `mainPointIds`, `auxPointIds`, `distractorPointIds`, `recommendedTechnique`, 经典针灸歌赋原典 `songMnemonic`）。
7. **`tuina.json`**：包含 `manipulations`（推拿基本手法要领禁忌）与 `sequences`（伤科理筋整复标准步骤数组）。
8. **`yangsheng.json`**：九种体质、药食同源与二十四节气调摄词条。
9. **`classics.json`**：`passages`（《黄帝内经》《伤寒论》《金匮要略》《温热论》《温病条辨》原典条文及 `sequenceChallenge` 卫气营血顺传排序）与 `shanghanQuotes`（供每日分享随机抽取的宋本《伤寒论》核心原文条文与经义按语）。
10. **`synergies.json`**：
    - `cards`：游方行医单味中药/单穴卡牌属性（腧穴卡统一 `thermalNature: "neutral"` 体现经穴双向良性调节）；
    - `synergies`：药对、配穴及跨科「针药并用」羁绊加成规则；
    - `tabooCombos`：同回合触发十八反自损反噬规则；
    - `enemies`：具象化寒/热/气郁/寒热错杂病机敌人与寒热误治属性（`mistreatNature`, `mistreatHeal`）；
    - `auditTickets`：极速审方官处方核验单（关联 `relatedKnowledgeIds`）。
11. **`cases.json`**：多模态临床问诊医案（四诊 `fourExams` 线索、候选证型 `syndromeOptions`、四大专科完整教材代表方 `modalities` 施治选项与跨学科 `synergyRules`）。

### 新增词条校验流程
向任意 JSON 添加新条目并将其 `id` 挂入 `curriculum.json` 对应章节或 `synergies.json` 后，运行：
```bash
npm run verify
```
脚本将自动核验所有跨文件 ID 外键引用、文本规范及全量典籍分片完整性。

---

## 4. 全量公有领域典籍懒加载库 (`public/data/library/`)

为在纯前端静态部署下支持千级古籍词条且不拖慢手机端首屏加载，全量公有领域原典由 [`scripts/build-library-data.mjs`](../scripts/build-library-data.mjs) 生成并存放于 `public/data/library/`，按需 `fetch` 懒加载：

1. **`shanghan_398.json`**：宋本《伤寒论》全书 **398 条**完整原文、篇目及六经分类，供「万卷藏书·伤寒论全本」检索及「每日分享」全书随机抽签使用。
2. **`jingfang_full.json`**：收录《伤寒论》**111 首经方**（含汉制剂量、方剂原文与煎服法）+ 清·汪昂《汤头歌诀》**171 首正方**（合计 **282 首**标准经方/名方，覆盖 20 大治法门类）。
3. **`bencao_index.json` + `bencao_chunks/*.json`**：收录明·李时珍《本草纲目》**全部 16 部共 1,690 种药材原典**（草、木、果、菜、谷、金石、虫、鳞、介、禽、兽、水、火、土、服器、人），按部拆分为 16 个分片文件按需加载，并对历史文献部类及古注有毒词条显式标注安全警示。
