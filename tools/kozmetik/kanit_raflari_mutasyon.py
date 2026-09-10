#!/usr/bin/env python3
"""KANIT RAFLARI — mutasyon koşucusu.

YEDEK ÖNCE DİSKE: `finally` öldürülen süreçte KOŞMAZ. Bu yüzden yedek,
ilk mutasyondan ÖNCE ayrı bir klasöre yazılır ve HER turun başında oradan
geri yüklenir — sürecin ölümü ağaçta kir bırakmaz. (Aletin kendi kanıtını
kirletmesi bu depoda bir kez yaşandı: iki yedek sırayla geri yazılmış,
ikincisi yarı-mutasyonlu kalmıştı.)

Her mutasyon KENDİ yasasını kırmalı. Bir mutasyon TEK bir metin değişikliği
olmak zorunda değildir: tip alanı + değer gibi ikisi birden gerekiyorsa
ikisi AYNI turda uygulanır — yoksa mutasyon DERLENMEZ ve derlenmeyen
mutasyon kanıt DEĞİLDİR.
"""
from __future__ import annotations

import json
import pathlib
import re
import shutil
import subprocess
import sys
import time

KOK = pathlib.Path(__file__).resolve().parents[2]
KATALOG = KOK / "src/features/user/item/kanit-raflari.katalog.ts"
NOBET = KOK / "tests/kozmetik/kanit-raflari.test.ts"
YEDEK = KOK / "tools/kozmetik/.yedek"
RAPOR = KOK / "tools/kozmetik/mutasyon-karnesi.json"
ANSI = re.compile(r"\x1b\[[0-9;]*m")

# ad · kırdığı yasa · [(eski, yeni), ...] — hepsi AYNI turda uygulanır
MUTASYONLAR: list[tuple[str, str, list[tuple[str, str]]]] = [
    ("M1 · eşik sunucudan ayrışır (25 → 24)", "YASA-K3", [
        ("  esik: 25,\n  esikSembolu: 'GILD_THRESHOLD',",
         "  esik: 24,\n  esikSembolu: 'GILD_THRESHOLD',"),
    ]),
    ("M2 · rafa 'yenilenir' eklenir (kaçırma korkusu)", "YASA-K5", [
        ("  aciklamaTR: 'Kapanan tahta, üzerinde bıraktığın sayıyı saklar.',",
         "  aciklamaTR: 'Kapanan tahta saklar. Bu raf her gün yenilenir.',"),
    ]),
    ("M3 · ölçülmemiş gün sayısı ölçülmüş gibi yazılır", "YASA-K7", [
        ("  gunSayisi: null,\n  gunSayisiGerekce:\n    'ÖLÇÜLEMEDİ:",
         "  gunSayisi: 3,\n  gunSayisiGerekce:\n    'ÖLÇÜLEMEDİ:"),
    ]),
    ("M4 · bir karonun kazanım kanalı silinir", "YASA-K1", [
        ("      kanal: 'Omegatsu zinciri · ilk yaldız',", "      kanal: '',"),
    ]),
    ("M5 · mühür PENCERESİ paydaya çevrilir (n/12)", "YASA-K6", [
        ("  hedef: 3,\n  hedefGerekce:\n    'Mühürlenebilir dönem TÜRÜ sayısı",
         "  hedef: 12,\n  hedefGerekce:\n    'Mühürlenebilir dönem TÜRÜ sayısı"),
    ]),
    ("M6 · kanıt kozmetiğine FİYAT alanı eklenir + doldurulur", "YASA-K2", [
        ("  /** Rafın eşiği (sunucu gerçeği). Fiyat DEĞİL. */\n  esik: number;",
         "  /** Rafın eşiği (sunucu gerçeği). Fiyat DEĞİL. */\n  esik: number;\n  fiyat?: number;"),
        ("  esik: 25,\n  esikSembolu: 'GILD_THRESHOLD',",
         "  esik: 25,\n  fiyat: 1000,\n  esikSembolu: 'GILD_THRESHOLD',"),
    ]),
    ("M7 · çapa rolü YALAN söyler (çağrı → yok olan sembol)", "YASA-K1", [
        ("{ dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'registerIdentityMasteryTick', rol: 'cagri' }",
         "{ dosya: 'src/features/lfa/lfa.socket.ts', sembol: 'registerGildBonusMultiplier', rol: 'cagri' }"),
    ]),
    ("M8 · muafiyet listesine SATIŞ cümlesi sokulur", "YASA-K5", [
        ("  'IT WAS NOT BOUGHT. IT WAS WORN OUT.',",
         "  'IT WAS NOT BOUGHT. IT WAS WORN OUT.',\n  'BUY THE FLOOR TODAY.',"),
    ]),
    ("KONTROL · zararsız lore düzeltmesi", "(yeşil kalmalı)", [
        ("That is the whole point.", "That is the entire point."),
    ]),
]


def yedekle() -> None:
    YEDEK.mkdir(parents=True, exist_ok=True)
    for kaynak in (KATALOG, NOBET):
        shutil.copy2(kaynak, YEDEK / kaynak.name)
    print(f"YEDEK DİSKTE: {YEDEK}\n")


def geri_yukle() -> None:
    for kaynak in (KATALOG, NOBET):
        shutil.copy2(YEDEK / kaynak.name, kaynak)


def kos() -> tuple[bool, str]:
    sonuc = subprocess.run(
        ["npx", "jest", "tests/kozmetik/kanit-raflari.test.ts", "--reporters=default"],
        cwd=KOK, capture_output=True, text=True,
    )
    cikti = ANSI.sub("", sonuc.stdout + sonuc.stderr)
    satir = re.search(r"^Tests:.*$", cikti, re.M)
    if not satir:
        return False, "DERLENMEDİ — 'Tests:' satırı YOK, KANIT DEĞİL"
    toplam = re.search(r"(\d+) total", satir.group(0))
    if not toplam or int(toplam.group(1)) == 0:
        return False, f"SIFIR TEST — körlük, kanıt DEĞİL ({satir.group(0).strip()})"
    yesil = sonuc.returncode == 0
    kirilan = [s.strip() for s in cikti.split("\n") if "●" in s and "›" in s]
    ozet = satir.group(0).strip()
    return yesil, (f"YEŞİL — {ozet}" if yesil else f"{ozet} :: " + " | ".join(kirilan[:3])[:320])


def main() -> int:
    yedekle()
    karne = []
    for ad, yasa, duzenlemeler in MUTASYONLAR:
        geri_yukle()
        metin = KATALOG.read_text(encoding="utf-8")
        for eski, yeni in duzenlemeler:
            if metin.count(eski) != 1:
                print(f"🔴 {ad}: DESEN {metin.count(eski)} kez eşleşti — UYGULANMADI, durdum.")
                geri_yukle()
                return 2
            metin = metin.replace(eski, yeni)
        KATALOG.write_text(metin, encoding="utf-8")
        basla = time.time()
        yesil, ayrinti = kos()
        kontrol = ad.startswith("KONTROL")
        gecti = yesil if kontrol else (not yesil)
        karne.append({
            "mutasyon": ad, "kirdigi_yasa": yasa,
            "beklenen": "YEŞİL KALMALI" if kontrol else "KIRMIZI OLMALI",
            "yesil_kaldi": yesil,
            "sonuc": "✅ GEÇTİ" if gecti else "🔴 BAŞARISIZ",
            "ayrinti": ayrinti, "saniye": round(time.time() - basla, 1),
        })
        print(f"{karne[-1]['sonuc']}  {ad}\n        [{yasa}] {ayrinti[:220]}\n")
    geri_yukle()
    RAPOR.write_text(json.dumps(karne, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"KARNE: {RAPOR}")
    return 0 if all(k["sonuc"].startswith("✅") for k in karne) else 1


if __name__ == "__main__":
    sys.exit(main())
