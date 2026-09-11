#!/usr/bin/env python3
"""DÖVME İZİ — refine edilebilirlik nöbetinin mutasyon koşucusu (F1–F6).

YEDEK ÖNCE DİSKE: `finally` öldürülen süreçte KOŞMAZ. Yedek ilk mutasyondan
ÖNCE `.yedek/dovme/` altına yazılır ve HER turun başında oradan geri yüklenir;
sürecin ölümü ağaçta kir bırakmaz. Bu koşucu KATALOĞA ek olarak
`item.blueprint.ts`e de dokunur (YASA-F2 yön yasağı ancak blueprint'e relik
sokularak sınanabilir) — o dosya da aynı yedek disiplinindedir.

Her mutasyon KENDİ yasasını kırmalı; kontrol yeşil kalmalı. Derlenmeyen
mutasyon kanıt DEĞİLDİR ("Tests:" satırı yoksa körlük sayılır).

Koşu: python3 tools/kozmetik/dovme_izi_mutasyon.py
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
BLUEPRINT = KOK / "src/features/items/item.blueprint.ts"
NOBET = KOK / "tests/kozmetik/dovme-izi-refine-nobeti.test.ts"
KARDES_NOBET = KOK / "tests/kozmetik/kanit-raflari.test.ts"
YEDEK = KOK / "tools/kozmetik/.yedek/dovme"
RAPOR_JSON = KOK / "tools/kozmetik/dovme-izi-mutasyon-karnesi.json"
RAPOR_TXT = KOK / "tools/kozmetik/dovme-izi-mutasyon-karnesi.txt"
ANSI = re.compile(r"\x1b\[[0-9;]*m")

DOSYALAR = (KATALOG, BLUEPRINT, NOBET, KARDES_NOBET)

# ad · kırdığı yasa · [(dosya, eski, yeni), ...] — hepsi AYNI turda uygulanır
MUTASYONLAR: list[tuple[str, str, list[tuple[pathlib.Path, str, str]]]] = [
    ("MF1 · hedef kümesine RELİK yazılır (ölü üye)", "YASA-F1 alt küme + YASA-F2", [
        (KATALOG,
         "  'KEYBOARD',\n  'PRISM_REFRACTOR',\n] as const;",
         "  'KEYBOARD',\n  'PRISM_REFRACTOR',\n  'BUSHIDO_ZANSHIN_BLADE',\n] as const;"),
    ]),
    ("MF2 · hedef kümesi TAMAMEN relik olur (kesişim boş)", "YASA-F1 kesişim", [
        (KATALOG,
         "export const DOVME_HEDEF_KUMESI: readonly string[] = [\n"
         "  'ULTIMATE_MASTER',\n  'APS_MASTER',\n  'OMEGATSU_MASTER',\n  'FIRE_MASTER',\n"
         "  'ATACK_MASTER',\n  'REFINE_MASTER',\n  'KEYBOARD',\n  'PRISM_REFRACTOR',\n] as const;",
         "export const DOVME_HEDEF_KUMESI: readonly string[] = [\n"
         "  'BUSHIDO_ZANSHIN_BLADE',\n  'TEMPEST_RAIKO_FANG',\n  'TETSU_ANVIL',\n] as const;"),
    ]),
    ("MF3 · ölü yazım GERİ DÖNER: şart bir relik hattını adlandırır", "YASA-F3", [
        (KATALOG,
         "        en: 'CARRY ONE EARNED PIECE TO PARAGON.',",
         "        en: 'CARRY ONE EARNED BUSHIDO PIECE TO PARAGON.',"),
    ]),
    ("MF4 · Ancient eşiği canlı sabitten ayrışır (1010 → 1000)", "YASA-F4", [
        (KATALOG,
         "      esik: 1010,\n      esikSembolu: 'PARAGON_MAX',",
         "      esik: 1000,\n      esikSembolu: 'PARAGON_MAX',"),
    ]),
    ("MF5 · YASAK YÖN: blueprint'e relik eklenir (ocağa giren kostüm)", "YASA-F2 + F1 eşitlik", [
        (BLUEPRINT,
         "export const ITEM_BLUEPRINTS: Record<string, ItemStatBlueprint> = {",
         "export const ITEM_BLUEPRINTS: Record<string, ItemStatBlueprint> = {\n"
         "  BUSHIDO_ZANSHIN_BLADE: { itemCode: 'BUSHIDO_ZANSHIN_BLADE', baseStats: { aps: 1 },"
         " standardScaling: 1, paragonScaling: 1 },"),
    ]),
    ("MF6 · kazanım kafesi çapası düşer (çip kökensiz kalır)", "YASA-F5", [
        (KATALOG,
         "    { dosya: 'src/features/user/item/kazanim.ts', sembol: 'kazanilmisMi', rol: 'tanim' },\n",
         ""),
    ]),
    ("MF7 · ELDE altın giyer (kazanılan ≠ satın alınan dili bozulur)", "YASA-F6", [
        (KATALOG,
         "  gorselDil: 'notr' as GorselDil,\n  token: 'Color.brandMuted',",
         "  gorselDil: 'notr' as GorselDil,\n  token: 'Color.brandGold',"),
    ]),
    ("KONTROL-A · zararsız lore düzeltmesi", "(yeşil kalmalı)", [
        (KATALOG, "That is not an insult.", "That is no insult."),
    ]),
    ("KONTROL-B · blueprint yorumu değişir (kod değil)", "(yeşil kalmalı)", [
        (BLUEPRINT,
         "  // UltimateMaster: P1X claim çarpanı (Badge passive olarak)",
         "  // UltimateMaster: P1X claim çarpanı (Badge passive olarak) — kontrol"),
    ]),
]


def yedekle() -> None:
    YEDEK.mkdir(parents=True, exist_ok=True)
    for kaynak in DOSYALAR:
        shutil.copy2(kaynak, YEDEK / kaynak.name)
    print(f"YEDEK DİSKTE: {YEDEK}\n")


def geri_yukle() -> None:
    for kaynak in DOSYALAR:
        shutil.copy2(YEDEK / kaynak.name, kaynak)


def kos(nobet: pathlib.Path) -> tuple[bool, str]:
    sonuc = subprocess.run(
        ["npx", "jest", str(nobet.relative_to(KOK)), "--reporters=default"],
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
    return yesil, (f"YEŞİL — {ozet}" if yesil else f"{ozet} :: " + " | ".join(kirilan[:4])[:420])


def main() -> int:
    yedekle()
    karne = []
    # M0 — mutasyonsuz taban: iki nöbet de yeşil olmak zorunda.
    for nobet in (NOBET, KARDES_NOBET):
        yesil, ayrinti = kos(nobet)
        karne.append({"mutasyon": f"M0 · {nobet.name}", "kirdigi_yasa": "-",
                      "beklenen": "YEŞİL", "yesil_kaldi": yesil,
                      "sonuc": "✅ GEÇTİ" if yesil else "🔴 BAŞARISIZ", "ayrinti": ayrinti})
        print(f"{karne[-1]['sonuc']}  M0 {nobet.name}: {ayrinti[:160]}")
        if not yesil:
            geri_yukle()
            RAPOR_JSON.write_text(json.dumps(karne, ensure_ascii=False, indent=2), encoding="utf-8")
            return 2

    for ad, yasa, duzenlemeler in MUTASYONLAR:
        geri_yukle()
        for dosya, eski, yeni in duzenlemeler:
            metin = dosya.read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                print(f"🔴 {ad}: DESEN {metin.count(eski)} kez eşleşti ({dosya.name}) — UYGULANMADI, durdum.")
                geri_yukle()
                return 2
            dosya.write_text(metin.replace(eski, yeni), encoding="utf-8")
        basla = time.time()
        yesil, ayrinti = kos(NOBET)
        kontrol = ad.startswith("KONTROL")
        gecti = yesil if kontrol else (not yesil)
        karne.append({
            "mutasyon": ad, "kirdigi_yasa": yasa,
            "beklenen": "YEŞİL KALMALI" if kontrol else "KIRMIZI OLMALI",
            "yesil_kaldi": yesil,
            "sonuc": "✅ GEÇTİ" if gecti else "🔴 BAŞARISIZ",
            "ayrinti": ayrinti, "saniye": round(time.time() - basla, 1),
        })
        print(f"{karne[-1]['sonuc']}  {ad}\n        [{yasa}] {ayrinti[:260]}\n")
    geri_yukle()

    RAPOR_JSON.write_text(json.dumps(karne, ensure_ascii=False, indent=2), encoding="utf-8")
    satirlar = [f"DÖVME İZİ MUTASYON KARNESİ — {time.strftime('%Y-%m-%d %H:%M:%S')}",
                f"nöbet: {NOBET.relative_to(KOK)} · yedek: {YEDEK.relative_to(KOK)}", ""]
    for k in karne:
        satirlar.append(f"{k['sonuc']}  {k['mutasyon']}  [{k['kirdigi_yasa']}]  beklenen={k['beklenen']}")
        satirlar.append(f"      {k['ayrinti']}")
    RAPOR_TXT.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print(f"KARNE: {RAPOR_JSON}\n       {RAPOR_TXT}")
    return 0 if all(k["sonuc"].startswith("✅") for k in karne) else 1


if __name__ == "__main__":
    sys.exit(main())
