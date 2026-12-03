"""Aggregate atlas_bench_50.json + run JSONL into compact data/bench50.json for the dashboard."""
from __future__ import annotations

import argparse
import json
import statistics
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "data" / "bench50.json"

# Combine Track 1 (atlas_direct) and Track 2 (compass) into unified "Atlas Suite" arms for the 50-task headline
ARM_MAP = {
    ("atlas_direct", "warm"): ("atlas_warm", "Atlas + Compass (warm)", "warm"),
    ("compass", "warm"): ("atlas_warm", "Atlas + Compass (warm)", "warm"),
    ("atlas_direct", "cold"): ("atlas_cold", "Atlas + Compass (cold)", "cold"),
    ("compass", "cold"): ("atlas_cold", "Atlas + Compass (cold)", "cold"),
    ("playwright_mcp", "cold"): ("playwright_mcp", "Playwright MCP (cold)", "cold"),
    ("browser_use", "cold"): ("browser_use", "Browser-Use (cold)", "cold"),
}

ARM_ORDER = ["atlas_warm", "atlas_cold", "playwright_mcp", "browser_use"]


def summarize_rows(rows: list[dict]) -> dict:
    if not rows:
        return {"n": 0, "passed": 0, "fa": 0, "pass_pct": 0.0, "med_s": 0.0, "mean_s": 0.0, "p90_s": 0.0, "usd_total": 0.0, "usd_per_task": 0.0}
    n = len(rows)
    passed = sum(1 for r in rows if (r.get("grade") or {}).get("passed"))
    fa = sum(1 for r in rows if (r.get("grade") or {}).get("false_accept"))
    ws = sorted(float(r.get("wall_s") or 0.0) for r in rows)
    usd = sum(float(r.get("usd_total") or 0.0) for r in rows)
    return {
        "n": n,
        "passed": passed,
        "fa": fa,
        "pass_pct": round(100.0 * passed / n, 1),
        "med_s": round(statistics.median(ws), 3),
        "mean_s": round(statistics.mean(ws), 2),
        "p90_s": round(ws[int(0.9 * (n - 1))], 2),
        "usd_total": round(usd, 4),
        "usd_per_task": round(usd / n, 5),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--suite", required=True)
    ap.add_argument("--results", required=True)
    ap.add_argument("--commit", default="")
    args = ap.parse_args()

    suite = json.loads(Path(args.suite).read_text(encoding="utf-8"))
    all_tasks = list(suite.get("track1_tasks") or []) + list(suite.get("track2_tasks") or [])
    task_meta = {t["id"]: t for t in all_tasks}
    categories = suite.get("categories") or {}

    rows = [json.loads(line) for line in Path(args.results).read_text(encoding="utf-8").splitlines() if line.strip()]

    by_arm: dict[str, list[dict]] = defaultdict(list)
    by_cat_arm: dict[str, dict[str, list[dict]]] = defaultdict(lambda: defaultdict(list))
    by_task: dict[str, dict[str, dict]] = defaultdict(dict)

    arm_labels: dict[str, tuple[str, str]] = {}
    for r in rows:
        key = (r.get("arm"), r.get("mode"))
        if key not in ARM_MAP:
            continue
        arm_id, label, kind = ARM_MAP[key]
        arm_labels[arm_id] = (label, kind)
        tid = r["task_id"]
        meta = task_meta.get(tid) or {}
        cat = meta.get("category") or "other"
        by_arm[arm_id].append(r)
        by_cat_arm[cat][arm_id].append(r)
        by_task[tid][arm_id] = {
            "passed": bool((r.get("grade") or {}).get("passed")),
            "fa": bool((r.get("grade") or {}).get("false_accept")),
            "wall_s": round(float(r.get("wall_s") or 0.0), 2),
            "usd": round(float(r.get("usd_total") or 0.0), 4),
            "calls": int(r.get("llm_calls") or 0),
            "http": bool(r.get("http_replay")),
            "cache": bool(r.get("cache_hit") or r.get("plan_hit")),
            "status": str(r.get("status") or ""),
        }

    overall = []
    for arm_id in ARM_ORDER:
        label, kind = arm_labels.get(arm_id, (arm_id, "cold"))
        overall.append({"arm_id": arm_id, "label": label, "kind": kind, **summarize_rows(by_arm[arm_id])})

    cat_summaries = {}
    for cat_id, cinfo in categories.items():
        arms_list = []
        for arm_id in ARM_ORDER:
            label, kind = arm_labels.get(arm_id, (arm_id, "cold"))
            arms_list.append({"arm_id": arm_id, "label": label, "kind": kind, **summarize_rows(by_cat_arm[cat_id][arm_id])})
        cat_tasks = [t["id"] for t in all_tasks if t.get("category") == cat_id]
        cat_summaries[cat_id] = {
            "id": cat_id,
            "label": cinfo.get("label", cat_id),
            "description": cinfo.get("description", ""),
            "task_count": len(cat_tasks),
            "arms": arms_list,
        }

    tasks_out = []
    for t in all_tasks:
        tid = t["id"]
        tasks_out.append({
            "id": tid,
            "track": t.get("track"),
            "category": t.get("category"),
            "site": t.get("site") or ", ".join(t.get("hosts") or []),
            "prompt": (t.get("task") or t.get("goal") or "")[:180],
            "expected": t.get("expected_status", "verified"),
            "results": by_task.get(tid, {}),
        })

    out = {
        "suite_id": suite.get("suite_id", "atlas_bench_50"),
        "version": suite.get("version", "1.0.0"),
        "commit": args.commit,
        "generated_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "total_tasks": len(all_tasks),
        "total_jobs_completed": len(rows),
        "overall": overall,
        "categories": cat_summaries,
        "tasks": tasks_out,
    }
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(json.dumps(out, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote {OUT_PATH} ({len(rows)} jobs across {len(all_tasks)} tasks).")


if __name__ == "__main__":
    main()
