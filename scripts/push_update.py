"""Append a newest-first update to data/ and chunk into paginated JSON files."""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path

PAGE_SIZE = 10
ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
MANIFEST_PATH = DATA_DIR / "manifest.json"


def load_all_updates(manifest: dict) -> list[dict]:
    items: list[dict] = []
    for rel in manifest.get("pages", []):
        p = ROOT / rel
        if p.exists():
            items.extend(json.loads(p.read_text(encoding="utf-8")))
    return items


def save_paginated(manifest: dict, updates: list[dict]) -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    pages: list[str] = []
    for i in range(0, len(updates), PAGE_SIZE):
        page_num = (i // PAGE_SIZE) + 1
        rel = f"data/updates-page-{page_num}.json"
        (ROOT / rel).write_text(
            json.dumps(updates[i : i + PAGE_SIZE], indent=2) + "\n",
            encoding="utf-8",
        )
        pages.append(rel)
    manifest["pages"] = pages
    manifest["total_updates"] = len(updates)
    manifest["updated_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--payload", required=True, help="Path to JSON update payload")
    args = ap.parse_args()

    payload = json.loads(Path(args.payload).read_text(encoding="utf-8"))
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8")) if MANIFEST_PATH.exists() else {}
    updates = load_all_updates(manifest)

    if "update" in payload:
        entry = payload["update"]
        entry.setdefault("timestamp", datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
        updates.insert(0, entry)

    for key in ("commit", "active_focus", "spend_summary", "hero_subtitle", "hero_bars", "acc_subtitle", "accuracy_bars", "kpis"):
        if key in payload:
            manifest[key] = payload[key]

    save_paginated(manifest, updates)
    print(f"Saved {len(updates)} updates across {len(manifest['pages'])} page(s).")


if __name__ == "__main__":
    main()
