#!/usr/bin/env python3
"""Build the published AGENT.md: the instructions plus the current data embedded
inline, and full URLs for everything else.

Why: many LLM web readers only open URLs that appear verbatim in the conversation
or in a page they already fetched, so relative file names are not enough. With the
data embedded, one fetch of AGENT.md is all an agent needs.

Usage (run from the data directory):
    python build_agent_doc.py --agent ../weather-agent/AGENT.md --data . \
        --base https://francescnavarro.com/weather/ > AGENT.md.new
"""
from __future__ import annotations

import argparse
import json
import os


def read_json(path: str):
    if os.path.exists(path):
        with open(path) as f:
            return json.load(f)
    return None


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--agent", required=True)
    ap.add_argument("--data", default=".")
    ap.add_argument("--base", required=True)
    ap.add_argument("--archive-links", type=int, default=12)
    args = ap.parse_args()
    base = args.base.rstrip("/") + "/"

    with open(args.agent) as f:
        doc = f.read().rstrip() + "\n"

    latest = read_json(os.path.join(args.data, "latest.json"))
    synoptic = read_json(os.path.join(args.data, "synoptic.json"))
    archive = read_json(os.path.join(args.data, "archive", "index.json")) or []

    out = [doc, "\n---\n", "## Current data (embedded by the workflow; no other fetch needed for a briefing)\n"]
    if latest:
        out.append(f"\n### latest.json (generated {latest.get('generated_at_utc')}, overall_level `{latest.get('overall_level')}`)\n")
        out.append(f"Source: {base}latest.json\n\n```json\n{json.dumps(latest, ensure_ascii=False, separators=(',', ':'))}\n```\n")
    if synoptic:
        out.append(f"\n### synoptic.json (ECMWF run {synoptic.get('run')})\n")
        out.append(f"Source: {base}synoptic.json\n\n```json\n{json.dumps(synoptic, ensure_ascii=False, separators=(',', ':'))}\n```\n")

    out.append("\n### Full URLs\n")
    out.append(f"- Maps overview (6 panels): {base}maps/overview.png\n")
    if synoptic:
        for s in synoptic.get("steps", []):
            out.append(f"- Map +{s['step_h']} h: {base}maps/step_{s['step_h']:03d}.png\n")
    out.append(f"- Archive index: {base}archive/index.json\n")
    if archive:
        out.append(f"\nPrevious runs of latest.json (newest first; {len(archive)} kept, last {min(len(archive), args.archive_links)} shown):\n")
        for url in archive[: args.archive_links]:
            out.append(f"- {url}\n")
    print("".join(out), end="")


if __name__ == "__main__":
    main()
