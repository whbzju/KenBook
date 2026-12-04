# Ken (Ken Reader) PRD v3.0 — Personalized Annotated Reader

> **Slogan**：Don't compress great works. Expand them to your ken. / **真正的知识绕不开原著——别让 AI 替你压缩，让它为你展开。**  
> **定位**：站在顶尖人类作者作品之上的**个性化精注阅读器与编译器**。  
> **V1 核心场景**：输入 YouTube 英文长视频链接或字幕文件 → 编译成出版级、可精读、带原声同步的交互式电子书。  
> **V2 扩展场景**：输入英文科普书籍、英文小说（EPUB / PDF / TXT / Markdown）→ 复用同一阅读内核与跨书个人词库。

---

## 1. 产品五条不可妥协的红线

1. **原文 100% 原汁原味**：严禁 AI 擅自改写、删节、总结替代正文。字幕仅做最小可读性整理（还原标点、区分说话人、合理自然分段、保留原始时间戳），正文逐字忠实原声。
2. **编译期预生成，阅读期零 AI 等待**：所有专业词汇解释、语境表达、典故、批注、完整段落译文、立体索引均在导入编译期离线生成并落盘为 `book.json`。用户阅读时一切展开皆为毫秒级本地响应，绝不在阅读中途调用 AI 卡顿。
3. **视觉极度克制，界面自动退场**：阅读页不得堆砌 SaaS 工具栏、彩色聊天卡片或花哨荧光高亮。默认只呈现纸面与文字（暖纸 / 墨水 / 深夜三套低疲劳纸张主题），所有图层开关收敛在 `Aa` 面板中，滚动时四角微控件自动淡出。
4. **页边旁注与零跳动译文**：
   - 桌面宽屏（≥ 900px）下，悬停/点击注释在**右侧留白页边**与原词齐平展开（Marginalia），绝不遮挡正文任何一行文字；
   - 译文默认隐藏；单段呼出在右侧页边静默呈现（零版面跳动），全局对照支持稳定左右双栏模式。
5. **读者本位与跨书认知复利**：标注密度与视角以读者画像为准。V1 默认画像为「英文整体可读，正在系统学习投资/金融领域」——投资专业词汇优先标全、日常英语仅标高价值地道表达；读者点击 `✓ 已掌握` 后持久化至全局词库，在全书房所有新旧作品中自动静音。

---

## 2. 目标场景与用户画像

### 2.1 V1 场景：YouTube 英文长视频字幕 → 精读电子书
- **典型输入**：30 分钟 – 3 小时的英文深度播客、访谈、讲座（如投资、量化、宏观经济、科技访谈），支持粘贴 YouTube URL 或上传 `.srt` / `.vtt` / `.txt` 字幕。
- **解决的痛点**：
  1. 原始字幕断句破碎、缺乏章节结构，无法像读书一样沉浸阅读；
  2. 同时叠加「地道英文口语」与「投资专业术语/行话/人物典故」双重理解摩擦；
  3. 听觉线性流导致工作记忆断线——前面的核心金句、首次定义的概念和嘉宾提到的书目极易遗忘；
  4. 遇到没读顺的句子需要随时看完整译文，或想回听嘉宾 15 秒原声语气。

### 2.2 V2 场景：英文科普书籍 / 英文小说（架构预留，V1 保持兼容）
- **典型输入**：英文 EPUB / PDF / TXT / Markdown。
- **架构兼容要求**：前端与后端统一采用 `docType: "transcript" | "book"` 数据契约。`book` 模式自动切换书卷排版（首字下沉、无说话人眉标、无音频条），共用全部页边旁注、双栏译文、立体索引与跨书个人词库能力。

### 2.3 读者画像（`UserProfile`）
存储于本地 `data/user/profile.json`，编译期作为上下文注入 AI Compiler：
```json
{
  "englishLevel": "upper-intermediate",
  "learningDomains": ["investing", "finance", "quantitative-trading", "macroeconomics"],
  "familiarDomains": ["software-engineering", "ai"],
  "annotationPreferences": {
    "termDensity": "comprehensive",
    "vocabDensity": "idioms-and-nuance-only",
    "useFamiliarAnalogies": true,
    "strictAttributionSeparation": true
  },
  "masteredKeys": ["sharpe-ratio", "drawdown"]
}
```

---

## 3. 核心功能规格

### 3.1 「我的书房」（Library View）
- **书架列表**：按最近阅读/导入排序展示所有已编译作品，按类型筛选（`全部` / `YouTube 访谈` / `英文原著` / `词库与金句`）。
  - 每条展示：来源类型标识、系列/频道名、英文书名、一句中文导读、作者/时长/阅读耗时、**真实阅读进度条**、**针对当前用户的剩余待学专业词数**（自动扣除 `masteredKeys`）。
- **导入与编译中心（Import Modal + Job Queue）**：
  - 支持粘贴 YouTube URL（自动抓取元信息与英文字幕）或上传本地 `.srt` / `.vtt` / `.txt` / `.md` 文件；
  - 可选填写领域标签或临时微调注释侧重；
  - 提交后后台异步编译，前端实时展示编译阶段进度（`提取字幕 → 忠实分段与分章 → AI 编译术语/译文/索引 → 确定性质检 → 入库完成`），支持编译期间继续阅读其他书。
- **我的词库与金句（Personal Vault）**：
  - 汇总跨书已掌握的所有概念词表（支持一键恢复标注）；
  - 汇总跨书收藏的所有金句与深读卡片，支持一键导出/复制干净的 Markdown 笔记；
  - 提供「设置（Settings）」入口配置读者画像与后端 AI Host（LLM API 或 Agent CLI）。

### 3.2 「沉浸阅读器」（Reader View）
参考已验证的高保真原型 [web/src/components/ReaderView.tsx](../web/src/components/ReaderView.tsx) 与 [web/src/styles/reader.css](../web/src/styles/reader.css)，保持并完善以下能力：

1. **极简浮空角标（Chrome-less）**
   - 左上：`← 书房`、`索引`；右上：`双栏译文开关`、`Aa`（含纸张主题、字体、字号与图层开关）。
   - 向下滚动阅读超过 160px 时角标自动淡出至极低透明度，鼠标移入或回滚瞬间唤醒；视口最顶缘保留 `1.5px` 极细阅读进度线。
2. **出版级版式与纸张主题**
   - 三套低疲劳主题：**暖纸日间**（`#F7F3EA` + `#24211D`，带极微弱纸纹）、**墨水极简**（`#F0F0EC` + `#1B1B1A`）、**深夜暖暗**（`#141517` + `#D7D4CC`）；
   - 字体支持 `衬线 · 书卷`（Newsreader / Charter / Noto Serif SC）与 `无衬线 · 清晰`（Inter / PingFang SC），三档字号（小 / 标准 / 大）；
   - 访谈版式遵循《巴黎评论》极简风格：小型大写字母说话人眉标 + 极淡可点击时间戳，绝不使用彩色卡片框或气泡；正文行宽控制在 `620px` 左右，单章内同一术语仅首次下划线，保持纸面洁净。
3. **四层静默标注 + 页边旁注（Marginalia）**
   - 四类独立可开关图层（默认全开，按 `P` 一键切换纯净原文）：
     - `term`（投资专业词汇）：机制 + 本文语境 + 类比 + 失效边界/反方视角；
     - `vocab`（语境地道表达）：结合上下文解释习语、熟词僻义、口语搭配；
     - `entity`（人物 / 历史案例 / 书目）：一句话身份与在本篇中的引用背景；
     - `note`（批注与前文呼应）：隐含前提、`[领域延伸/反方视角]`、以及指向前文核心 Quote 的跨段呼应跳转。
   - **L1 悬停快扫**：170ms 防误触延迟后在右侧页边对应行高轻柔浮现（1–2 句精炼释义，含首次出现回溯链接与 `✓ 已掌握`）；
   - **L2 点击钉住深读**：点击任意划线词在右侧页边原地展开完整深度卡片（含本篇所有出现时间戳跳转、收藏按钮、右上角 `×` 与 `Esc` 收起）。
4. **双模式零跳动译文**
   - **单段静默查看（默认隐藏）**：鼠标移至任意段落左侧页边点击 `译`，该段完整流畅中文译文静默呈现在右侧页边，正文位置零跳动；
   - **全局左右双栏对照（按 `T` 或右上角切换）**：稳定双列布局，左侧原文、右侧译文逐段对齐。
5. **立体索引抽屉（按 `I` 或左上角打开，4 个 Tab）**
   - **大纲（Outline）**：章节编号 + 时间戳 + 标题 + 一句话核心问题/结论，点击直达；
   - **金句（Quotes）**：核心母题与反复强化的 Quote，附所有呼应时间点一键跳转与收藏；
   - **术语（Terms）**：全篇投资专业词清单，支持快速跳转首次出现位置及一键标记/取消已掌握；
   - **延伸（Extensions）**：全篇口头提到的关键人物、历史案例、书籍与论文汇总。
6. **YouTube 原声同步播放条（V1 真实化）**
   - 默认完全隐藏；点击任意时间戳时在底部升起极轻的迷你播放条，嵌入真实的 YouTube IFrame Player（或音频流）从对应秒数原地播放/暂停/调速（`1.0x / 1.25x / 1.5x`），并支持「跳到当前播放所在段落」与点击段落时间戳无缝 seek。

---

## 4. 核心数据契约（`EbookItem`）

前端与后端严格共用 [web/src/types/ebook.ts](../web/src/types/ebook.ts) 中定义的 `EbookItem` 结构，落盘为 `data/library/<book-id>/book.json`：

```ts
interface EbookItem {
  id: string;                              // URL-safe slug, e.g. "yt-abc123xyz"
  docType: "transcript" | "book";
  title: string;
  subtitleZh: string;
  series: string;                          // 频道名或丛书名
  authors: string;                         // 主持人 & 嘉宾 或 原著作者
  durationOrLength: string;                // "48 min" 或 "Chapter 1–3"
  readingTime: string;                     // "约 12 分钟"
  totalSeconds?: number;                   // transcript 专用
  videoUrl?: string;                       // YouTube 原始链接
  youtubeVideoId?: string;                 // 11位 YouTube ID，供内嵌原声同步播放
  addedAt: string;                         // ISO-8601 日期
  tags: string[];
  briefing: string[];                      // 3 条 30 秒开篇核心脉络
  chapters: Chapter[];                     // 5–10 个语义章节
  annotations: Record<string, AnnotationEntry>;
  quotes: QuoteEntry[];
  extensions: ExtensionEntry[];
}
```

### 行内标记语法规范
正文段落 `paragraphs: string[]` 中仅允许出现两种极简行内标记（便于确定性剥离校验原文保真度）：
- `{{ann:<ann_id>|<exact_original_text>}}`
- `{{quote:<quote_id>|<exact_original_text>}}`

> **严格约束**：嵌套标记禁止出现（`quote` 内部不再嵌套 `ann`，或由解析器支持单层扁平拆分——V1 规范要求两者不交叉嵌套，确保正则解析与原文校验 100% 确定性）。

---

## 5. 本地数据目录规范

所有用户数据与编译成品以透明可读的 JSON 存储在项目根目录 `data/` 下（已被 `.gitignore` 忽略，完全归用户本地所有）：

```text
data/
├── user/
│   ├── profile.json          # 读者画像 + masteredKeys 跨书已掌握词表
│   ├── state.json            # 主题/字体偏好 + starredItems + progressByBook + lastBlockByBook
│   └── settings.json         # AI Host 配置（API / Agent CLI 选项与参数，密钥优先读 .env）
├── library/
│   └── <book-id>/
│       ├── raw-source.json   # 原始提取的字幕/文本与时间戳（用于溯源与重编译）
│       └── book.json         # 校验通过的完整 EbookItem 成品
└── jobs/
    └── <job-id>.json         # 导入与编译任务状态、阶段日志、校验报错与重试记录
```
