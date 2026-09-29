"""COIN FİLTRE NÖBETİ — asgari emir + adım (KARAR 27 (b), Server `sk-coins-asgari`, 2026-09-29)

SALT OKUR. Hiçbir dosyaya, veritabanına ya da borsaya yazmaz.

Ne ölçer:
  1. Tohumdaki adım tablosu (`src/seed/coin-esyalari.seed.ts` · `COIN_ADIMI_E8`)
     ve asgari tutar (`src/features/marketplace/coin-emri.ts` · `ASGARI_EMIR_P1X`)
     KARAR 27 tablosuyla BİREBİR mi? Sapma → KIRMIZI.
  2. Tablo ilan edilen coin kümesini (`coin-kapsami.ts` · ILAN_EDILEN_COINLER)
     birebir kapsıyor mu? Eksik/fazla coin → KIRMIZI.
  3. `--canli`: Binance spot `GET /api/v3/exchangeInfo` (herkese açık, salt okur)
     `LOT_SIZE.stepSize` ve `NOTIONAL.minNotional` tohumla aynı mı? Sapma →
     KIRMIZI (sessiz güncelleme YOK: borsa değiştiyse bu bir KARAR işidir).
     Ağ yoksa → "ÖLÇÜLEMEDİ" (çıkış 2) — yeşil sayılmaz.

Varsayılan koşum (pre-push, `tools/plan/kapilar.sh` HIZLI) ağa çıkmaz: 1 + 2.
`--sinav`: nöbetin kendi mutasyon sınavı — metin bellekte bozulur (her coinin
adımı, eşik, küme), her biri KIRMIZI yakalanmalı; dosyaya dokunulmaz.

Koşum:  python3 tools/nobet/coin-filtre-nobeti.py [--canli] [--sinav]
"""
import json
import re
import sys
import urllib.request
from decimal import Decimal
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
TOHUM = KOK / "src/seed/coin-esyalari.seed.ts"
EMIR = KOK / "src/features/marketplace/coin-emri.ts"
KAPSAM = KOK / "src/features/market/coin-kapsami.ts"

# KARAR 27 (b)(2) — DERSLER.md; Binance spot exchangeInfo, 2026-09-29 00:31 UTC canlı okundu.
# Taban birim (1 coin = 1e8): BTC 0,00001 · ETH 0,0001 · SOL 0,001 · JUP 0,1 · PAXG 0,0001.
KARAR_ADIM_E8 = {"BTC": 1_000, "ETH": 10_000, "SOL": 100_000, "JUP": 10_000_000, "PAXG": 10_000}
# KARAR 27 (b)(1) — minNotional 5 USDT (beşinde de) = 500 P1X (100 P1X = 1 $).
KARAR_ESIK_P1X = 500
BINANCE = "https://api.binance.com/api/v3/exchangeInfo?symbols="


def tohum_adimlari(metin: str) -> dict:
    blok = re.search(r"COIN_ADIMI_E8[^=]*=\s*\{(.*?)\};", metin, re.S)
    if not blok:
        return {}
    return {k: int(v.replace("_", "")) for k, v in re.findall(r"(\w+):\s*([\d_]+)n", blok.group(1))}


def esik(metin: str):
    m = re.search(r"export const ASGARI_EMIR_P1X = ([\d_]+);", metin)
    return int(m.group(1).replace("_", "")) if m else None


def ilan_kumesi(metin: str) -> list:
    m = re.search(r"export const ILAN_EDILEN_COINLER = \[(.*?)\] as const;", metin)
    return re.findall(r"'(\w+)'", m.group(1)) if m else []


def denetle(tohum: str, emir: str, kapsam: str) -> list:
    hatalar = []
    adim = tohum_adimlari(tohum)
    kume = ilan_kumesi(kapsam)
    if not adim:
        hatalar.append("COIN_ADIMI_E8 tohumda bulunamadı")
    if sorted(adim) != sorted(KARAR_ADIM_E8):
        hatalar.append(f"tohum coin kümesi {sorted(adim)} ≠ KARAR 27 {sorted(KARAR_ADIM_E8)}")
    if sorted(kume) != sorted(KARAR_ADIM_E8):
        hatalar.append(f"ilan edilen küme {sorted(kume)} ≠ KARAR 27 tablosu {sorted(KARAR_ADIM_E8)} (yeni coin = yeni KARAR satırı)")
    for s, v in KARAR_ADIM_E8.items():
        if s in adim and adim[s] != v:
            hatalar.append(f"{s} adımı tohumda {adim[s]} ≠ KARAR 27 {v}")
    e = esik(emir)
    if e != KARAR_ESIK_P1X:
        hatalar.append(f"ASGARI_EMIR_P1X {e} ≠ KARAR 27 {KARAR_ESIK_P1X}")
    return hatalar


def canli(adim: dict, esik_p1x: int) -> tuple[list, str]:
    semboller = [f"{s}USDT" for s in adim]
    url = BINANCE + urllib.request.quote(json.dumps(semboller, separators=(",", ":")))
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "sk-coin-filtre-nobeti"}), timeout=15) as r:
            veri = json.load(r)
    except Exception as hata:  # noqa: BLE001 — ağ yoksa ölçülemedi, yeşil değil
        return [], f"ÖLÇÜLEMEDİ: {hata}"
    hatalar, satirlar = [], []
    for sym in veri.get("symbols", []):
        s = sym["symbol"].removesuffix("USDT")
        f = {x["filterType"]: x for x in sym["filters"]}
        step = int(Decimal(f["LOT_SIZE"]["stepSize"]) * 100_000_000)
        notional = Decimal(f.get("NOTIONAL", f.get("MIN_NOTIONAL", {})).get("minNotional", "NaN"))
        satirlar.append(f"{s}: step {step} · minNotional {notional}")
        if step != adim.get(s):
            hatalar.append(f"{s} canlı stepSize {step} ≠ tohum {adim.get(s)}")
        if notional * 100 != esik_p1x:
            hatalar.append(f"{s} canlı minNotional {notional} USDT ≠ eşik {esik_p1x} P1X")
    if len(satirlar) != len(adim):
        hatalar.append(f"borsa {len(satirlar)} sembol döndü, beklenen {len(adim)}")
    return hatalar, "\n   ".join(satirlar)


def sinav(tohum: str, emir: str, kapsam: str) -> int:
    """Nöbetin kendi sınavı: her bozulma KIRMIZI olmalı, kontrol yeşil."""
    bozulmalar = [(f"{s} adımı ×10", tohum.replace(f"  {s}: {v:_}n,", f"  {s}: {v * 10:_}n,"), emir, kapsam)
                  for s, v in KARAR_ADIM_E8.items()]
    bozulmalar += [
        ("eşik 0", tohum, emir.replace("ASGARI_EMIR_P1X = 500;", "ASGARI_EMIR_P1X = 0;"), kapsam),
        ("tablodan JUP düşer", re.sub(r"\n  JUP: [\d_]+n,", "", tohum), emir, kapsam),
        ("kümeye DOGE eklenir", tohum, emir, kapsam.replace("'PAXG'] as const", "'PAXG', 'DOGE'] as const")),
    ]
    kacan = 0
    for ad, t, e, k in bozulmalar:
        if (t, e, k) == (tohum, emir, kapsam):
            print(f"🔴 sınav: '{ad}' metni bozamadı (desen kaydı)")
            kacan += 1
        elif not denetle(t, e, k):
            print(f"🔴 sınav: '{ad}' YAKALANMADI")
            kacan += 1
        else:
            print(f"✅ sınav: '{ad}' yakalandı")
    if denetle(tohum, emir, kapsam):
        print("🔴 sınav: kontrol (bozulmamış) kırmızı")
        kacan += 1
    return kacan


def main() -> int:
    tohum, emir, kapsam = (p.read_text(encoding="utf-8") for p in (TOHUM, EMIR, KAPSAM))
    if "--sinav" in sys.argv:
        kacan = sinav(tohum, emir, kapsam)
        print(f"== coin filtre nöbeti sınavı: {'YEŞİL' if kacan == 0 else f'{kacan} KAÇAK'}")
        return 1 if kacan else 0
    hatalar = denetle(tohum, emir, kapsam)
    for h in hatalar:
        print(f"🔴 {h}")
    if hatalar:
        return 1
    print(f"✅ tohum = KARAR 27: adım {tohum_adimlari(tohum)} · eşik {esik(emir)} P1X · küme {ilan_kumesi(kapsam)}")
    if "--canli" in sys.argv:
        canli_hata, rapor = canli(tohum_adimlari(tohum), esik(emir))
        if rapor.startswith("ÖLÇÜLEMEDİ"):
            print(f"⚪ Binance exchangeInfo {rapor}")
            return 2
        print(f"   Binance exchangeInfo:\n   {rapor}")
        for h in canli_hata:
            print(f"🔴 {h}")
        if canli_hata:
            return 1
        print("✅ canlı borsa = tohum")
    return 0


if __name__ == "__main__":
    sys.exit(main())
