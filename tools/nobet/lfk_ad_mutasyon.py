#!/usr/bin/env python3
"""LFK AD NÖBETİ — mutasyon koşumu (DERSLER KARAR 57 K1/K3 + 73 b′ · `sk-tr-lfk-ad` · 2026-10-08).

Nöbet (DB'siz): `tests/sk/lfk-ad.test.ts`. Her mutasyon kuralın bir maddesini
bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller (CH ⓘ gövdesi, yorum satırı) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve
karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \\
    python3 tools/nobet/lfk_ad_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/lfk-ad.test.ts"]
EN = "src/content/sk/info/lfa.icerik.json"
TR = "src/content/sk/info-tr/lfa.icerik.tr.json"
KESIM = "src/features/sk-kesim/kesim.rules.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "L1+L2 · EN ⓘ başlığı CH adına döndü", EN,
     '"baslik": "LFK",', '"baslik": "Laser Focus Again",'),
    ("M2", "KIRMIZI", "L1 · TR ⓘ gövdesinde LFA", TR,
     "getirir, yalnız LFK içinde.", "getirir, yalnız LFA içinde."),
    ("M3", "KIRMIZI", "L1 · EN drops prototip LFA", EN,
     "Items go straight to your LFK items", "Items go straight to your LFA items"),
    ("M4", "KIRMIZI", "L1+L2 · TR tablo başlığı", TR,
     '"baslik": "LFK tablosu"', '"baslik": "LFA tablosu"'),
    ("M5", "KIRMIZI", "L1 · istisna cümlesi genişledi", EN,
     "CryptoHighway’s own Laser Focus Again is a separate game.", "CryptoHighway’s own Laser Focus Again is a separate game. Laser Focus Again."),
    ("M6", "KIRMIZI", "L3 · TR ajan rotası", "src/content/sk/i18n/tr/ajan.json",
     '"rota.lfa": "LFK"', '"rota.lfa": "Laser Focus Again"'),
    ("M7", "KIRMIZI", "L4 · Trial adımı EN", "src/features/sk-ilerleme/trial.rules.ts",
     "title: 'LFK',", "title: 'Laser Focus Again',"),
    ("M8", "KIRMIZI", "L4 · Trial adımı TR", "src/features/sk-ilerleme/ilerleme.metin.tr.ts",
     "lfa: { title: 'LFK',", "lfa: { title: 'LFA',"),
    ("M9", "KIRMIZI", "L5 · kesim kulvar etiketi", KESIM,
     "{ id: 'lfa', grup: 'play', label: 'Play · LFK'", "{ id: 'lfa', grup: 'play', label: 'Play · LFA'"),
    ("M10", "KIRMIZI", "L6 · ad süpürmesi CH'ye taştı", "src/content/sk/info-tr/ch.icerik.tr.json",
     '"baslik": "Laser Focus Again"', '"baslik": "LFK"'),
    ("K1", "YESIL", "KONTROL: CH gövdesinde LFA serbest", "src/content/sk/info/ch.icerik.json",
     "drops are on the Laser Focus Again page.", "drops are on the LFA page."),
    ("K2", "YESIL", "KONTROL: yorum satırında LFA", KESIM,
     "{ id: 'lfa', grup: 'play', label: 'Play · LFK'", "// LFA\n  { id: 'lfa', grup: 'play', label: 'Play · LFK'"),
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
