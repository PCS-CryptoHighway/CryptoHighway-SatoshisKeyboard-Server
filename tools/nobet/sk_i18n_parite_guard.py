#!/usr/bin/env python3
"""
SK I18N PARİTE NÖBETİ — arayüz metin kataloğu EN ↔ TR eşit ve dolu kalır
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
SK arayüz metinlerinin evi Server'dır (ANDROID-MIMARI-NOTU §3.2 · §9 D1):
`src/content/sk/i18n/{en,tr}/<grup>.json`. Üç tüketici (iOS `.strings`
aynası, `@ch/sk-core`, RN) bu dosyaları OLDUĞU GİBİ alır. Burada kaybolan
bir anahtar üç uygulamada birden kaybolur — ve i18next eksik anahtarda
sessizce anahtarın adını ekrana basar. Kimse fark etmez, çünkü iki dil ayrı
dosyalarda yaşar.

═══ SEKİZ YASA ════════════════════════════════════════════════════════════════
  I1 DOSYA — EN ve TR aynı grup dosyalarını taşır; her dosya düz bir
     {anahtar: dize} nesnesidir (iç içe nesne yok: 14 anahtar başka bir
     anahtarın önekidir, `keySeparator: false`).
  I2 PARİTE — her grupta EN anahtar kümesi = TR anahtar kümesi. Tek istisna
     manifest › `i18n.bekleyen.tr`: iOS'ta TR karşılığı olmayan anahtar TR
     dosyasına yazılmaz, uydurulmaz, listede bekler. Listede olup TR'de de
     duran (bayat) ya da EN'de hiç olmayan girdi de I2 ihlalidir.
  I3 BOŞ YOK — boş ya da yalnız boşluktan oluşan değer yok.
  I4 BİÇİM — anahtar kendi `sk.<grup>.` ön ekini taşımaz (ön ek dosya adıdır;
     `sk.ai` gibi çekmece satır adları GERÇEK anahtardır, yasak değil); değerde
     ham iOS belirteci (`%@`, `%1$@`, `%d`) kalmaz — yer tutucu `{{pN}}`; iOS
     yüzde kaçışı `%%` kalmaz (i18next'te kaçış yok, ekrana iki yüzde basar).
  I5 YER TUTUCU — her anahtarda EN ve TR aynı `{{pN}}` kümesini taşır; kaynak
     manifestin `yerTutucu` listesi yer tutuculu anahtarlarla birebir.
  I6 MANİFEST — `src/content/sk/index.json` › `i18n`: toplam anahtar ve grup
     başına sayı dosyalardan sayılanla birebir (elle yazılmış sayı
     dosyalarla ayrışırsa kırmızı).
  I7 ONAYSIZ — manifest › `i18n.onaysiz.tr` (Blok 104, KARAR 81): TR'si var
     ama onayı olmayan anahtarın defteri (yazan onaylamaz). Her girdi
     `grup:anahtar`, EN'de VE TR'de var (TR'si yoksa bu defter değil,
     bekleyen'dir), yinelenmez, bekleyen ile kesişmez. Liste tüketiciyi
     değiştirmez (TR gösterilir); onay = okuyanın satırı listeden çıkarması.
  I8 ÇOĞUL — manifest › `i18n.cogul` = {"grup:K": "pN"} (Blok 166, i18next
     v4): her girdi için EN ve TR'de `K_one` + `K_other` var, çıplak K yok;
     `{{pN}}` iki biçimde de geçer; one/other aynı `{{pN}}` kümesi; EN one ≠
     other (tekil gerçek), TR one = other (Türkçede sayıdan sonra ad tekil).
     `_one`/`_other` ile biten her anahtar `cogul`da ilanlıdır (ilansız çoğul
     eki, i18next'in sessizce seçtiği yetim biçimdir).

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: EN klasörü ya da manifest yoksa nöbet 2 döner.
⚠ iOS ile fark bu nöbetin değil: `tests/sk/i18n-tohum-ayna.test.ts` (A1–A5)
  kataloğu iOS `sk.*`e karşı anahtar anahtar ölçer.

Koşum:  python3 tools/nobet/sk_i18n_parite_guard.py [--kok <depo kökü>]
Mutasyon sınavı: tools/nobet/sk_i18n_mutasyon.py
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
if "--kok" in sys.argv:
    KOK = Path(sys.argv[sys.argv.index("--kok") + 1]).resolve()
EV = KOK / "src/content/sk/i18n"
MANIFEST = KOK / "src/content/sk/index.json"
DILLER = ("en", "tr")

YER = re.compile(r"\{\{\s*([A-Za-z0-9_]+)\s*\}\}")
IOS_BELIRTEC = re.compile(r"%(?:\d+\$)?[-+0#]*\d*(?:\.\d+)?(?:hh|h|ll|l|q|z|t|j)?[@dDiuUxXoOfeEgGcCsSp]")


def oku(yol: Path, ihlaller: list[str]) -> dict[str, str] | None:
    try:
        veri = json.loads(yol.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as h:
        ihlaller.append(f"I1 DOSYA: {yol.relative_to(KOK)} okunamadı ({h.__class__.__name__})")
        return None
    if not isinstance(veri, dict):
        ihlaller.append(f"I1 DOSYA: {yol.relative_to(KOK)} nesne değil")
        return None
    for k, v in veri.items():
        if not isinstance(v, str):
            ihlaller.append(f"I1 DOSYA: {yol.parent.name}/{yol.name} › {k} dize değil ({type(v).__name__})")
    return veri


def main() -> int:
    if not (EV / "en").is_dir() or not MANIFEST.exists():
        print(f"⚠️  ÖLÇÜLEMEDİ — {EV / 'en'} ya da {MANIFEST.name} yok. Temiz DEĞİL.")
        return 2

    ihlaller: list[str] = []
    katalog: dict[str, dict[str, dict[str, str]]] = {}
    for dil in DILLER:
        katalog[dil] = {}
        for yol in sorted((EV / dil).glob("*.json")) if (EV / dil).is_dir() else []:
            veri = oku(yol, ihlaller)
            if veri is not None:
                katalog[dil][yol.stem] = veri

    # ── I1 · aynı grup dosyaları ─────────────────────────────────────────
    en_g, tr_g = set(katalog["en"]), set(katalog["tr"])
    for g in sorted(en_g - tr_g):
        ihlaller.append(f"I1 DOSYA: tr/{g}.json yok")
    for g in sorted(tr_g - en_g):
        ihlaller.append(f"I1 DOSYA: tr/{g}.json'un EN karşılığı yok")

    try:
        _m = json.loads(MANIFEST.read_text(encoding="utf-8")).get("i18n") or {}
        bekleyen_tr = set(((_m.get("bekleyen") or {}).get("tr")) or [])
    except (json.JSONDecodeError, AttributeError):
        bekleyen_tr = set()
    for b in sorted(bekleyen_tr):
        g, _, k = b.partition(":")
        if k not in katalog["en"].get(g, {}):
            ihlaller.append(f"I2 PARİTE: bekleyen {b} EN'de yok")
        elif k in katalog["tr"].get(g, {}):
            ihlaller.append(f"I2 PARİTE: bekleyen {b} TR'de var (bayat bekleyen)")

    # ── I7 · onaysız defteri ─────────────────────────────────────────────
    try:
        onaysiz_tr = list(((_m.get("onaysiz") or {}).get("tr")) or [])
    except AttributeError:
        onaysiz_tr = []
    gorulen: set[str] = set()
    for o in onaysiz_tr:
        if not isinstance(o, str) or ":" not in o or o.startswith(":"):
            ihlaller.append(f"I7 ONAYSIZ: {o!r} `grup:anahtar` değil")
            continue
        if o in gorulen:
            ihlaller.append(f"I7 ONAYSIZ: {o} yineleniyor")
        gorulen.add(o)
        g, _, k = o.partition(":")
        if k not in katalog["en"].get(g, {}):
            ihlaller.append(f"I7 ONAYSIZ: {o} EN'de yok (bayat defter)")
        elif k not in katalog["tr"].get(g, {}):
            ihlaller.append(f"I7 ONAYSIZ: {o} TR'de yok (TR'si olmayan anahtar bekleyen'dir, onaysız değil)")
        if o in bekleyen_tr:
            ihlaller.append(f"I7 ONAYSIZ: {o} bekleyen'de de var (iki defter kesişemez)")

    # ── I8 · çoğul ───────────────────────────────────────────────────────
    try:
        cogul = dict(_m.get("cogul") or {})
    except (AttributeError, TypeError, ValueError):
        cogul = {}
        ihlaller.append("I8 ÇOĞUL: manifest › i18n.cogul nesne değil")
    for gk, p in sorted(cogul.items()):
        g, _, k = gk.partition(":")
        if not g or not k or not isinstance(p, str) or not re.fullmatch(r"p\d+", p):
            ihlaller.append(f"I8 ÇOĞUL: {gk!r} → {p!r} `grup:anahtar` → `pN` değil")
            continue
        bicim = {}
        for dil in DILLER:
            d = katalog[dil].get(g, {})
            if k in d:
                ihlaller.append(f"I8 ÇOĞUL: {dil}/{gk} çıplak anahtar duruyor (yalnız _one/_other)")
            bir, cok = d.get(f"{k}_one"), d.get(f"{k}_other")
            if not isinstance(bir, str) or not isinstance(cok, str):
                ihlaller.append(f"I8 ÇOĞUL: {dil}/{gk} _one/_other eksik")
                continue
            bicim[dil] = (bir, cok)
            if sorted(set(YER.findall(bir))) != sorted(set(YER.findall(cok))):
                ihlaller.append(f"I8 ÇOĞUL: {dil}/{gk} one/other yer tutucu kümesi farklı")
            if "{{" + p + "}}" not in bir or "{{" + p + "}}" not in cok:
                ihlaller.append(f"I8 ÇOĞUL: {dil}/{gk} sayı yer tutucusu {{{{{p}}}}} yok")
        if "en" in bicim and bicim["en"][0] == bicim["en"][1]:
            ihlaller.append(f"I8 ÇOĞUL: en/{gk} one = other (EN tekil yok)")
        if "tr" in bicim and bicim["tr"][0] != bicim["tr"][1]:
            ihlaller.append(f"I8 ÇOĞUL: tr/{gk} one ≠ other (TR sayıdan sonra ad tekil)")
    for dil in DILLER:
        for g, d in sorted(katalog[dil].items()):
            for k in d:
                m = re.fullmatch(r"(.*)_(one|other)", k)
                if m and f"{g}:{m.group(1)}" not in cogul:
                    ihlaller.append(f"I8 ÇOĞUL: {dil}/{g}:{k} çoğul eki cogul'da ilansız")

    yer_tutuculu: set[str] = set()
    for g in sorted(en_g | tr_g):
        en = katalog["en"].get(g, {})
        tr = katalog["tr"].get(g, {})
        # ── I2 · parite ──────────────────────────────────────────────────
        if g in en_g and g in tr_g:
            for k in [k for k in en if k not in tr and f"{g}:{k}" not in bekleyen_tr]:
                ihlaller.append(f"I2 PARİTE: {g}:{k} TR'de yok (bekleyen listesinde de değil)")
            for k in [k for k in tr if k not in en]:
                ihlaller.append(f"I2 PARİTE: {g}:{k} EN'de yok")
        for dil, d in (("en", en), ("tr", tr)):
            for k, v in d.items():
                if not isinstance(v, str):
                    continue
                # ── I3 · boş yok ─────────────────────────────────────────
                if not v.strip():
                    ihlaller.append(f"I3 BOŞ: {dil}/{g}:{k}")
                # ── I4 · biçim ───────────────────────────────────────────
                if k.startswith(f"sk.{g}."):
                    ihlaller.append(f"I4 BİÇİM: {dil}/{g}:{k} ön eki atılmamış")
                if IOS_BELIRTEC.search(v.replace("%%", "")):
                    ihlaller.append(f"I4 BİÇİM: {dil}/{g}:{k} ham iOS belirteci “{v[:40]}”")
                if "%%" in v:
                    ihlaller.append(f"I4 BİÇİM: {dil}/{g}:{k} iOS yüzde kaçışı %% kalmış “{v[:40]}”")
        # ── I5 · yer tutucu eşitliği ─────────────────────────────────────
        for k in set(en) & set(tr):
            if not (isinstance(en[k], str) and isinstance(tr[k], str)):
                continue
            ey, ty = sorted(YER.findall(en[k])), sorted(YER.findall(tr[k]))
            if ey != ty:
                ihlaller.append(f"I5 YER TUTUCU: {g}:{k} EN {ey} ≠ TR {ty}")
            if ey or ty:
                yer_tutuculu.add(f"{g}:{k}")

    # ── I6 · manifest ────────────────────────────────────────────────────
    try:
        i18n = json.loads(MANIFEST.read_text(encoding="utf-8")).get("i18n")
    except json.JSONDecodeError:
        i18n = None
    if not isinstance(i18n, dict):
        ihlaller.append("I6 MANİFEST: index.json › i18n yok ya da bozuk")
    else:
        sayim = {g: len(d) for g, d in katalog["en"].items()}
        toplam = sum(sayim.values())
        if i18n.get("anahtar") != toplam:
            ihlaller.append(f"I6 MANİFEST: anahtar {i18n.get('anahtar')} ≠ dosyalarda {toplam}")
        if i18n.get("grup") != sayim:
            fark = sorted(set((i18n.get("grup") or {}).items()) ^ set(sayim.items()))
            ihlaller.append(f"I6 MANİFEST: grup sayıları dosyalarla ayrışıyor {fark[:4]}")
        yt = set((i18n.get("yerTutucu") or {}).keys())
        if yt != yer_tutuculu:
            ihlaller.append(f"I5 YER TUTUCU: manifest {sorted(yt ^ yer_tutuculu)[:4]} dosyalarla ayrışıyor")

    if ihlaller:
        print(f"🔴 SK I18N PARİTE İHLALİ: {len(ihlaller)}")
        for i in ihlaller[:15]:
            print(f"   ✕ {i}")
        if len(ihlaller) > 15:
            print(f"   … {len(ihlaller) - 15} ihlal daha")
        return 1

    toplam = sum(len(d) for d in katalog["en"].values())
    print(f"✅ SK I18N PARİTE TUTUYOR — {toplam - len(bekleyen_tr)}/{toplam} anahtar EN+TR · "
          f"TR bekleyen {len(bekleyen_tr)} · TR onaysız {len(onaysiz_tr)} · çoğul {len(cogul)} · {len(en_g)} grup · "
          f"boş 0 · yer tutuculu {len(yer_tutuculu)} (EN=TR).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
