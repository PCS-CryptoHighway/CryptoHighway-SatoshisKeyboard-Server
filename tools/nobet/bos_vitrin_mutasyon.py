#!/usr/bin/env python3
"""BOŞ VİTRİN — ULAŞILABİLİRLİK AYRIMI · MUTASYON SINAVI (2026-09-17 · hüküm 21.283)

Soru: yeni yasa ısırıyor mu — hem "doldurulabilir raf boşsa BAĞIR" tarafında
hem de "doldurulamaz raf için SUS" tarafında?

En önemlisi M1: ayrımı tamamen söker (eski davranış geri gelir). Süit kırmızı
yanmıyorsa, bu turda yazılan cümle bir SÜSTÜR — ve `/health` yine süresiz
kırmızıya çakılır, para yolundaki bir sonraki gerçek ihlali yutar.

M3 önek paritesini sınar: kalkanın sabiti ile `scripts/seed-caravan-rafi.ts`in
sabiti ayrışırsa nöbet görmeli (iki tanım bilerek duruyor; bkz. kalkandaki not).

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/bos_vitrin_mutasyon.py
Karne:  tools/nobet/bos-vitrin-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KALKAN = KOK / "src/features/purchase/storefront-guard.ts"
SUIT = "tests/purchase/storefront-guard.test.ts"
KARNE = Path(__file__).resolve().parent / "bos-vitrin-mutasyon-karnesi.txt"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Tests: 0 total" bir başarı değil
    # bir körlüktür. Üçüncü hâl AYRI basılır.
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, bozulan yasa, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · AYRIMI SÖK: ulaşılamaz raf da ihlal sayılsın (eski davranış geri gelsin)",
        "C1.1d · ulaşılamaz ≠ ihlal",
        "    if (rafaGirebilirUrunler.length > 0) {",
        "    if (true) {",
    ),
    (
        "M2 · AYRIMI TERSİNE ÇEVİR: doldurulabilir raf boşken SUSSUN",
        "C1.1c · doldurulabilir raf boşsa bağır",
        "    if (rafaGirebilirUrunler.length > 0) {",
        "    if (rafaGirebilirUrunler.length === 0) {",
    ),
    (
        "M3 · ÖNEK KAYSIN: kalkanın sabiti seed betiğininkinden ayrılsın",
        "C1.1e · önek paritesi",
        "export const KERVAN_RAFI_URUN_ONEKI = 'com.cryptohighway.item.';",
        "export const KERVAN_RAFI_URUN_ONEKI = 'com.cryptohighway.';",
    ),
    (
        "M4 · PASİF ÜRÜN DE SAYILSIN: emekli SKU rafı 'doldurulabilir' göstersin",
        "C1.1d · yalnız ACTIVE ürün rafı doldurabilir",
        "    p => p.status === 'ACTIVE' && p.appleProductId.startsWith(KERVAN_RAFI_URUN_ONEKI),",
        "    p => p.appleProductId.startsWith(KERVAN_RAFI_URUN_ONEKI),",
    ),
    (
        "KONTROL · yalnız yorum (yeşil KALMALI)",
        "—",
        "  // ⚠ KENDİLİĞİNDEN GERİ DÖNER: ASC'de item başına ürün açıldığı gün",
        "  // ⚠ KENDİLİĞİNDEN GERİ DÖNER (kontrol mutasyonu): ASC'de ürün açıldığı gün",
    ),
]


def main() -> int:
    yedek = KALKAN.with_suffix(".ts.MUTASYON_YEDEK")
    shutil.copy2(KALKAN, yedek)
    satirlar = []
    try:
        durum, ozet = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç           → {durum}  ({ozet})")
        print(satirlar[-1])
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, yasa, eski, yeni in MUTASYONLAR:
            metin = yedek.read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — mutasyon UYGULANMADI")
                print(satirlar[-1])
                continue
            KALKAN.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet = kos()
            beklenen = "YEŞİL" if ad.startswith("KONTROL") else "KIRMIZI"
            isaret = "✓" if durum == beklenen else "🔴"
            satirlar.append(f"{ad}\n    bozulan yasa: {yasa}\n    {isaret} {durum} (beklenen {beklenen}) — {ozet}")
            print(satirlar[-1])
    finally:
        shutil.copy2(yedek, KALKAN)
        yedek.unlink()

    KARNE.write_text(
        "BOŞ VİTRİN — ULAŞILABİLİRLİK AYRIMI · MUTASYON KARNESİ (2026-09-17)\n"
        f"hedef: {KALKAN.relative_to(KOK)}\nsüit : {SUIT}\n\n" + "\n".join(satirlar) + "\n",
        encoding="utf-8",
    )
    print(f"\n✓ karne → {KARNE.relative_to(KOK)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
