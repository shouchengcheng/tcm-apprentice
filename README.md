# 杏林学徒 · TCM Apprentice (`tcm-apprentice`)

- **在线试玩（GitHub Pages）**：https://shouchengcheng.github.io/tcm-apprentice/

一款零后端依赖、内容与引擎四层解耦、深度适配桌面与手机触控体验的**中医题材纯前端文字教学游戏**。通过「每日晨课打卡、辨药速断、概念配对、君臣佐使组方、循经辨证配穴、理筋次序推演、多模态坐堂问诊」等主动回忆交互，帮助学习者从《中基》《中诊》通识底座循序渐进走向六脉兼修与临床综合辨治。

## 核心特性

1. **四大底层认知引擎**
   - **主动回忆（Active Recall）**：内置五大交互沙盒（辨识速断、矩阵配对、君臣组方台、针灸配穴台、正骨/传变排序），实时检测**十八反十九畏**与**神阙禁针/妊娠禁刺**红线。
   - **脚手架控制（Scaffolding）**：必修《通识底座脉》达标后开放「杏林分科」，支持自由用铜钱并行兼修本草、针灸、推拿、养生、医经，无职业排他锁死。
   - **间隔重复（Spaced Repetition）**：基于词条熟练度自动推进 `[1, 2, 4, 7, 15, 30]` 天复习窗口，答错词条立即进入当日待温习药签池。
   - **多科协同（Cross-Disciplinary Synthesis）**：坐堂问诊先四诊（消耗 AP）定证型，再动态渲染已解锁的所有专科治法；单科即可过关，组合「针药并用」「汤粥相资」「针推合参」激发 S 级评价与额外赏金。

2. **四层解耦架构**
   - **表现层 (`src/views/`, `src/styles/`)**：温润宣纸古籍日间风 + 书斋夜读深色模式一键切换。
   - **引擎层 (`src/engine/`)**：纯 TypeScript 编写的双轨数值结算器（总医阶 EXP + 专科专精 EXP + 铜钱）、SRS 调度器、禁忌校验器与问诊状态机。
   - **静态知识库 (`src/data/*.json`)**：9 大独立 JSON 模块（`curriculum`, `foundation`, `herbs`, `formulas`, `acupoints`, `acu_prescriptions`, `tuina`, `yangsheng`, `classics`, `cases`），零改代码即可扩充题库与医案。
   - **持久化层 (`src/storage/`)**：严格遵循 `v2.0.0` 本地存档规范，支持 **Base64 密文口令** 与 **标准 JSON 文件** 双格式导入导出及版本迁移校验。

## 本地运行与静态构建

```bash
# 安装依赖
npm install

# 启动本地开发服务器
npm run dev

# 类型检查与生产环境纯静态构建（产物位于 dist/）
npm run build
```
