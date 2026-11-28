#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Metin işleme motoru."""

import sys
import json
import re
import os

BASE = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(BASE, "..", "data", "badwords.json")


def load_words():
    try:
        with open(DATA_PATH, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def mask_word(word: str) -> str:
    if len(word) <= 1:
        return "*"
    return word[0] + "*" * (len(word) - 1)


def process_text(text: str):
    dictionary = load_words()
    all_words = set()
    for lang, words in dictionary.items():
        for w in words:
            all_words.add(w.lower())

    if not all_words:
        return {"output": text, "matches": 0, "words": []}

    found = []

    def repl(m):
        original = m.group(0)
        found.append(original)
        return mask_word(original)

    pattern = re.compile(
        r"(?<![\w])(" + "|".join(
            re.escape(w) for w in sorted(all_words, key=len, reverse=True)
        ) + r")(?![\w])",
        re.IGNORECASE | re.UNICODE,
    )

    out = pattern.sub(repl, text)
    return {"output": out, "matches": len(found), "words": found}


if __name__ == "__main__":
    raw = sys.stdin.read()
    try:
        data = json.loads(raw)
        text = data.get("text", "")
    except Exception:
        text = raw
    print(json.dumps(process_text(text), ensure_ascii=False))