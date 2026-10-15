"""TR ONAY OKUMASI 4 · SERVER · MUTASYON SINAVI (Blok 206, 2026-10-12 · DERSLER KARAR 81 · 90 · 91)
Onaysız defter geri dolarsa, F1/F13 eski metne dönerse, Pyth ⓘ'ye ya da sözlüğün `disarida`sına
dönerse, kıvrık kesme ’ ⓘ / i18n / çıkarıcı / sözlükte yeniden belirirse nöbet bunu SÖYLEMELİ.
Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).
  M1  onaysız defter boards:puan_one'ı geri alır                 → O1
  M2  TR `_one` kendi `_other`ından ayrılır                      → O2
  M3  EN F1 çoğul genellemeye döner                              → F1/F13 + F1 aynı rol
  M4  TR F13 "Pyth fiyatı"na döner                               → F13 Pyth 0
  M5  dogruluk.mjs F13 `sonra` Pyth'e döner (katalog bayat)      → sk_icerik_guard İ1
  M6  sözlük disarida Pyth'i geri alır                           → G7a
  M7  sözlük roller.tr.priceOracle başka söz                     → G7b
  M8  EN ⓘ bir satırda kıvrık ’                                  → H1 info
  M9  TR ⓘ bir satırda kıvrık ’                                  → H1 info-tr
  M10 EN i18n bir satırda kıvrık ’                               → H1 i18n/en
  M11 çıkarıcıdan kesmeDuzle sökülür                             → sk_icerik_guard İ1
  M12 sözlük kalıbı ['’] ikilisine döner                         → H3
  M13 ek sayfa kaynağında kıvrık ’                               → H2
  M14 el yazısı EN grubunda kıvrık ’ (yalnız yeni çıkarıcı denetimi görür) → sk_icerik_guard İ1
KONTROL: yalnız yorum/açıklama değişir — yeşil KALMALI (K1 çıkarıcı yorumu · K2 sözlük `hakkinda`).
Koşum:  DATABASE_URL=<…_test> REDIS_URL=<kendi Redis'in> python3 tools/nobet/tr_onay_206_mutasyon.py
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır (test DB kilidi `_test` adı ister).
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
TEST = "tests/sk/tr-onay-206.test.ts"
ICERIK = ["guard", "tools/nobet/sk_icerik_guard.py"]
SK = "src/content/sk/"
MANIFEST = F(SK + "index.json")
TR_ORS = F(SK + "i18n/tr/ors.json")
EN_AJAN = F(SK + "i18n/en/ajan.json")
EN_ARCADE = F(SK + "info/arcade.icerik.json")
EN_VOTE = F(SK + "info/vote.icerik.json")
EN_CH = F(SK + "info/ch.icerik.json")
TR_VOTE = F(SK + "info-tr/vote.icerik.tr.json")
TR_STRIKE = F(SK + "info-tr/strike.icerik.tr.json")
SOZLUK = F(SK + "marka/sozluk.json")
DOGRULUK = F("tools/sk-icerik/dogruluk.mjs")
CIKAR = F("tools/sk-icerik/cikar.mjs")
EK = F("tools/sk-icerik/ek/forge.trial.json")

# (ad, dosya, eski, yeni, hedef [jest dosyası | ["guard", yol]], kırılması beklenen test adı deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 defter puan_one'ı geri alır", MANIFEST,
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "boards:puan_one",\n    "ajan:oyunMuGercekMi"\n   ]', TEST, r"O1"),
    ("M2 TR _one _other'dan ayrılır", TR_ORS,
     '"adalet.atis_one": "{{p1}} atış",', '"adalet.atis_one": "{{p1}} atışlar",', TEST, r"O2"),
    ("M3 EN F1 çoğula döner", EN_ARCADE,
     "No fee comes out of winnings (a real prediction market takes 1%; this game takes none).",
     "No fee comes out of winnings (real prediction markets take 1%; this game takes none).", TEST, r"F1"),
    ("M4 TR F13 Pyth'e döner", TR_VOTE,
     "Zincir üstü bir fiyat oracle'ından fiyat, swap", "Pyth fiyatı, swap", TEST, r"F13"),
    ("M5 dogruluk F13 sonra Pyth", DOGRULUK,
     "'A price from an on-chain price oracle, verified on the swap router’s token list,",
     "'A Pyth price, verified on the swap router’s token list,", ICERIK, r"İ1"),
    ("M6 disarida Pyth'i geri alır", SOZLUK,
     '"Binance, OKX, Bitget, Hyperliquid":', '"Binance, Pyth, OKX, Bitget, Hyperliquid":', TEST, r"G7a"),
    ("M7 roller.tr.priceOracle başka söz", SOZLUK,
     "\"priceOracle\": \"zincir üstü fiyat oracle'ı\"", '"priceOracle": "Pyth fiyat kaynağı"', TEST, r"G7b"),
    ("M8 EN ⓘ kıvrık", EN_VOTE,
     "Organic score is the swap router's 0–100 score", "Organic score is the swap router’s 0–100 score", TEST, r"H1 info "),
    ("M9 TR ⓘ kıvrık", TR_STRIKE,
     "Gold'u her cihazda tutmak", "Gold’u her cihazda tutmak", TEST, r"H1 info-tr"),
    ("M10 EN i18n kıvrık", EN_AJAN,
     '"kopyalandi": "Copied {{p1}}\'s side:', '"kopyalandi": "Copied {{p1}}’s side:', TEST, r"H1 i18n/en"),
    ("M11 kesmeDuzle sökülür", CIKAR,
     "  const kesmeSayfa = kesmeDuzle(katalog);", "  const kesmeSayfa = 0;", ICERIK, r"İ1"),
    ("M12 sözlük kalıbı ['’] ikilisi", SOZLUK,
     '"Jupiter Perps\'",', '"Jupiter Perps[\'’]",', TEST, r"H3"),
    ("M13 ek sayfa kaynağı kıvrık", EK,
     "can't be reforged", "can’t be reforged", TEST, r"H2"),
    ("M14 el yazısı EN kıvrık", EN_CH,
     "Each Satoshi's Keyboard module opens only", "Each Satoshi’s Keyboard module opens only", ICERIK, r"İ1"),
    ("K1 KONTROL çıkarıcı yorumu", CIKAR,
     "  // KARAR 91 (Blok 206): kesme tek karakter", "  // (yorum) KARAR 91 (Blok 206): kesme tek karakter", ICERIK, None),
    ("K2 KONTROL sözlük açıklaması", SOZLUK,
     '"kesme (KARAR 91, Blok 206): kesme işareti', '"kesme (KARAR 91 · Blok 206): kesme işareti', TEST, None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef) -> tuple[int, str]:
    if isinstance(hedef, list) and hedef[0] == "guard":
        r = subprocess.run([sys.executable, str(KOK / hedef[1])], cwd=KOK, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(),
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith(("✕", "🔴", "❌"))]


def calis() -> int:
    for h in (TEST, ICERIK):
        rc, c = kos(h)
        if rc != 0:
            print(f"🔴 taban kırmızı ({h}) — mutasyon anlamsız\n{c[-800:]}")
            return 1
    kotu = 0
    for ad, yol, eski, yeni, hedef, desen in MUTASYONLAR:
        ham = yol.read_text(encoding="utf-8")
        once = sha(yol)
        if ham.count(eski) != 1:
            print(f"⚪ {ad}: çapa {ham.count(eski)} kez — mutasyon kurulamadı")
            kotu += 1
            continue
        try:
            yol.write_text(ham.replace(eski, yeni), encoding="utf-8")
            rc, cikti = kos(hedef)
        finally:
            yol.write_text(ham, encoding="utf-8")
        assert sha(yol) == once, f"geri konmadı: {yol}"
        if desen is None:
            ok = rc == 0
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}")
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}")
        kotu += 0 if ok else 1
    rc1, _ = kos(TEST)
    rc2, _ = kos(ICERIK)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 else 0


if __name__ == "__main__":
    sys.exit(calis())
