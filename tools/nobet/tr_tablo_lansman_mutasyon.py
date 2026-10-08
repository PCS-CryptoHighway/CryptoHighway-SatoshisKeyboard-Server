#!/usr/bin/env python3
"""TR TABLO + LANSMAN NÖBETİ — mutasyon koşumu (DERSLER KARAR 59 n + 59 h · `sk-tr-tablo-launch` · 2026-10-08).

Nöbet (DB'siz): `tests/sk/tr-tablo-lansman.test.ts`. Her mutasyon kuralın bir
maddesini bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller (EN eşi launch
demeyen TR "çıkar", yorum satırı, oyun alanı istisnası) YEŞİL kalmalı.
Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce
diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/tr_tablo_lansman_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/tr-tablo-lansman.test.ts"]
I = "src/content/sk/i18n/tr/"
B = "src/content/sk/info-tr/"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "T1+T5 · i18n ARCADE TAHTASI döndü", I + "arcade.json",
     '"ARCADE TABLOSU · BUGÜN"', '"ARCADE TAHTASI · BUGÜN"'),
    ("M2", "KIRMIZI", "T1+T5 · TR çipte EN LEADERBOARDS", I + "cip.json",
     '"leaderboards": "LİDERLİK TABLOLARI"', '"leaderboards": "LEADERBOARDS"'),
    ("M3", "KIRMIZI", "T1+T5 · büyük harf KURULU (İ/ı)", I + "cekmece.json",
     '"leaderboards": "LİDERLİK TABLOLARI"', '"leaderboards": "LİDERLİK KURULU"'),
    ("M4", "KIRMIZI", "T1 · ⓘ başlığına tahta", B + "terminal.icerik.tr.json",
     '"Fun günlük liderlik tablosu"', '"Fun günlük tahtası"'),
    ("M5", "KIRMIZI", "T1 · defter trMetin tahta", "src/content/paralel-kulvar/paralel-kulvar.icerik.ts",
     "'Bu tabloda ödül yok.", "'Bu tahtada ödül yok."),
    ("M6", "KIRMIZI", "T1 · defter en/tr alt nesnesi", "src/features/user/item/kanal-haritasi.ts",
     "'Tablo kapanırken sıralamada", "'Tahta kapanırken sıralamada"),
    ("M7", "KIRMIZI", "T1 · kanıt şartı büyük TAHTADA", "src/features/user/item/kanit-raflari.katalog.ts",
     "'BİR AY KAPANIRKEN TABLODA OL.'", "'BİR AY KAPANIRKEN TAHTADA OL.'"),
    ("M8", "KIRMIZI", "T2 · EN leaderboard → TR sıralama", B + "arcade.icerik.tr.json",
     '"baslik": "Arcade liderlik tablosu"', '"baslik": "Arcade sıralaması"'),
    ("M9", "KIRMIZI", "T3+T5 · BİR TOKEN ÇIKAR (I/ı)", I + "m3.json",
     '"BİR TOKEN PİYASAYA SÜR"', '"BİR TOKEN ÇIKAR"'),
    ("M10", "KIRMIZI", "T3 · launch durumu çıktı", B + "launch.icerik.tr.json",
     "YENİ: 2 dakikadan az önce piyasaya sürüldü.", "YENİ: 2 dakikadan az önce çıktı."),
    ("M11", "KIRMIZI", "T3 · LANSMAN TORBASI", I + "m3.json",
     '"piyasa.lansman.canta": "LANSMAN ÇANTASI"', '"piyasa.lansman.canta": "LANSMAN TORBASI"'),
    ("M12", "KIRMIZI", "T4 · web sitesi tahta", "src/features/app/site.route.ts",
     "yani tablo satın alınamaz.", "yani tahta satın alınamaz."),
    ("M13", "KIRMIZI", "T6 · ölü istisna (BTC Fall)", B + "btcfall.icerik.tr.json",
     "sunucu tahtayı değil hamleleri denetler", "sunucu kutuyu değil hamleleri denetler"),
    ("K1", "YESIL", "KONTROL: EN launch demeyen çıkar", B + "terminal.icerik.tr.json",
     "Maliyetler teminattan çıkar;", "Maliyetler teminattan düşülüp çıkar;"),
    ("K2", "YESIL", "KONTROL: yorum satırında tahta", "src/content/paralel-kulvar/paralel-kulvar.icerik.ts",
     "// 3. KULVARLAR — hangi tahta neyi ölçer", "// 3. KULVARLAR — hangi tahta (tahta) neyi ölçer"),
    ("K3", "YESIL", "KONTROL: oyun alanı istisnası", B + "btcfall.icerik.tr.json",
     "sunucu tahtayı değil hamleleri denetler", "sunucu tahtanı değil hamleleri denetler"),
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
