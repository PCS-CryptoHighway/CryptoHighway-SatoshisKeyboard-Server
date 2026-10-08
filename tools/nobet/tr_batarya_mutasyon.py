#!/usr/bin/env python3
"""TR BATARYA + LANSMAN NÖBETİ — mutasyon koşumu (DERSLER KARAR 59 a + 59 h · `sk-tr-batarya` · 2026-10-08).

Nöbet (DB'siz): `tests/sk/tr-batarya.test.ts`. Her mutasyon kuralın bir
maddesini bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller (EN metin, başka
sözcük içinde "pil", yorum satırı) YEŞİL kalmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/tr_batarya_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/tr-batarya.test.ts"]
TI = "src/content/sk/info-tr/terminal.icerik.tr.json"
TE = "src/content/sk/info/terminal.icerik.json"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "B1 · TR ⓘ cümlesine pil döndü", "src/content/sk/info-tr/arena.icerik.tr.json",
     "Bir maçı tek batarya besler", "Bir maçı tek pil besler"),
    ("M2", "KIRMIZI", "B1 · çekimli pillerini", TI,
     "kendi bataryalarını ve kendi kaldıracını", "kendi pillerini ve kendi kaldıracını"),
    ("M3", "KIRMIZI", "B1 · kesmeli Pil'i", "src/content/sk/info-tr/craft.icerik.tr.json",
     "USDC ile alınan batarya: USDC ile", "USDC ile alınan Pil'i: USDC ile"),
    ("M4", "KIRMIZI", "B1+B5 · Terminal ⓘ başlığı Pil", TI,
     '"Batarya · AI Token Credit"', '"Pil · AI Token Credit"'),
    ("M5", "KIRMIZI", "B2 · TR i18n değerine pil", "src/content/sk/i18n/tr/terminal.json",
     '"pil.coins": "COIN\'LER"', '"pil.coins": "COIN pili"'),
    ("M6", "KIRMIZI", "B3 · TR alanına pil", "src/features/defter/defter.katalogu.ts",
     "adTr: 'ZİRVE KOMBO'", "adTr: 'ZİRVE pil'"),
    ("M7", "KIRMIZI", "B4+B5 · lansman çantası → çıkış torbası", "src/content/sk/info-tr/overlay.icerik.tr.json",
     "ya da lansman çantasını satabilir", "ya da çıkış torbasını satabilir"),
    ("M8", "KIRMIZI", "B4 · token çıkar- fiili döndü", "src/content/sk/info-tr/manip.icerik.tr.json",
     "Kimse token piyasaya sürmediyse boştur", "Kimse token çıkarmadıysa boştur"),
    ("M9", "KIRMIZI", "B4 · çıkış kuralları döndü", "src/content/sk/info-tr/launch.icerik.tr.json",
     "bağlanma eğrisi lansman kurallarıyla sanal token piyasaya sür.", "bağlanma eğrisi çıkış kurallarıyla sanal token piyasaya sür."),
    ("M10", "KIRMIZI", "B4 · çıkardığı sanal token", "src/content/sk/info-tr/manip.icerik.tr.json",
     "bu oyunda gerçek oyuncuların piyasaya sürdüğü sanal tokenlardır", "bu oyunda gerçek oyuncuların çıkardığı sanal tokenlardır"),
    ("K1", "YESIL", "KONTROL: EN ⓘ battery", TE,
     '"baslik": "Battery · AI Token Credit"', '"baslik": "Battery pil · AI Token Credit"'),
    ("K2", "YESIL", "KONTROL: başka sözcük (pilot)", "src/content/sk/info-tr/arena.icerik.tr.json",
     "Bir maçı tek batarya besler", "Bir maçı tek batarya pilotu besler"),
    ("K3", "YESIL", "KONTROL: yorum satırında pil", "src/features/defter/defter.katalogu.ts",
     "adTr: 'ZİRVE KOMBO'", "adTr: 'ZİRVE KOMBO', // pil"),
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
