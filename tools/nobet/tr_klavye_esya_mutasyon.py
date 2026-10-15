"""TR EŞYA "Keyboard" → klavye — mutasyon koşumu (Blok 128 · 2026-10-09; DERSLER KARAR 57 d · 81).

Nöbetler: `tests/sk/tr-klavye-esya.test.ts` (K1 i18n · K2 istisna bayat değil ·
K3 ⓘ · K4 kod · K5 57 d biçimleri · K6 aynı söz · K7 onaysız defteri),
`tests/sk/i18n-tohum-ayna.test.ts` (Server ↔ iOS; `CHW_IOS_KOK` aynalanmış kök),
`tests/sk/i18n-tr-onay-124.test.ts` (Blok 127 onay kilidi),
`tests/sk/sk-tr-paket-forge.test.ts` (F1 engel kataloğu).

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır.
Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i + aynalanmış iOS kökü ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> CHW_IOS_KOK=<iOS kökü> \\
    python3 tools/nobet/tr_klavye_esya_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/tr-klavye-esya.test.ts",
    "tests/sk/i18n-tohum-ayna.test.ts",
    "tests/sk/i18n-tr-onay-124.test.ts",
    "tests/sk/sk-tr-paket-forge.test.ts",
]
SK = "src/content/sk"
ORS = f"{SK}/i18n/tr/ors.json"
CH = f"{SK}/info-tr/ch.icerik.tr.json"
FORGE = f"{SK}/info-tr/forge.icerik.tr.json"
ENGEL = "src/features/sk-forge/engel.rules.ts"

MUTASYONLAR = [
    ("T1", "KIRMIZI", "57d · KLAVYELER → KEYBOARD'LAR", ORS,
     '"secici.klavyeler": "KLAVYELER"', '"secici.klavyeler": "KEYBOARD\'LAR"'),
    ("T2", "KIRMIZI", "57d · ⓘ ch Keyboard'unun geri", CH,
     '"Klavyenin seviyesi her Pro', '"Keyboard\'unun seviyesi her Pro'),
    ("T3", "KIRMIZI", "57d · engelMetni TRIAL Trial Keyboard", ENGEL,
     "tr: 'Deneme klavyeleri reforge edilemez.' }", "tr: 'Trial Keyboard reforge edilemez.' }"),
    ("T4", "KIRMIZI", "tek söz · ors engel.kayip ≠ engelMetni", ORS,
     'Kaybedilen klavye reforge edilemez."', 'Kaybedilen klavye reforge edilmez."'),
    ("T5", "KIRMIZI", "K58 · ⓘ prototip ekran cümlesinden sapar", FORGE,
     "“Deneme klavyeleri reforge edilemez.”", "“Deneme klavyeleri reforge edilmez.”"),
    ("T6", "KIRMIZI", "bayat istisna · sekme adı değişti", f"{SK}/i18n/tr/sekme.json",
     '"keyboard": "Keyboard"', '"keyboard": "Klavye"'),
    # Blok 146: MASTER_TIER istisnası düştü (Blok 140 SOR-2) → mutasyon tersine: Keyboard geri gelir.
    ("T7", "KIRMIZI", "SOR-2 · MASTER_TIER Keyboard geri", ENGEL,
     "tr: `${t} klavye için önce ${t} Master gerekir.`", "tr: `${t} Keyboard için önce ${t} Master gerekir.`"),
    # Blok 146: 9 satır Blok 140'ta onaylandı, defterden çıktı → mutasyon tersine: deftere geri girer.
    ("T8", "KIRMIZI", "K81c · onaylı satır deftere döndü", f"{SK}/index.json",
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "ors:secici.baslik",\n    "ajan:oyunMuGercekMi"\n   ]'),  # Blok 206: defter boş
    ("T9", "KIRMIZI", "57d · i18n yeni eşya Keyboard", ORS,
     '"secici.trial": "Deneme · reforge edilemez"', '"secici.trial": "Deneme Keyboard · reforge edilemez"'),
    ("T10", "KIRMIZI", "57d · kod TR Keyboard'lar (ek)", "src/features/sk-efsane/efsane.service.ts",
     "tr: 'Primal Ancient Legendary klavyeler henüz oyunda değil", "tr: 'Primal Ancient Legendary Keyboard\\'lar henüz oyunda değil"),
    ("T11", "KIRMIZI", "57d · ⓘ forge Trial Keyboard", FORGE,
     "başka bir klavyendir; deneme klavyesi olamaz.", "başka bir klavyendir; Trial Keyboard olamaz."),
    ("C1", "YESIL", "kontrol · ⓘ Satoshi’s (kesme biçimi bu nöbetin işi değil; KARAR 91 nöbeti tr-onay-206)", FORGE,
     '"Deneme klavyesi (Satoshi\'s Keyboard): bitiş', '"Deneme klavyesi (Satoshi’s Keyboard): bitiş'),
    ("C2", "YESIL", "kontrol · ⓘ doğru klavye biçimi", CH,
     "kendi klavyen olduğu gibi kalır.", "kendi klavyen aynen kalır."),
]
def yedek_yolu(p: Path) -> Path:
    return p.with_name(p.name + ".MUTYEDEK")


def artik_geri_yukle() -> None:
    for p in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in p.parts:
            continue
        hedef = p.with_name(p.name[: -len(".MUTYEDEK")])
        shutil.move(str(p), str(hedef))
        print(f"  ↺ yarım kalan mutasyon geri yüklendi: {hedef.relative_to(KOK)}")


def kos() -> tuple[bool, str]:
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *nobetler],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    if not os.environ.get("CHW_IOS_KOK"):
        print("ÖLÇÜLEMEDİ: CHW_IOS_KOK yok (ayna nöbeti bu dalın aynasıyla koşmalı)")
        return 2
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni in secili:
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            yesil, sayim = kos()
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        sonuc = "YESIL" if yesil else "KIRMIZI"
        hukum = "TUTTU" if sonuc == bekle else "!!! KACIRDI !!!"
        if sonuc == bekle:
            tuttu += 1
        else:
            kacirdi += 1
        karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc={sonuc:7}  {hukum}  {sayim}")
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
