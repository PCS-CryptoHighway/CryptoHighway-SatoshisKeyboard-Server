#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SEFER HATTI — MUTASYON KOŞUSU (2026-09-10)

Bir nöbetin YEŞİL olması onun bir şeyi TUTTUĞU anlamına gelmez; tek sınav
mutasyondur ([[feedback_varlik_sorgusu_kordur]]). Bu betik her yasayı KENDİ
mutasyonuyla sınar: her mutasyon tam olarak bir yasayı kırar, kırmazsa yasa
süstür.

⚠ YEDEK ÖNCE DİSKE — `finally` öldürülen süreçte KOŞMAZ. Kaynak dosyaların
  kopyası mutasyondan ÖNCE `tools/sefer/yedek/` altına yazılır; her adımdan
  sonra dosya o kopyadan AÇIKÇA geri yazılır (trap ikinci kemerdir, birinci
  değil).

⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR — `ts-jest` bu depoda `diagnostics`
  açık koşuyor, yani tip hatası testi KIRAR ve "kırmızı yandı" yanılsaması
  üretir. Bu yüzden her mutasyon TİP OLARAK GEÇERLİDİR; M4b tipi bilerek
  GENİŞLETİR (karanlık kanal adını union'a ekler) ki yasa "tipi genişleterek
  kaçamazsın" özelliğini kanıtlasın.

Kullanım:  python3 tools/sefer/sefer_mutasyon.py
"""
from __future__ import annotations

import datetime as dt
import pathlib
import re
import shutil
import subprocess
import sys

ANSI = re.compile(r"\x1b\[[0-9;]*m")
KOK = pathlib.Path(__file__).resolve().parents[2]
ICERIK = KOK / "src/features/sefer/sefer.icerik.ts"
HESAP = KOK / "src/features/sefer/sefer.hesap.ts"
TEST = "tests/sefer/sefer-hatti.test.ts"
YEDEK_DIZIN = KOK / "tools/sefer/yedek"
SONUC = KOK / "tools/sefer" / f"sefer-mutasyon-sonuc-{dt.date.today().isoformat()}.txt"

# (ad, beklenen yasa, [(dosya, eski, yeni), ...], yesil_kalmali)
MUTASYONLAR = [
    (
        "M1 · satın alınmış parça sefere girebilsin",
        "S2 (+S7)",
        [(HESAP, "  return kazanilmisMi(acquisition);", "  return acquisition.length > 0;")],
        False,
    ),
    (
        "M2 · tavanı 12'den 24'e büyüt",
        "S4",
        [(HESAP, "export const SEFER_TAVAN_SAAT = 12;", "export const SEFER_TAVAN_SAAT = 24;")],
        False,
    ),
    (
        "M3 · adım adım yuvarla (tek yuvarlama yasasını kır)",
        "S6",
        [
            (
                HESAP,
                "  const toplamP1x = Math.floor((taban * g.saat * kYuz * sYuz * rYuz) / YUZ_BOLEN);",
                "  const toplamP1x = Math.floor(\n"
                "    Math.floor((taban * g.saat * kYuz) / 100) * (sYuz / 100) * (rYuz / 100),\n"
                "  );",
            )
        ],
        False,
    ),
    (
        "M4a · bir içerik parçasının kanal kanıtını boşalt",
        "S1",
        [
            (
                ICERIK,
                "    kanalKaniti: 'mission.progress.service.ts#recordActivity → currentStreak',\n"
                "    loreEn: 'Four hours without it.",
                "    kanalKaniti: '',\n    loreEn: 'Four hours without it.",
            )
        ],
        False,
    ),
    (
        "M4b · karanlık kanala yaslan (tipi GENİŞLETEREK kaçmayı dene)",
        "S1b",
        [
            (ICERIK, "  | 'ZINCIR';", "  | 'ZINCIR'\n  | 'SEASON';"),
            (ICERIK, "  'ZINCIR',\n] as const;", "  'ZINCIR',\n  'SEASON',\n] as const;"),
            (
                ICERIK,
                "    zincirHedefi: 50,\n    kanal: 'ZINCIR',",
                "    zincirHedefi: 50,\n    kanal: 'SEASON',",
            ),
        ],
        False,
    ),
    (
        "M5 · boş duruma 'son şans' baskısı ekle",
        "S8",
        [
            (
                ICERIK,
                "ya da günlük tablonun ödediği bir parça.',",
                "ya da günlük tablonun ödediği bir parça. Son şans!',",
            )
        ],
        False,
    ),
    (
        "KONTROL · lore cümlesini yeniden yaz (yasa kırılmaz)",
        "— (yeşil kalmalı)",
        [
            (
                ICERIK,
                "    loreTr: 'Dört saat onsuz. Elin hafiflediğini fark etmene yeter.',",
                "    loreTr: 'Dört saat onsuz. Elinin hafiflediğini ilk turda fark edersin.',",
            )
        ],
        True,
    ),
]


def yedekle() -> dict[pathlib.Path, pathlib.Path]:
    YEDEK_DIZIN.mkdir(parents=True, exist_ok=True)
    damga = dt.datetime.now().strftime("%Y%m%d-%H%M%S")
    harita = {}
    for kaynak in (ICERIK, HESAP):
        hedef = YEDEK_DIZIN / f"{kaynak.name}.{damga}.yedek"
        shutil.copy2(kaynak, hedef)
        harita[kaynak] = hedef
    return harita


def geri_yaz(harita: dict[pathlib.Path, pathlib.Path]) -> None:
    for kaynak, yedek in harita.items():
        shutil.copy2(yedek, kaynak)


def testi_kos() -> tuple[bool, str]:
    p = subprocess.run(
        ["npx", "jest", TEST, "--reporters=default", "--silent"],
        cwd=KOK,
        capture_output=True,
        text=True,
    )
    # ⚠ ANSI KAÇIŞLARI SÜZÜLÜR — bunu yapmadan "●" ile başlayan satır ARANIRSA
    # hiçbir şey bulunmaz ve defter "KIRMIZI ama sebebi boş" yazar: mutasyonun
    # KENDİ yasasını mı kırdığı yoksa alakasız bir yerden mi düştüğü ölçülemez
    # ([[feedback_kapi_kanit_imha]] — kapı düşünce SEBEP basar).
    cikti = ANSI.sub("", p.stdout + p.stderr)
    ham = [s.strip() for s in cikti.splitlines() if s.strip().startswith("●") and "›" in s]
    tekil = list(dict.fromkeys(ham))[:8]
    return p.returncode == 0, "\n".join(tekil)


def uygula(adimlar) -> None:
    for dosya, eski, yeni in adimlar:
        metin = dosya.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            raise SystemExit(
                f"MUTASYON UYGULANMADI (sıfırıncı soru): '{eski[:60]}...' "
                f"{dosya.name} içinde {metin.count(eski)} kez geçiyor, 1 bekleniyordu."
            )
        dosya.write_text(metin.replace(eski, yeni), encoding="utf-8")


def main() -> int:
    harita = yedekle()
    satirlar = [f"SEFER MUTASYON KOŞUSU · {dt.datetime.now().isoformat(timespec='seconds')}", ""]

    yesil, _ = testi_kos()
    satirlar.append(f"M0 (taban)                          : {'YEŞİL' if yesil else 'KIRMIZI'}")
    print(satirlar[-1])
    if not yesil:
        satirlar.append("TABAN KIRMIZI — mutasyon koşusu anlamsız, durduruldu.")
        SONUC.write_text("\n".join(satirlar), encoding="utf-8")
        return 1

    hepsi_dogru = True
    for ad, yasa, adimlar, yesil_kalmali in MUTASYONLAR:
        try:
            uygula(adimlar)
            gecti, kirilan = testi_kos()
        finally:
            geri_yaz(harita)  # ikinci kemer; birincisi diskteki yedeğin kendisi

        beklenen = yesil_kalmali
        dogru = gecti == beklenen
        hepsi_dogru = hepsi_dogru and dogru
        durum = "YEŞİL" if gecti else "KIRMIZI"
        satirlar.append(f"{ad}\n    yasa: {yasa} · sonuç: {durum} · beklenen: "
                        f"{'YEŞİL' if beklenen else 'KIRMIZI'} · {'✓' if dogru else '✗ KANIT DEĞİL'}")
        if kirilan:
            satirlar.append("    kırılan: " + kirilan.replace("\n", "\n              "))
        print(satirlar[-1])

    geri_yaz(harita)
    satirlar.append("")
    satirlar.append("SONUÇ: " + ("TÜM MUTASYONLAR KANITLI" if hepsi_dogru else "EKSİK KANIT VAR"))
    SONUC.write_text("\n".join(satirlar), encoding="utf-8")
    print(f"\nDefter: {SONUC}")
    return 0 if hepsi_dogru else 1


if __name__ == "__main__":
    sys.exit(main())
