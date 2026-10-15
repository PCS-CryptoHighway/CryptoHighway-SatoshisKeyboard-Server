"""PACKS / QUANTUM REFORGE TR + KARAR 79 F-1/F-2 — mutasyon koşumu (DERSLER KARAR 77 b · 82 · 83 · 84 · Blok 113 · 2026-10-08).

Nöbetler: `tests/sk/sk-tr-paket-forge.test.ts` (K1–K2 tuş kapağı · O1–O2 oran
etiketi · A1–A2 paket adı · F1–F3 forge ret cümlesi · E1–E3 efsane gerekçesi ·
G1 verilen gold), `tests/sk/tr-info-tpsl-pazar.test.ts` (B1–B2 paket tanıtımı),
`tests/sk/sk-efsane.test.ts` (G2 `reasonText`, G10 sözleşme), `tests/sk/sk-kesim.test.ts`
(K6 saklı özet), `tests/sk/i18n-boards-onaysiz.test.ts` (onaysız defteri).

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
(yorum) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne
kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> \
    python3 tools/nobet/tr_paket_forge_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/sk-tr-paket-forge.test.ts",
    "tests/sk/tr-info-tpsl-pazar.test.ts",
    "tests/sk/sk-efsane.test.ts",
    "tests/sk/sk-kesim.test.ts",
    "tests/sk/i18n-boards-onaysiz.test.ts",
]
SK = "src/content/sk"
ENGEL = "src/features/sk-forge/engel.rules.ts"
PAKET = "src/features/sk-klavye/packs.rules.ts"
EFSANE = "src/features/sk-efsane/efsane.service.ts"
KESIM = "src/features/sk-kesim/kesim.rules.ts"
SERVIS = "src/features/sk-kesim/kesim.service.ts"

MUTASYONLAR = [
    ("T1", "KIRMIZI", "77b · paket TR yine Klavye görünümleri", f"{SK}/i18n/tr/paket.json",
     '"blurb.cosmetic": "Tuş kapakları,', '"blurb.cosmetic": "Klavye görünümleri,'),
    ("T2", "KIRMIZI", "77b · ⓘ tür adı tuş kapağına döndü", f"{SK}/info-tr/inventory.icerik.tr.json",
     '"nedir": "Klavye görünümleri, animasyonlar', '"nedir": "Tuş kapakları, animasyonlar'),
    ("T3", "KIRMIZI", "82b · katalog oran label i18n'den sapar", PAKET,
     "label: 'Common cosmetic',", "label: 'Common cosmetics',"),
    ("T4", "KIRMIZI", "82b · TR oran başka nadirlik sözü", f"{SK}/i18n/tr/paket.json",
     '"oran.cosmetic.common": "Sıradan kozmetik"', '"oran.cosmetic.common": "Yaygın kozmetik"'),
    ("T5", "KIRMIZI", "82b · TR Scroll çoğul eki", f"{SK}/i18n/tr/paket.json",
     '"oran.scroll.copy-3": "3 Copy Scroll"', '"oran.scroll.copy-3": "3 Copy Scrolls"'),
    # Blok 127: 124 onayladı, defterden çıktı → mutasyon tersine döndü (onaylı satır deftere geri girer).
    ("T6", "KIRMIZI", "82e/K81c · onaylı oran deftere geri girdi", f"{SK}/index.json",
     '    "ajan:oyunMuGercekMi"', '    "paket:oran.cosmetic.relic",\n    "ajan:oyunMuGercekMi"'),  # çapa Blok 251 defterine taşındı (146'nınki 206'dan beri bayattı)
    ("T7", "KIRMIZI", "82a · TR paket adı EN kaldı", f"{SK}/i18n/tr/paket.json",
     '"ad.cosmetic": "Kozmetik Paketi"', '"ad.cosmetic": "Cosmetic Pack"'),
    ("T8", "KIRMIZI", "82c · ⓘ TR cümlede EN paket adı", f"{SK}/info-tr/packs.icerik.tr.json",
     "kozmetik paketi 200 gold", "Cosmetic Pack 200 gold"),
    ("T9", "KIRMIZI", "83a · NO_COPY_SCROLL kaynaksız", ENGEL,
     "en: 'No Copy Scroll left. Open a Scroll Pack.', tr: 'Copy Scroll kalmadı. Bir Scroll paketi aç.'",
     "en: 'No Copy Scroll left.', tr: 'Copy Scroll kalmadı.'"),
    ("T10", "KIRMIZI", "83d · katalog boostyok sapar", f"{SK}/i18n/tr/ors.json",
     '"engel.boostyok": "Boost Scroll kalmadı. Onsuz vur ya da bir Scroll paketi aç."',
     '"engel.boostyok": "Boost Scroll kalmadı — Boost\'u kapat."'),
    ("T11", "KIRMIZI", "83c · NO_GOLD bedelsiz", ENGEL,
     "return { en: `This step needs ${para(e.gold ?? 0, 'en')} gold.`,",
     "return { en: 'Not enough gold for this step.',"),
    ("T12", "KIRMIZI", "84b · gerekçe TR = EN", EFSANE,
     "tr: 'Koruyucu sonraki kesime dek kalkanlı.' },", "tr: 'The keeper is shielded until the next cutoff.' },"),
    ("T13", "KIRMIZI", "84b · NO_KEYS TR EN ayracı", EFSANE,
     "tr: `KEYS yetmiyor: devir ${devirBedeli('tr')} tutar.`", "tr: `KEYS yetmiyor: devir ${devirBedeli('en')} tutar.`"),
    ("T14", "KIRMIZI", "84b · DTO reasonText düştü", EFSANE,
     "      reasonText: gerekce,\n", "      reasonText: null,\n"),
    ("T15", "KIRMIZI", "84a · DTO özeti goldQty", SERVIS,
     "gold: r.goldPaid }, dil),", "gold: r.goldQty.toNumber() }, dil),"),
    ("T16", "KIRMIZI", "84a · saklı özet ondalıklı gold", KESIM,
     "gold: goldTamSayi(gold) }, 'en'),", "gold }, 'en'),"),
    ("T17", "KIRMIZI", "84a · verilen gold aşağı yuvarlanır", KESIM,
     "export const goldTamSayi = (gold: number): number => Math.round(gold)",
     "export const goldTamSayi = (gold: number): number => Math.floor(gold)"),
    ("C1", "YESIL", "kontrol · engelMetni yorumu", ENGEL,
     "// DERSLER KARAR 83: eksik + kaynak (KARAR 55 e kalıbı); tek kaynak bu fonksiyon —",
     "// DERSLER KARAR 83 (Blok 113): eksik + kaynak (KARAR 55 e kalıbı); tek kaynak bu fonksiyon —"),
    ("C2", "YESIL", "kontrol · efsane yedek yorumu", EFSANE,
     "/** Kaynak kurulu değilken (S3-B'nin doğduğu hâl) gerekçe; EN `KOSUL`la aynı. */",
     "/** Kaynak kurulu değil (S3-B'nin doğduğu hâl): gerekçe; EN `KOSUL` ile aynı. */"),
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
    # MUT_NOBET=tests/icerik/sayi-bicimi.test.ts → yalnız o nöbet (DB'siz alt küme; paylaşılan test DB'sine dokunmaz)
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *nobetler],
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
    # MUT_SADECE=M37,M38,K4 → yalnız adı verilen mutasyonlar (alt küme karnesi)
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni in secili:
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
    # GERİ AL: mutasyonlar geri yüklendikten sonra taban yeniden yeşil olmalı
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
