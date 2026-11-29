# 杏林学徒 · TCM Apprentice (`tcm-apprentice`)

- **在线试玩（GitHub Pages）**：https://shouchengcheng.github.io/tcm-apprentice/

一款零后端依赖、内容与引擎四层解耦、深度适配桌面与手机触控体验的**中医题材纯前端文字教学游戏**。通过「每日晨课打卡、辨药速断、君臣组方、针灸配穴、120 秒极速审方官、医馆放置经营、游方卡牌羁绊构筑与多模态坐堂问诊」，引导学生从《中基》《中诊》通识底座循序渐进掌握多科中医知识。

## 核心玩法与设计特色

1. **高粘性四大进阶玩法矩阵**
   - **极速审方官（120 秒高压流水线）**：限时审阅汤剂与针灸处方单，精准揪出「十八反十九畏、妊娠禁刺禁药、神阙禁针、深刺气胸、寒热误治、乌附超量」，设有 70% 正判率防盲猜红线。
   - **轻度医馆放置经营（熟练度绑定型元游戏）**：基于本地时间戳差值自动结算百草园、抓药房、针灸堂、药童舍离线诊金；各科室效率直接挂钩教材熟练度，荒废复习将触发「药童险些抓错相反药」收益折损警报。
   - **Roguelike 行医卡牌构筑（游方平乱）**：游历五驿迎战具象化病机 BOSS，同回合打出 `麻黄+桂枝`、`合谷+太冲（开四关）`、`桂枝+风池（针药并用）` 激发十大经方配穴羁绊；误出相反药将遭反噬，寒热误治反助敌回血。
   - **坐堂问诊与多科协同**：消耗行动点施行望闻问切，先定证型再动态施治（支持单科过关，组合针药推食激发 S 级协同赏金）。

2. **教育平衡红线与存档向下兼容**
   - **严禁纯数值碾压知识**：金币与被动法器仅提供信息辅助或容错缓冲（如排二错项、审方延刻 +25s、每战易牌重抽 1 次、免费切脉），绝不替代中医真知。
   - **全版本存档无损兼容（`v3.0.0`）**：使用 `tcm_apprentice_save_v3` 存储，自动检测并无损迁移历史 `v2.0` / `v1.x` 本地进度，支持导出 `tcm-apprentice-save-YYYYMMDD.json` 与 `TCM_SAVE_V3:` Base64 口令。

## 架构与开发文档

- 开发规范与存档兼容守则：[`AGENTS.md`](./AGENTS.md)
- 四层解耦系统架构：[`docs/architecture.md`](./docs/architecture.md)
- 核心玩法与数值系统说明：[`docs/gameplay-and-systems.md`](./docs/gameplay-and-systems.md)
- `v3.0` 存档结构与静态 JSON 规范：[`docs/data-and-save-spec.md`](./docs/data-and-save-spec.md)

## 本地运行与校验

```bash
npm install          # 安装依赖
npm run dev          # 启动本地开发服务器
npm run verify       # 校验 11 个静态题库外键完整性与 v2->v3 存档向下兼容迁移
npm run lint         # 运行 oxlint 代码检查
npm run build        # 运行严格类型检查与生产静态构建 (输出至 dist/)
```

## 许可协议 (License)

- **项目源代码**：遵循 [MIT License](./LICENSE)
- **静态中医教材题库数据（`src/data/*.json`）**：遵循 [CC BY-NC-SA 4.0](./src/data/LICENSE.md)
