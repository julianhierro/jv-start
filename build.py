#!/usr/bin/env python3
"""Builds the Jacked Vegans client hub (start.jackedvegans.com) from notion-content.json.

The JSON is the full block dump of the old Notion site. Every word on the pages comes
from there verbatim. Run:  python3 build.py   -> writes index.html + one folder per page.
"""
import html, json, os

HERE = os.path.dirname(os.path.abspath(__file__))
D = json.load(open(os.path.join(HERE, "notion-content.json")))
B = D["blocks"]
ROOT = "26ed84b6-b63d-80b3-b0b8-cf07655a435f"

# page id -> (slug, short description used on the home cards)
PAGES = {
    "2e9d84b6-b63d-80e5-9864-e1933fef3b68": "start-here",
    "2e9d84b6-b63d-80e9-8bee-fee124421f9b": "track-your-progress",
    "2e9d84b6-b63d-80e4-8043-f84b06588bc5": "recovery",
    "2e9d84b6-b63d-802b-86ce-e4bc1fe9b2e7": "call-schedule",
    "2e9d84b6-b63d-801c-af99-e73ada997759": "call-recordings",
}
IMAGES = {  # Notion attachment -> local file
    "image": "/assets/progress-photo-examples.png",
}


def esc(s):
    return html.escape(s, quote=True)


def title_of(bid):
    return "".join(seg[0] for seg in B[bid].get("properties", {}).get("title", []))


def icon_of(bid):
    ic = B[bid].get("format", {}).get("page_icon", "")
    return ic if ic and not ic.startswith(("notion://", "http", "attachment")) else ""


def rich(segs, strip=True):
    out = []
    for seg in segs or []:
        text = seg[0]
        anns = seg[1] if len(seg) > 1 else []
        link = None
        piece = None
        for a in anns:
            k = a[0]
            if k == "lm":  # link mention (rich link preview)
                link = a[1].get("href")
                # Amazon's auto preview title is huge; keep only the product name part
                piece = esc((a[1].get("title") or link).split(" - ")[0])
            elif k == "eoi":  # external object (Zoom link)
                obj = B.get(a[1], {})
                link = obj.get("format", {}).get("original_url") or obj.get("format", {}).get("uri")
                piece = esc(link or "")
            elif k == "p":
                pid = a[1]
                link = "/" + PAGES[pid] + "/" if pid in PAGES else None
                piece = esc(title_of(pid)) if pid in B else ""
        if piece is None:
            piece = esc(text).replace("\n", "<br>")
        for a in anns:
            k = a[0]
            if k == "b":
                piece = f"<strong>{piece}</strong>"
            elif k == "i":
                piece = f"<em>{piece}</em>"
            elif k == "s":
                piece = f"<s>{piece}</s>"
            elif k == "_":
                piece = f"<u>{piece}</u>"
            elif k == "c":
                piece = f"<code>{piece}</code>"
            elif k == "a":
                link = a[1]
        if link:
            ext = link.startswith("http")
            tgt = ' target="_blank" rel="noopener"' if ext else ""
            piece = f'<a href="{esc(link)}"{tgt}>{piece}</a>'
        out.append(piece)
    s = "".join(out)
    if strip:
        while s.startswith("<br>"):
            s = s[4:]
        s = s.replace("<strong><br>", "<strong>").replace("<br></strong>", "</strong>")
        while s.startswith("<br>"):
            s = s[4:]
    return s.strip()


def children(bid):
    return [c for c in (B.get(bid, {}).get("content") or []) if c in B and B[c].get("alive", True) is not False]


def render_list(ids):
    out, i = [], 0
    while i < len(ids):
        b = B[ids[i]]
        t = b.get("type")
        if t in ("bulleted_list", "numbered_list"):
            tag = "ul" if t == "bulleted_list" else "ol"
            items = []
            while i < len(ids) and B[ids[i]].get("type") == t:
                cid = ids[i]
                inner = rich(B[cid].get("properties", {}).get("title"))
                kids = children(cid)
                items.append(f"<li>{inner}{render_list(kids) if kids else ''}</li>")
                i += 1
            out.append(f"<{tag}>" + "".join(items) + f"</{tag}>")
            continue
        out.append(render_block(ids[i]))
        i += 1
    return "\n".join(x for x in out if x)


def render_block(bid):
    b = B[bid]
    t = b.get("type")
    p = b.get("properties", {})
    txt = rich(p.get("title"))
    kids = children(bid)
    if t == "text":
        if not txt:
            return ""
        return f"<p>{txt}</p>" + (f'<div class="indent">{render_list(kids)}</div>' if kids else "")
    if t in ("header", "sub_header", "sub_sub_header"):
        lvl = {"header": 2, "sub_header": 3, "sub_sub_header": 4}[t]
        plain = txt.replace("<strong>", "").replace("</strong>", "")
        if kids:  # toggle heading
            return (f'<details class="toggle h{lvl}"><summary><h{lvl}>{plain}</h{lvl}></summary>'
                    f'<div class="toggle-body">{render_list(kids)}</div></details>')
        return f"<h{lvl}>{plain}</h{lvl}>"
    if t == "divider":
        return "<hr>"
    if t == "image":
        return (f'<figure><img src="{IMAGES["image"]}" alt="Progress picture examples" loading="lazy"></figure>')
    if t == "embed":
        # The old Indify widget showed Julian's whole calendar (personal events too).
        # Replaced with the weekly call schedule only.
        return SCHEDULE_HTML
    if t == "page":
        return ""
    return f"<p>{txt}</p>" if txt else ""


# Weekly calls live in Supabase (jv_calls table) and are managed at /admin/.
SCHEDULE_HTML = """
<div class="schedule" id="schedule" data-noedit></div>
<p class="tz-note" id="tz-note" data-noedit></p>
<script src="/assets/schedule.js"></script>
<script>JVCalls.render(document.getElementById('schedule'), document.getElementById('tz-note'));</script>
"""


def shell(title, body, *, home=False, icon="", site="jv-start-home"):
    cfg = '{ site:"%s", page:1, pwKey:"jv", api:"https://jv-dashboard-chi.vercel.app/api/content" }' % site
    crumb = "" if home else '<a class="back" href="/">&larr; Welcome To Jacked Vegans</a>'
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{esc(title)} | Jacked Vegans</title>
<link rel="icon" href="/assets/icon.jpg">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css">
<meta name="robots" content="noindex">
<script>window.JV_EDITOR_EARLY={cfg};</script>
<style>html.jv-hold body,html.jv-pending body{{visibility:hidden}}</style>
<script src="/assets/jv-edit-head.js"></script>
</head>
<body>
<header class="cover"><a href="/"><img src="/assets/cover.png" alt="Jacked Vegans"></a></header>
<main class="page">
{crumb}
<div class="page-icon">{icon if icon else '<img src="/assets/icon.jpg" alt="">'}</div>
<h1>{esc(title)}</h1>
{body}
</main>
<footer>&copy; Jacked Vegans</footer>
<script>
// keep toggles that hold the current #hash open
if (location.hash) {{ const el = document.querySelector(location.hash); if (el) el.closest('details')?.setAttribute('open',''); }}
</script>
<script>window.JV_EDITOR={cfg};</script>
<script src="/assets/jv-edit.js"></script>
</body>
</html>
"""


def build():
    # home
    cards = []
    for c in children(ROOT):
        b = B[c]
        if b.get("type") == "page":
            cards.append(f'<a class="card" href="/{PAGES[c]}/"><span class="emoji">{icon_of(c)}</span>'
                         f'<span class="label">{esc(title_of(c))}</span><span class="arrow">&rarr;</span></a>')
        elif b.get("type") == "text":
            t = rich(b.get("properties", {}).get("title"))
            if t:
                cards.append(f'<p class="lead">{t}</p>')
    with open(os.path.join(HERE, "index.html"), "w") as f:
        f.write(shell(title_of(ROOT), '<nav class="cards">' + "\n".join(cards) + "</nav>", home=True))
    for pid, slug in PAGES.items():
        body = render_list(children(pid))
        os.makedirs(os.path.join(HERE, slug), exist_ok=True)
        with open(os.path.join(HERE, slug, "index.html"), "w") as f:
            f.write(shell(title_of(pid), body, icon=icon_of(pid), site="jv-start-" + slug))
    print("built", 1 + len(PAGES), "pages")


if __name__ == "__main__":
    build()
