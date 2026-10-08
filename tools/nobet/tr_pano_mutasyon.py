#!/usr/bin/env python3
"""TR "TAHTA" ROL NÖBETİ — mutasyon koşumu (DERSLER KARAR 59 n + o · `sk-tr-pano` · 2026-10-08).

Nöbet (DB'siz): `tests/sk/tr-pano.test.ts`. Her mutasyon kuralın bir maddesini
bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller (yorum satırı, boşluksuz
kimlik, oyun alanı istisnası) YEŞİL kalmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/tr_pano_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/tr-pano.test.ts"]
D = "src/features/daily-challenge/daily-challenge.config.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "P1+P2+P3 · Daily Pano → Tahta", D,
     "'Ne üstünlük ne ceza. Pano tam yazdığını öder.'", "'Ne üstünlük ne ceza. Tahta tam yazdığını öder.'"),
    ("M2", "KIRMIZI", "P1+P2 · Daily panodaki → tahtadaki", D,
     "'Panodaki en uzun hedef. Düz ödeme, ek yok.'", "'Tahtadaki en uzun hedef. Düz ödeme, ek yok.'"),
    ("M3", "KIRMIZI", "P2 · Daily pano yerine tablo", D,
     "'Kısa bir hedef — ve panodaki en hafif kese.'", "'Kısa bir hedef — ve tablodaki en hafif kese.'"),
    ("M4", "KIRMIZI", "P1 · i18n JSON değeri TAHTASI (İ/ı)", "src/content/sk/i18n/tr/arcade.json",
     '"ARCADE TABLOSU · BUGÜN"', '"ARCADE TAHTASI · BUGÜN"'),
    ("M5", "KIRMIZI", "P1+P3 · defter yenilgi tahtası", "src/content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik.ts",
     "herkese açık yenilgi tablosu", "herkese açık yenilgi tahtası"),
    ("M6", "KIRMIZI", "P1 · iç not alanı kanal", "src/features/user/item/kanit-raflari.katalog.ts",
     "| Tablo ödülü · sıra 1'", "| Tahta ödülü · sıra 1'"),
    ("M7", "KIRMIZI", "P1 · kaynak izi kalem (JSON)", "src/content/sk/kaynak-izi/kayit.json",
     '"Fun günlük tablo ödül havuzu"', '"Fun günlük tahta ödül havuzu"'),
    ("M8", "KIRMIZI", "P1 · büyük TAHTAYA (İ/ı)", "src/content/set-merdiveni/set-merdiveni.icerik.ts",
     "'tabloya giren HER gerçek", "'TAHTAYA giren HER gerçek"),
    ("M9", "KIRMIZI", "P1 · istisna dar: komşu seed tahta", "src/seed/content-translation.seed.ts",
     "'Sahadan item taşıyıp getirir.'", "'Tahtadan item taşıyıp getirir.'"),
    ("M10", "KIRMIZI", "P4 · ölü istisna (Merge Fall)", "src/features/configuration/feature-flag.service.ts",
     "'Tahta tohum + hamlelerle sunucuda tam replay;", "'Izgara tohum + hamlelerle sunucuda tam replay;"),
    ("K1", "YESIL", "KONTROL: yorum satırında tahta", D,
     " * Değişen yalnız oyuncunun OKUDUĞU iki alan.", " * Değişen yalnız oyuncunun OKUDUĞU iki alan (tahta)."),
    ("K2", "YESIL", "KONTROL: boşluksuz kimlik", "src/content/paralel-kulvar/paralel-kulvar.icerik.ts",
     "'odulsuz-tahta-cumlesi'", "'odulsuz-tahta-cumlesi-2'"),
    ("K3", "YESIL", "KONTROL: oyun alanı istisnası", "src/features/configuration/feature-flag.service.ts",
     "'Tahta tohum + hamlelerle sunucuda tam replay;", "'Tahta tohum + hamle defteriyle sunucuda tam replay; Tahta tohum + hamlelerle sunucuda tam replay;"),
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
