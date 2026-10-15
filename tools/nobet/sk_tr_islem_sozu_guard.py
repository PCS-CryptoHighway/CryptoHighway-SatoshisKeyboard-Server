#!/usr/bin/env python3
"""
SK TR İŞLEM SÖZÜ NÖBETİ — KARAR 103 (KARAR 95 ek 2) · Server Blok 241 eki 3 (L3)
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
Denetim 274 (`DENETIM-KARAR95-SAYIM-2026-10-15.md`) TR oyuncu metninde aynı
EN rolün üç ayrı söz taşıdığını saydı: İngilizce kelime ("TRADE",
"trader'ların", "Trade'i"), "alım-satım" ailesi (üç yazım) ve trade anlamında
"takas" ("Darbe takas et."). KARAR 103:
  (a) TR oyuncu metninde İngilizce trade / trading / trader = 0
      (ek takılı biçimler dahil; EN ve kod adı değişmez)
  (d) "alım-satım / alım satım / al-sat" = 0 (fiil tek aile: işlem yap · al ve sat)
  (e) barter dışı "takas" = 0 (mecaz dahil; takas yalnız eşyaya eşya)

═══ KAPSAM (oyuncunun TR gördüğü Server metni) ═══════════════════════════════
  i18n       src/content/sk/i18n/tr/*.json                  `i18n:grup:anahtar`
  info       src/content/sk/info-tr/*.icerik.tr.json        `info:katalog:anahtar.alan[i]`
  seed       src/seed/content-translation.seed.ts ITEM_TR / GAME_TR (DB betimi)
  kaynak-izi src/content/sk/kaynak-izi/kayit.json — oyuncuya giden TR alanları
             (`balon.*.tr` · `canli_olcum.sonuc_dil.tr` · `gercek_karsilik.metin.tr`;
             `kaynak-izi.service.ts › oyuncuKaydi` ile aynı liste)
  train      src/content/sk/train/dersler/*.json `tr` alt ağaçları
⚠ Kapsam DIŞI (ölçülmedi, nöbet tutmaz): `src/content/*/*.icerik.ts` TR dizeleri
  (alan yapısı EN/TR/iç not karışık; Denetim 274 elle saydı: oyuncu satırı 0).

Türkçe harf (ı/İ) git grep'te katlanmaz → tarama Python `re` (UTF-8) ile.

═══ İSTİSNALAR (adıyla, dar) ═════════════════════════════════════════════════
  MARKA      "TradingView" · "Trading MCP" — ürün adı (`marka/sozluk.json`), çevrilmez.
  API_SABITI Binance `status` değeri "TRADING" — iki ölçüm sonucunda, değer bayt bayt.
  BARTER     "takas edilemez" üçlüsü + `ch.item.offers` takas satırları (eşyaya eşya).
  BLOK_251   barter dışı "takas"ın 5 satırını Blok 251 (`sk-server-251` f70991a8)
             "swap" yaptı; bu dal sk'den ayrıldığı için eski metni taşır. İstisna
             yalnız ESKİ bayt bayt değer için geçer → 251 inince kendiliğinden kapanır
             (değer değişir, istisna hiçbir satıra uymaz).

Çıkış: 0 temiz · 1 ihlal · 2 ölçülemedi (kaynak dosya yok).
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
if len(sys.argv) > 2 and sys.argv[1] == "--kok":
    KOK = Path(sys.argv[2]).resolve()

I18N_TR = KOK / "src/content/sk/i18n/tr"
INFO_TR = KOK / "src/content/sk/info-tr"
SEED = KOK / "src/seed/content-translation.seed.ts"
KAYNAK_IZI = KOK / "src/content/sk/kaynak-izi/kayit.json"
TRAIN = KOK / "src/content/sk/train/dersler"

ALANLAR = ("baslik", "nedir", "nasil", "prototip", "dengeler")

TRADE = re.compile(r"\btrad(e|ing|er)", re.IGNORECASE)
ALIM_SATIM = re.compile(r"al[ıiIİ]m[\s\-]*sat[ıiIİ]m|\bal-sat\b", re.IGNORECASE)
TAKAS = re.compile(r"takas", re.IGNORECASE)
TAKAS_EDILEMEZ = re.compile(r"takas edilemez", re.IGNORECASE)

MARKA = ("TradingView", "Trading MCP")
API_SABITI = {
    "kaynak-izi:FKFSJ7D8.sonuc_dil": "12/12 TRADING",
    "kaynak-izi:FKVERH4C.sonuc_dil": "üçü de TRADING",
}
BARTER = {
    "info:ch:ch.item.offers.nedir",
    "info:ch:ch.item.offers.nasil[3]",
}
BLOK_251 = {
    "i18n:ajan:oyunMuGercekMi":
        "Oyun mu gerçek mi? Oyunda gold bataryayı doldurur ve paket açar. Gerçek takas bu uygulamanın parçası değil.",
    "kaynak-izi:FKZ0F78W.balon.kisa":
        "Ücret, fiyat etkisi ve borrow ayarları Jupiter Perps'in zincir üstü hesaplarında; takas kayması Jupiter'in canlı tahmini.",
    "kaynak-izi:UC6C7ZMC.balon.kisa":
        "Takasta dolar başına fiyat etkisi: SOL 0,0000004, USDC 0, H2O 0,00002, KEYS 0,00003, JUP 0,000002 (%/USD); oyun içi derinlik.",
    "kaynak-izi:UCFVRK48.balon.kisa":
        "Pozisyonlar Jupiter Perps gibi fiyatlanır: açılış ve kapanış ücreti, fiyat etkisi, saatlik borrow ve takas tarzı kayma.",
    "kaynak-izi:UCNDBFY2.balon.kisa":
        "Takas kayma sınırı 50 bps (%0,5), Jupiter varsayılanı; alacağın en az miktar buna göre belirlenir.",
}


def i18n_satirlari():
    for f in sorted(I18N_TR.glob("*.json")):
        grup = f.stem
        for k, v in json.loads(f.read_text(encoding="utf-8")).items():
            if isinstance(v, str):
                yield f"i18n:{grup}:{k}", v


def info_satirlari():
    for f in sorted(INFO_TR.glob("*.icerik.tr.json")):
        g = f.name.replace(".icerik.tr.json", "")
        for k, s in json.loads(f.read_text(encoding="utf-8"))["sayfalar"].items():
            for a in ALANLAR:
                v = s.get(a)
                if isinstance(v, str):
                    yield f"info:{g}:{k}.{a}", v
                elif isinstance(v, list):
                    for i, x in enumerate(v):
                        yield f"info:{g}:{k}.{a}[{i}]", str(x)


DIZE = r"'(?:[^'\\]|\\.)*'|\"(?:[^\"\\]|\\.)*\""


def seed_satirlari():
    metin = SEED.read_text(encoding="utf-8")
    for tablo in ("ITEM_TR", "GAME_TR"):
        m = re.search(rf"const {tablo}[^=]*=\s*\{{(.*?)\n\}};", metin, re.S)
        if not m:
            raise SystemExit(f"⚪ ÖLÇÜLEMEDİ: {SEED.name} içinde {tablo} yok")
        for km in re.finditer(rf"^\s*(\w+):\s*({DIZE})", m.group(1), re.M):
            ham = km.group(2)
            yield f"seed:{tablo}.{km.group(1)}", ham[1:-1].replace("\\'", "'").replace('\\"', '"')


def kaynak_izi_satirlari():
    for k in json.loads(KAYNAK_IZI.read_text(encoding="utf-8"))["kayitlar"]:
        for b in ("kisa", "kaynak", "oyunda", "gercekte"):
            d = k["balon"].get(b)
            if d:
                yield f"kaynak-izi:{k['kod']}.balon.{b}", d["tr"]
        c = (k.get("kaynak") or {}).get("canli_olcum")
        if c:
            yield f"kaynak-izi:{k['kod']}.sonuc_dil", c["sonuc_dil"]["tr"]
        g = k.get("gercek_karsilik")
        if g:
            yield f"kaynak-izi:{k['kod']}.gercek_karsilik", g["metin"]["tr"]


def _tr_agaci(o, yol, tr):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from _tr_agaci(v, f"{yol}.{k}", tr or k == "tr")
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from _tr_agaci(v, f"{yol}[{i}]", tr)
    elif isinstance(o, str) and tr:
        yield yol, o


def train_satirlari():
    for f in sorted(TRAIN.glob("*.json")):
        yield from _tr_agaci(json.loads(f.read_text(encoding="utf-8")), f"train:{f.stem}", False)


def ihlaller(satirlar):
    out = []
    for yer, v in satirlar:
        temiz = v
        for m in MARKA:
            temiz = temiz.replace(m, "")
        if TRADE.search(temiz) and API_SABITI.get(yer) != v:
            out.append(("T1 trade/trading/trader", yer, v))
        if ALIM_SATIM.search(v):
            out.append(("T2 alım-satım", yer, v))
        if TAKAS.search(TAKAS_EDILEMEZ.sub("", v)) and yer not in BARTER and BLOK_251.get(yer) != v:
            out.append(("T3 barter dışı takas", yer, v))
    return out


def main() -> int:
    for p in (I18N_TR, INFO_TR, SEED, KAYNAK_IZI, TRAIN):
        if not p.exists():
            print(f"⚪ ÖLÇÜLEMEDİ: {p.relative_to(KOK)} yok")
            return 2
    satirlar = [
        *i18n_satirlari(), *info_satirlari(), *seed_satirlari(), *kaynak_izi_satirlari(), *train_satirlari(),
    ]
    yerler = {y for y, _ in satirlar}
    # İstisna adı tuttuğu yeri bulamıyorsa liste bayatlamıştır (yer silinmiş/yeniden adlanmış).
    bayat = sorted((set(API_SABITI) | BARTER) - yerler)
    hata = ihlaller(satirlar)
    for kural, yer, v in hata:
        print(f"🔴 {kural} · {yer} · {v}")
    for y in bayat:
        print(f"🔴 istisna yeri yok · {y}")
    acik_251 = sorted(y for y, v in satirlar if BLOK_251.get(y) == v)
    print(
        f"{'✅' if not hata and not bayat else '🔴'} TR işlem sözü (KARAR 103): {len(satirlar)} TR satır tarandı · "
        f"ihlal {len(hata)} · Blok 251 istisnası açık {len(acik_251)}"
    )
    return 0 if not hata and not bayat else 1


if __name__ == "__main__":
    sys.exit(main())
