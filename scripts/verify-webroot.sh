#!/usr/bin/env bash
set -euo pipefail

# Enforces the deployed webroot allowlist, SEO/AEO metadata limits, JSON-LD integrity,
# FAQ 1:1 parity, local asset resolution, sitemap alignment, and anti-regression checks.

SITE_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$SITE_ROOT"

python3 - "$SITE_ROOT" <<'PY'
import json, os, re, subprocess, sys, xml.etree.ElementTree as ET
from html import unescape
from html.parser import HTMLParser

SITE_ROOT = sys.argv[1]

ALLOWLIST = [
    "index.html",
    "buy/index.html",
    "privacy.html",
    "terms.html",
    "update/index.html",
    "404.html",
]

INDEXABLE = {
    "index.html":   "https://ontheverge.app/",
    "privacy.html": "https://ontheverge.app/privacy.html",
    "terms.html":   "https://ontheverge.app/terms.html",
}

NON_INDEXABLE = {"buy/index.html", "update/index.html", "404.html"}

VERIFICATION_FILES = {
    "googleaf8c8cd0233e1dcb.html": "google-site-verification: googleaf8c8cd0233e1dcb.html",
}

errors = []
def fail(tag, msg):
    errors.append(f"FAIL [{tag}]: {msg}")

# 1. Check tracked + non-ignored .html files against allowlist
try:
    out = subprocess.check_output(
        ["git", "-C", SITE_ROOT, "ls-files", "--cached", "--others", "--exclude-standard", "*.html", "**/*.html"],
        text=True,
    )
    html_files = sorted(set(line.strip() for line in out.splitlines() if line.strip()))
except Exception:
    html_files = []
    for root, dirs, files in os.walk(SITE_ROOT):
        dirs[:] = [d for d in dirs if d not in (".git", "drafts")]
        for fn in files:
            if fn.endswith(".html"):
                html_files.append(os.path.relpath(os.path.join(root, fn), SITE_ROOT))
    html_files.sort()

for f in html_files:
    if f not in ALLOWLIST and f not in VERIFICATION_FILES:
        fail("allowlist", f"Disallowed non-ignored HTML file in webroot: {f}")

for f in ALLOWLIST:
    if not os.path.isfile(os.path.join(SITE_ROOT, f)):
        fail("missing", f"Required allowlisted file missing: {f}")

for f, expected in VERIFICATION_FILES.items():
    vpath = os.path.join(SITE_ROOT, f)
    if not os.path.isfile(vpath):
        fail("missing", f"Required verification file missing: {f}")
    elif open(vpath, encoding="utf-8").read() != expected:
        fail("verification", f"Verification file {f} content mismatch")

# 2. Banned strings across allowlisted HTML, js/, site.webmanifest, llms.txt
BANNED_PATTERNS = [
    (r"(^|[^0-9])9\.99",                         "stale '$9.99' price"),
    (r"googletagmanager\.com|redditstatic\.com|plausible\.io", "banned/retired third-party tracker"),
    (r"fonts\.googleapis\.com|fonts\.gstatic\.com", "external Google Fonts (must self-host)"),
    (r"lemonsqueezy\.com|buy\.ontheverge\.app/checkout", "legacy Lemon Squeezy checkout"),
    (r"TODO\(human\)",                           "unresolved TODO(human)"),
    (r"(?-i:POLAR_[A-Z0-9_]+)",                  "unresolved Polar placeholder"),
    (r"polar_oat_[A-Za-z0-9_]+",                 "leaked Polar Organization Access Token"),
    (r"30-day trial|30 days free|7-day",         "stale trial length"),
    (r'"price"\s*:\s*"0(\.00)?"',                "free $0 Offer in JSON-LD"),
    (r"ambient task manager",                    "banned positioning phrase 'ambient task manager'"),
    (r"8-pixel",                                 "banned copy phrase '8-pixel'"),
    (r"\bKomal\b",                               "legacy entity name 'Komal'"),
    (r"ProductivityApplication",                 "unsupported Google category 'ProductivityApplication'"),
    (r"AggregateRating|aggregateRating",         "fabricated AggregateRating schema"),
]

SCAN_FILES = list(ALLOWLIST) + [
    "js/release.js",
    "js/site.js",
    "site.webmanifest",
    "llms.txt",
    "robots.txt",
]

for rel in SCAN_FILES:
    path = os.path.join(SITE_ROOT, rel)
    if not os.path.isfile(path):
        fail("missing", f"Required site asset missing: {rel}")
        continue
    text = open(path, encoding="utf-8").read()
    for pat, label in BANNED_PATTERNS:
        if re.search(pat, text, re.I):
            fail("banned", f"{rel}: matched {label}")

# 3. Validate each HTML file: metadata, landmarks, local asset paths, JSON-LD, FAQ sync
def check_local_asset(page, ref):
    if not ref or ref.startswith(("#", "mailto:", "tel:", "data:", "javascript:")):
        return
    if ref.startswith("https://ontheverge.app/"):
        rel = ref[len("https://ontheverge.app/"):]
    elif ref.startswith("/"):
        rel = ref.lstrip("/")
    else:
        return  # external URL
    rel = rel.split("#", 1)[0].split("?", 1)[0]
    if not rel:
        return
    target = os.path.join(SITE_ROOT, rel)
    if rel.endswith("/") or os.path.isdir(target):
        idx = os.path.join(target, "index.html")
        if not os.path.isfile(idx):
            fail("broken-asset", f"{page}: local route '/{rel}' missing index.html")
    elif not os.path.isfile(target):
        fail("broken-asset", f"{page}: local asset '/{rel}' does not exist on disk")

def normalize_text(s):
    s = re.sub(r"<[^>]+>", "", s)
    s = unescape(s)
    return re.sub(r"\s+", " ", s).strip()

for rel in ALLOWLIST:
    path = os.path.join(SITE_ROOT, rel)
    if not os.path.isfile(path):
        continue
    html = open(path, encoding="utf-8").read()

    # Local asset checks in HTML attributes
    for attr_val in re.findall(r'(?:src|href|poster)="([^"]+)"', html):
        check_local_asset(rel, attr_val)
    for meta_img in re.findall(r'<meta[^>]+(?:property|name)="(?:og:image|twitter:image)"[^>]+content="([^"]+)"', html):
        check_local_asset(rel, meta_img)

    # Single <h1> and <main> landmark
    h1s = re.findall(r"<h1\b", html, re.I)
    if len(h1s) != 1:
        fail("h1", f"{rel}: expected 1 <h1>, found {len(h1s)}")
    if "<main" not in html.lower():
        fail("landmark", f"{rel}: missing <main> landmark")

    # Title length
    tm = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
    if not tm:
        fail("title", f"{rel}: missing <title>")
    else:
        title_txt = normalize_text(tm.group(1))
        if len(title_txt) > 60:
            fail("title", f"{rel}: title too long ({len(title_txt)} > 60 chars): {title_txt!r}")

    if rel in INDEXABLE:
        dm = re.search(r'<meta\s+name="description"\s+content="([^"]+)"', html, re.I)
        if not dm:
            fail("meta-desc", f"{rel}: missing meta description")
        else:
            desc_txt = unescape(dm.group(1)).strip()
            if len(desc_txt) > 155:
                fail("meta-desc", f"{rel}: meta description too long ({len(desc_txt)} > 155 chars)")
        cm = re.search(r'<link\s+rel="canonical"\s+href="([^"]+)"', html, re.I)
        if not cm or cm.group(1) != INDEXABLE[rel]:
            fail("canonical", f"{rel}: canonical mismatch (expected {INDEXABLE[rel]!r}, got {cm.group(1) if cm else None!r})")
    elif rel in NON_INDEXABLE:
        if not re.search(r'<meta\s+name="robots"\s+content="noindex', html, re.I):
            fail("robots", f"{rel}: non-indexable route missing noindex meta tag")

    # JSON-LD parsing + local URL check + FAQPage 1:1 verification
    ld_blocks = re.findall(r'<script[^>]+type="application/ld\+json"[^>]*>(.*?)</script>', html, re.S | re.I)
    faq_nodes = []
    for i, raw in enumerate(ld_blocks):
        try:
            parsed = json.loads(raw)
        except Exception as exc:
            fail("json-ld", f"{rel}: invalid JSON-LD block #{i+1}: {exc}")
            continue
        def walk(obj):
            if isinstance(obj, dict):
                if obj.get("@type") == "FAQPage":
                    faq_nodes.append(obj)
                for k, v in obj.items():
                    if k in ("image", "contentUrl", "thumbnailUrl") and isinstance(v, str):
                        check_local_asset(rel, v)
                    elif k == "url" and isinstance(v, str) and v.startswith("https://ontheverge.app/") and "#" not in v:
                        check_local_asset(rel, v)
                    walk(v)
            elif isinstance(obj, list):
                for item in obj:
                    walk(item)
        walk(parsed)

    if faq_nodes:
        visible_faqs = []
        for dm in re.finditer(r"<details\b[^>]*>\s*<summary>(.*?)</summary>\s*<div class=\"a\">(.*?)</div>\s*</details>", html, re.S):
            q = normalize_text(re.sub(r'<span class="pm">.*?</span>', "", dm.group(1)))
            a = normalize_text(dm.group(2))
            visible_faqs.append((q, a))
        schema_faqs = []
        for fn in faq_nodes:
            for item in fn.get("mainEntity", []):
                schema_faqs.append((
                    normalize_text(item.get("name", "")),
                    normalize_text(item.get("acceptedAnswer", {}).get("text", "")),
                ))
        if visible_faqs != schema_faqs:
            fail("faq-sync", f"{rel}: FAQPage JSON-LD ({len(schema_faqs)} items) does not match visible FAQ ({len(visible_faqs)} items)")

# 4. Verify sitemap.xml lists exact indexable URLs
sitemap_path = os.path.join(SITE_ROOT, "sitemap.xml")
if not os.path.isfile(sitemap_path):
    fail("sitemap", "Missing sitemap.xml")
else:
    sroot = ET.fromstring(open(sitemap_path, encoding="utf-8").read())
    sm_ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    locs = sorted(el.text.strip() for el in sroot.findall("./sm:url/sm:loc", sm_ns) if el.text)
    expected_locs = sorted(INDEXABLE.values())
    if locs != expected_locs:
        fail("sitemap", f"sitemap.xml URLs {locs} != expected indexable URLs {expected_locs}")

if errors:
    for e in errors:
        print(e, file=sys.stderr)
    sys.exit(1)

print(f"OK: webroot allowlist, SEO/AEO limits, local assets, JSON-LD, FAQ parity, and sitemap verified ({len(ALLOWLIST)} HTML pages, {len(INDEXABLE)} indexable, {len(VERIFICATION_FILES)} verification)")
PY
