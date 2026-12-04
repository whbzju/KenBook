# KenBook 文件契约

每次会话用 `.kenbook/<session>/`，每轮用各自的子目录。保存 `paper.json`、`sources.json` 和生成的 `paper.html`。`session.md` 放在会话目录。新试卷（含发出后改版）使用新的 `paper_id`。脚本路径相对技能目录，下面的 `<skill>` 和 `<round>` 换成实际路径。

```sh
python3 <skill>/scripts/paper.py render <round>/paper.json <round>/paper.html
python3 <skill>/scripts/paper.py review <round>/paper.json <round>/submission.json
```

`render` 和 `review` 都读取 `paper.json` 旁的 `sources.json`。浏览器端仅收到卷面字段。`review` 输出便于 Agent 批改的 JSON，其中 `correct`、`incorrect`、`teach`、`needs_review` 分别表示判对、判错、直接讲解和开放题待判。

## `sources.json`

键是短的原文切片 ID。每个切片保存内容及位置，`text` 从已读取的原文直接复制。

```json
{
  "s1": {"location": "第 2 章，第 3 段", "text": "原文段落。"}
}
```

## `paper.json`

```json
{
  "paper_id": "queue-intro-r1-k7m",
  "title": "读书材料的标题",
  "scope": "第 2 章 · 排队",
  "round": 1,
  "strategy_note": "本轮用三个日常场景检查你如何判断排队问题。",
  "reading": "新工作到得比窗口做得快时就会积压。到达高峰结束后，积压需要时间消化。",
  "questions": [
    {
      "id": "q1",
      "type": "intuition_trap",
      "prompt": "读者可见的完整题面。",
      "concept": "可供跨轮识别的概念名",
      "scenario_domain": "餐饮零售",
      "anchor": {"source_id": "s1", "quote": "原文段落。"},
      "rationale": "答案与常见误判的解释。",
      "options": ["选项一", "选项二", "选项三"],
      "correct_index": 0
    }
  ]
}
```

`reading` 为可选的读者可见短文。有此字段时，页面在题目前显示可收起的「先读这一小段」。用空行分段。新增的基础事实在 `sources.json` 中保留可核对的切片。

每题通用字段为 `id`、`type`、`prompt`、`concept`、`scenario_domain`、`anchor`、`rationale`。`anchor.quote` 忽略空白后必须在 `source_id` 指向的原文中存在。题目与原文在语义上是否匹配仍需审题。

| `type` | 专属字段 | 作答值 |
| --- | --- | --- |
| `intuition_trap` / `flaw_detection` | `options` 为 3–4 个独立文本，`correct_index` 为从 0 开始的下标 | 从 0 开始的选项下标 |
| `causal_predict` | `rows` 为变量列表，每项包含 `id`、`label`、`correct`，方向值是 `up`、`down` 或 `same` | 以行 ID 为键、方向为值的对象 |
| `short_derivation` | 短答用 `rubric` 写清应答出的事实、解释或推导，以及可接受的等价表述 | 用户的短文本 |

答卷由页面生成。`confidence` 为 `sure` 或 `guess`；「直接教我」用 `teach`，此时 `answer` 为 `null`。`rebuttal` 可为空字符串。

```json
{
  "format": "kenbook-submission-v1",
  "paper_id": "queue-intro-r1-k7m",
  "answers": [{"id": "q1", "confidence": "guess", "answer": 0, "rebuttal": ""}]
}
```
