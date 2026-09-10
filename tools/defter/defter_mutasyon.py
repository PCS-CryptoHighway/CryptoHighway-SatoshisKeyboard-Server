#!/usr/bin/env python3
"""
WHAT REMAINS — SIFIRLANMAYAN DEFTER MUTASYON KOŞUCUSU (2026-09-10 · 21.6)

═══ NE YAPAR ═════════════════════════════════════════════════════════════════
`tests/defter/sifirlanmayan-defter.test.ts` süitini ON İKİ mutasyonla sınar.
Her mutasyon KENDİ yasasını kırar; kırmazsa yasa bir SÜSTÜR
([[feedback_varlik_sorgusu_kordur]]: "X dosyada geçiyor mu" bir nöbet değildir,
tek sınav mutasyondur).

İki KONTROL örneği de koşar ve YEŞİL kalmalıdır:
  K-A  yalnız boşluk değişikliği                → 0
  K-B  yasak sözcükler bir YORUMA yazılır       → 0   (yorum kod değildir;
       [[feedback_yorum_kodu_taklit_eder]] — süit yorumu SÖKEREK okur)

═══ YEDEK DİSKE YAZILIR ══════════════════════════════════════════════════════
`finally` öldürülen süreçte KOŞMAZ. Bu yüzden her dosyanın ilk hâli
`tools/defter/.yedek/` altına YAZILIR ve geri yükleme oradan yapılır. Koşu
yarıda kesilirse `--geri-yukle` ile eski hâl geri gelir.

═══ ⚠ YABANCI DOSYA KORUMASI ═════════════════════════════════════════════════
M6, DEFTERİN DIŞINDAKİ bir dosyayı (mission.progress.service.ts) geçici
olarak bozar — çünkü K2'nin ölçtüğü gerçek orada yaşıyor. Aynı ağaçta başka
ajanlar koşuyor; bu yüzden geri yükleme KÖR DEĞİLDİR: dosyanın mutasyondan
sonraki özeti (sha256) beklenenle uyuşmuyorsa (yani biri o aralıkta yazmışsa)
dosya GERİ YÜKLENMEZ, koşu durur ve durum raporlanır. Başkasının yazısını
ezmektense mutasyon kanıtsız kalır.

Kullanım:
    python3 tools/defter/defter_mutasyon.py
    python3 tools/defter/defter_mutasyon.py --geri-yukle
"""

from __future__ import annotations

import hashlib
import pathlib
import shutil
import subprocess
import sys
from dataclasses import dataclass

KOK = pathlib.Path(__file__).resolve().parents[2]
YEDEK = pathlib.Path(__file__).resolve().parent / ".yedek"
KARNE = pathlib.Path(__file__).resolve().parent / "defter-mutasyon-sonuc-2026-09-10.txt"

KATALOG = KOK / "src/features/defter/defter.katalogu.ts"
SERVIS = KOK / "src/features/defter/defter.service.ts"
SAYAC = KOK / "src/features/mission/mission.progress.service.ts"
SUIT = "tests/defter/sifirlanmayan-defter.test.ts"

DOSYALAR = [KATALOG, SERVIS, SAYAC]


@dataclass
class Mutasyon:
    ad: str
    yasa: str
    dosya: pathlib.Path
    eski: str
    yeni: str
    beklenen: int  # 1 = süit KIRILMALI, 0 = yeşil kalmalı (kontrol)


MUTASYONLAR = [
    Mutasyon(
        "M1  · kod eşikten türer",
        "K3",
        KATALOG,
        "    esik: 250,",
        "    esik: 260,",
        1,
    ),
    Mutasyon(
        "M2  · birim başına ödül DÜŞER",
        "K4",
        KATALOG,
        "    odulGold: 1250,",
        "    odulGold: 5000,",
        1,
    ),
    Mutasyon(
        "M3  · P1X ASLA",
        "K5",
        KATALOG,
        "    odulGold: 500,\n    odulP1x: 0,",
        "    odulGold: 500,\n    odulP1x: 100,",
        1,
    ),
    Mutasyon(
        "M4  · kanalsız içerik yok",
        "K1",
        KATALOG,
        "    kanal: 'Streak — her gün en az bir zincir',",
        "    kanal: '',",
        1,
    ),
    Mutasyon(
        "M5  · sahte aciliyet yok",
        "K6",
        KATALOG,
        "    satirEn: 'One thousand. A digit nobody can hand you",
        "    satirEn: 'One thousand. LAST CHANCE — a digit nobody can hand you",
        1,
    ),
    Mutasyon(
        "M6  · sayaç SIFIRLANMAZ (yabancı kaynak)",
        "K2",
        SAYAC,
        "totalExecutions: { increment: 1 }",
        "totalExecutions: 1",
        1,
    ),
    Mutasyon(
        "M7  · kazanılan ≠ satın alınan",
        "K7",
        KATALOG,
        "    adEn: 'STILL HERE',\n    satirEn: 'Sixteen thousand. What made this hard is the same thing that keeps it yours.',\n    satirTr: 'On altı bin. Bunu zorlaştıran şeyle onu senin kılan şey aynı şeydir.',\n    odulGold: 16000,\n    odulP1x: 0,\n    odulItemKodlari: [],\n    rozetTokeni: 'brandGold',",
        "    adEn: 'STILL HERE',\n    satirEn: 'Sixteen thousand. What made this hard is the same thing that keeps it yours.',\n    satirTr: 'On altı bin. Bunu zorlaştıran şeyle onu senin kılan şey aynı şeydir.',\n    odulGold: 16000,\n    odulP1x: 0,\n    odulItemKodlari: [],\n    rozetTokeni: 'colorTextMuted',",
        1,
    ),
    Mutasyon(
        "M8  · ödeme anahtarı KİŞİ+BASAMAK başına",
        "K9",
        KATALOG,
        "  return `${DEFTER_ANAHTAR_ONEKI}:${userId}:${basamakKodu}`;",
        "  return `${DEFTER_ANAHTAR_ONEKI}:${basamakKodu}`;",
        1,
    ),
    Mutasyon(
        "M9  · ölçülmemiş hareket PARK edilir",
        "K10",
        KATALOG,
        "    disablesAnimations: true,\n    durum: 'PARK-OLCUM',",
        "    disablesAnimations: true,\n    durum: 'URETILDI',",
        1,
    ),
    Mutasyon(
        "M10 · defter sayaca YAZMAZ",
        "K2",
        SERVIS,
        "  const [ilerleme, rekorlar] = await Promise.all([",
        "  await prisma.userMissionProgress.updateMany({\n"
        "    where: { userId },\n"
        "    data: { totalExecutions: { increment: 0 } },\n"
        "  });\n"
        "  const [ilerleme, rekorlar] = await Promise.all([",
        1,
    ),
    Mutasyon(
        "M11 · defter LFA'nın ETRAFINDA durur",
        "K8",
        SERVIS,
        "import prisma from '../../core/config/db';",
        "import prisma from '../../core/config/db';\nimport { LFA_CONFIG } from '../lfa/lfa.config';\nvoid LFA_CONFIG;",
        1,
    ),
    Mutasyon(
        "K-A · KONTROL — yalnız boşluk",
        "—",
        KATALOG,
        "export const DEFTER_ADI = 'WHAT REMAINS';",
        "export const  DEFTER_ADI = 'WHAT REMAINS';",
        0,
    ),
    Mutasyon(
        "K-B · KONTROL — yasak sözcük YORUMDA",
        "—",
        KATALOG,
        "export const DEFTER_MANTRA =",
        "// LAST CHANCE · son şans · süre doluyor · streak freeze · price: 9.99\n"
        "export const DEFTER_MANTRA =",
        0,
    ),
]


def ozet(yol: pathlib.Path) -> str:
    return hashlib.sha256(yol.read_bytes()).hexdigest()


def yedekle() -> None:
    YEDEK.mkdir(parents=True, exist_ok=True)
    for d in DOSYALAR:
        hedef = YEDEK / d.name
        if not hedef.exists():
            shutil.copy2(d, hedef)


def geri_yukle(d: pathlib.Path) -> None:
    shutil.copy2(YEDEK / d.name, d)


def suit_kos() -> int:
    sonuc = subprocess.run(
        ["npx", "jest", SUIT, "--silent"],
        cwd=KOK,
        capture_output=True,
        text=True,
    )
    return 0 if sonuc.returncode == 0 else 1


def main() -> int:
    if "--geri-yukle" in sys.argv:
        for d in DOSYALAR:
            if (YEDEK / d.name).exists():
                geri_yukle(d)
                print(f"geri yüklendi: {d.name}")
        return 0

    yedekle()
    satirlar: list[str] = []

    print("M0 (temiz) koşuyor…")
    m0 = suit_kos()
    satirlar.append(f"M0  (temiz)                                  → {m0}  {'OK' if m0 == 0 else 'KIRMIZI'}")
    if m0 != 0:
        print("M0 KIRMIZI — mutasyona geçilmez (temel yeşil değil).")
        KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
        return 2

    for m in MUTASYONLAR:
        ham = m.dosya.read_text(encoding="utf-8")
        if ham.count(m.eski) != 1:
            satirlar.append(f"{m.ad:<44} → ÇAPA YOK ({m.dosya.name}) — mutasyon UYGULANMADI")
            print(f"{m.ad}: ÇAPA YOK — atlandı")
            continue

        mutasyonlu = ham.replace(m.eski, m.yeni)
        m.dosya.write_text(mutasyonlu, encoding="utf-8")
        beklenen_ozet = hashlib.sha256(mutasyonlu.encode("utf-8")).hexdigest()

        cikis = suit_kos()

        # ⚠ Yabancı yazı koruması: dosya bizim bıraktığımız hâlde DEĞİLSE
        # başka bir ajan araya yazmıştır — ezmek yerine DUR.
        if ozet(m.dosya) != beklenen_ozet:
            satirlar.append(
                f"{m.ad:<44} → DURDU — {m.dosya.name} koşu sırasında BAŞKASI tarafından değişti; geri yükleme YAPILMADI"
            )
            KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
            print("YABANCI YAZI ALGILANDI — koşu durduruldu.")
            return 3

        m.dosya.write_text(ham, encoding="utf-8")

        durum = "OK" if cikis == m.beklenen else "🔴 YASA SÜS"
        satirlar.append(f"{m.ad:<44} → {cikis}  {durum}   [{m.yasa}]")
        print(f"{m.ad} → {cikis} ({durum})")

    print("Son doğrulama (temiz) koşuyor…")
    son = suit_kos()
    satirlar.append(f"M0' (geri yüklendi)                          → {son}  {'OK' if son == 0 else 'KIRMIZI'}")

    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print(f"\nkarne: {KARNE}")
    return 0 if son == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
