#!/usr/bin/env python3
"""Build search-index.json by parsing the generated wiki HTML pages.

Walks every *.html in this folder, extracts the <title> and each heading
(h1/h2/h3 with an id) plus the text that follows it, and emits one search
record per heading + one page-level record. Stdlib only.
"""
import html
import json
import os
import re

WIKI_DIR = os.path.dirname(os.path.abspath(__file__))

# page id -> friendly title (mirrors app.js manifest order)
PAGE_TITLES = {
    "index": "Home",
    "architecture": "Architecture",
    "data-flow": "Request Lifecycle",
    "memory-system": "Memory System",
    "vector-store": "Vector Store (FAISS)",
    "retrieval-pipeline": "Retrieval Pipeline",
    "structured-artifacts": "Structured Artifacts",
    "learning-pipeline": "Learning Pipeline",
    "generation": "Generation & ReAct",
    "temporal-reasoning": "Temporal Reasoning",
    "quantitative-reasoning": "Quantitative Reasoning",
    "self-correcting-retrieval": "Self-Correcting Retrieval",
    "tool-system": "Tool System & Skills",
    "prompts": "Prompt Catalog",
    "benchmarks": "Benchmarks & Eval",
    "api-deployment": "API & Deployment",
    "evolution": "Agent Evolution",
    "surprises": "Surprises & Gotchas",
    "glossary": "Glossary & Concepts",
}


def clean(s):
    s = html.unescape(s or "")
    s = re.sub(r"\s+", " ", s)
    return s.strip()


HEAD_RE = re.compile(r"<(h[123])\b[^>]*\bid=\"([^\"]+)\"[^>]*>(.*?)</\1>", re.I | re.S)
TAG_RE = re.compile(r"<[^>]+>")
TITLE_RE = re.compile(r"<title>(.*?)</title>", re.I | re.S)
SCRIPT_RE = re.compile(r"<(script|style)\b.*?</\1>", re.I | re.S)


def strip_tags(s):
    return clean(TAG_RE.sub(" ", s))


def build():
    records = []
    for fn in sorted(os.listdir(WIKI_DIR)):
        if not fn.endswith(".html"):
            continue
        pid = fn[:-5]
        path = os.path.join(WIKI_DIR, fn)
        with open(path, encoding="utf-8") as f:
            raw = f.read()
        raw_noscript = SCRIPT_RE.sub(" ", raw)
        tm = TITLE_RE.search(raw)
        page_title = clean(TAG_RE.sub("", tm.group(1))) if tm else PAGE_TITLES.get(pid, pid)
        page_title = page_title.split("·")[0].strip() or PAGE_TITLES.get(pid, pid)

        heads = list(HEAD_RE.finditer(raw_noscript))
        # page-level record (lead = first paragraph after the H1 block)
        lead = ""
        lp = re.search(r"<p class=\"lead\">(.*?)</p>", raw_noscript, re.I | re.S)
        if lp:
            lead = strip_tags(lp.group(1))
        records.append({
            "page": pid,
            "title": PAGE_TITLES.get(pid, page_title),
            "section": "",
            "anchor": "",
            "text": lead[:240],
            "keywords": PAGE_TITLES.get(pid, page_title),
        })

        for i, m in enumerate(heads):
            tag, hid, inner = m.group(1).lower(), m.group(2), m.group(3)
            htext = strip_tags(inner)
            if not htext or hid == "":
                continue
            start = m.end()
            end = heads[i + 1].start() if i + 1 < len(heads) else len(raw_noscript)
            body = strip_tags(raw_noscript[start:end])
            records.append({
                "page": pid,
                "title": htext,
                "section": tag,
                "anchor": hid,
                "text": body[:260],
                "keywords": (PAGE_TITLES.get(pid, page_title) + " " + htext),
            })

    out = {"count": len(records), "records": records}
    with open(os.path.join(WIKI_DIR, "search-index.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"wrote search-index.json: {len(records)} records from "
          f"{len([r for r in records if r['anchor']==''])} pages")


if __name__ == "__main__":
    build()
