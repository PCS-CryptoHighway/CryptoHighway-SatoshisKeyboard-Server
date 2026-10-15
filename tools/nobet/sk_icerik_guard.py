#!/usr/bin/env python3
"""
SK İÇERİK NÖBETİ — katalog taze, dil canlı, ürün satırı dokunulmamış
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
191 bilgi sayfası prototipten çıkarılıp sunucuda tek kaynak EN kataloğa kondu
(`src/content/sk/info/*.icerik.json`). Üç şey sessizce bozulabilir:

  1. **Katalog bayatlar.** Prototip değişir, katalog eski kalır ve kimse
     görmez — `Color.swift`in "149 çağrı" yorumunun öldüğü biçimin aynısı.
  2. **Eski dil geri sızar.** KARAR (2026-09-19): SIMULATED ailesi bitti,
     oyun "live data · virtual $" konuşuyor. Tek bir "demo" kelimesi geri
     gelirse oyunun kendi tezini bozar.
  3. **Ürün satırı yeniden yazılır.** `urun` alanları ürünün ve zincirin ne
     yapacağını anlatıyor; onlar KARAR bekliyor, çeviri ya da cila değil.
     Süpürülmüş olmaları, birinin o kararı sessizce vermiş olması demektir.

═══ DÖRT YASA ════════════════════════════════════════════════════════════════
  İ1 TAZELİK — Diskteki katalog, bugünkü prototipten çıkarılanla AYNI.
     (`cikar.mjs --denetle` iki tarafı da üretip karşılaştırır.) Çıkarım
     `tools/sk-icerik/dogruluk.mjs` düzeltmelerini de içerir; `once`ı
     prototiple tutmayan (bayat) bir düzeltme de İ1 ihlalidir (2026-09-26).
  İ2 CANLI DİL — Süpürülen alanlarda (`baslik` · `nedir` · `nasil` ·
     `prototip` · `dengeler`) `simulated|demo|SIM|Play|Craft` YOK.
  İ3 ÜRÜN SATIRI DOKUNULMAMIŞ — her sayfanın `urun` alanı prototipteki
     `connects.product` ile BİREBİR aynı ve `urunKarari: true` taşıyor.
     TEK İSTİSNA (2026-09-30, KARAR 22): ürün ADI marka sözlüğünden geçer
     (`src/content/sk/marka/sozluk.json`); satırın anlattığı karar aynı kalır.
     Süpürme ve doğruluk düzeltmesi `urun`a hâlâ dokunmaz. Nöbet: `sk_marka_guard`.
     EL YAZISI GRUP (2026-09-28, `kaynak: "el — …"`, ör. `ch.*`): prototipte
     karşılığı yok, ürün satırı da YOK — tersine, `urun`/`urunKarari` taşırsa
     kırmızı (el yazısı bir ürün kararını taklit edemez). Şeması ve çakışmazlığı
     `cikar.mjs --denetle` (İ1) içinde denetlenir.
     KAPSAM KARARI (2026-10-01, MAGAZA-2.0 §14.10 R3 · KARAR 22): feragatin
     "only BTC, ETH, SOL, JUP and PAXG" cümlesine uymayan dört ürün satırı
     `tools/sk-icerik/kapsam.mjs`ten geçer (yalnız kapsam dışı piyasa düşer;
     `once` tutmazsa bayat → İ1). Başka hiçbir yol `urun`a dokunmaz.
  İ4 TR BEKLİYOR — `strings/tr.pending.json` var ve durumu `pending`.
     "Çeviri yok" ile "çeviri boş" aynı şekle sahip olamaz.

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: node yoksa ya da prototip kaynağı bulunamazsa nöbet
  **2** döner.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KATALOG = KOK / "src/content/sk/info"
STRINGS = KOK / "src/content/sk/strings"
CIKARICI = KOK / "tools/sk-icerik/cikar.mjs"

SUPURULEN_ALAN = ("baslik", "nedir", "nasil", "prototip", "dengeler")
ESKI_DIL = re.compile(r"\b(simulated|simulation|SIMULATED|SIM|demo|Demo|DEMO|Play|Craft|PLAY|CRAFT)\b")
EN_AZ_SAYFA = 150


def olculemedi(m: str) -> int:
    print(f"🔴 ÖLÇÜLEMEDİ: {m}")
    return 2


def main() -> int:
    nd = shutil.which("node")
    if not nd:
        return olculemedi("node yok — katalog tazeliği ölçülemez")
    if not CIKARICI.is_file():
        return olculemedi(f"çıkarıcı yok: {CIKARICI}")
    if not KATALOG.is_dir():
        return olculemedi(f"katalog yok: {KATALOG}")

    ihlaller: list[str] = []

    # ── İ1 TAZELİK ────────────────────────────────────────────────────────
    p = subprocess.run([nd, str(CIKARICI), "--denetle"], capture_output=True, text=True, cwd=KOK)
    if p.returncode == 2:
        return olculemedi((p.stderr.strip().splitlines() or ["çıkarıcı ölçemedi"])[-1])
    try:
        ozet = json.loads(p.stdout)
    except json.JSONDecodeError:
        return olculemedi("çıkarıcının özeti okunamadı")
    if ozet.get("bayatDuzeltme", 0) > 0:
        ihlaller.append(
            f"İ1 TAZELİK: {ozet['bayatDuzeltme']} doğruluk düzeltmesi bayat "
            "→ prototip metni değişmiş; `tools/sk-icerik/dogruluk.mjs` yeniden karşılaştırılmalı")
    if ozet.get("bayatKapsam", 0) > 0:
        ihlaller.append(
            f"İ1 TAZELİK: {ozet['bayatKapsam']} kapsam satırı bayat "
            "→ prototipin ürün satırı değişmiş; `tools/sk-icerik/kapsam.mjs` yeniden karşılaştırılmalı")
    if ozet.get("bayatKaynak", 0) > 0:
        ihlaller.append(
            f"İ1 TAZELİK: {ozet['bayatKaynak']} SOR-J ürün satırı bayat "
            "→ prototipin ürün satırı değişmiş; `tools/sk-icerik/urun-kaynak.mjs` yeniden karşılaştırılmalı")
    if ozet.get("bayatCanliDil", 0) > 0:
        ihlaller.append(
            f"İ1 TAZELİK: {ozet['bayatCanliDil']} canlı dil ürün satırı bayat "
            "→ prototipin ürün satırı değişmiş; `tools/sk-icerik/urun-canli-dil.mjs` yeniden karşılaştırılmalı")
    bayat_toplam = (ozet.get("bayatDuzeltme", 0) + ozet.get("bayatKapsam", 0) + ozet.get("bayatKaynak", 0)
                    + ozet.get("bayatCanliDil", 0))
    if ozet.get("fark", 0) - bayat_toplam > 0:
        ihlaller.append(
            f"İ1 TAZELİK: {ozet['fark'] - bayat_toplam} grup prototiple aynı değil "
            "→ `node tools/sk-icerik/cikar.mjs` ile yenile")
    if ozet.get("sayfa", 0) < EN_AZ_SAYFA:
        return olculemedi(f"yalnız {ozet.get('sayfa')} sayfa okundu (en az {EN_AZ_SAYFA})")

    # ── İ2 · İ3 ───────────────────────────────────────────────────────────
    sayfa = 0
    urun_isaretli = 0
    el_sayfa = 0
    dize = 0
    for yol in sorted(KATALOG.glob("*.icerik.json")):
        d = json.loads(yol.read_text(encoding="utf-8"))
        el_yazisi = str(d.get("kaynak", "")).startswith("el")
        for k, e in d.get("sayfalar", {}).items():
            sayfa += 1
            for alan in SUPURULEN_ALAN:
                v = e.get(alan)
                if v is None:
                    continue
                for s in (v if isinstance(v, list) else [v]):
                    dize += 1
                    m = ESKI_DIL.search(s)
                    if m:
                        ihlaller.append(f"İ2 CANLI DİL: {k}.{alan} → `{m.group(0)}` | {s[:60]}")
            if el_yazisi:
                el_sayfa += 1
                if "urun" in e or "urunKarari" in e:
                    ihlaller.append(f"İ3 ÜRÜN SATIRI: {k} el yazısı sayfa ürün satırı taşıyor")
                continue
            if e.get("urunKarari") is not True:
                ihlaller.append(f"İ3 ÜRÜN SATIRI: {k} `urunKarari` işareti yok")
            else:
                urun_isaretli += 1
            if not isinstance(e.get("urun"), str) or not e["urun"].strip():
                ihlaller.append(f"İ3 ÜRÜN SATIRI: {k} `urun` boş")

    if sayfa < EN_AZ_SAYFA:
        return olculemedi(f"katalogda yalnız {sayfa} sayfa var (en az {EN_AZ_SAYFA})")

    # ── İ4 TR BEKLİYOR ────────────────────────────────────────────────────
    tr = STRINGS / "tr.pending.json"
    if not tr.is_file():
        ihlaller.append("İ4 TR: `strings/tr.pending.json` yok — 'çeviri yok' yazılı değil")
    else:
        t = json.loads(tr.read_text(encoding="utf-8"))
        if t.get("durum") != "pending":
            ihlaller.append(f"İ4 TR: durum `{t.get('durum')}` — beklenen `pending`")

    print(f"ⓘ SK İÇERİK: {sayfa} sayfa · {dize} süpürülen dize · "
          f"{urun_isaretli} ürün satırı işaretli · {el_sayfa} el yazısı sayfa · TR pending")

    if ihlaller:
        print(f"🔴 İÇERİK İHLALİ: {len(ihlaller)}")
        for i in ihlaller[:15]:
            print(f"   ✕ {i}")
        if len(ihlaller) > 15:
            print(f"   … {len(ihlaller) - 15} ihlal daha")
        return 1

    print("✅ SK İÇERİK TEMİZ — katalog taze · canlı dil tutuyor · ürün satırına dokunulmadı")
    return 0


if __name__ == "__main__":
    sys.exit(main())
