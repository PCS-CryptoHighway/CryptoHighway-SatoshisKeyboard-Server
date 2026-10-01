#!/usr/bin/env python3
"""
SK MARKA NÖBETİ — ⓘ'de izinsiz ürün adı ve "prototype" yok
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
KARAR 22 (DERSLER.md): ürün yüzeyinde üçüncü taraf ürün adı yok; her rolün
işini söyleyen tek adı var. KARAR 24: "prototype" sözcüğü üründe kalmaz.
ⓘ metni prototipten çıkarılıyor ve prototip Phantom, MetaMask, Jupiter
Wallet/Mobile/Lock/Studio/Perps/Send/Plugin, Reown, Kora adlarıyla yazılmıştı.
Sözlük (`src/content/sk/marka/sozluk.json`) onları rol adına çevirir; bu nöbet
sözlüğe GÜVENMEZ, çıktıyı kendisi tarar. Çalışmayan bir cüzdan listesinde
bilinen adlar = bağ var sanılır (KARAR 22 dayanak a).

═══ BEŞ YASA ═════════════════════════════════════════════════════════════════
  K1 SIZINTI — EN (`info/`) + TR (`info-tr/`) bütün alanlar (`baslik` ·
     `nedir` · `nasil` · `prototip` · `dengeler` · `urun` · `kararRef`) ve
     arayüz metni (`i18n/<dil>/*.json`): marka adı (BÜYÜK/KÜÇÜK HARF DUYARLI;
     TR "kora döner" ad değil) ve `prototyp|prototip` (duyarsız) = 0. Yalnız
     o yerin `koru` listesindeki TAM ifade düşülür.
  K2 BAYAT İSTİSNA — `koru`daki her ifade kendi yerinde duruyor. Metin
     değişip ifade kaybolduysa istisna artık bir şeyi korumuyor, siler.
  K3 İSTİSNA BİÇİMİ — nedeni `dataSource | sourceTrail | legal` (KARAR 22 c);
     ifade bir marka adı taşır ve çıplak ad DEĞİLDİR (`"Jupiter"` tek başına
     izin olsaydı bütün cümleyi açardı).
  K4 ROLLER — `roller.en` ile `roller.tr` aynı anahtarlar, boş yok, rol
     kelimesinde marka/prototype yok; kurallardaki her `{rol}` o dilde var.
  K5 SÖZLÜKTEN GEÇMİŞ — `marka.mjs --denetle` 0: diskteki her ⓘ dosyası
     sözlüğün sabit noktası (EN üretim tazeliği ayrıca `sk_icerik_guard` İ1).

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: node, sözlük ya da katalog yoksa nöbet 2 döner.
Mutasyon sınavı: `tools/nobet/sk_marka_mutasyon.py` (karne yanında).
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
ICERIK = KOK / "src/content/sk"
SOZLUK = ICERIK / "marka/sozluk.json"
MOTOR = KOK / "tools/sk-icerik/marka.mjs"
ALANLAR = ("baslik", "nedir", "nasil", "prototip", "dengeler", "urun", "kararRef")
NEDENLER = {"dataSource", "sourceTrail", "legal"}
EN_AZ_SAYFA = 150


def olculemedi(m: str) -> int:
    print(f"🔴 ÖLÇÜLEMEDİ: {m}")
    return 2


def main() -> int:
    if not SOZLUK.is_file():
        return olculemedi(f"sözlük yok: {SOZLUK}")
    s = json.loads(SOZLUK.read_text(encoding="utf-8"))
    marka = re.compile(s["markaDeseni"])
    prototip = re.compile(s["prototipDeseni"], re.I)
    koru: dict[str, dict] = s.get("koru", {})
    ihlaller: list[str] = []

    def ad_ara(t: str):
        return marka.search(t) or prototip.search(t)

    # ── K1 · K2 ─────────────────────────────────────────────────────────────
    gorulen: set[tuple[str, str, str]] = set()
    sayfa = {"en": 0, "tr": 0}
    dize = 0
    for klasor, dil, desen in (("info", "en", "*.icerik.json"), ("info-tr", "tr", "*.icerik.tr.json")):
        for yol in sorted((ICERIK / klasor).glob(desen)):
            for k, e in json.loads(yol.read_text(encoding="utf-8")).get("sayfalar", {}).items():
                sayfa[dil] += 1
                for a in ALANLAR:
                    v = e.get(a)
                    if v is None:
                        continue
                    for i, x in enumerate(v if isinstance(v, list) else [v]):
                        yer = f"{k}.{a}.{i}" if isinstance(v, list) else f"{k}.{a}"
                        dize += 1
                        t = x
                        for ifade in koru.get(dil, {}).get(yer, {}).get("izin", []):
                            if ifade in t:
                                gorulen.add((dil, yer, ifade))
                            t = t.replace(ifade, " ")
                        m = ad_ara(t)
                        if m:
                            ihlaller.append(f"K1 SIZINTI {dil} {yer} → `{m.group(0)}` | {x[:70]}")
    if min(sayfa.values()) < EN_AZ_SAYFA:
        return olculemedi(f"katalog eksik okundu: {sayfa}")

    arayuz = 0
    for yol in sorted((ICERIK / "i18n").glob("*/*.json")):
        for k, x in json.loads(yol.read_text(encoding="utf-8")).items():
            if not isinstance(x, str):
                continue
            arayuz += 1
            m = ad_ara(x)
            if m:
                ihlaller.append(f"K1 SIZINTI arayüz {yol.parent.name}/{yol.name} {k} → `{m.group(0)}`")

    for dil, yerler in koru.items():
        for yer, g in yerler.items():
            for ifade in g.get("izin", []):
                if (dil, yer, ifade) not in gorulen:
                    ihlaller.append(f"K2 BAYAT İSTİSNA {dil} {yer}: “{ifade}” metinde yok")

    # ── K3 ──────────────────────────────────────────────────────────────────
    for dil, yerler in koru.items():
        for yer, g in yerler.items():
            if g.get("neden") not in NEDENLER:
                ihlaller.append(f"K3 İSTİSNA {dil} {yer}: neden `{g.get('neden')}` (KARAR 22 c dışında)")
            if not g.get("izin"):
                ihlaller.append(f"K3 İSTİSNA {dil} {yer}: izin listesi boş")
            for ifade in g.get("izin", []):
                if not marka.search(ifade):
                    ihlaller.append(f"K3 İSTİSNA {dil} {yer}: “{ifade}” marka adı taşımıyor (gereksiz izin)")
                elif marka.sub("", ifade).strip(" '’") == "":
                    ihlaller.append(f"K3 İSTİSNA {dil} {yer}: “{ifade}” çıplak ad — bütün cümleyi açar")

    # ── K4 ──────────────────────────────────────────────────────────────────
    roller = s.get("roller", {})
    if set(roller.get("en", {})) != set(roller.get("tr", {})):
        fark = set(roller.get("en", {})) ^ set(roller.get("tr", {}))
        ihlaller.append(f"K4 ROL: EN/TR anahtarları ayrışıyor: {sorted(fark)}")
    for dil, r in roller.items():
        for rol, kelime in r.items():
            if not str(kelime).strip():
                ihlaller.append(f"K4 ROL {dil}.{rol}: boş")
            elif ad_ara(kelime):
                ihlaller.append(f"K4 ROL {dil}.{rol}: “{kelime}” ürün adı ya da prototype taşıyor")
    for dil, kurallar in s.get("kurallar", {}).items():
        for _, to in kurallar:
            for rol in re.findall(r"\{([\w.]+)\}", to):
                if rol not in roller.get(dil, {}):
                    ihlaller.append(f"K4 ROL: kural `{to}` → roller.{dil}.{rol} yok")
    for _, to in s.get("kararRef", []):
        for rol in re.findall(r"\{([\w.]+)\}", to):
            if rol not in roller.get("en", {}):
                ihlaller.append(f"K4 ROL: kararRef `{to}` → roller.en.{rol} yok")

    # ── K5 ──────────────────────────────────────────────────────────────────
    nd = shutil.which("node")
    if not nd:
        return olculemedi("node yok — sözlüğün sabit noktası ölçülemez")
    p = subprocess.run([nd, str(MOTOR), "--denetle"], capture_output=True, text=True, cwd=KOK)
    try:
        oz = json.loads(p.stdout.strip().splitlines()[-1])
    except (IndexError, json.JSONDecodeError):
        return olculemedi("marka.mjs --denetle özeti okunamadı: " + (p.stderr.strip().splitlines() or ["?"])[-1])
    if oz.get("degisenAlan", 0) > 0:
        ihlaller.append(f"K5 SÖZLÜKTEN GEÇMEMİŞ: {oz['degisenAlan']} alan ({oz['degisenDosya']} dosya) "
                        "→ `node tools/sk-icerik/marka.mjs` (EN üretilen gruplar: `cikar.mjs`)")

    print(f"ⓘ SK MARKA: EN {sayfa['en']} + TR {sayfa['tr']} sayfa · {dize} dize · {arayuz} arayüz dizesi · "
          f"{sum(len(y) for y in koru.values())} istisna yeri · {len(roller.get('en', {}))} rol")
    if ihlaller:
        print(f"🔴 MARKA İHLALİ: {len(ihlaller)}")
        for i in ihlaller[:15]:
            print(f"   ✕ {i}")
        if len(ihlaller) > 15:
            print(f"   … {len(ihlaller) - 15} ihlal daha")
        return 1
    print("✅ SK MARKA TEMİZ — ⓘ'de izinsiz ürün adı 0 · prototype 0 · istisnalar yerinde · sözlük sabit")
    return 0


if __name__ == "__main__":
    sys.exit(main())
