#!/usr/bin/env python3
"""TR KULVAR · YATIRILAN NÖBETİ — mutasyon koşumu (DERSLER KARAR 57 a · b · e · 2026-10-08).

Nöbet (DB'siz): `tests/sk/tr-kulvar-yatirilan.test.ts`. Her mutasyon bir TR
yüzeye eski sözü (ranked lane "şerit", stake "bahis/miktar/stake/ayırır") geri
koyar (creator "kurucu" dâhil); nöbet KIRMIZI olmalı. Kontroller (fiyat şeridi = tape, kripto staking)
YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır.
Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/tr_kulvar_yatirilan_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/sk/tr-kulvar-yatirilan.test.ts"]
I = "src/content/sk/info-tr/"
N = "src/content/sk/i18n/tr/"
BALON = "src/content/sk/kaynak-izi/kayit.json"
SABLON = "src/seed/notification-templates.data.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "a · Hall ⓘ sezon şeridi", I + "hall.icerik.tr.json",
     "tüm zamanlar kulvarlarının üstünde", "tüm zamanlar şeritlerinin üstünde"),
    ("M2", "KIRMIZI", "a · Arcade ⓘ KEYS şeridi", I + "arcade.icerik.tr.json",
     "KEYS kulvarlarına sayılmaz.", "KEYS şeritlerine sayılmaz."),
    ("M3", "KIRMIZI", "a · Legend ⓘ şeridinde", I + "legend.icerik.tr.json",
     "Ranked KEYS kulvarında", "Ranked KEYS şeridinde"),
    ("M4", "KIRMIZI", "a · balon 3 şerit", BALON,
     "Ranked 3 kulvarda kulvar başına", "Ranked 3 şeritte şerit başına"),
    ("M5", "KIRMIZI", "a · lane TR'de çevrilmeden", I + "notify.icerik.tr.json",
     "iki bireysel kulvarını izler", "iki bireysel lane'ini izler"),
    ("M6", "KIRMIZI", "e · Arcade i18n iade bahis", N + "arcade.json",
     "Kilitle aynı: yatırdığın tutar iade edildi.", "Kilitle aynı: bahis iade edildi."),
    ("M7", "KIRMIZI", "e · Arcade i18n Miktar sabit", N + "arcade.json",
     "Yatırılan bu tur için sabit", "Miktar bu tur için sabit"),
    ("M8", "KIRMIZI", "e · Arcade ⓘ Bahis:", I + "arcade.icerik.tr.json",
     "Giriş: 1 gold. Yatırılan: ortak", "Giriş: 1 gold. Bahis: ortak"),
    ("M9", "KIRMIZI", "e · Events ⓘ her stake", I + "events.icerik.tr.json",
     "yatırılan her tutar tek bir havuza girer", "her stake tek bir havuza girer"),
    ("M10", "KIRMIZI", "e · LFA ⓘ ayırır", I + "lfa.icerik.tr.json",
     "Seans ortak bakiyenden $1.000 yatırır.", "Seans ortak bakiyenden $1.000 ayırır."),
    ("M11", "KIRMIZI", "e · Şeffaflık ⓘ stake'leri", I + "transparency.icerik.tr.json",
     "Arcade’de yatırılan ve ödenen tutarlar", "Arcade stake’leri ve ödemeleri"),
    ("M12", "KIRMIZI", "e · balon iade (yatırılan düştü)", BALON,
     "eşitse yatırılan iade edilir.", "eşitse iade."),
    ("M13", "KIRMIZI", "e · bildirim şablonu TR bahis", SABLON,
     "{{quantity}} adet grid konuşlandırman aktif.", "{{quantity}} adet grid bahsin aktif."),
    ("M14", "KIRMIZI", "b · Launch i18n KURUCU ÜCRETİ", N + "m3.json",
     '"YARATICI ÜCRETİ"', '"KURUCU ÜCRETİ"'),
    ("M15", "KIRMIZI", "b · manip ⓘ boşaltan kurucu", I + "manip.icerik.tr.json",
     "boşaltan yaratıcı eğriyi", "boşaltan kurucu eğriyi"),
    ("K1", "YESIL", "KONTROL: manip tape şeridi kalır", I + "manip.icerik.tr.json",
     "Gün içinde şerit fiyat", "Gün boyunca şerit fiyat"),
    # Blok 166 (KARAR 90): satır "…bitince döner, stake edilen JUP gibi." oldu (üçüncü taraf adı düştü).
    ("K2", "YESIL", "KONTROL: kripto staking kalır", I + "vote.icerik.tr.json",
     "bitince döner, stake edilen JUP gibi.", "bitince geri döner, stake edilen JUP gibi."),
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
