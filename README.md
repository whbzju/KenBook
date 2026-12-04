# Ken

> **Don't compress great works. Expand them to your ken.**  
> **真正的知识绕不开原著——别让 AI 替你压缩，让它为你展开。**

**Ken**（*Ken Reader*）是一个站在顶尖作者肩膀上的**个性化精读阅读器与编译器**。

英文里的 **ken** 指「一个人的认知范围与理解视野」（*within your ken*），中文里也正好谐音「啃」——但凡真正想学懂一个有价值的领域，都绕不开原汁原味的精读。

---

## 为什么做 Ken：不压缩，而是为你展开

过去几年，几乎所有 AI 阅读工具都在做同一件事：**AI Summary（摘要压缩）**——把两小时的深度访谈压成 5 条要点，把一本沉淀十年的好书压成 3 分钟速览。

**用压缩来刷资讯没问题，但用压缩来学习真正有价值的知识，是一条错路。**

真正的知识从来不在几条干瘪的二手结论里，而在顶尖作者与实战派的论证脉络、分寸拿捏、边界条件和原汁原味的表达里。把过程压缩掉，往往也顺手把真正的理解一起压没了，只留下「我看过要点、我以为我懂了」的幻觉。

**Ken 的选择正好相反：不让 AI 替你压缩，而是让 AI 为你展开。**

- **原文 100% 原汁原味**：正文绝不删节、绝不改写，把主舞台完整留给真正优秀的人类作者与讲述者。
- **围绕你的认知边界展开（Expand to your ken）**：你已经熟悉的领域保持静默；对你陌生的专业术语、行业黑话、语境习语、人物典故、跨段呼应与完整译文，全部在编译期提前备好，阅读时零等待、按需展开。
- **极度克制的纸书审美**：借鉴 Kindle 与实体精注本的阅读哲学——暖纸 / 墨水 / 深夜三套低疲劳配色，界面自动退场；宽屏下采用**页边旁注（Marginalia）**，解释与译文静默呈现在右侧纸边，**绝不遮挡正文、零版面跳动**。
- **立体索引修补工作记忆**：自动编译章节论证大纲、核心 Quote 与全篇呼应脉络、概念定义回溯、人物与提及书目清单。
- **跨书个人词库复利**：在任意一期播客或一本书里点下 `✓ 已掌握`，该专业词即在全书房所有作品中自动静音，并持续反哺后续新材料的编译策略——越读越干净，越读越懂你。

---

## 演进路线

- **V1（当前核心）**：**YouTube 英文长视频字幕 → 精读电子书**（默认面向英语可顺读 + 正在系统学习投资/金融等专业领域的读者：专业词汇全标注、完整译文默认隐藏一触即出、时间戳原声同步与立体索引）。
- **V2（已预留统一数据契约与书卷版式）**：**英文科普原著 / 英文小说 → 精读电子书**（支持 EPUB / PDF / TXT 导入，书卷首字下沉排版、人物追踪与伏笔呼应）。

---

## 仓库结构

```text
KenBook/
├── README.md                          # 产品理念、Slogan 与快速启动
├── docs/
│   ├── PRD.md                         # 完整产品需求、交互规范与 EbookItem 数据契约
│   ├── AI_COMPILER_HARNESS.md         # 可插拔 AI Host（LLM API + Codex/Antigravity/Claude CLI）与质检门
│   └── IMPLEMENTATION_PLAN.md         # 面向 Codex / GPT 的 6 阶段工程执行蓝图
├── skills/
│   └── ken-compiler/
│       └── SKILL.md                   # 规范化编译 Skill / Prompt（API 与 Agent CLI 共用）
├── web/                               # 已验证的 React + Vite + TS 阅读器 UI 原型
│   └── src/
│       ├── components/                # LibraryView（我的书房）与 ReaderView（沉浸阅读 + 页边旁注）
│       ├── data/library.ts            # V1 播客（×2）与 V2 原著（×1）高保真示例数据
│       ├── hooks/useReadingStore.ts   # 主题/图层/进度/跨书词库状态管理
│       ├── styles/reader.css          # 暖纸 / 墨水 / 深夜三套出版级排版系统
│       └── types/ebook.ts             # V1/V2 统一的 EbookItem 核心数据契约
└── archive/
    └── legacy-v2-exam/                # 已废弃的早期 v2 历史归档（开发请勿参考）
```

---

## 快速体验当前 UI 原型

```bash
cd web
npm install
npm run dev
```

打开浏览器访问 `http://localhost:5173/` 即可体验：
- **我的书房**：浏览 2 期投资类 YouTube 长访谈样章 + 1 篇 V2 英文科普原著样章、导入入口与跨书个人词库/金句沉淀；
- **沉浸阅读**：悬停 `pod shop` 看右侧无遮挡页边旁注、点段左 `译` 看零跳动译文、按 `T` 切稳定左右双栏、按 `I` 开立体索引、点时间戳唤出底部原声条；
- **跨书词库联动**：在第 1 期把 `Sharpe ratio` 或 `drawdown` 标为 `✓ 已掌握`，返回书房打开第 2 期即可看到对应词条自动静音。

---

## 工程开发入口（给 Codex / GPT）

请按以下顺序阅读规范并从 Milestone 1 推进实现：
1. [docs/PRD.md](./docs/PRD.md) — 产品红线、交互规范与 `EbookItem` 数据契约；
2. [docs/AI_COMPILER_HARNESS.md](./docs/AI_COMPILER_HARNESS.md) — 后端可插拔 AI Host（LLM API + Agent CLI）与确定性质检门；
3. [skills/ken-compiler/SKILL.md](./skills/ken-compiler/SKILL.md) — 编译核心 Skill / Prompt 规范；
4. [docs/IMPLEMENTATION_PLAN.md](./docs/IMPLEMENTATION_PLAN.md) — 后端架构、API 契约、目录清单与各里程碑验收标准。
