#!/usr/bin/env python3
"""TR KOMBO NÖBETİ — mutasyon koşumu (DERSLER KARAR 59 d + 59 d′ · `sk-tr-kombo` · 2026-10-08).

Nöbet (DB'siz): `tests/sk/tr-kombo.test.ts`. Her mutasyon kuralın bir
maddesini bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller (EN metin, yorum
satırı) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne
kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/tr_kombo_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/tr-kombo.test.ts"]
KUNYE = "src/features/items/kunye/kunye.katalog.ts"
LEGAL = "src/features/app/legal.route.ts"
LAND = "src/features/app/landing.route.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "K1 · TR ⓘ cümlesine combo döndü", "src/content/sk/info-tr/lfa.icerik.tr.json",
     "Yanlış tuş komboyu kırar.", "Yanlış tuş comboyu kırar."),
    ("M2", "KIRMIZI", "K1+K6 · ⓘ unvan istisnası bozuldu", "src/content/sk/info-tr/overlay.icerik.tr.json",
     "Kademeler 10'da COMBO'dan HIGH COMBO, MASSIVE", "Kademeler 10'da COMBO'dan HIGH COMBO ve MASSIVE"),
    ("M3", "KIRMIZI", "K2 · TR i18n değerine combo", "src/content/sk/i18n/tr/m3.json",
     '"piyasa.vested": "VESTED"', '"piyasa.vested": "VESTED combo"'),
    ("M4", "KIRMIZI", "K3 · Künye sablonTR combo", KUNYE,
     "Her vuruş +{n} kombo taşır.", "Her vuruş +{n} combo taşır."),
    ("M5", "KIRMIZI", "K3 · Çıplak Zincir tr: combo", "src/content/ciplak-zincir/ciplak-zincir.yuzey.ts",
     "Skor yok, kombo yok", "Skor yok, combo yok"),
    ("M6", "KIRMIZI", "K3 · Rekor Defteri adTr COMBO", "src/features/defter/defter.katalogu.ts",
     "adTr: 'ZİRVE KOMBO'", "adTr: 'ZİRVE COMBO'"),
    ("M7", "KIRMIZI", "K4 · eski CH TR tohumu combo", "src/seed/content-translation.seed.ts",
     "Laser Focus Again — kombo için vur", "Laser Focus Again — combo için vur"),
    ("M8", "KIRMIZI", "K5 · tanıtım TR Combo", LAND,
     "dōjō'su. Kombo, düşüş, sıralama.", "dōjō'su. Combo, düşüş, sıralama."),
    ("M9", "KIRMIZI", "K5 · site TR combo’n", "src/features/app/site.route.ts",
     "kombon tırmanır", "combo’n tırmanır"),
    ("M10", "KIRMIZI", "K5 · yasal TR satırına combo döndü (istisna yok, Blok 448)", LEGAL,
     "kaç dokunuş yapıldığı, en yüksek kombo.", "kaç dokunuş yapıldığı, en yüksek combo."),
    ("K1", "YESIL", "KONTROL: EN Künye şablonu combo", KUNYE,
     "Every strike carries +{n} combo.", "Every strike carries +{n} combos."),
    ("K2", "YESIL", "KONTROL: yorum satırında combo", LAND,
     "(TR kare LFA'da combo sayacı gösterir)", "(TR kare LFA'da combo  sayacı gösterir)"),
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
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *NOBETLER],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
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
    for ad, bekle, kural, dosya, eski, yeni in MUTASYONLAR:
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
    karne.append(f"TUTTU {tuttu}/{len(MUTASYONLAR)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
