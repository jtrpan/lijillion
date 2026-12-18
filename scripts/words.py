#!/usr/bin/env python3
"""Word data for the pipeline (run with .venv/bin/python; setup: python3 -m venv .venv && .venv/bin/pip install -r scripts/requirements.txt).

  words.py common                       → writes src/data/common.json (words the matcher never "autocorrects")
  words.py zipf "ray gun" Nuketown ...  → {"ray gun": 3.1, ...}  word/phrase familiarity (wordfreq Zipf scale, 0-8)
  words.py dictionary Kenny Pirate ...  → ["Pirate"]: the ones that are dictionary words, not only names
  words.py wordnet fruit.n.01 [--depth 2] [-x edible_nut.n.01 ...]
                                        → every word under those WordNet synsets: [{"name", "aliases", "zipf"}],
                                          one entry per synset (its most common lemma), synonyms as aliases.
                                          --depth N stops N levels down (skips cultivars like "Northern Spy").

Krillion ranks common-noun answers by word familiarity (Linguabase); wordfreq's Zipf scale is the open equivalent:
7 = "the", 5 = "table", 3 = "durian", 0 = unseen.
"""
import json
import re
import sys
from pathlib import Path

from importlib.metadata import version

from wordfreq import top_n_list, zipf_frequency

WF_VERSION = version("wordfreq")

ROOT = Path(__file__).resolve().parent.parent


def zipf(s):
    return zipf_frequency(s, "en")


def common():
    james = json.loads((ROOT / "src/data/james.json").read_text())["words"]
    words = {w for w in top_n_list("en", 60000) if re.fullmatch(r"[a-z]+", w) and zipf(w) >= 3.5}
    words |= {w.lower() for w in james}
    out = {
        "about": f"wordfreq {WF_VERSION}: English words with Zipf >= 3.5, plus src/data/james.json. "
                 "The matcher never fuzzy- or partial-corrects an input that is one of these words.",
        "words": " ".join(sorted(words)),
    }
    (ROOT / "src/data/common.json").write_text(json.dumps(out) + "\n")
    print(f"wrote src/data/common.json: {len(words)} words")


def _wn():
    import nltk
    nltk.data.path.insert(0, str(ROOT / ".venv/nltk_data"))
    try:
        from nltk.corpus import wordnet as wn
        wn.synsets("dog")
    except LookupError:
        nltk.download("wordnet", download_dir=str(ROOT / ".venv/nltk_data"), quiet=True)
        from nltk.corpus import wordnet as wn
    return wn


def dictionary(words):
    """The words a dictionary has in lower case ("pirate", "will"): not just a name ("Kenny", "Trevor")."""
    wn = _wn()
    def known(w):
        forms = {w.lower(), wn.morphy(w.lower()) or w.lower()}  # "tentacles" → tentacle
        return any(l.name() in forms for s in wn.synsets(w.lower()) for l in s.lemmas())
    print(json.dumps([w for w in words if known(w)]))


def wordnet(args):
    import nltk
    nltk.data.path.insert(0, str(ROOT / ".venv/nltk_data"))
    try:
        from nltk.corpus import wordnet as wn
        wn.synsets("dog")
    except LookupError:
        nltk.download("wordnet", download_dir=str(ROOT / ".venv/nltk_data"), quiet=True)
        from nltk.corpus import wordnet as wn
    depth = 99
    if "--depth" in args:
        i = args.index("--depth")
        depth = int(args[i + 1])
        args = args[:i] + args[i + 2 :]
    # "fruit.n.01 -x edible_nut.n.01": roots before -x, exclusions after it
    roots, exclude = (args[: args.index("-x")], args[args.index("-x") + 1 :]) if "-x" in args else (args, [])
    banned = set()
    for x in exclude:
        s = wn.synset(x)
        banned |= {s, *s.closure(lambda t: t.hyponyms() + t.instance_hyponyms())}
    seen, out = set(), []
    for r in roots:
        top = wn.synset(r)
        for s in top.closure(lambda t: t.hyponyms() + t.instance_hyponyms(), depth=depth):
            if s in seen or s in banned:
                continue
            seen.add(s)
            lemmas = [l.name().replace("_", " ") for l in s.lemmas()]
            lemmas = [l for l in dict.fromkeys(lemmas) if not re.search(r"\d", l) and len(l) > 1]
            if not lemmas:
                continue
            scored = sorted(lemmas, key=zipf, reverse=True)
            out.append({"name": scored[0], "aliases": scored[1:], "zipf": round(zipf(scored[0]), 2), "synset": s.name()})
    print(json.dumps(out))


if __name__ == "__main__":
    cmd, *rest = sys.argv[1:] or ["help"]
    if cmd == "common":
        common()
    elif cmd == "zipf":
        print(json.dumps({w: round(zipf(w), 2) for w in rest}))
    elif cmd == "wordnet":
        wordnet(rest)
    elif cmd == "dictionary":
        dictionary(rest)
    else:
        print(__doc__)
