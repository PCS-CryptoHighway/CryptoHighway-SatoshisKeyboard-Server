#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
COİN BAŞINA TAZELİK EŞİĞİ — Binance aggTrades'ten ÖLÇÜLÜR (KARAR 33 kalıbı, 2026-10-02)

Soru: `market:ticks:<SYM>:1s` yalnız işlem olan flush'ta yazılır (binance.service
tamponu her flush'ta boşaltır). Eşik 5 sn iken PAXG gibi seyrek işlem gören
coinde fiyat çoğu an "yok" sayılır → Kasa 409 PRICE_OFFLINE. Eşiği uydurmak
yerine coin başına GERÇEK işlem aralığı ölçülür.

Yöntem (salt okur, kimliksiz genel uç):
  · Uç: https://data-api.binance.vision/api/v3/aggTrades (Binance spot, USDT çifti)
  · Son 24 saatin her saatinden bir pencere: saat başından itibaren en çok
    SAYFA_TAVANI × 1000 aggTrade (seyrek coinde saatin tamamı, yoğun coinde ilk
    dakikalar). Aralık = ardışık iki aggTrade `T` farkı (ms), yalnız aynı
    kesintisiz dizide.
  · Coin başına: işlem arası süre yüzdelikleri (p50, p90, p99, p99.9, en büyük)
    ve aday eşiklerde "fiyat yok" sayılan zaman payı.

Kural (bu dosyada yazılı, kodda literal): EŞİK = max(5 sn, ölçülen p99 aralığın
yukarı yuvarlanmış tam saniyesi). Yani 100 işlem aralığından 99'u eşikten kısa;
5 sn tabanı terminal/strike'ın mevcut sayısıdır (o coinde zaten yetiyorsa
değişmez). Ölçüm yeniden koşulunca sonuç `coin-tazelik-olcum.json`a yazılır;
`tests/marketplace/coin-tazelik.test.ts` koddaki sabitin bu dosyadaki
`esik_ms` ile aynı olduğunu denetler (sessiz güncelleme yok).

Kullanım: python3 tools/kaynak-izi/coin_tazelik_olc.py [--yaz]
"""
import json
import math
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

UC = "https://data-api.binance.vision/api/v3/aggTrades"
COINLER = ["BTC", "ETH", "SOL", "JUP", "PAXG"]  # = coin-kapsami.ts ILAN_EDILEN_COINLER
SAAT = 3_600_000
PENCERE_SAYISI = 24
SAYFA_TAVANI = 5
TABAN_MS = 5_000
ISCI = 8  # eşzamanlı istek (Binance ağırlık sınırının çok altında)
CIKTI = Path(__file__).with_name("coin-tazelik-olcum.json")


def getir(sembol: str, **q) -> list:
    qs = "&".join(f"{k}={v}" for k, v in q.items())
    url = f"{UC}?symbol={sembol}USDT&limit=1000&{qs}"
    for deneme in range(4):
        try:
            with urllib.request.urlopen(url, timeout=15) as r:
                return json.loads(r.read())
        except Exception as e:  # ağ hatası: aralıklı yeniden dene, sonra dürüst düş
            if deneme == 3:
                raise RuntimeError(f"ölçülemedi: {sembol} {e}") from e
            time.sleep(1.5 * (deneme + 1))
    return []


def pencere(sembol: str, bas: int, son: int) -> tuple[list[int], int]:
    """Bir saatlik pencerede aralıklar + kapsanan süre (ms)."""
    sayfa = getir(sembol, startTime=bas, endTime=son)
    zamanlar = [t["T"] for t in sayfa]
    n = 1
    while len(sayfa) == 1000 and n < SAYFA_TAVANI:
        sayfa = getir(sembol, fromId=sayfa[-1]["a"] + 1)
        zamanlar += [t["T"] for t in sayfa if t["T"] <= son]
        n += 1
        if sayfa and sayfa[-1]["T"] > son:
            break
    if len(zamanlar) < 2:
        return [], 0
    aralik = [b - a for a, b in zip(zamanlar, zamanlar[1:])]
    return aralik, zamanlar[-1] - zamanlar[0]


def yuzdelik(s: list[int], p: float) -> int:
    i = min(len(s) - 1, max(0, math.ceil(p / 100 * len(s)) - 1))
    return s[i]


def bos_pay(aralik: list[int], kapsam: int, esik: int) -> float:
    """Son işlemden bu yana `esik`ten uzun geçen zamanın payı (OFFLINE sayılan an)."""
    return sum(max(0, a - esik) for a in aralik) / kapsam if kapsam else float("nan")


def olc() -> dict:
    simdi = int(time.time() * 1000)
    son_saat = simdi - simdi % SAAT
    isler = [(c, son_saat - k * SAAT) for c in COINLER for k in range(1, PENCERE_SAYISI + 1)]
    with ThreadPoolExecutor(ISCI) as h:
        sonuclar = list(h.map(lambda ck: (ck[0], pencere(ck[0], ck[1], ck[1] + SAAT - 1)), isler))
    sonuc = {}
    for c in COINLER:
        hepsi, kapsam = [], 0
        for c2, (a, s) in sonuclar:
            if c2 == c:
                hepsi += a
                kapsam += s
        if not hepsi:
            raise RuntimeError(f"ölçülemedi: {c} işlem yok")
        s = sorted(hepsi)
        p99 = yuzdelik(s, 99)
        esik = max(TABAN_MS, math.ceil(p99 / 1000) * 1000)
        sonuc[c] = {
            "aralik_sayisi": len(s),
            "kapsanan_dk": round(kapsam / 60_000, 1),
            "p50_ms": yuzdelik(s, 50),
            "p90_ms": yuzdelik(s, 90),
            "p99_ms": p99,
            "p999_ms": yuzdelik(s, 99.9),
            "en_buyuk_ms": s[-1],
            "bos_pay_5sn": round(bos_pay(hepsi, kapsam, 5_000), 4),
            "esik_ms": esik,
            "bos_pay_esikte": round(bos_pay(hepsi, kapsam, esik), 4),
        }
        print(f"{c:5} n={len(s):6} p50={sonuc[c]['p50_ms']}ms p99={p99}ms p99.9={sonuc[c]['p999_ms']}ms "
              f"max={s[-1]}ms · 5sn'de yok %{sonuc[c]['bos_pay_5sn']*100:.1f} · eşik {esik}ms'de yok "
              f"%{sonuc[c]['bos_pay_esikte']*100:.1f}", flush=True)
    return {
        "ad": "coin-tazelik-olcum",
        "uc": UC,
        "olcum_utc": datetime.fromtimestamp(simdi / 1000, timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
        "pencere": f"son {PENCERE_SAYISI} saatin her saati, saat başından en çok {SAYFA_TAVANI * 1000} aggTrade",
        "kural": "esik_ms = max(5000, ceil(p99_ms / 1000) * 1000)",
        "coinler": sonuc,
    }


if __name__ == "__main__":
    veri = olc()
    if "--yaz" in sys.argv:
        CIKTI.write_text(json.dumps(veri, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
        print(f"yazıldı: {CIKTI}")
