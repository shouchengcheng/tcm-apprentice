# 系统架构设计文档 (`architecture.md`)

## 1. 架构目标与核心约束

《杏林学徒》（`tcm-apprentice`）是一款**纯前端单页网页应用（SPA）**，零后端服务器依赖，可直接托管于 GitHub Pages 等任意静态资源平台或本地离线运行。

系统采用严格的**四层单向/解耦架构**，确保中医教学内容的持续扩充无需改动游戏引擎代码，同时保障移动端与桌面端的一致流畅体验。

```mermaid
flowchart TD
    subgraph Layer1["1. 表现层 (UI Layer · React 19 + Vanilla CSS)"]
        AppShell["AppShell (顶栏状态 + 桌面书签导航 / 手机固定底栏)"]
        HomeIdle["HomeView (晨课打卡 + 医馆放置账房 + 待温习队列)"]
        Tracks["TracksView & PracticeModal (六脉解锁 + 五类专项实训沙盒)"]
        Audit["AuditGameView (120秒极速审方官流水线)"]
        Rogue["RoguelikeView (游方平乱 · 卡牌构筑与羁绊战)"]
        Clinic["ClinicView (坐堂问诊 · 四诊 AP + 多科协同处方笺)"]
        Archive["CompendiumView & ShopSkillsView & SaveManageModal"]
    end

    subgraph Layer2["2. 核心引擎层 (Engine Layer · Pure TypeScript)"]
        Prog["progression.ts & skills.ts (双轨医阶/专科 EXP + 铜钱 + 辅助秘技)"]
        SRS["srs.ts (0-100 熟练度评分 + 艾宾浩斯间隔推进 + 逾期衰减计算)"]
        Mini["miniGames.ts (速断/配对/君臣组方/针灸配穴/次序推演 + 禁忌红线)"]
        Idle["idleClinic.ts (本地时间戳离线诊金结算 + 科室熟练度衰减绑定)"]
        AuditEng["prescriptionAudit.ts (极速审方出题洗牌 + 70% 防盲猜结算)"]
        RogueEng["roguelikeDeck.ts (五驿节点生成 + 药对/配穴/针药羁绊 + 十八反反噬)"]
        Consult["consultation.ts (四诊合参状态机 + 多科复合施治协同评定)"]
    end

    subgraph Layer3["3. 静态知识数据层 (Knowledge Layer · Static JSON · CC BY-NC-SA 4.0)"]
        Curr["curriculum.json"]
        Found["foundation.json"]
        Herb["herbs.json & formulas.json"]
        Acu["acupoints.json & acu_prescriptions.json"]
        Ext["tuina.json / yangsheng.json / classics.json"]
        Syn["synergies.json (卡牌/羁绊/十八反/病机BOSS/审方题单)"]
        Cases["cases.json (多模态临床医案)"]
    end

    subgraph Layer4["4. 持久化层 (Storage Layer · LocalStorage + Codec)"]
        SM["saveManager.ts (tcm_apprentice_save_v3 + 旧版键自动探测升级)"]
        Mig["migration.ts (v1/v2 -> v3.0.0 无损结构迁移与安全校验)"]
        Codec["archiveCodec.ts (JSON 文件 YYYYMMDD 导出 + Base64 跨代编解码)"]
    end

    Layer1 <-->|"GameContext 状态订阅与动作调用"| Layer2
    Layer2 <-- "只读类型化字典索引 (src/data/index.ts)" --> Layer3
    Layer2 <-->|"自动保存 / 离线时间戳恢复"| Layer4
```

---

## 2. 工程目录与模块职责表

```text
tcm-apprentice/
├── AGENTS.md                        # AI 与贡献者开发规范（含存档向下兼容铁律）
├── LICENSE                          # 源代码 MIT 开源协议
├── index.html                       # 入口 HTML（含安全区 viewport-fit=cover 与移动 WebApp 元标签）
├── vite.config.ts                   # 相对路径 base: './' 纯静态打包配置
├── scripts/
│   └── verify-integrity.mjs         # 静态题库外键完整性 & v2->v3 存档向下兼容自动化测试
├── docs/
│   ├── architecture.md              # 本架构设计文档
│   ├── gameplay-and-systems.md      # 核心玩法矩阵与数值系统文档
│   └── data-and-save-spec.md        # v3.0 存档契约、迁移规则与静态 JSON 规范
└── src/
    ├── types/
    │   ├── save.ts                  # SaveDataV3 (v3.0.0) 本地存档强类型接口
    │   ├── knowledge.ts             # 11 个静态 JSON 知识库与卡牌/审方类型定义
    │   └── engine.ts                # 沙盒会话、问诊状态机与结算单类型
    ├── data/                        # 【第3层：静态知识数据层 (CC BY-NC-SA 4.0)】
    │   ├── LICENSE.md               # 题库数据 CC BY-NC-SA 4.0 声明
    │   ├── curriculum.json          # 医阶、六脉定义、14 卷章节树、百宝阁辅助秘技
    │   ├── foundation.json          # 中基、中诊通识题库
    │   ├── herbs.json               # 中药性味归经、功效用量与十八反十九畏规则
    │   ├── formulas.json            # 经方时方君臣佐使组成与方歌
    │   ├── acupoints.json           # 十四经要穴定位、特定穴与禁针/妊娠禁忌
    │   ├── acu_prescriptions.json   # 针灸辨证主配穴、刺灸补泻与穴歌
    │   ├── tuina.json               # 推拿基本手法辨析与伤科理筋正骨次序
    │   ├── yangsheng.json           # 九种体质辨识、药食同源与二十四节气调摄
    │   ├── classics.json            # 四大经典条文释义与六经/卫气营血传变
    │   ├── synergies.json           # 游方卡牌库、10 大羁绊、十八反反噬、病机 BOSS 与极速审方题库
    │   ├── cases.json               # 坐堂问诊多模态临床医案库
    │   └── index.ts                 # 统一只读导出与 O(1) ID 哈希索引字典
    ├── storage/                     # 【第4层：持久化与向后兼容迁移层】
    │   ├── dateUtils.ts             # 本地日历 YYYY-MM-DD 工具函数
    │   ├── migration.ts             # v1.x / v2.0.0 -> v3.0.0 无损迁移与字段容错校验器
    │   ├── archiveCodec.ts          # tcm-apprentice-save-YYYYMMDD.json 与 Base64 编解码器
    │   ├── saveManager.ts           # tcm_apprentice_save_v3 读写及旧版键自动迁移
    │   ├── timeService.ts           # 多源公共 NTP 授时客户端（RTT/2 补偿 + performance.now() 单调锚定）
    │   └── libraryLoader.ts         # public/data/library/ 全量古籍分片懒加载与内存缓存器
    ├── engine/                      # 【第2层：纯函数核心引擎层】
    │   ├── skills.ts                # 分科门槛、辅助技能判定与医经全局增益计算
    │   ├── progression.ts           # 双轨经验升级、自动解锁章节与百宝阁交易
    │   ├── srs.ts                   # 艾宾浩斯复习间隔、0-100 熟练分衰减与科室效率折算
    │   ├── idleClinic.ts            # 医馆放置离线收益结算、科室扩建与荒疏折损警报
    │   ├── miniGames.ts             # 五类基础实训题目组装与实时配伍/针刺禁忌检测
    │   ├── prescriptionAudit.ts     # 120 秒极速审方官洗牌判定与 70% 防盲猜结算
    │   ├── roguelikeDeck.ts         # 五驿游方卡牌战斗、羁绊预览、十八反与寒热误治引擎
    │   ├── consultation.ts          # 坐堂问诊 AP 采集、定证与多科复合施治协同评分
    │   ├── dailyShare.ts            # 每日随机《伤寒论》经文抽取与公开游戏分享链接解析器
    │   ├── governance.ts            # 反通胀金币回收、医馆声誉封馆整顿（Game Over）与两段缓冲降级引擎
    │   ├── timeGuard.ts             # 纯函数防篡改时钟完整性校验（回拨拦截、离线保护、单调推进）
    │   └── libraryService.ts        # 全量古籍库（本草纲目 1690 / 经方 282 / 伤寒论 398）分页与检索纯函数
    ├── assets/
    │   └── wechat-exchange-qr.jpg   # 同行学术交流与问题建议微信二维码静态资源
    ├── context/
    │   ├── useGame.ts               # 全局状态 Context 接口与自定义 Hook
    │   └── GameContext.tsx          # 连接 Storage、60s 放置轮询与各引擎动作的状态容器
    ├── styles/
    │   ├── tokens.css               # 宣纸日间 (xuan) 与书斋夜读 (night) HSL 色彩令牌
    │   ├── base.css                 # 排版骨架、安全区顶栏与桌面/手机双态导航栏
    │   └── components.css           # 古籍双线框、处方笺、底部抽屉弹窗与防溢出流式网格
    └── views/                       # 【第1层：表现层视图】
        ├── HomeView.tsx             # 医馆大堂（晨课打卡 + 医馆放置账房 + 声誉义诊 + 错题预警 + 六脉榜）
        ├── TracksView.tsx           # 杏林分科修习馆
        ├── PracticeModal.tsx        # 五合一主动回忆小游戏沙盒弹窗
        ├── AuditGameView.tsx        # 极速审方官视图
        ├── RoguelikeView.tsx        # 游方平乱卡牌构筑视图
        ├── ClinicView.tsx           # 坐堂问诊室视图
        ├── CompendiumView.tsx       # 万卷藏书（精编图鉴 + 本草纲目 16 部 + 标准经方大全 + 伤寒论 398 条）
        ├── ShopSkillsView.tsx       # 杏林百宝阁（辅助秘技 + 可重复消耗锦囊）
        ├── SaveManageModal.tsx      # 度牒存档导入导出弹窗
        ├── SuspensionOverlay.tsx    # 太医署封馆整顿令（Game Over）与 5 题安全红线复馆考核弹窗
        └── DailyShareModal.tsx      # 每日《伤寒论》398条全本随机日签、游戏地址分享与同行交流二维码弹窗
```

> **双层懒加载架构**：核心教学数据保留在 `src/data/` 同步打包，确保首屏流畅；大规模公有领域古籍全集置于 `public/data/library/`（由 `scripts/build-library-data.mjs` 构建，含 `shanghan_398.json`、`jingfang_full.json`、`bencao_index.json` 及 16 个 `bencao_chunks/*.json`），经 `libraryLoader.ts` 按需 `fetch` 缓存，零首屏体积负担。

---

## 3. 响应式与移动端适配架构

- **导航自适应**：桌面端（`> 768px`）渲染古籍书签式横排主导航；手机端（`<= 768px`）自动切换为固定底栏（6 枚篆印字标按钮），配合 `env(safe-area-inset-bottom)` 避开全面屏手势条。
- **底部抽屉沙盒（Bottom Sheet）**：`PracticeModal`、`SaveManageModal` 与 `DailyShareModal` 在 `<= 680px` 视口下贴底展开（`max-height: 92dvh`），君臣佐使四药槽自适应重排为 `2 × 2` 网格，单屏即可同时观察药槽与百子药斗；二维码容器固定白底内衬确保暗黑夜读模式下扫码识别率 100%。
- **防溢出与防误缩放**：网格采用 `minmax(min(100%, 300px), 1fr)` 杜绝窄屏横向滚动条；输入框在小屏统一 `font-size: 16px` 阻止 iOS Safari 自动放大页面。

---

## 4. 持续集成与静态部署流水线

仓库配置了 [`.github/workflows/deploy.yml`](../.github/workflows/deploy.yml)：
1. 每次推送到 `main` 分支时，自动在 Ubuntu Node 22 环境执行：
   - `npm ci`
   - `npm run verify`（校验全部 JSON 外键引用与旧版存档向后兼容迁移）
   - `npm run lint`（`oxlint` 零警告零错误门禁）
   - `npm run build`（`tsc -b` 严格类型编译 + `vite build` 纯静态打包）
2. 通过 `actions/upload-pages-artifact` 与 `actions/deploy-pages` 自动发布至 GitHub Pages（`https://shouchengcheng.github.io/tcm-apprentice/`）。
