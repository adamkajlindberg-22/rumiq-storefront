#!/usr/bin/env python3
"""The pages' own code, read the way a screen reader and a search engine read it (varv 2, 1 jan): every built page has one h1 and no
jump between heading levels, no block inside a line of text, no id twice, no picture without an alt, no menu or tab without its parts,
and no link that leads nowhere. Run after a full build:
   python3 test/sidkod.py"""
import re, sys
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr", "path", "circle", "rect", "line", "ellipse", "polyline", "polygon", "use", "stop"}
BLOCK = {"div", "p", "ul", "ol", "dl", "table", "section", "article", "nav", "form", "h1", "h2", "h3", "h4", "h5", "h6", "figure", "fieldset", "details", "blockquote", "pre", "hr", "main", "aside", "header", "footer"}
TEXT = {"span", "p", "b", "small", "em", "strong", "h1", "h2", "h3", "h4", "button", "label"}
MENU = {"menuitem", "menuitemradio", "menuitemcheckbox", "group", "separator", "none", "presentation"}


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.st, self.heads, self.ids, self.bad, self.tabs, self.panels, self.links = [], [], {}, [], [], set(), set()

    def handle_starttag(self, t, attrs):
        a = dict(attrs)
        up = self.st[-1] if self.st else ("", {})
        if t in BLOCK:
            wrong = next((x[0] for x in self.st if x[0] in TEXT), None)
            if wrong and not any(x[0] == "svg" for x in self.st):
                self.bad.append(f"<{t}> inside <{wrong}>")
        if t == "a" and any(x[0] in ("a", "button") for x in self.st):
            self.bad.append("a link inside a link or a button")
        if re.fullmatch("h[1-6]", t):
            self.heads.append(int(t[1]))
        if a.get("id"):
            self.ids[a["id"]] = self.ids.get(a["id"], 0) + 1
        if t == "img" and "alt" not in a:
            self.bad.append("a picture without alt " + str(a.get("src"))[:60])
        if up[1].get("role") == "menu" and a.get("role") not in MENU:
            self.bad.append(f"<{t}> straight in a menu")
        if a.get("role") == "tab":
            self.tabs.append(a.get("aria-controls") or "?")
        if a.get("role") == "tabpanel":
            self.panels.add(a.get("id"))
        if t == "a" and a.get("href", "x") == "":
            self.bad.append("an empty link")
        if t == "a" and re.fullmatch(r"[a-z0-9-]+/", a.get("href", "")):
            self.links.add(a["href"][:-1])
        if t not in VOID:
            self.st.append((t, a))

    def handle_endtag(self, t):
        for i in range(len(self.st) - 1, -1, -1):
            if self.st[i][0] == t:
                del self.st[i:]
                break


fails, n = [], 0
pages = sorted(ROOT.glob("*/index.html")) + [ROOT / "index.html", ROOT / "404.html"]
have = {p.parent.name for p in pages}
for f in pages:
    name = f.parent.name if f.parent != ROOT else f.name
    p = Page()
    p.feed(re.sub(r"<noscript>.*?</noscript>", "", f.read_text(encoding="utf-8"), flags=re.S))
    why = list(dict.fromkeys(p.bad))
    if p.heads.count(1) != 1:
        why.append(f"{p.heads.count(1)} h1")
    after = p.heads[p.heads.index(1):] if 1 in p.heads else []
    if any(b > a + 1 for a, b in zip(after, after[1:])):
        why.append(f"the headings jump {after}")
    why += [f"id {k} {v} times" for k, v in p.ids.items() if v > 1]
    why += [f"tab without its panel: {c}" for c in p.tabs if c not in p.panels]
    why += [f"a link to a page that is not built: {x}" for x in sorted(p.links - have) if not (ROOT / x).exists()]
    n += 1
    if why:
        fails.append(name)
        print("  FAIL", name, "|", "; ".join(why[:6]))
print(f"\n{n - len(fails)} of {n} pages passed")
sys.exit(1 if fails else 0)
