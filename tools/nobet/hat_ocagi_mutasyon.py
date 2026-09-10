#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""HAT DERİNLİĞİ YASALARI — MUTASYON KARNESİ (F21.6 · 2026-09-10).

Sekiz mutasyon + KONTROL. Her mutasyon KENDİ yasasını kırar ve kırdığı yasa
ADIYLA doğrulanır: "kırmızı yandı" yetmez, DOĞRU §'de yanmalı. Kontrol örneği
bir TR metni değiştirir ve YEŞİL kalmalıdır — nöbet metni değil DAVRANIŞI
sınıyor.

⚠ YEDEK ÖNCE DİSKE YAZILIR (`.mutbak`): `finally` öldürülen süreçte KOŞMAZ;
  bu depo o bedeli ödedi. Süreç ölürse geri alma:
      mv src/content/hat-ocagi/hat-ocagi.icerik.ts.mutbak \\
         src/content/hat-ocagi/hat-ocagi.icerik.ts
  Ayrıca dosyanın sha256'sı ÖNCE ve SONRA basılır: geri alım İDDİA değil ÖLÇÜM.

⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR: süit hiç koşmadıysa (`Test suite failed
  to run`) kırmızı "yasa ısırdı" demek değildir, yalnız tip hatası demektir.
  Karne bunu AYRI işaretler.

Kullanım:
    python3 tools/nobet/hat_ocagi_mutasyon.py            # tam karne
    python3 tools/nobet/hat_ocagi_mutasyon.py --liste    # yalnız listele
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TESTLER = ["tests/icerik/hat-derinligi-nobet.test.ts"]
ICERIK = "src/content/hat-ocagi/hat-ocagi.icerik.ts"
KARNE_YOLU = KOK / "tools/nobet/hat-ocagi-mutasyon-karnesi.txt"

# (ad, dosya, eski, yeni, kırılması BEKLENEN yasa)
MUTASYONLAR = [
    (
        "M1 · satın alınan katkı da ALTIN giyer",
        ICERIK,
        "  return kazanilmisMi(acquisition) ? 'brandGold' : 'brandMuted';",
        "  return 'brandGold';",
        "§2",
    ),
    (
        # Tarihî kusur şekli: tavan `computeLevel`den beslenirse abonelik
        # (`if (paidTier === 4) return 4;`) seviyeyi ANINDA satın alır.
        "M2 · tavana ABONELİK TABANI konur (paidTier)",
        ICERIK,
        "  return Math.max(0, Math.trunc(currentStreak));",
        "  const paidTierTabani = 4;\n  return Math.max(paidTierTabani, Math.trunc(currentStreak));",
        "§3",
    ),
    (
        "M3 · düğüm maliyeti kaynaktan KOPAR (ikiz sayı)",
        ICERIK,
        "export const HAT_DUGUM_MALIYETI = 25;",
        "export const HAT_DUGUM_MALIYETI = 10;",
        "§4",
    ),
    (
        "M4 · ödüle EKONOMİK etki + para birimi eklenir",
        ICERIK,
        "    enMetin: 'Visitors read the depth on your showcase. They cannot buy it.',\n"
        "    trMetin: 'Ziyaretçiler vitrinde derinliğini okur. Satın alamazlar.',\n"
        "    ekonomikEtki: false, paraBirimi: null, siralamaEtkisi: false, lfaTemasi: false,",
        "    enMetin: 'Visitors read the depth on your showcase. They cannot buy it.',\n"
        "    trMetin: 'Ziyaretçiler vitrinde derinliğini okur. Satın alamazlar.',\n"
        "    ekonomikEtki: true, paraBirimi: 'GOLD', siralamaEtkisi: false, lfaTemasi: false,",
        "§5",
    ),
    (
        "M5 · tavan cümlesine SAHTE ACİLİYET konur",
        ICERIK,
        "    enMetin: 'Your ceiling is the number of days you came back. Miss a day and it returns to one.',",
        "    enMetin: 'Last chance — ends tonight. Your ceiling is the number of days you came back.',",
        "§7",
    ),
    (
        "M6 · kademe adına ESKİ AD sızar (T18 mührü)",
        ICERIK,
        "adEN: 'COLD IRON',",
        "adEN: 'COLD FORGE',",
        "§8",
    ),
    (
        "M7 · ölçülmemiş 2-katmanlı efekt PARK'tan çıkarılır",
        ICERIK,
        "    durum: 'PARK-OLCUM',\n"
        "    parkSebebi:\n"
        "      'İKİ yeni çizim katmanı ekliyor ve ana iş parçacığı taban ölçümü YOK '",
        "    durum: 'AKTIF',\n"
        "    parkSebebi:\n"
        "      'İKİ yeni çizim katmanı ekliyor ve ana iş parçacığı taban ölçümü YOK '",
        "§9",
    ),
    (
        # Tavan kaynağı DOĞRU kalır ama mandal kaldırılır: "kural var" ile
        # "kural İŞLİYOR" aynı şekle sahip olmasın diye ayrı mutasyon.
        "M8 · tavan mandalı kaldırılır (kural var, işlemiyor)",
        ICERIK,
        "  const dugum = Math.min(dugumHakki, t);",
        "  const dugum = dugumHakki;",
        "§3",
    ),
]

KONTROL = (
    "KONTROL · reset satırının TR metni değişir (davranış aynı)",
    ICERIK,
    "Parçalarını istediğin zaman değiştir",
    "Parçalarını dilediğin zaman değiştir",
)


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


ANSI = re.compile(r"\x1b\[[0-9;]*m")


def temizle(s: str) -> str:
    """ANSI renk kodlarını at — jest'in renk kodları SAYI İÇERİR."""
    return ANSI.sub("", s)


def jest() -> tuple[int, str]:
    r = subprocess.run(
        ["node", "./node_modules/jest/bin/jest.js", *TESTLER, "--runInBand",
         "--reporters=default"],
        cwd=KOK, capture_output=True, text=True,
    )
    return r.returncode, temizle(r.stdout + r.stderr)


def kirilan_yasalar(cikti: str) -> list[str]:
    """Kırmızı yanan testlerin başlıklarından § numaralarını çıkar."""
    yasalar: list[str] = []
    for m in re.finditer(r"●[^§\n]{0,60}(§\d+)", cikti):
        if m.group(1) not in yasalar:
            yasalar.append(m.group(1))
    return yasalar


def uygula(dosya: str, eski: str, yeni: str) -> Path:
    p = KOK / dosya
    yedek = p.with_suffix(p.suffix + ".mutbak")
    if yedek.exists():
        sys.exit(f"AÇIK MUTASYON VAR: {yedek} — önce elle geri al.")
    shutil.copy2(p, yedek)  # ← YEDEK ÖNCE DİSKE
    src = p.read_text(encoding="utf-8")
    if src.count(eski) != 1:
        shutil.move(str(yedek), str(p))
        sys.exit(
            f"MUTASYON KURULAMADI: '{eski[:48]}...' {src.count(eski)} kez geçiyor ({dosya})"
        )
    p.write_text(src.replace(eski, yeni), encoding="utf-8")
    return yedek


def geri_al(dosya: str) -> None:
    p = KOK / dosya
    yedek = p.with_suffix(p.suffix + ".mutbak")
    if yedek.exists():
        shutil.move(str(yedek), str(p))


def main() -> int:
    if "--liste" in sys.argv:
        for ad, dosya, _, _, yasa in MUTASYONLAR:
            print(f"{ad:52s} {yasa:4s} {dosya}")
        print(f"{KONTROL[0]:52s} —    {KONTROL[1]}")
        return 0

    satirlar: list[str] = []

    def yaz(s: str = "") -> None:
        print(s)
        satirlar.append(s)

    hedef = KOK / ICERIK
    once = sha(hedef)
    yaz("═══ HAT DERİNLİĞİ YASALARI — MUTASYON KARNESİ ═══")
    yaz(f"kaynak sha256 (ÖNCE): {hedef.name}={once}")

    kod, cikti = jest()
    if kod != 0:
        yaz("🔴 M0 KIRMIZI — mutasyondan ÖNCE süit yeşil değil. Karne geçersiz.")
        yaz(cikti[-3000:])
        KARNE_YOLU.write_text("\n".join(satirlar), encoding="utf-8")
        return 1
    toplam = re.search(r"Tests:\D*?(\d+) passed\D*?(\d+) total", cikti)
    if not toplam:
        yaz("🔴 M0 sayımı OKUNAMADI — kaç test yeşil bilinmiyor, karne geçersiz (vakum).")
        KARNE_YOLU.write_text("\n".join(satirlar), encoding="utf-8")
        return 1
    yaz(f"M0 · YEŞİL — {toplam.group(1)}/{toplam.group(2)} test")
    yaz()

    hepsi_dogru = True
    for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
        uygula(dosya, eski, yeni)
        try:
            kod, cikti = jest()
            yasalar = kirilan_yasalar(cikti)
        finally:
            geri_al(dosya)
        derlenmedi = "Test suite failed to run" in cikti
        dogru = kod != 0 and beklenen in yasalar and not derlenmedi
        hepsi_dogru = hepsi_dogru and dogru
        ek = " · 🔴 DERLENMEDİ (kanıt değil)" if derlenmedi else ""
        yaz(f"{'✅' if dogru else '❌'} {ad}")
        yaz(f"   beklenen {beklenen} · kırmızı={kod != 0} · kırılan={yasalar or '—'}{ek}")

    ad, dosya, eski, yeni = KONTROL
    uygula(dosya, eski, yeni)
    try:
        kod, _ = jest()
    finally:
        geri_al(dosya)
    kontrol_ok = kod == 0
    hepsi_dogru = hepsi_dogru and kontrol_ok
    yaz(f"{'✅' if kontrol_ok else '❌'} {ad}")
    yaz(f"   beklenen: YEŞİL kalır · sonuç={'yeşil' if kontrol_ok else 'KIRMIZI'}")

    sonra = sha(hedef)
    yaz()
    yaz(f"kaynak sha256 (SONRA): {hedef.name}={sonra}")
    yaz(f"geri alım: {'✅ birebir' if once == sonra else '🔴 DOSYA DEĞİŞMİŞ'}")
    hepsi_dogru = hepsi_dogru and (once == sonra)
    yaz(f"KARNE: {'✅ TAM' if hepsi_dogru else '❌ EKSİK'}")

    KARNE_YOLU.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    return 0 if hepsi_dogru else 1


if __name__ == "__main__":
    sys.exit(main())
