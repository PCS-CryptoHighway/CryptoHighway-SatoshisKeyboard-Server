#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""SEYİRCİ YASALARI — MUTASYON KARNESİ (F21.6, 2026-09-10).

Altı mutasyon + KONTROL. Her mutasyon KENDİ yasasını kırar ve kırdığı yasa
ADIYLA doğrulanır: "kırmızı yandı" yetmez, DOĞRU §'de yanmalı. Kontrol örneği
metni değiştirir ve YEŞİL kalmalıdır — nöbet metni değil DAVRANIŞI sınıyor.

⚠ YEDEK ÖNCE DİSKE YAZILIR (`.mutbak`, `scripts/mutate.sh` ile aynı ad):
  `finally` öldürülen süreçte KOŞMAZ; bu depo o bedeli ödedi. Süreç ölürse
  geri alma komutu şudur:
      scripts/mutate.sh revert <dosya>
  Ayrıca dosyaların sha256'sı ÖNCE ve SONRA basılır: geri alım İDDİA değil
  ÖLÇÜMDÜR.

Kullanım:
    python3 tools/nobet/seyirci_mutasyon.py            # tam karne
    python3 tools/nobet/seyirci_mutasyon.py --liste    # yalnız mutasyonları listele
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TESTLER = [
    "tests/showcase/vitrine-seyirci.test.ts",   # §0–§11 yasalar (saf)
    "tests/showcase/seyirci-servisi.test.ts",   # §12 servis (prisma taklidi)
]

KAPI = "src/features/showcase/seyirci/seyirci.kapi.ts"
ICERIK = "src/features/showcase/seyirci/seyirci.icerik.ts"
SERVIS = "src/features/showcase/seyirci/seyirci.service.ts"
CEVAP = "src/features/showcase/seyirci/seyirci.cevap.ts"

# (ad, dosya, eski, yeni, kırılması BEKLENEN yasa)
MUTASYONLAR = [
    (
        "M1 · satın alınan da ALTIN yakar",
        KAPI,
        "return kazanilmisMi(acquisition) ? 'brandGold' : 'brandMuted';",
        "return 'brandGold';",
        "§4",
    ),
    (
        # Tarihî kusur şekli: "DTO'yu AYNEN dök". Çift cast ile DERLENİR —
        # derlenmeyen mutasyon kanıt değildir (`Tests: 0` bir körlüktür).
        "M2 · satır AYNEN dökülür (envanter/anahtar sızar)",
        KAPI,
        # ⚠ Gövde TAMAMEN değişir: `if (ham) return ...` biçimi TS'te `ham`ı
        #   sonraki dalda `never`e daraltıp DERLEMEYİ kırıyordu — ve derlenmeyen
        #   mutasyon kanıt değildir (ölçüldü: `Tests: 0 total`).
        "export function vitrinKalemi(ham: HamRelic): PublicRelic {\n"
        "  return {\n"
        "    name: ham.name,\n"
        "    imageUrl: ham.imageUrl ?? '',\n"
        "    level: ham.level,\n"
        "    tone: vitrinTonu(ham.acquisition),\n"
        "    seal: kokenMuhru(ham.acquisition),\n"
        "    gild: yaldizMuhru(ham.gildedAt),\n"
        "  };\n"
        "}",
        "export function vitrinKalemi(ham: HamRelic): PublicRelic {\n"
        "  return { ...ham } as unknown as PublicRelic;\n"
        "}",
        "§6",
    ),
    (
        "M3 · kapı dilimin DIŞINI da açar",
        KAPI,
        "if (s.rank < 1 || s.rank > SEYIRCI_DILIMI) continue;",
        "if (s.rank < 1 || s.rank > 100000) continue;",
        "§2",
    ),
    (
        "M4 · kanal çapası uydurma kanıta bağlanır",
        ICERIK,
        "kanit: 'GILD_THRESHOLD = 25',",
        "kanit: 'GILD_THRESHOLD = 999',",
        "§1",
    ),
    (
        "M5 · dilim worker'dan KOPAR (ikiz sayı)",
        KAPI,
        "export const SEYIRCI_DILIMI = 100;",
        "export const SEYIRCI_DILIMI = 250;",
        "§3",
    ),
    (
        "M6 · kapalı vitrin yabancıya AÇILIR",
        CEVAP,
        "const gorunur = acik || g.viewerIsOwner;",
        "const gorunur = true;",
        "§7",
    ),
    (
        # Zarf yine boşaltır — ama VERİ OKUNMUŞ olur. "Sonra boşalttım" bir
        # gizlilik kanıtı değildir; kapalı vitrinin satırı HİÇ çekilmemelidir.
        # ⚠ `if (false && ...)` biçimi DERLENMEDİ (ulaşılamayan kod); kanıt
        #   olmayan bir mutasyon yerine koşul TERSİNE çevrildi — aynı kusuru
        #   üretir: kapalı vitrinin satırları okunur, açık vitrininki okunmaz.
        "M7 · kapalı vitrinin satırları yine de OKUNUR (kapı tersine döner)",
        SERVIS,
        "if (!durum.witnessed && !viewerIsOwner) {",
        "if (durum.witnessed && !viewerIsOwner) {",
        "§12",
    ),
]

KONTROL = (
    "KONTROL · mühür TR metni değişir (davranış aynı)",
    ICERIK,
    "tr: 'SIRAYLA',",
    "tr: 'SIRA İLE',",
)


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()[:16]


ANSI = re.compile(r"\x1b\[[0-9;]*m")


def temizle(s: str) -> str:
    """ANSI renk kodlarını at.

    ⚠ ÖLÇÜLDÜ: jest'in renk kodları SAYI İÇERİR (`\\x1b[32m`), bu yüzden
    `Tests:\\D*?(\\d+) passed` deseni renkli çıktıda EŞLEŞMEZ ve karne
    "sayım okunamadı" der. Renk atılmadan sayı okunmaz.
    """
    return ANSI.sub("", s)


def jest() -> tuple[int, str]:
    r = subprocess.run(
        [
            "npx", "dotenv", "-e", ".env.test", "--",
            "node", "./node_modules/jest/bin/jest.js", *TESTLER, "--runInBand",
        ],
        cwd=KOK, capture_output=True, text=True,
    )
    return r.returncode, temizle(r.stdout + r.stderr)


def kirilan_yasalar(cikti: str) -> list[str]:
    """Kırmızı yanan testlerin başlıklarından § numaralarını çıkar."""
    yasalar = []
    for m in re.finditer(r"●[^§\n]{0,40}(§\d+)", cikti):
        if m.group(1) not in yasalar:
            yasalar.append(m.group(1))
    return yasalar


def uygula(dosya: str, eski: str, yeni: str) -> Path:
    p = KOK / dosya
    yedek = p.with_suffix(p.suffix + ".mutbak")
    if yedek.exists():
        sys.exit(f"AÇIK MUTASYON VAR: {yedek} — önce `scripts/mutate.sh revert {dosya}`")
    shutil.copy2(p, yedek)  # ← YEDEK ÖNCE DİSKE
    src = p.read_text(encoding="utf-8")
    if src.count(eski) != 1:
        shutil.move(str(yedek), str(p))
        sys.exit(f"MUTASYON KURULAMADI: '{eski[:40]}...' {src.count(eski)} kez geçiyor ({dosya})")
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
            print(f"{ad:48s} {yasa:4s} {dosya}")
        print(f"{KONTROL[0]:48s} —    {KONTROL[1]}")
        return 0

    izlenen = [KOK / KAPI, KOK / ICERIK, KOK / CEVAP, KOK / SERVIS]
    once = {p.name: sha(p) for p in izlenen}
    print("═══ SEYİRCİ YASALARI — MUTASYON KARNESİ ═══")
    print("kaynak sha256 (ÖNCE): " + " · ".join(f"{k}={v}" for k, v in once.items()))

    kod, cikti = jest()
    if kod != 0:
        print("🔴 M0 KIRMIZI — mutasyondan ÖNCE süit yeşil değil. Karne geçersiz.")
        print(cikti[-3000:])
        return 1
    # ⚠ ANSI renk kodları sayının içine giriyor; regex GEVŞEK tutulur, yoksa
    #   "sayım okunamadı" der ve M0'ın KAÇ test olduğu görünmez (vakum).
    toplam = re.search(r"Tests:\D*?(\d+) passed\D*?(\d+) total", cikti)
    if not toplam:
        print("🔴 M0 sayımı OKUNAMADI — kaç testin yeşil olduğu bilinmiyor, karne geçersiz.")
        return 1
    print(f"M0 · YEŞİL — {toplam.group(1)}/{toplam.group(2)} test\n")

    karne = []
    for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
        uygula(dosya, eski, yeni)
        try:
            kod, cikti = jest()
            yasalar = kirilan_yasalar(cikti)
        finally:
            geri_al(dosya)
        # DERLENMEYEN MUTASYON KANIT DEĞİLDİR: süit hiç koşmadıysa kırmızı
        # "yasa ısırdı" anlamına gelmez, yalnız tip hatası anlamına gelir.
        derlenmedi = "Test suite failed to run" in cikti
        dogru = kod != 0 and beklenen in yasalar and not derlenmedi
        karne.append((ad, beklenen, kod != 0, yasalar, dogru))
        isaret = "✅" if dogru else "❌"
        print(f"{isaret} {ad}")
        ek = " · 🔴 DERLENMEDİ (kanıt değil)" if derlenmedi else ""
        print(f"   beklenen yasa {beklenen} · kırmızı={kod != 0} · kırılan={yasalar or '—'}{ek}")

    ad, dosya, eski, yeni = KONTROL
    uygula(dosya, eski, yeni)
    try:
        kod, cikti = jest()
    finally:
        geri_al(dosya)
    kontrol_ok = kod == 0
    print(f"{'✅' if kontrol_ok else '❌'} {ad}")
    print(f"   beklenen: YEŞİL kalır · sonuç={'yeşil' if kontrol_ok else 'KIRMIZI'}")

    sonra = {p.name: sha(p) for p in izlenen}
    print("\nkaynak sha256 (SONRA): " + " · ".join(f"{k}={v}" for k, v in sonra.items()))
    bozuk = [k for k in once if once[k] != sonra[k]]
    print("geri alım: " + ("TAM" if not bozuk else f"🔴 BOZUK → {bozuk}"))

    hepsi = all(x[4] for x in karne) and kontrol_ok and not bozuk
    print("\nKARNE: " + ("✅ TAM" if hepsi else "🔴 EKSİK"))
    return 0 if hepsi else 1


if __name__ == "__main__":
    sys.exit(main())
