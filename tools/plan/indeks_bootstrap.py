#!/usr/bin/env python3
"""
indeks_bootstrap.py — TEK SEFERLİK (2026-09-03).

ARŞİV plandaki `📋 TAM LİSTE` (281 alt-faz) + `🧭 FAZLARIN GEREKÇELERİ`
(faz başına KAYNAK) bölümlerinden `fazlar/00-INDEKS.md` iskeletini türetir.
PK (165 AÇIK) ve TALEP (75) satırları json'dan gelir; eşleme sütunu boş doğar
ve ELLE doldurulur.

⚠ Yeniden koşturmak elle yazılmış eşlemeleri EZER. İndeks üretildikten sonra
tek gerçek kaynak 00-INDEKS.md'dir; bu dosya yalnız tarihçe.
"""
import json, os, re, sys
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
ARSIV = PLANS / "ARSIV-continue-nifty-pnueli.md"
if not ARSIV.exists():
    ARSIV = PLANS / "continue-nifty-pnueli.md"
OUT = PLANS / "fazlar/00-INDEKS.md"
if OUT.exists() and os.environ.get("EZ") != "1":
    sys.exit(f"DUR: {OUT} zaten var — elle yazılmış eşlemeleri ezmemek için EZ=1 ister.")

text = ARSIV.read_text(encoding="utf-8")
lines = text.splitlines()

def region(start_re, end_re):
    s = e = None
    for i, l in enumerate(lines):
        if s is None and re.match(start_re, l):
            s = i
        elif s is not None and re.match(end_re, l):
            e = i
            break
    if s is None or e is None:
        sys.exit(f"bölge bulunamadı: {start_re} .. {end_re}")
    return lines[s:e]

# --- TAM LİSTE ---------------------------------------------------------------
tam = region(r"^# 📋 TAM LİSTE", r"^# 📄 ÖRNEK DEĞİL")
fazlar = []
cur = None
for l in tam:
    m = re.match(r"^## FAZ (\d+) · (.+)$", l)
    if m:
        no = int(m.group(1)); rest = m.group(2)
        ad, cumle = rest, ""
        if " — *" in rest:
            ad, cumle = rest.split(" — *", 1)
        elif " — " in rest:
            ad, cumle = rest.split(" — ", 1)
        cumle = cumle.strip().strip("*").strip()
        cur = {"no": no, "ad": ad.strip(), "cumle": cumle, "body": []}
        fazlar.append(cur)
    elif cur is not None:
        cur["body"].append(l)

ID_RE = re.compile(r"`(\d+)\.(\d+)`")
def temizle(s):
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"^(?:·\s*)+", "", s)
    s = re.sub(r"(?:\s*·)+$", "", s)
    s = re.sub(r"\s*\*\*[^*]{1,40}:\*\*\s*$", "", s)   # sondaki **ÖNCÜL:** gibi alt başlık
    s = re.sub(r"^\*\*[^*]{1,40}:\*\*\s*", "", s)
    s = s.replace("|", "/")
    return s.strip(" ·")

toplam = 0
for f in fazlar:
    body = " ".join(f["body"])
    hits = list(ID_RE.finditer(body))
    items = []
    for i, h in enumerate(hits):
        ident = f"{h.group(1)}.{h.group(2)}"
        end = hits[i+1].start() if i+1 < len(hits) else len(body)
        items.append((ident, temizle(body[h.end():end])))
    f["items"] = items
    toplam += len(items)

# --- 🧭 KAYNAK ---------------------------------------------------------------
gerek = region(r"^# 🧭 FAZLARIN GEREKÇELERİ", r"^## 📁 PLAN DOSYASI AĞACI")
kaynak = {}
i = 0
while i < len(gerek):
    m = re.match(r"^## F(\d+) · ", gerek[i])
    if m:
        no = int(m.group(1)); j = i + 1; buf = []
        while j < len(gerek) and not re.match(r"^## F\d+ · ", gerek[j]):
            if "KAYNAK:" in gerek[j] and not buf:
                k = j
                while k < len(gerek) and gerek[k].strip():
                    buf.append(gerek[k].strip()); k += 1
                break
            j += 1
        s = " ".join(buf)
        s = re.sub(r"^.*?KAYNAK:\*{0,2}\s*", "", s)
        s = re.split(r"`\d+\.\d+`", s)[0]          # KAYNAK satırına yapışık alt-faz listesi atılır
        s = re.sub(r"\s+", " ", s).replace("|", "/").strip(" *:")
        kaynak[no] = s
        i = j
    else:
        i += 1

# --- PK + TALEP ---------------------------------------------------------------
pk = json.loads((PLANS / "piksel-plani-2026-08-19.json").read_text())
acik = [k for k in pk["kalemler"] if k.get("durum") == "ACIK"]
tal = json.loads((PLANS / "piksel/talepler.json").read_text())["talepler"]

def kisa(s, n):
    s = re.sub(r"\s+", " ", s or "").replace("|", "/").strip()
    return s if len(s) <= n else s[:n-1] + "…"

# --- YAZ ------------------------------------------------------------------------
o = []
o.append("# FAZ İNDEKSİ — 27 faz · 281 alt-faz · 165 açık PK · 75 talep")
o.append("")
o.append("> **Tek gerçek kaynak bu dosyadır.** `tools/plan/indeks_kapisi.py` bu dosyayı")
o.append("> diske ve git'e karşı doğrular; damga ELLE yazılmaz, script çıktısından kopyalanır.")
o.append("> Alt-faz listesi ARŞİV'in `📋 TAM LİSTE`sinden 2026-09-03'te türetildi")
o.append("> (`tools/plan/indeks_bootstrap.py`, tek seferlik).")
o.append(">")
o.append("> **Durum sözlüğü:** `ÖLÇÜLMEDİ` (varsayılan — kod/kare bakılmadı) ·")
o.append("> `AÇIK(<ölçüm>)` (bakıldı, iş var) · `İNMİŞ(<kanıt>)` (yalnız Kanıt sütunu")
o.append("> diskte VAR olan bir dosyaya işaret ediyorsa) · `READER-EL` · `PARK(<gerekçe>)` ·")
o.append("> `KAPANDI-KARARLA(<gerekçe>)`. Kanıt = kare (`.png`) · prod sorgu çıktısı ·")
o.append("> `commit:<sha>` (**tek başına İNMİŞ'e YETMEZ** — kod varlığı deneyim kanıtı değildir).")
o.append("")
o.append("## TABLO 1 — faz → alt-faz → durum → kanıt → KAYNAK")
o.append("")
o.append("Sütunlar: `alt-faz | ad | durum | kanıt | kaynak` — `kaynak` boşsa fazın KAYNAK'ı miras alınır.")
o.append("")
for f in fazlar:
    o.append(f"### F{f['no']:02d} · {f['ad']}" + (f" — *{f['cumle']}*" if f['cumle'] else ""))
    o.append(f"KAYNAK (faz): {kaynak.get(f['no'], '⚠ KAYNAK YOK')}")
    o.append("")
    o.append("| alt-faz | ad | durum | kanıt | kaynak |")
    o.append("|---|---|---|---|---|")
    for ident, metin in f["items"]:
        o.append(f"| {ident} | {metin} | ÖLÇÜLMEDİ | | |")
    o.append("")
o.append("## TABLO 2 — alt-faz → kapattığı PK kimlikleri")
o.append("")
o.append("<!-- OTOMATİK: `indeks_kapisi.py --tablo2` TABLO 3'ten üretir; elle yazılmaz -->")
o.append("")
o.append("| alt-faz | PK-* |")
o.append("|---|---|")
o.append("")
o.append("## TABLO 3 — PK → onu kapatan alt-faz   ⚠ KAPI-2: 165/165 eşleşmeli")
o.append("")
o.append("Damga sözlüğü: `EŞLENMEDİ` · `alt-faz` (n.m) · `KAPANDI(kanıt)` · `PARK(gerekçe)`. Bir PK birden çok alt-faza bağlanabilir (`;` ile).")
o.append("")
o.append("| PK | ağırlık | sınıf | yüzey | ne | alt-faz | damga |")
o.append("|---|---|---|---|---|---|---|")
for k in acik:
    o.append(f"| {k['id']} | {k.get('agirlik','')} | {k.get('sinif','')} | {kisa(k.get('yuzey',''),40)} | {kisa(k.get('ne',''),110)} | ? | EŞLENMEDİ |")
o.append("")
o.append("## TABLO 4 — TALEP → alt-faz   ⚠ KAPI-5: 75/75 eşleşmeli")
o.append("")
o.append("Damga sözlüğü: `EŞLENMEDİ` · `alt-faz` · `DAİMÎ→<kapı>` (bitmeyen talep; ihlalini ölçen kapı) · `KİLİT(<çelişki>)` · `BAĞLAMSIZ(<ne okunacak>)`.")
o.append("")
o.append("| TALEP | tarih | sınıf | tekrar | metin | alt-faz | damga |")
o.append("|---|---|---|---|---|---|---|")
for t in tal:
    o.append(f"| {t['id']} | {t.get('tarih','')} | {t.get('sinif','')} | {t.get('tekrar','')} | {kisa(t.get('metin',''),110)} | ? | EŞLENMEDİ |")
o.append("")
OUT.write_text("\n".join(o) + "\n", encoding="utf-8")
print(f"ARŞİV: {ARSIV}")
print(f"faz: {len(fazlar)} · alt-faz: {toplam} · KAYNAK'lı faz: {len(kaynak)} · açık PK: {len(acik)} · talep: {len(tal)}")
for f in fazlar:
    print(f"  F{f['no']:02d} {len(f['items']):3d}  kaynak={'✓' if f['no'] in kaynak else '✗'}  {f['ad']}")
print(f"YAZILDI: {OUT}")
