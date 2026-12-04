import argparse
import json
import re
from pathlib import Path


CHOICES = {"intuition_trap", "flaw_detection"}
DIRECTIONS = {"up", "down", "same"}
SUBMISSION_FORMAT = "kenbook-submission-v1"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def record(value, label):
    require(isinstance(value, dict), f"{label} must be an object")
    return value


def fields_text(value, fields, label):
    for field in fields:
        item = value.get(field)
        require(isinstance(item, str) and item.strip(), f"{label}.{field} must be nonempty text")


def identifier(value, label):
    require(isinstance(value, str) and re.fullmatch(r"[a-zA-Z0-9_-]{1,100}", value),
            f"{label} must contain 1–100 ASCII letters, digits, underscores or hyphens")
    return value


def items(value, label):
    require(isinstance(value, list) and value, f"{label} must be a nonempty list")
    return value


def compact(text):
    return re.sub(r"\s+", "", text)


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8-sig"))


def load_paper(path):
    paper = record(read_json(path), "paper")
    sources = record(read_json(path.with_name("sources.json")), "sources")
    identifier(paper.get("paper_id"), "paper_id")
    fields_text(paper, ("title", "scope", "strategy_note"), "paper")
    if "reading" in paper:
        fields_text(paper, ("reading",), "paper")
    require(type(paper.get("round")) is int and paper["round"] > 0, "round must be a positive integer")
    seen = set()
    for index, question in enumerate(items(paper.get("questions"), "questions"), 1):
        label = f"question {index}"
        record(question, label)
        key = identifier(question.get("id"), f"{label}.id")
        require(key not in seen, f"duplicate question id {key}")
        seen.add(key)
        fields_text(question, ("type", "prompt", "concept", "scenario_domain", "rationale"), label)
        anchor = record(question.get("anchor"), f"{key}.anchor")
        fields_text(anchor, ("source_id", "quote"), f"{key}.anchor")
        source = record(sources.get(anchor["source_id"]), f"source {anchor['source_id']}")
        fields_text(source, ("location", "text"), f"source {anchor['source_id']}")
        require(compact(anchor["quote"]) in compact(source["text"]), f"{key}: quote not found in source")
        validate_question(question)
    return paper, sources


def validate_question(question):
    key, kind = question["id"], question["type"]
    if kind in CHOICES:
        options = items(question.get("options"), f"{key}.options")
        require(3 <= len(options) <= 4 and all(isinstance(option, str) and option.strip() for option in options),
                f"{key}: expected three or four nonempty choices")
        require(len({compact(option) for option in options}) == len(options), f"{key}: duplicate choices")
        correct = question.get("correct_index")
        require(type(correct) is int and 0 <= correct < len(options), f"{key}: invalid correct_index")
        lengths = [len(compact(option)) for option in options]
        distractor_mean = (sum(lengths) - lengths[correct]) / (len(lengths) - 1)
        require(lengths[correct] <= 1.25 * distractor_mean, f"{key}: correct choice is conspicuously long")
    elif kind == "causal_predict":
        row_ids = set()
        for row in items(question.get("rows"), f"{key}.rows"):
            record(row, f"{key}.row")
            row_id = identifier(row.get("id"), f"{key}.row.id")
            fields_text(row, ("label", "correct"), f"{key}.{row_id}")
            require(row_id not in row_ids and row["correct"] in DIRECTIONS, f"{key}: invalid row {row_id}")
            row_ids.add(row_id)
    elif kind == "short_derivation":
        fields_text(question, ("rubric",), key)
    else:
        raise ValueError(f"{key}: unrecognized question type {kind}")


def public_question(question):
    public = {key: question[key] for key in ("id", "type", "prompt")}
    if question["type"] in CHOICES:
        public["options"] = question["options"]
    elif question["type"] == "causal_predict":
        public["rows"] = [{"id": row["id"], "label": row["label"]} for row in question["rows"]]
    return public


def render(paper, output):
    public = {key: paper[key] for key in ("paper_id", "title", "scope", "round", "strategy_note")}
    if "reading" in paper:
        public["reading"] = paper["reading"]
    public["questions"] = [public_question(question) for question in paper["questions"]]
    data = json.dumps(public, ensure_ascii=False).replace("<", "\\u003c")
    template = Path(__file__).resolve().parents[1] / "assets" / "paper.html"
    output.write_text(template.read_text(encoding="utf-8").replace("__KENBOOK_PAPER_JSON__", data), encoding="utf-8")


def grade(question, entry):
    key, kind = question["id"], question["type"]
    fields_text(entry, ("confidence",), key)
    confidence = entry["confidence"]
    answer = entry.get("answer")
    require("answer" in entry, f"{key}: missing answer field")
    require(isinstance(entry.get("rebuttal", ""), str), f"{key}: rebuttal must be text")
    require(confidence in {"sure", "guess", "teach"}, f"{key}: invalid confidence")
    if confidence == "teach":
        require(answer is None, f"{key}: teach needs a null answer")
        return "teach"
    if kind in CHOICES:
        require(type(answer) is int and 0 <= answer < len(question["options"]), f"{key}: invalid selected choice")
        correct = answer == question["correct_index"]
    elif kind == "causal_predict":
        expected = {row["id"]: row["correct"] for row in question["rows"]}
        record(answer, f"{key}.answer")
        require(answer.keys() == expected.keys() and all(isinstance(value, str) and value in DIRECTIONS
                                                         for value in answer.values()), f"{key}: invalid directions")
        correct = answer == expected
    else:
        require(isinstance(answer, str) and answer.strip(), f"{key}: expected a written answer")
        return "needs_review"
    return "correct" if correct else "incorrect"


def review(paper, sources, submission):
    record(submission, "submission")
    require(submission.get("format") == SUBMISSION_FORMAT, "unrecognized submission format")
    require(submission.get("paper_id") == paper["paper_id"], "submission belongs to a different paper")
    entries = {}
    for entry in items(submission.get("answers"), "answers"):
        record(entry, "answer entry")
        key = identifier(entry.get("id"), "answer id")
        require(key not in entries, f"duplicate answer id {key}")
        entries[key] = entry
    require(entries.keys() == {question["id"] for question in paper["questions"]},
            "answer IDs must match the whole paper")
    results = []
    for question in paper["questions"]:
        entry = entries[question["id"]]
        verdict = grade(question, entry)
        location = sources[question["anchor"]["source_id"]]["location"]
        results.append({**question, "anchor": {**question["anchor"], "location": location},
                        "response": entry, "verdict": verdict})
    return {"paper_id": paper["paper_id"], "results": results}


def main():
    parser = argparse.ArgumentParser(description="Render a KenBook paper or check its returned answers.")
    parser.add_argument("command", choices=("render", "review"))
    parser.add_argument("paper", type=Path)
    parser.add_argument("file", type=Path, help="output HTML for render, or input submission JSON for review")
    args = parser.parse_args()
    try:
        paper, sources = load_paper(args.paper)
        if args.command == "render":
            require(args.file.suffix.lower() == ".html", "render output must have an .html extension")
            render(paper, args.file)
        else:
            print(json.dumps(review(paper, sources, read_json(args.file)), ensure_ascii=False, indent=2))
    except (OSError, ValueError) as error:
        parser.exit(1, f"kenbook: {error}\n")


if __name__ == "__main__":
    main()
