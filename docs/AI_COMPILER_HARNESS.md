# Ken AI Compiler Harness & Pluggable AI Host Spec

本文档定义 Ken（*Ken Reader*）最核心的后台引擎：**如何把一段原始 YouTube 字幕（或英文原著）稳定、保真、低幻觉地编译成符合 `EbookItem` 契约的 `book.json`**，并支持后端自由切换 **直连 LLM API** 或 **调用本地 Agent CLI（Codex CLI / Antigravity CLI / Claude Code CLI）**。

---

## 1. 核心架构：确定性程序基座 + 可插拔 AI Host

AI 擅长理解语境、翻译、术语拆解与跨段呼应；确定性程序擅长字幕拉取、分块调度、原文保真校验、Schema 质检与失败自动修复。两者边界必须彻底分离：

```text
用户上传字幕 / 粘贴 YouTube URL
           │
           ▼
┌─────────────────────────────────────────────────────────────┐
│  Stage 1 · 确定性采集与预清洗（Deterministic Ingest）         │
│  · yt-dlp / youtube-transcript 拉取元信息 + 英文字幕         │
│  · 解析 .srt/.vtt/.txt → 标准 RawSegment[] (text, startSec) │
│  · 读取 data/user/profile.json（读者画像 + masteredKeys）    │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Stage 2 · 长文本分块调度（Map-Reduce Windowing）            │
│  · 短内容（< 25 分钟 / < 4,000 词）：单次整篇编译            │
│  · 长内容（25 分钟 – 3 小时）：                              │
│    Pass A（Global Outline）：生成全篇章节边界、说话人映射、  │
│            核心母题清单与全局概念表草稿                      │
│    Pass B（Chunk Compile）：按章节并行编译正文标注、译文与   │
│            局部索引（每块约 1,500–2,500 词，防输出截断）     │
│    Pass C（Global Reduce）：确定性合并所有章节、去重并统一   │
│            conceptKey、自动回填 firstTurnId / 跨章呼应       │
└──────────────────────────┬──────────────────────────────────┘
                           │  通过统一 CompilerHost 接口调度
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  可插拔 AI Host 适配层（server/src/ai/）                     │
│                                                             │
│  [Mode A: Direct LLM API]        [Mode B: Local Agent CLI]  │
│  · OpenAI / OpenAI-compatible    · Codex CLI (`codex exec`) │
│  · Anthropic Claude API          · Antigravity CLI (`agy`)  │
│  · Google Gemini API             · Claude Code (`claude -p`)│
│  · Custom Base URL (Ollama 等)   · Custom Shell Runner      │
│                                                             │
│  统一读取 skills/ken-compiler/SKILL.md 作为编译指令内核  │
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────┐
│  Stage 3 · 确定性质检门 & 自动修复环（Quality Gate）         │
│  1. JSON Schema / Zod 强校验                                │
│  2. 原文保真度校验（剥离标记后与原始文本相似度/词序比对）     │
│  3. 引用完整性校验（所有 ann/quote ID 均可解析、译文等长）    │
│  4. 标注克制度检查（无嵌套标记、无空解释、跳过已掌握词）      │
│  → 若未通过：生成结构化报错清单，自动回送 AI 修复（最多 2 轮）│
└──────────────────────────┬──────────────────────────────────┘
                           │
                           ▼
        落盘 data/library/<book-id>/book.json + SSE 推送完成
```

---

## 2. 可插拔 AI Host 接口设计（API + Agent CLI 统一抽象）

后端所有编译逻辑**绝不写死任何单一模型 SDK 或单一 CLI 命令**，全部面向统一接口 `AICompilerHost` 编程：

```ts
// server/src/ai/types.ts
export type AIHostKind =
  | 'openai-api'
  | 'anthropic-api'
  | 'gemini-api'
  | 'codex-cli'
  | 'antigravity-cli'
  | 'claude-cli'
  | 'custom-cli';

export interface AIHostConfig {
  kind: AIHostKind;
  /** Mode A: Direct API */
  apiKeyEnv?: string;          // e.g. "OPENAI_API_KEY" (never hardcode keys in repo)
  baseUrl?: string;            // optional OpenAI-compatible endpoint
  model?: string;              // e.g. "gpt-5.2", "claude-sonnet-4-5", "gemini-2.5-pro"
  /** Mode B: Local Agent CLI */
  cliBinary?: string;          // e.g. "codex", "agy", "claude"
  cliArgsTemplate?: string[];  // customizable args template
  timeoutMs?: number;          // default 300_000 (5 min per job/chunk)
}

export interface CompileTaskInput {
  taskKind: 'outline' | 'compile-chunk' | 'compile-full' | 'repair';
  systemPrompt: string;        // loaded from skills/ken-compiler/SKILL.md + stage rules
  payload: unknown;            // structured JSON input (raw segments, profile, repair errors...)
  outputSchemaName: string;    // e.g. "EbookItem" | "OutlinePlan" | "CompiledChapter"
  workDir: string;             // isolated temp workspace for CLI runners
}

export interface CompileTaskResult {
  json: unknown;               // parsed structured JSON output
  rawLog?: string;             // captured stdout/stderr for job debugging
  durationMs: number;
  hostKind: AIHostKind;
}

export interface AICompilerHost {
  readonly kind: AIHostKind;
  healthCheck(): Promise<{ ok: boolean; detail: string }>;
  runStructuredTask(input: CompileTaskInput): Promise<CompileTaskResult>;
}
```

### 2.1 Mode A · Direct LLM API Runner（`server/src/ai/api-host.ts`）
- **适用场景**：用户有 OpenAI / Anthropic / Gemini / 兼容网关 API Key，追求高并发、低开销、全自动 Map-Reduce 并行编译。
- **实现要点**：
  - 使用标准 `fetch` 或官方轻量 SDK；
  - 开启 JSON Mode / Structured Outputs（OpenAI `response_format: { type: "json_object" }` 或 JSON Schema；Gemini `responseMimeType: "application/json"`）；
  - System Prompt 直接拼装 `skills/ken-compiler/SKILL.md` + 当前阶段（`outline` / `compile-chunk` / `repair`）的输出 JSON 模板；
  - 对 429 / 5xx 实施指数退避重试（最多 3 次），并在 Job 日志中记录 token 用量与耗时。

### 2.2 Mode B · Local Agent CLI Runner（`server/src/ai/cli-host.ts`）
- **适用场景**：用户本机已登录 **Codex CLI**、**Antigravity CLI** 或 **Claude Code CLI**，希望直接复用本地 Agent 订阅额度与更强的自主文件处理/长上下文能力，无需额外配置 API Key。
- **确定性文件交换协议（最稳的 CLI 集成范式，绝不依赖从 stdout 脆弱地正则抠 JSON！）**：
  1. 后端为每次任务创建隔离临时目录 `data/jobs/<job-id>/stage-<n>/`；
  2. 写入 3 个确定性文件：
     - `INSTRUCTIONS.md`：包含 `skills/ken-compiler/SKILL.md` 全文 + 本阶段任务要求；
     - `input.json`：原始字幕片段、读者画像 `profile.json`、以及修复模式下的 `validation_errors.json`；
     - `schema.md`：精确的 JSON 输出结构说明；
  3. 用 `child_process.spawn`（**禁止 shell 字符串拼接，防止命令注入**）调用对应 Agent CLI，指示其读取 `input.json`，严格按 `INSTRUCTIONS.md` 生成并写入 `output.json`；
  4. 进程退出后，后端直接读取 `output.json` 并交由 Stage 3 确定性质检门校验（若 Agent 未写出 `output.json`，尝试兜底解析 stdout 中最后一个合法 JSON 代码块，仍失败则报结构化错误）。

#### 预置 CLI 适配模板（均可在设置页自定义）
| Host 类型 | 默认二进制 | 推荐非交互调用形态 | 说明 |
| --- | --- | --- | --- |
| `codex-cli` | `codex` | `codex exec --skip-git-repo-check -C <workDir> "<prompt>"` | Codex 非交互模式，直接读写 `workDir` 内的 `input.json` → `output.json` |
| `antigravity-cli` | `agy` | 可配置模板（从 `settings.json` 读取用户本机 `agy` 非交互参数） | 通过模板变量 `{{workDir}}`, `{{promptFile}}`, `{{outputFile}}` 解耦具体版本参数 |
| `claude-cli` | `claude` | `claude -p --output-format text "<prompt>"`（cwd 设为 `workDir`） | Claude Code 无头模式 |
| `custom-cli` | 用户指定 | 任意本地脚本/命令行，约定读取 `KEN_INPUT` 写出 `KEN_OUTPUT` | 终极逃生舱，兼容任意未来新 Agent CLI |

> **关键工程细节**：`healthCheck()` 在设置页点击「测试连接」时执行——对 API 模式做轻量模型列表/ping 检查，对 CLI 模式执行 `<binary> --version` 校验本机是否已安装并在 PATH 中可用，避免用户导入视频后才发现环境未配好。

---

## 3. 确定性质检门（Deterministic Quality Gate）

**严禁无校验直接把 AI 输出写入书库。** `server/src/compiler/validator.ts` 必须对每一份产出执行以下 5 项硬检查：

### 检查 1：Zod Schema 完整性
- 严格校验 `EbookItem` 的所有必填字段、枚举值（`docType`, `ann.type`, `role`）、以及 `annotations`、`quotes`、`extensions` 结构。

### 检查 2：原文 100% 保真度（Verbatim Fidelity Check）
这是保护「原汁原味」红线的核心确定性算法：
1. 将编译后所有 `block.paragraphs` 拼合，用正则剥离所有行内标签：
   ```ts
   const stripped = paragraph
     .replace(/\{\{ann:[^|]+\|([^}]+)\}\}/g, '$1')
     .replace(/\{\{quote:[^|]+\|([^}]+)\}\}/g, '$1');
   ```
2. 对 `stripped` 与原始字幕段 `rawText` 同时做归一化（转小写、去标点、合并连续空白），计算词级覆盖率（Word Recall / Levenshtein / LCS 匹配度）：
   - **硬门槛**：词级保真度 `< 92%`（说明 AI 偷懒删段、大幅改写或总结替代了原文）→ **直接驳回**，指出具体失真的 `block.id` 要求保留原文重写！
   - 仅允许补标点、首字母大小写、合并碎行和极少量明显的 ASR 拼写纠错（如专有名词大小写）。

### 检查 3：行内标记语法与引用完整性
- 禁止出现未闭合的 `{{...` 或交叉嵌套标记（如 `{{quote:...|... {{ann:...|...}} ...}}`）；
- 正文中每一个 `{{ann:<id>|...}}` 的 `<id>` 必须在 `book.annotations` 中存在；
- 正文中每一个 `{{quote:<id>|...}}` 的 `<id>` 必须在 `book.quotes` 中存在；
- 每一个 `block` 必须满足 `block.translationZh.length === block.paragraphs.length` 且译文非空；
- `transcript` 模式下所有 `block.seconds` 必须单调不减且在 `[0, totalSeconds]` 区间内。

### 检查 4：归因与内容质量规则
- 每条 `annotation.l1` 必须简练（≤ 120 汉字），严禁把长篇大论塞进 L1 悬停卡（深度机制/背景/反方视角必须放入 `l2Mechanism` / `l2Context` / `l2Counter`）；
- `l2Counter` 中的反方观点或外部案例不得冒充原作者/嘉宾口述；
- 同一 `conceptKey` 在跨书命名时采用小写连字符规范（如 `sharpe-ratio`, `idiosyncratic-variance`），确保跨书词库自动静音生效。

### 检查 5：自动修复环（Auto-Repair Loop）
- 质检不通过时，收集所有结构化报错（`{ code, path, blockId, message }`），构造 `taskKind: 'repair'` 任务回传给同一个 `AICompilerHost`，最多自动修复 **2 轮**；
- 仅对**出错的局部章节或引用**做定点修复，不重跑已经通过的章节，大幅省钱省时间；
- 若 2 轮修复后仍有轻微非致命瑕疵（如多余未引用 annotation），由确定性后处理器自动清理孤立词条；若仍违反核心红线（如大段丢失原文），则将 Job 标为 `failed` 并在 UI 清晰展示报错日志与「重试」按钮。

---

## 4. YouTube 字幕采集策略（V1 确定性模块）

`server/src/ingest/youtube.ts` 负责把用户粘贴的 YouTube URL 稳定转成 `RawSource`：
1. **视频 ID 解析**：兼容 `youtube.com/watch?v=...`、`youtu.be/...`、`youtube.com/live/...` 等全部常见格式；
2. **双通道字幕提取（按优先级降级）**：
   - **通道 1（首选）**：若本机安装了 `yt-dlp`，执行 `yt-dlp --skip-download --write-auto-sub --write-sub --sub-lang en,en-US --sub-format json3 --dump-json <url>`，一次拿齐标题、频道、时长与最精准的逐词/逐句时间戳字幕（人工字幕优先于自动字幕）；
   - **通道 2（免依赖兜底）**：使用纯 Node/TS 字幕抓取库（如 `youtube-transcript` / YouTube timedtext 解析）+ oEmbed 元信息接口，保证即便用户未装 `yt-dlp` 也能直接跑通；
   - **通道 3（始终可用）**：用户在导入弹窗直接拖拽/粘贴 `.srt` / `.vtt` / `.txt` 字幕文件，完全不依赖外网抓取。
3. **说话人边界预处理**：
   - 将零碎的 2–4 秒字幕条按停顿间隔（`gap > 1.8s`）、换人标记（`>>` 或 `[Speaker]`）或字符上限合并为可读的原始语段数组，供 AI Compiler 精准还原标点、区分说话人与切分章节。
