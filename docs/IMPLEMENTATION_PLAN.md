# Ken (Ken Reader) Engineering Implementation Plan (For Codex / GPT Execution)

本文档是面向 **Codex / GPT** 的可直接执行工程蓝图。请先阅读 [PRD.md](./PRD.md)、[AI_COMPILER_HARNESS.md](./AI_COMPILER_HARNESS.md) 与 [skills/ken-compiler/SKILL.md](../skills/ken-compiler/SKILL.md)，再严格按本计划的 **Milestone 1 → Milestone 6** 顺序推进开发与验证。

> **重要红线**：
> 1. **严禁参考 `archive/legacy-v2-exam/` 中的任何内容**（那是已废弃的旧方案）。
> 2. **必须保留现有 `web/` 的视觉审美与交互手感**：暖纸/墨水/深夜三套配色、零工具栏浮空角标、《巴黎评论》式克制访谈排版、右侧无遮挡页边旁注（Marginalia）与零跳动译文体验。
> 3. **保持轻量化本地架构**：无需 Postgres / Redis / Docker / 用户登录鉴权系统，全部状态以原子写入的本地 JSON 落盘于 `data/`。

---

## 1. 目标目录结构与技术栈

```text
KenBook/
├── package.json                       # 根工作区脚本：同时启动 server + web、统一 build 与 test
├── .env.example                       # 可选 API Key 环境变量模板（OPENAI_API_KEY / ANTHROPIC_API_KEY / GEMINI_API_KEY）
├── docs/                              # 已定稿的产品、AI Harness 与执行文档
├── skills/ken-compiler/SKILL.md       # 唯一规范化编译 Prompt / Skill（供后端 API 与 CLI 共用）
├── shared/
│   └── types.ts                       # 前后端共享的 TypeScript 类型（EbookItem / Job / AIHostConfig / UserProfile）
├── server/                            # 新增：轻量 Node 22 + TypeScript + Fastify/Express 本地后端 (port 8787)
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                   # HTTP + SSE 服务入口
│       ├── store/
│       │   └── json-store.ts          # 原子文件读写（temp + rename），管理 data/library, data/user, data/jobs
│       ├── ingest/
│       │   ├── youtube.ts             # YouTube URL 解析 + yt-dlp / 纯 Node 双通道字幕抓取
│       │   └── subtitle-parser.ts     # .srt / .vtt / json3 / .txt 解析与语段预合并
│       ├── ai/
│       │   ├── types.ts               # AICompilerHost 统一接口
│       │   ├── factory.ts             # 按 settings.json 创建对应 Host 实例
│       │   ├── api-host.ts            # Mode A：OpenAI / Anthropic / Gemini / OpenAI-compatible 直连
│       │   ├── cli-host.ts            # Mode B：Codex CLI / Antigravity CLI / Claude CLI / Custom CLI 文件协议调用
│       │   └── mock-host.ts           # 测试用确定性 Mock Host
│       ├── compiler/
│       │   ├── prompt-loader.ts       # 读取 skills/ken-compiler/SKILL.md 并按阶段拼装指令
│       │   ├── validator.ts           # 确定性质检门（Zod + 原文 ≥92% 保真 + 引用完整性 + 无嵌套）
│       │   ├── pipeline.ts            # 短文单次编译 / 长文 Map-Reduce 编译 + 最多 2 轮自动修复
│       │   └── job-manager.ts         # 后台任务队列 + SSE 实时进度广播
│       ├── routes/
│       │   ├── library.ts             # /api/library, /api/books/:id
│       │   ├── import.ts              # /api/import/youtube, /api/import/file, /api/jobs/*
│       │   ├── user.ts                # /api/user/* (profile, mastered, starred, progress, prefs)
│       │   └── settings.ts            # /api/settings/ai, /api/settings/ai/test
│       └── __tests__/                 # Vitest 单元测试（字幕解析、质检门、修复环、CLI 文件协议）
└── web/                               # 现有 React + Vite + TS 阅读器前端 (port 5173, proxy /api -> 8787)
    └── src/
        ├── api/client.ts              # 封装所有后端 REST + SSE 调用
        ├── components/
        │   ├── LibraryView.tsx        # 升级：对接真实书库、导入任务进度卡片、设置入口
        │   ├── ReaderView.tsx         # 升级：对接后端持久化、真实 YouTube IFrame 音频同步、断点续读
        │   ├── ImportModal.tsx        # 拆分：支持 YouTube URL + 拖拽上传 .srt/.vtt/.txt + 编译选项
        │   ├── SettingsModal.tsx      # 新增：读者画像配置 + AI Host（API / Codex / AGY / Claude）切换与测试
        │   └── YouTubeAudioDock.tsx   # 新增：真实 YouTube IFrame 原声同步条（点击时间戳唤起）
        └── ...
```

---

## 2. 后端 REST & SSE API 契约

所有接口前缀 `/api`，统一返回 JSON（除 SSE 流外），错误统一返回 `{ error: string, details?: unknown }`。

### 2.1 书库与内容
- `GET /api/library`  
  返回所有书目摘要列表 `BookSummary[]`（含 `id, docType, title, subtitleZh, series, authors, durationOrLength, readingTime, addedAt, tags, totalTerms, remainingTerms`）。首次启动若 `data/library/` 为空，自动将现有 3 篇高保真样章写入作为初始书库。
- `GET /api/books/:id`  
  返回完整 `EbookItem` JSON。
- `DELETE /api/books/:id`  
  从 `data/library/` 删除对应书目。

### 2.2 导入与编译任务
- `POST /api/import/youtube`  
  Body: `{ url: string; domainHint?: string; hostOverride?: AIHostConfig }`  
  Response (`202`): `{ jobId: string }`
- `POST /api/import/file`  
  Body: `{ filename: string; content: string; docType?: 'transcript' | 'book'; title?: string; series?: string; authors?: string; domainHint?: string }`  
  支持 `.srt`, `.vtt`, `.txt`, `.md`。Response (`202`): `{ jobId: string }`
- `GET /api/jobs` / `GET /api/jobs/:jobId`  
  返回任务状态：`{ id, status, stage, progressPct, titleHint, bookId?, error?, logs[], createdAt, updatedAt }`。  
  `stage` 枚举：`'queued' | 'ingesting' | 'outlining' | 'compiling' | 'validating' | 'repairing' | 'completed' | 'failed'`。
- `GET /api/jobs/:jobId/events`  
  `Content-Type: text/event-stream`，实时推送每次阶段变更、分章进度与完成/失败事件。
- `POST /api/jobs/:jobId/retry`  
  复用已拉取的 `raw-source.json` 重新执行编译（无需重复下载 YouTube 字幕）。

### 2.3 用户画像与阅读状态
- `GET /api/user` → `{ profile: UserProfile, state: UserReadingState }`
- `PUT /api/user/profile` → 更新学习领域、熟悉领域、英语水位、标注偏好
- `PATCH /api/user/mastered` → `{ conceptKey: string, mastered: boolean }`（跨书持久化）
- `PATCH /api/user/starred` → `{ starKey: string, starred: boolean }`
- `PATCH /api/user/progress` → `{ bookId: string, progress: number, lastBlockId?: string }`
- `PATCH /api/user/prefs` → 局部更新 `ReaderPrefs`

### 2.4 AI Host 设置
- `GET /api/settings/ai` → 返回当前 `AIHostConfig`（**严禁返回明文 API Key**，仅返回环境变量名或 `hasKey: boolean`）
- `PUT /api/settings/ai` → 保存 `AIHostConfig` 至 `data/user/settings.json`
- `POST /api/settings/ai/test` → 调用当前 Host 的 `healthCheck()`，返回 `{ ok: boolean, detail: string, latencyMs: number }`

---

## 3. 分阶段里程碑（严格按顺序交付并逐项验收）

### Milestone 1：后端骨架、本地原子存储与前端 API 对接
**目标**：打通 `web/` ↔ `server/` 全栈闭环，书房、进度、跨书词库全部持久化到本地 `data/`。
- **核心任务**：
  1. 提取共享类型到 `shared/types.ts`（同步补充 `youtubeVideoId?: string`, `JobRecord`, `UserProfile`, `AIHostConfig`）；
  2. 初始化 `server/`（Node + TS + Express/Fastify + Zod + Vitest）与根目录 `package.json`（`npm run dev` 一键起前后端）；
  3. 实现 `server/src/store/json-store.ts`（原子写入 `.tmp` + `rename` 防并发损坏），并在首次启动时将现有 3 篇示例书目 seed 到 `data/library/`；
  4. 实现 `/api/library`, `/api/books/:id`, `/api/user/*` 路由，并在 `web/vite.config.ts` 配置 `/api` 代理至 `http://localhost:8787`；
  5. 重构 `web/src/hooks/useReadingStore.ts` 与 `App.tsx`，改为异步读取后端数据 + 乐观更新（后端不可用时平滑回退本地缓存）。
- **验收标准**：
  - `npm run build`（含 `server` 与 `web`）0 报错；
  - 启动 `npm run dev` 后，在浏览器标记 `Sharpe ratio` 已掌握，刷新页面甚至换浏览器标签打开，状态从 `data/user/profile.json` 正确恢复，且第 2 期播客自动静音该词。

### Milestone 2：确定性 YouTube 与本地字幕采集管线
**目标**：稳定把任意 YouTube 链接或 `.srt`/`.vtt`/`.txt` 转化为干净的 `RawSource`（带准确秒数时间戳与分段）。
- **核心任务**：
  1. 实现 `server/src/ingest/subtitle-parser.ts`：完整支持 `.srt`, `.vtt`（处理重叠滚动字幕去重！YouTube 自动 VTT 极常见重复行，必须做好去重清洗）、YouTube `json3` 与纯 `.txt`；
  2. 实现 `server/src/ingest/youtube.ts`：解析全部 YouTube URL 格式，优先调用本机 `yt-dlp` 拉取元信息 + 英文字幕，未安装 `yt-dlp` 时自动降级至纯 Node 字幕抓取；
  3. 编写单元测试 `server/src/__tests__/subtitle-parser.test.ts`，覆盖 VTT 去重、时间戳解析、说话人 `>>` 切分与长文本合并。
- **验收标准**：
  - `npm test` 全部通过；
  - 使用一个真实 YouTube 英文播客链接或测试 `.vtt` 文件调用采集函数，能稳定产出 `raw-source.json`（含 `videoId, title, channel, durationSec, segments[]`）。

### Milestone 3：可插拔 AI Host 适配层（Direct API + Agent CLI）
**目标**：让后端既能直连主流 LLM API，也能无缝调用本机 **Codex CLI / Antigravity CLI / Claude Code CLI / Custom CLI**。
- **核心任务**：
  1. 实现 `server/src/ai/types.ts`、`factory.ts` 与 `mock-host.ts`；
  2. 实现 `server/src/ai/api-host.ts`：支持 `openai-api`（含自定义 `baseUrl` 兼容各类网关）、`anthropic-api`、`gemini-api`，开启 JSON 输出模式与指数退避重试；
  3. 实现 `server/src/ai/cli-host.ts`：严格按 [AI_COMPILER_HARNESS.md](./AI_COMPILER_HARNESS.md) 的 `workDir` 文件交换协议（`INSTRUCTIONS.md` + `input.json` + `schema.md` → `spawn` 非交互调用 → 读取 `output.json`），严禁 shell 拼接注入，支持超时强杀与日志留存；
  4. 实现 `/api/settings/ai` 与 `/api/settings/ai/test`（含健康检查），编写针对 `cli-host`（用本地模拟脚本测试）和 `api-host`（mock fetch）的单元测试。
- **验收标准**：
  - 单元测试覆盖 API 模式 JSON 解析、重试逻辑与 CLI 模式 `input.json → output.json` 全链路；
  - `POST /api/settings/ai/test` 能准确检测本机已安装 CLI 或已配置环境变量的 API。

### Milestone 4：Compiler Harness、Map-Reduce 编排与确定性质检门
**目标**：把「字幕 → 符合全部红线的 `book.json`」做成可靠、可恢复、防幻觉的工业级编译流水线。
- **核心任务**：
  1. 实现 `server/src/compiler/prompt-loader.ts`：动态加载仓库根目录 `skills/ken-compiler/SKILL.md` 作为核心系统指令；
  2. 实现 `server/src/compiler/validator.ts`：
     - Zod 完整结构校验；
     - **原文保真度校验**（剥离 `{{ann:...}}` 与 `{{quote:...}}` 后与原段词级相似度 ≥ 92%）；
     - 标记防嵌套、引用存在性校验、`translationZh.length === paragraphs.length`、时间戳单调校验；
     - `l1` 字数上限检查与孤立词条自动清理；
  3. 实现 `server/src/compiler/pipeline.ts`：
     - 短视频（< 4,000 词）单次 `compile-full`；
     - 长视频（≥ 4,000 词）执行 `outline` → 分章 `compile-chunk` → 确定性 `reduce`（合并去重 `annotations`、统一 `conceptKey`、补齐 `firstTurnId` 与 `quotes.occurrences`）；
     - 质检不通过时自动触发最多 2 轮局部 `repair`；
  4. 实现 `server/src/compiler/job-manager.ts` 与 `/api/import/*`、`/api/jobs/*`（含 SSE 实时进度流）。
- **验收标准**：
  - 针对 `validator.ts` 编写完备单元测试（故意删减原文、交叉嵌套标签、漏掉 annotation 定义、译文少一段均必须被精准拦截并返回结构化报错）；
  - 使用 `mock-host` 跑通完整 `POST /api/import/file` → SSE 进度流 → 质检通过 → 写入 `data/library/<id>/book.json` 端到端测试。

### Milestone 5：前端导入流、编译进度与设置面板闭环
**目标**：用户在浏览器里就能完成全部操作，无需碰命令行。
- **核心任务**：
  1. 将 `LibraryView.tsx` 中的导入弹窗升级为 `ImportModal.tsx`：支持粘贴 YouTube URL **和** 拖拽上传 `.srt`/`.vtt`/`.txt`/`.md` 文件，提交后立即在书房顶部展示克制的编译进度条（通过 SSE 实时更新阶段：`提取字幕 → 构建大纲 → 编译术语与译文 → 质检入库`），失败时可一键查看日志与重试；
  2. 新增 `SettingsModal.tsx`（从书房右上角克制入口打开）：
     - Tab 1「读者画像」：编辑英语水位、学习领域（如投资/量化/宏观）、熟悉领域、标注密度；
     - Tab 2「AI 编译引擎」：切换直连 API（OpenAI / Anthropic / Gemini / Custom）或本地 Agent CLI（Codex / Antigravity / Claude / Custom），填写模型/命令模板并支持一键「测试连接」；
  3. 书房列表支持删除书目与「按最新词库重编译」入口（悬停显现极轻操作，不破坏书房宁静感）。
- **验收标准**：
  - 全流程无报错；导入一份真实 `.vtt`/`.srt` 或 YouTube 链接，能看到实时编译进度并最终出现在书房中、可正常点开精读。

### Milestone 6：真实 YouTube 原声同步播放条与阅读体验打磨
**目标**：把 V1「YouTube 听读一体」做成真正好用的杀手锏体验。
- **核心任务**：
  1. 新增 `web/src/components/YouTubeAudioDock.tsx`：当书目含 `youtubeVideoId` 时，加载 YouTube IFrame Player API（视觉隐藏视频画面或提供极小折叠画中画按钮，仅呈现当前精美的纸感底部迷你播放条），点击正文中任意时间戳（如 `20:48`）即原地 `seekTo(seconds)` 并播放，支持暂停、进度拖动与 `1.0x / 1.25x / 1.5x` 倍速；
  2. 断点续读：记录 `lastBlockByBook[bookId]`，重新从书房点开未读完的播客时自动平滑滚动回上次阅读位置（并给出极轻的 Toast 提示）；
  3. 完整跑一遍 `npm run build`、`npm test` 与浏览器端到端自测，确认暖纸/墨水/深夜三套主题、双栏对照、页边旁注与导入编译零回归。

---

## 4. 明确的非目标（Scope Guardrails，请勿过度设计）

为防止工程发散，以下内容**明确不在本次执行范围内**：
- 不做多用户注册/登录/OAuth/云端数据库；
- 不做实时阅读中的 AI 聊天侧边栏（坚持编译期预生成、阅读期零等待）；
- 不做强制性的测验试卷系统（那是已归档的旧范式）；
- 不把用户 API Key 写入任何会被 git 追踪的文件。
