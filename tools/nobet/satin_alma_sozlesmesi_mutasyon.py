#!/usr/bin/env python3
"""SATIN ALMA UÇ SÖZLEŞMESİ · MUTASYON SINAVI (2026-09-18 · hüküm 21.293)

`tests/store/store.buy.test.ts` bugün ölü bir sözleşmeyi (senkron satış)
doğrulamaktan çıkarılıp BUGÜNKÜ HTTP sözleşmesine dönüştürüldü ve yeşile
geçti. Yeşil olması, sınadığını KANITLAMAZ — bu sınav onu sorar.

Dört mutasyon, dördü de gerçek bir kusur sınıfını temsil eder:

  M1  satıcı kapısı sökülür        → oyuncu kendi ilanını alır (kendine ödeme)
  M2  ölü ilan kapısı sökülür      → iptal edilmiş ilana emir yerleşir ve
                                      alıcının parası KİLİTLENİR ("para alındı,
                                      ürün yok" sınıfı — 2026-08-11 üretim
                                      bulgusu; geri gelmesin diye burada)
  M3  emir hiç yerleştirilmez      → uç 204 der ama ARKADA HİÇBİR ŞEY OLMAZ.
                                      Bu, paketin en önemli mutasyonudur:
                                      "204 gördüm" bir şey kanıtlamaz.
  M4  ölü ilana 409 dönülür        → eski sözleşmeye sessiz geri dönüş

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/satin_alma_sozlesmesi_mutasyon.py
Karne:  tools/nobet/satin-alma-sozlesmesi-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "src/features/store/item/store.item.service.ts"
SUIT = "tests/store/store.buy.test.ts"
KARNE = Path(__file__).resolve().parent / "satin-alma-sozlesmesi-mutasyon-karnesi.txt"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Tests: 0 total" bir başarı değil
    # bir körlüktür ([[feedback_vakum_basari]]). Üçüncü hâl AYRI basılır.
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, bozulan yasa, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · SATICI KAPISINI SÖK: oyuncu kendi ilanını alabilsin",
        "satıcı kendi ilanını alamaz: 400 ve HİÇBİR emir yerleşmez",
        "    if (listing.userId === buyerId) throw new HttpError(400, 'Seller cannot purchase own item');",
        "    if (false) throw new HttpError(400, 'Seller cannot purchase own item');",
    ),
    (
        "M2 · ÖLÜ İLAN KAPISINI SÖK: iptal edilmiş ilana da emir yerleşsin",
        "iptal edilmiş ilan: 404 ve alıcının parası kilitlenmez",
        # ⚠ ÇAPAYA `const purchasable =` DAHİL: aynı kapı TEKLİF yolunda da var
        #   (`const biddable = …`, satır ~539) ve tek başına koşul satırı İKİ yere
        #   uyuyor. İlk koşumda koşucu bunu yakalayıp mutasyonu UYGULAMADI —
        #   belirsiz çapa sessizce yanlış yeri bozmaktan iyidir.
        "    const purchasable =\n      (listing.status === 'OPEN' || listing.status === 'PARTIAL') && listing.remainingQty > 0;",
        "    const purchasable = true;",
    ),
    (
        "M3 · EMRİ YERLEŞTİRME: uç 204 desin ama arkada hiçbir şey olmasın",
        "204 döner VE alıcı adına BUY emri yerleşir (uç boş dönmüyor)",
        "    await marketBuy({ userId: buyerId, techNetworkId: listing.techNetworkId, quantity: qty });",
        "    void qty;",
    ),
    (
        "M4 · ESKİ SÖZLEŞMEYE DÖN: ölü ilana 404 yerine 409",
        "iptal edilmiş ilan: 404 (409 DEĞİL)",
        "      throw new HttpError(404, 'Item not found');",
        "      throw new HttpError(409, 'Item not found');",
    ),
    (
        "KONTROL · yalnız yorum (yeşil KALMALI)",
        "—",
        "    // Split-brain fix (#6): storeItemId artık bir MarketDeployment (SELL listing) id'si",
        "    // Split-brain fix (#6) [kontrol mutasyonu]: storeItemId bir MarketDeployment id'si",
    ),
]


def main() -> int:
    yedek = HEDEF.with_suffix(".ts.MUTASYON_YEDEK")
    shutil.copy2(HEDEF, yedek)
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
                satirlar.append(
                    f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — mutasyon UYGULANMADI"
                )
                print(satirlar[-1])
                continue
            HEDEF.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet = kos()
            beklenen = "YEŞİL" if ad.startswith("KONTROL") else "KIRMIZI"
            isaret = "✓" if durum == beklenen else "🔴"
            satirlar.append(
                f"{ad}\n    bozulan yasa: {yasa}\n    {isaret} {durum} (beklenen {beklenen}) — {ozet}"
            )
            print(satirlar[-1])
    finally:
        shutil.copy2(yedek, HEDEF)
        yedek.unlink()

    KARNE.write_text(
        "SATIN ALMA UÇ SÖZLEŞMESİ · MUTASYON KARNESİ (2026-09-18)\n"
        f"hedef: {HEDEF.relative_to(KOK)}\nsüit : {SUIT}\n\n" + "\n".join(satirlar) + "\n",
        encoding="utf-8",
    )
    print(f"\n✓ karne → {KARNE.relative_to(KOK)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
