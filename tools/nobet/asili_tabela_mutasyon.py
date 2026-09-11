#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ASILI TABELA (üretim adı: sabit-tabela-tezgahi) — MUTASYON KARNESİ (2026-09-11).

On üç mutasyon + KONTROL. Her mutasyon KENDİ yasasını kırar ve kırdığı yasa
ADIYLA doğrulanır: "kırmızı yandı" yetmez, DOĞRU yasada yanmalı. Kontrol
örneği bir TR metni değiştirir ve YEŞİL kalmalıdır — nöbet metni değil
DAVRANIŞI sınıyor.

⚠ NİYE VAR: bildirim + nöbet 2026-09-10'da indi (48b44e5) ama mutasyon
  karnesi HİÇ yazılmadı — bitiş tanımının beşinci ayağı eksikti ve plan
  defteri "yirmisinin HİÇBİRİ doğrulanmadı" yazıyordu. Bu dosya o ayaktır.

⚠ M5 BRIEF'İN GİRDİSİDİR: brief tezgâhın girdisi olarak relic YIĞININI
  ("aynı item + aynı seviyede biriken quantity") istiyordu; bildirim o girdiyi
  ölçüp reddetti (matching.engine.ts alıcı satırı origin:'EARNED' +
  acquisition:'PURCHASED_GOLD'; vendor relic'i Gold'a satıyor; Gold IAP).
  M5 tam o girdiyi (`girdiKodu: 'OMEGATSU_MASTER'`) dener — nöbet ısırmalı.

⚠ YEDEK ÖNCE DİSKE YAZILIR (`.mutbak`): `finally` öldürülen süreçte KOŞMAZ;
  bu depo o bedeli ödedi. Süreç ölürse geri alma:
      mv src/content/asili-tabela/asili-tabela.icerik.ts.mutbak \\
         src/content/asili-tabela/asili-tabela.icerik.ts
  Ayrıca dosyanın sha256'sı ÖNCE ve SONRA basılır: geri alım İDDİA değil ÖLÇÜM.

⚠ DERLENMEYEN MUTASYON KANIT DEĞİLDİR: süit hiç koşmadıysa (`Test suite failed
  to run`) kırmızı "yasa ısırdı" demek değildir, yalnız tip hatası demektir.
  Karne bunu AYRI işaretler. Bu yüzden `as const` literal alanlara değil,
  tipi geniş (`number`, `string | null`, `boolean`, union) alanlara dokunulur.

Kullanım:
    python3 tools/nobet/asili_tabela_mutasyon.py            # tam karne
    python3 tools/nobet/asili_tabela_mutasyon.py --liste    # yalnız listele
"""
import hashlib
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TESTLER = ["tests/icerik/asili-tabela-nobet.test.ts"]
ICERIK = "src/content/asili-tabela/asili-tabela.icerik.ts"
KARNE_YOLU = KOK / "tools/nobet/asili-tabela-mutasyon-karnesi.txt"

# (ad, dosya, eski, yeni, kırılması BEKLENEN yasa)
MUTASYONLAR = [
    (
        "M1 · kanal kanıtı HAYALİ bir tanıma bağlanır (varlık ≠ rol)",
        ICERIK,
        "tanimSembolu: 'bugunkuZincir',",
        "tanimSembolu: 'bugunkuZincirHayali',",
        "YASA-1",
    ),
    (
        "M2 · oran KESİRLİ olur (tam sayı ilan bozulur)",
        ICERIK,
        "fazlaZincir: 60,",
        "fazlaZincir: 60.5,",
        "YASA-2",
    ),
    (
        "M3 · keseye MUTLAK P1X sayısı yazılır (çıpa kopar)",
        ICERIK,
        "mutlakKese: null as number | null,",
        "mutlakKese: 1000 as number | null,",
        "YASA-2b",
    ),
    (
        "M4 · kota genişletme KODU doğar (kota satılabilir olur)",
        ICERIK,
        "kotaGenisletmeKodu: null as string | null,",
        "kotaGenisletmeKodu: 'BOARD_QUOTA_PLUS' as string | null,",
        "YASA-3",
    ),
    (
        # Brief'in istediği girdi — relic yığını. Nakit → Gold → relic kopyası
        # → origin==='EARNED' kapısı GEÇER; bu yüzden bildirimde YOK.
        "M5 · girdiye RELIC KODU sokulur (brief'in reddedilen girdisi)",
        ICERIK,
        "girdiKodu: null as string | null,",
        "girdiKodu: 'OMEGATSU_MASTER' as string | null,",
        "YASA-4",
    ),
    (
        "M6 · çıktı QUANTUM REFORGE SARFI olur (uyum taahhüdüne dokunur)",
        ICERIK,
        "ciktiItemKodu: null as string | null,",
        "ciktiItemKodu: 'REFINEMENT_BOOST_SCROLL' as string | null,",
        "YASA-5",
    ),
    (
        "M7 · tabela metnine SAHTE ACİLİYET girer",
        ICERIK,
        "tabelaEn: '60 chains past today",
        "tabelaEn: 'Last chance — 60 chains past today",
        "YASA-6",
    ),
    (
        "M8 · tabela SKORA dokunur (sıralama üstte kalmaz)",
        ICERIK,
        "skoraDokunur: false,",
        "skoraDokunur: true,",
        "YASA-7",
    ),
    (
        "M9 · yüzeye SATIN ALMA çağrısı konur (iki dil karışır)",
        ICERIK,
        "satinAlmaCagrisiVar: false,",
        "satinAlmaCagrisiVar: true,",
        "YASA-8",
    ),
    (
        "M10 · tabela SAYACI DÜŞÜRÜR (kardeş hat SEFER'in eşiği kırılır)",
        ICERIK,
        "sayaciDusurur: false,",
        "sayaciDusurur: true,",
        "YASA-9",
    ),
    (
        "M11 · kapalı satır SEBEPLİYKEN açılır (kapalı raf sessizleşir)",
        ICERIK,
        "durum: 'KAPALI',",
        "durum: 'ACIK',",
        "YASA-10",
    ),
    (
        # Tarihî kusur şekli: 2026-09-10 yazımının cümlesi geri gelir.
        "M12 · park sebebi ÖLÇÜLMÜŞ SAYIYI kaybeder (\"ölçmedim\" geri gelir)",
        ICERIK,
        "    'iOS taban ölçümü VAR ve KIRMIZI — build 360: min 107 fps · hitch ORT 14,5 ms/s ' +",
        "    'Kare bütçesi ölçülemedi: bu hatta iOS ana iş parçacığı izi yok. ' +",
        "YASA-11",
    ),
    (
        "M13 · üretim adı dosyadan KOPAR (iki ad ayrışır)",
        ICERIK,
        "uretimAdi: 'sabit-tabela-tezgahi',",
        "uretimAdi: 'sabit-tabela',",
        "YASA-11",
    ),
]

KONTROL = (
    "KONTROL · lore'un TR metni değişir (davranış aynı)",
    ICERIK,
    "Adını bilmez ve öğrenmeyecek.",
    "Adını bilmez ve öğrenmeyecektir.",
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
    """Kırmızı yanan testlerin başlıklarından YASA adlarını çıkar.

    Jest satırı: `● ASILI TABELA NÖBETİ › YASA-4 — GİRDİ SATIN ALINAMAZ › ...`
    """
    yasalar: list[str] = []
    for m in re.finditer(r"●[^\n]*?›\s*(YASA-\d+b?)\s*—", cikti):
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
            print(f"{ad:66s} {yasa:8s} {dosya}")
        print(f"{KONTROL[0]:66s} —        {KONTROL[1]}")
        return 0

    satirlar: list[str] = []

    def yaz(s: str = "") -> None:
        print(s)
        satirlar.append(s)

    hedef = KOK / ICERIK
    once = sha(hedef)
    yaz("═══ ASILI TABELA (sabit-tabela-tezgahi) YASALARI — MUTASYON KARNESİ ═══")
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
