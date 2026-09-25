#!/usr/bin/env python3
"""
indeks_kapisi.py — PLANIN GÜVEN DAMGASINI BEN DEĞİL BU SCRIPT KOYAR (2026-09-03).

`~/.claude/plans/fazlar/00-INDEKS.md`'yi diske ve git'e karşı beş kapıdan geçirir:

  KAPI-1 KAYNAK   her alt-fazın KAYNAK'ı diskte VAR OLAN bir belgeye çözülüyor mu
  KAPI-2 PK       piksel-plani'nin her AÇIK PK'sı ≥1 alt-faza ya da KAPANDI/PARK'a bağlı mı
  KAPI-3 TALEP    talepler.json'un 75 talebi eşlendi mi
  KAPI-4 KANIT    durumu `İNMİŞ` ya da `KANITLI` TAŞIYAN her satırın (İNMİŞ · KANITLI·KOD İNMİŞ ·
                  KOD İNMİŞ · KANITLI · KANITLI·DAMGALANDI) kanıt sütunu diskte VAR OLAN bir dosya mı
                  (`commit:<sha>` tek başına YETMEZ — kod varlığı deneyim kanıtı değildir).
                  🔴 0.16 (2026-09-05): eskiden yalnız `İNMİŞ(` ile BAŞLAYAN satır sayılıyordu;
                  `KANITLI·KOD İNMİŞ` damgalı 13 satır kanıt kapısından hiç geçmiyordu.
  KAPI-5 BAYATLIK PLAN.md'deki ölçüm damgası 48 saatten yeni mi ve beş hattın HİÇBİRİNDE
                  ölçümden SONRA **KOD** commit'i yok mu (varsa plan yeniden ölçülmeden onaya sunulamaz).
                  🔴 0.15 (2026-09-05): eskiden HER commit sayılıyordu; damgala ÖLÇÜM saatini yazıp
                  ardından DURUM/CEVAPLAR commit'i gelince damga kendini kızartıyordu. Bayatlık artık
                  KOD_YOLLARI'na (src/ tools/ prisma/ tests/ … — hat başına) çapalı; yalnız-defter
                  commit'i (DURUM.md, CEVAPLAR.md, *.md) planı bayatlatmaz — plan kodu anlatır, defteri değil.

Çıkış kodu: beş kapı da geçtiyse 0, aksi hâlde 1. Damga satırı `--damga` ile alınır ve
PLAN.md'nin tepesine KOPYALANIR (elle yazılmaz).

Kullanım:
  python3 tools/plan/indeks_kapisi.py            # tam rapor
  python3 tools/plan/indeks_kapisi.py --damga    # yalnız damga satırı
  python3 tools/plan/indeks_kapisi.py --tablo2   # TABLO 2'yi TABLO 3'ten yeniden üret (yazar)
  PLANS_DIR=/tmp/kopya python3 tools/plan/indeks_kapisi.py   # mutasyon için kopya üstünde
"""
import argparse, json, os, re, subprocess, sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

HOME = Path.home()
PLANS = Path(os.environ.get("PLANS_DIR", HOME / ".claude/plans"))
IDX = PLANS / "fazlar/00-INDEKS.md"
PLAN = PLANS / "PLAN.md"   # canlı plan (T14: continue-nifty-pnueli.md Reader’ın onayladığı plan, DOKUNULMAZ)
DOCS = HOME / "Documents"
KOKLER = [  # KAYNAK çözümleme kökleri (varsa okunur, yoksa atlanır)
    PLANS,
    DOCS / "CryptoHighwayRaporlari",
    DOCS / "CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0/docs",
    DOCS / "CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0",   # kök md'ler (HUKUM-DEFTERI …)
    DOCS / "CryptoHighwayIOS/Doctrine",
    DOCS / "CryptoHighwayIOS/ContentPacks",
    DOCS / "CryptoHighwayIOS/AppStoreSubmission",
    DOCS / "CryptoHighwayIOS",                                           # kök md'ler + karne/
    DOCS / "CryptoHighwayIOS-gorsel",
    DOCS / "CryptoHighwayIOS-anatomi",
    HOME / ".claude/projects/-Users-ustareader-Documents-CryptoH1-CryptoHighwayServer/memory",
    HOME / ".claude/skills",
]
HATLAR = {  # KAPI-5 git hatları
    "sunucu":  DOCS / "CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0",
    "iOS":     DOCS / "CryptoHighwayIOS",
    "gorsel":  DOCS / "CryptoHighwayIOS-gorsel",
    "anatomi": DOCS / "CryptoHighwayIOS-anatomi",
    "RN":      DOCS / "CryptoH1/CryptoHighwayRN",
}
# KAPI-5 için "KOD" sayılan yollar (hat başına). Bu listenin DIŞINDA kalan bir commit
# (DURUM.md · CEVAPLAR.md · THE_NEW_READER.md · Doctrine/*.md …) planı BAYATLATMAZ:
# plan kodu anlatır, defteri değil (0.15). Yol listesi boş/eşleşmezse tüm ağaç sayılır.
KOD_YOLLARI = {
    "sunucu":  ["src", "tools", "prisma", "scripts", "tests", "package.json", "tsconfig.json"],
    "iOS":     ["CryptoHighway", "CryptoHighway.xcodeproj", "tools", "scripts"],
    "gorsel":  ["CryptoHighway", "CryptoHighway.xcodeproj", "tools", "scripts"],
    "anatomi": ["CryptoHighway", "CryptoHighway.xcodeproj", "tools", "scripts", "CryptoHighwayUITests"],
    "RN":      ["src", "android", "ios", "package.json"],
}
# Kendi kendini sınama için (tools/plan/kapi_test.py): hatlar ve kod yolları JSON ile ezilebilir.
if os.environ.get("KAPI_HATLAR"):
    _h = json.loads(os.environ["KAPI_HATLAR"])
    HATLAR = {k: Path(v) for k, v in _h.items()}
if os.environ.get("KAPI_KOD_YOLLARI"):
    KOD_YOLLARI = json.loads(os.environ["KAPI_KOD_YOLLARI"])
UZANTI = {".md", ".json", ".ts", ".tsx", ".swift", ".py", ".html", ".txt", ".png", ".jpg", ".jpeg",
          ".mov", ".mp4", ".log", ".pdf", ".sh", ".jq", ".adoc", ".yml", ".yaml", ".csv"}
ATLA = {"node_modules", ".git", "DerivedData", "build", ".build", "Pods", "dist", ".claude"}

# ---------------------------------------------------------------- dosya haritası
def dosya_haritasi():
    ad, yol = {}, []
    for kok in KOKLER:
        if not kok.exists():
            continue
        derin = 1 if kok.name in ("CryptoHighwayIOS", "kusak-0", "CryptoHighwayIOS-gorsel", "CryptoHighwayIOS-anatomi") else 12
        for p in kok.rglob("*"):
            try:
                rel = p.relative_to(kok)
            except ValueError:
                continue
            if any(part in ATLA for part in rel.parts):
                continue
            if len(rel.parts) > derin and kok.name in ("CryptoHighwayIOS", "kusak-0", "CryptoHighwayIOS-gorsel", "CryptoHighwayIOS-anatomi"):
                # depo köklerinde yalnız kök md'ler + karne/ (kanıt kareleri)
                if rel.parts[0] != "karne":
                    continue
            if p.is_file() and p.suffix.lower() in UZANTI:
                ad.setdefault(p.name, []).append(p)
                yol.append(p)
    return ad, yol

def coz(token, ad, yol):
    """Bir backtick token'ını diskteki dosyaya çözer; bulamazsa None."""
    t = token.strip().strip("`")
    t = re.split(r"\s*§", t)[0]                       # `dosya.md §4.1` → dosya.md
    t = t.strip(" .:,;()*")
    if not t or " " in t.strip("/ ") and "/" not in t:
        # boşluklu token: `gorsel/ HUKUM-DEFTERI` gibi kırık yolları tek tek dene
        pass
    adaylar = []
    for parca in re.split(r"\s+", t):                  # yalnız boşlukta böl — {a,b,c} virgülü korunur
        parca = parca.strip(" `'\"()*,;")
        if not parca:
            continue
        m = re.match(r"^(.*)\{([^}]*)\}(.*)$", parca)   # {a,b,c} genişlet
        if m:
            for alt in m.group(2).split(","):
                adaylar.append(m.group(1) + alt.strip() + m.group(3))
        else:
            adaylar.append(parca)
    for a in adaylar:
        if a.startswith("/") and Path(a).is_file():
            return Path(a)
        if a.startswith("~/") and (HOME / a[2:]).is_file():
            return HOME / a[2:]
        base = a.split("/")[-1]
        if not base or base.startswith("PK-") or base.startswith("TALEP-") or base.startswith("GEREK-"):
            continue
        # tam göreli yol eşleşmesi
        for p in yol:
            if str(p).endswith("/" + a):
                return p
        # basename
        if base in ad:
            return ad[base][0]
        # ön-ek (uzantısız ya da kesik ad): `05-ios-bug-ux` → `05-ios-bug-ux-analizi.md`
        if len(base) >= 6 and re.match(r"^[\w\-.]+$", base):
            for name, ps in ad.items():
                if name.startswith(base):
                    return ps[0]
    return None

# ---------------------------------------------------------------- indeks ayrıştırma
def oku_indeks(path):
    if not path.exists():
        sys.exit(f"🔴 indeks yok: {path}")
    lines = path.read_text(encoding="utf-8").splitlines()
    fazlar = {}       # no -> {"ad":..., "kaynak":...}
    altfaz = []       # dict(id, ad, durum, kanit, kaynak, faz)
    pk = []           # dict(id, altfaz, damga)
    talep = []
    bolum, faz = None, None
    for l in lines:
        if l.startswith("## TABLO 1"): bolum = 1; continue
        if l.startswith("## TABLO 2"): bolum = 2; continue
        if l.startswith("## TABLO 3"): bolum = 3; continue
        if l.startswith("## TABLO 4"): bolum = 4; continue
        m = re.match(r"^### F(\d+) · (.*)$", l)
        if m and bolum == 1:
            faz = int(m.group(1)); fazlar[faz] = {"ad": m.group(2), "kaynak": ""}; continue
        if bolum == 1 and l.startswith("KAYNAK (faz):") and faz is not None:
            fazlar[faz]["kaynak"] = l.split(":", 1)[1].strip(); continue
        if not l.startswith("| ") or l.startswith("|---"):
            continue
        # `\|` hücre içi kaçış: split onu sütun sanıyordu (00-INDEKS 20.15 → sahte "STOP_LOSS`" kovası, 2026-09-04).
        h = [c.strip().replace("\u00a6", "|") for c in l.replace("\\|", "\u00a6").strip().strip("|").split("|")]
        if bolum == 1 and re.match(r"^\d+\.\d+$", h[0]) and len(h) >= 5:
            # `sutun` = ham sütun sayısı. 5'ten fazlaysa hücre içinde KAÇIRILMAMIŞ bir `|`
            # vardır ve `kanit`/`kaynak` KAYMIŞTIR — kapı bunu sebebiyle söylesin diye taşınır.
            altfaz.append({"id": h[0], "ad": h[1], "durum": h[2], "kanit": h[3], "kaynak": h[4],
                           "faz": faz, "sutun": len(h)})
        elif bolum == 3 and h[0].startswith("PK-") and len(h) >= 7:
            pk.append({"id": h[0], "altfaz": h[5], "damga": h[6]})
        elif bolum == 4 and h[0].startswith("TALEP-") and len(h) >= 7:
            talep.append({"id": h[0], "altfaz": h[5], "damga": h[6]})
    return fazlar, altfaz, pk, talep

def altfaz_idleri(s):
    return [x.strip() for x in re.split(r"[;,]", s) if re.match(r"^\s*\d+\.\d+\s*$", x)]

# ---------------------------------------------------------------- kapılar
def kapi_kaynak(fazlar, altfaz, ad, yol):
    kirmizi = []
    for r in altfaz:
        kaynak = r["kaynak"] or fazlar.get(r["faz"], {}).get("kaynak", "")
        tokens = re.findall(r"`([^`]+)`", kaynak)
        if not any(coz(t, ad, yol) for t in tokens):
            kirmizi.append((r["id"], kaynak[:80]))
    return len(altfaz) - len(kirmizi), len(altfaz), kirmizi

def kapi_pk(pk, altfaz_set):
    j = PLANS / "piksel-plani-2026-08-19.json"
    if not j.exists():
        return 0, 0, [("piksel-plani-2026-08-19.json", "YOK")], {}
    acik = {k["id"] for k in json.loads(j.read_text())["kalemler"] if k.get("durum") == "ACIK"}
    satir = {r["id"]: r for r in pk}
    kirmizi, sayim = [], {"alt-faz": 0, "KAPANDI": 0, "PARK": 0}
    for pid in sorted(acik):
        r = satir.get(pid)
        if not r or r["damga"] in ("", "EŞLENMEDİ"):
            kirmizi.append((pid, "EŞLENMEDİ")); continue
        if r["damga"].startswith("KAPANDI"):
            sayim["KAPANDI"] += 1
        elif r["damga"].startswith("PARK"):
            sayim["PARK"] += 1
        else:
            ids = altfaz_idleri(r["altfaz"])
            eksik = [i for i in ids if i not in altfaz_set]
            if not ids or eksik:
                kirmizi.append((pid, f"alt-faz yok/geçersiz: {r['altfaz']}")); continue
            sayim["alt-faz"] += 1
    fazla = sorted(set(satir) - acik)
    return len(acik) - len(kirmizi), len(acik), kirmizi, {**sayim, "bayat-satir": len(fazla)}

def kapi_talep(talep, altfaz_set):
    j = PLANS / "piksel/talepler.json"
    if not j.exists():
        return 0, 0, [("talepler.json", "YOK")], {}
    ids = [t["id"] for t in json.loads(j.read_text())["talepler"]]
    satir = {r["id"]: r for r in talep}
    kirmizi, sayim = [], {"alt-faz": 0, "DAİMÎ": 0, "KAPANDI": 0, "KİLİT": 0, "BAĞLAMSIZ": 0, "PARK": 0}
    for tid in ids:
        r = satir.get(tid)
        if not r or r["damga"] in ("", "EŞLENMEDİ"):
            kirmizi.append((tid, "EŞLENMEDİ")); continue
        d = r["damga"]
        for k in ("DAİMÎ", "KAPANDI", "KİLİT", "BAĞLAMSIZ", "PARK"):
            if d.startswith(k):
                sayim[k] += 1; break
        else:
            sayim["alt-faz"] += 1
        af = altfaz_idleri(r["altfaz"])
        eksik = [i for i in af if i not in altfaz_set]
        if eksik:
            kirmizi.append((tid, f"geçersiz alt-faz: {eksik}"))
    return len(ids) - len(kirmizi), len(ids), kirmizi, sayim

def kanit_ister(durum):
    """Durum başlığı (parantez öncesi) İNMİŞ ya da KANITLI taşıyorsa satır kanıt dosyası ister (0.16)."""
    bas = durum.split("(")[0]
    return ("İNMİŞ" in bas) or ("KANITLI" in bas)

def kapi_kanit(altfaz, ad, yol):
    inmis = [r for r in altfaz if kanit_ister(r["durum"])]
    kirmizi = []
    for r in inmis:
        k = r["kanit"]
        tokens = re.findall(r"`([^`]+)`", k) or [k]
        dosya = [t for t in tokens if not t.startswith("commit:")]
        if not any(coz(t, ad, yol) for t in dosya):
            # 🔴 SEBEBİ SÖYLE (2026-09-06). Bu kusur ÜÇ kez yaşandı: hücre içine
            # kaçırılmamış bir `|` yazılınca satır fazladan sütuna bölünüyor,
            # `kanit` bir METİN PARÇASINA kayıyor ve kapı "kanıt dosyası yok:
            # <anlamsız parça>" diyordu. İlk iki seferde çözüm DİKKAT'ti, yani
            # bir yorum; üçüncüde mekanizmaya çevrildi ([[feedback_hatirlamak_mekanizma_degil]]).
            if r.get("sutun", 5) > 5:
                kirmizi.append((r["id"],
                                f"satırda KAÇIRILMAMIŞ `|` var (sütun {r['sutun']}>5) — "
                                f"hücre içindeki boru için `\\|` yaz; kanıt kaydı: {k[:40]}"))
            else:
                kirmizi.append((r["id"], f"kanıt dosyası yok: {k[:60]}"))
    durumlar = {}
    for r in altfaz:
        kova = re.split(r"[(\s]", r["durum"])[0]
        durumlar[kova] = durumlar.get(kova, 0) + 1
    return len(inmis) - len(kirmizi), len(inmis), kirmizi, durumlar

def git_son_commit(path, yollar=None):
    """Hattın son commit'i — `yollar` verilmişse yalnız o yolları DOKUNAN son commit (KOD commit'i, 0.15).
    Yol süzgeci hiç commit bulamazsa (yollar repoda yoksa) tüm ağaca düşülür — vakum değil, kapsam."""
    if not (path / ".git").exists() and not (path / ".git").is_file():
        return None
    try:
        komut = ["git", "-C", str(path), "log", "-1", "--format=%cI %h %s"]
        if yollar:
            out = subprocess.run(komut + ["--"] + list(yollar), capture_output=True, text=True, timeout=20, env={k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}).stdout.strip()
            if out:
                return out
        out = subprocess.run(komut, capture_output=True, text=True, timeout=20, env={k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}).stdout.strip()
        return out or None
    except Exception:
        return None

def kapi_bayat():
    """PLAN.md'deki `ÖLÇÜM: <ISO>` damgasını okur; 48s + beş hat commit karşılaştırması."""
    damga = None
    if PLAN.exists():
        m = re.search(r"ÖLÇÜM:\s*(\d{4}-\d{2}-\d{2}T[\d:]+(?:[+-]\d{2}:\d{2}|Z)?)", PLAN.read_text(encoding="utf-8"))
        if m:
            damga = m.group(1)
    now = datetime.now(timezone.utc)
    kirmizi, satirlar = [], []
    if not damga:
        kirmizi.append(("PLAN.md", "ÖLÇÜM damgası yok"))
        t0 = None
    else:
        t0 = datetime.fromisoformat(damga.replace("Z", "+00:00"))
        if t0.tzinfo is None:
            t0 = t0.replace(tzinfo=timezone.utc)
        if now - t0 > timedelta(hours=48):
            kirmizi.append(("PLAN.md", f"ölçüm {damga} — 48 saatten ESKİ (BAYAT?)"))
    for hat, p in HATLAR.items():
        son = git_son_commit(p, KOD_YOLLARI.get(hat))
        if not son:
            satirlar.append(f"{hat}: git yok/okunamadı"); continue
        iso, kalan = son.split(" ", 1)
        tc = datetime.fromisoformat(iso)
        satirlar.append(f"{hat}: son KOD commit'i {iso[:16]} {kalan[:48]}")
        if t0 and tc > t0:
            kirmizi.append((hat, f"ölçümden SONRA KOD commit'i: {kalan[:60]}"))
    return damga, kirmizi, satirlar

# ---------------------------------------------------------------- TABLO 2
def yaz_tablo2(pk):
    ters = {}
    for r in pk:
        for af in altfaz_idleri(r["altfaz"]):
            ters.setdefault(af, []).append(r["id"])
    def key(x):
        a, b = x.split("."); return (int(a), int(b))
    satir = ["| alt-faz | PK-* |", "|---|---|"] + [f"| {af} | {' · '.join(ters[af])} |" for af in sorted(ters, key=key)]
    txt = IDX.read_text(encoding="utf-8")
    yeni = re.sub(r"(## TABLO 2 —[^\n]*\n\n<!--[^\n]*-->\n\n)(\| alt-faz \| PK-\* \|\n\|---\|---\|\n(?:\|[^\n]*\n)*)",
                  lambda m: m.group(1) + "\n".join(satir) + "\n", txt, count=1)
    IDX.write_text(yeni, encoding="utf-8")
    return len(ters)

# ---------------------------------------------------------------- ana
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--damga", action="store_true", help="yalnız damga satırı")
    ap.add_argument("--tablo2", action="store_true", help="TABLO 2'yi TABLO 3'ten yeniden yaz")
    ap.add_argument("--ayrinti", action="store_true", help="kırmızıların tamamını bas")
    ap.add_argument("--fazlar", action="store_true", help="PLAN.md için faz tablosunu bas (markdown)")
    a = ap.parse_args()

    fazlar, altfaz, pk, talep = oku_indeks(IDX)
    if a.fazlar:
        ters = {}
        for r in pk:
            for af in altfaz_idleri(r["altfaz"]):
                ters.setdefault(int(af.split(".")[0]), set()).add(r["id"])
        print("| Faz | Ad | alt-faz | ÖLÇÜLMEDİ | AÇIK | İNMİŞ | diğer | PK |")
        print("|---|---|---:|---:|---:|---:|---:|---:|")
        for no in sorted(fazlar):
            rows = [r for r in altfaz if r["faz"] == no]
            kova = lambda p: sum(1 for r in rows if r["durum"].startswith(p))
            olc, acik = kova("ÖLÇÜLMEDİ"), kova("AÇIK")
            inmis = sum(1 for r in rows if "İNMİŞ" in r["durum"].split("(")[0])  # KANITLI·KOD İNMİŞ dahil (0.16)
            ad_ = re.sub(r"\s*—.*$", "", fazlar[no]["ad"])
            print(f"| F{no} | {ad_} | {len(rows)} | {olc} | {acik} | {inmis} | {len(rows)-olc-acik-inmis} | {len(ters.get(no, ()))} |")
        print(f"| **Σ** | | **{len(altfaz)}** | **{sum(1 for r in altfaz if r['durum'].startswith('ÖLÇÜLMEDİ'))}** | "
              f"**{sum(1 for r in altfaz if r['durum'].startswith('AÇIK'))}** | **{sum(1 for r in altfaz if r['durum'].startswith('İNMİŞ'))}** | | **{len(set().union(*ters.values())) if ters else 0}** |")
        sys.exit(0)
    if a.tablo2:
        print("TABLO 2 yazıldı:", yaz_tablo2(pk), "alt-faz satırı")
    ad, yol = dosya_haritasi()
    altfaz_set = {r["id"] for r in altfaz}

    k1 = kapi_kaynak(fazlar, altfaz, ad, yol)
    k2 = kapi_pk(pk, altfaz_set)
    k3 = kapi_talep(talep, altfaz_set)
    k4 = kapi_kanit(altfaz, ad, yol)
    damga, k5_kirmizi, k5_satir = kapi_bayat()

    gecen = [not k1[2], not k2[2], not k3[2], not k4[2], not k5_kirmizi]
    n = sum(gecen)
    # 🟢 = iddiaları DENETLENEBİLİR ve beş kapıdan geçti — "oyun bitti" DEĞİL; ÖLÇÜLMEDİ sayısı yanında durur.
    olcmedi = k4[3].get("ÖLÇÜLMEDİ", 0)
    damga_satiri = (f"{'🟢 DENETLENEBİLİR' if n == 5 else '🔴 GÜVENİLMEZ'} — kapı {n}/5 · "
                    f"KAYNAK {k1[0]}/{k1[1]} · PK {k2[0]}/{k2[1]} · TALEP {k3[0]}/{k3[1]} · "
                    f"KANIT {k4[0]}/{k4[1]} İNMİŞ · ÖLÇÜLMEDİ {olcmedi}/{len(altfaz)} · "
                    f"BAYAT {'0' if not k5_kirmizi else len(k5_kirmizi)} · "
                    f"koşu {datetime.now(timezone.utc).astimezone().isoformat(timespec='minutes')}")
    if a.damga:
        print(damga_satiri); sys.exit(0 if n == 5 else 1)

    def blok(ad_, sonuc, kirmizi, ek=""):
        isaret = "✅" if not kirmizi else "🔴"
        print(f"{isaret} {ad_:<16} {sonuc}{('  ' + ek) if ek else ''}")
        for k in (kirmizi if a.ayrinti else kirmizi[:8]):
            print(f"      ✗ {k[0]}: {k[1]}")
        if not a.ayrinti and len(kirmizi) > 8:
            print(f"      … +{len(kirmizi)-8} (--ayrinti)")

    print(f"İNDEKS: {IDX}  ·  faz {len(fazlar)} · alt-faz {len(altfaz)} · dosya haritası {len(yol)} dosya")
    blok("KAPI-1 KAYNAK", f"{k1[0]}/{k1[1]} alt-fazın KAYNAK'ı diske çözüldü", k1[2])
    blok("KAPI-2 PK", f"{k2[0]}/{k2[1]} açık PK eşlendi", k2[2], " · ".join(f"{k} {v}" for k, v in k2[3].items()))
    blok("KAPI-3 TALEP", f"{k3[0]}/{k3[1]} talep eşlendi", k3[2], " · ".join(f"{k} {v}" for k, v in k3[3].items() if v))
    blok("KAPI-4 KANIT", f"{k4[0]}/{k4[1]} İNMİŞ satırının kanıt dosyası var"
         + ("  ⚠ VAKUM: hiç İNMİŞ satırı yok — kapı henüz bir şey ÖLÇMEDİ" if k4[1] == 0 else ""),
         k4[2], "durum: " + " · ".join(f"{k} {v}" for k, v in sorted(k4[3].items(), key=lambda x: -x[1])))
    blok("KAPI-5 BAYATLIK", f"ölçüm damgası {damga or 'YOK'}", k5_kirmizi)
    for s in k5_satir:
        print(f"      · {s}")
    print()
    print("DAMGA →", damga_satiri)
    sys.exit(0 if n == 5 else 1)

if __name__ == "__main__":
    main()
