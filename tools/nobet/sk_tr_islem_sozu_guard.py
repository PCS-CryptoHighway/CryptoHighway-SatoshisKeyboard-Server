#!/usr/bin/env python3
"""
SK TR İŞLEM SÖZÜ NÖBETİ — KARAR 103 (KARAR 95 ek 2) · Server Blok 241 eki 3 (L3)
                      + KARAR 104 (c) realize = kapat · künye TR (KARAR 57 f · 91) · Server Blok 289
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
Blok 289 eki (orkestra 571a6c0f 14:5x):
  T4 KARAR 104 (c) realize rolü mühürlü "kapat": TR oyuncu metninde (aşağıdaki beş
     kapsamın hepsi) "realize" / "Realize" / "gerçekleştir" ailesi = 0. "gerçekleşen /
     gerçekleşmiş" (realized sıfatı, iOS «Gerçekleşmiş PnL») bu kuralın dışında.
  T5 künye TR (`kunye.katalog.ts` *TR alanları) "döv" ailesi = 0 → reforge (KARAR 57 f)
  T6 künye TR'de kıvrık kesme ’ (U+2019) = 0 → düz ' (KARAR 91)
Blok 289 eki (orkestra 571a6c0f): T5 · T6 kapsamı seed (ITEM_TR/GAME_TR) + site
  (`src/features/app/site.route.ts` `tr: {…}` blokları: /how · /honest · /founders) dahil.
Blok 289 eki 2 (orkestra 571a6c0f): site kapsamında T1 · T2 · T3 de koşar (T4 site'ta yok:
  ölçüldü 0, kapsam dışı) + T7 site TR'de İngilizce "item" = 0 → eşya (KARAR 94).
Blok 289 eki 3 (orkestra KARARI, KARAR 105 ruhu): T8 site metninde (EN + TR; `/founders` kartı
  oyuncuya `foundersBody` ile çizilir) eşya KODU `\b[A-Z]+_[A-Z_]+\b` = 0 → katalog adı
  ("Fire Master" · "Keyboard" · "Refine Master"). İstisna yok. EN satırlarında yalnız T8 koşar.
Onay 32 eki (orkestra KARARI, KARAR 94): T7 "item" = 0 seed (ITEM_TR/GAME_TR) kapsamına da genişler.
Blok 321 (KARAR 110 L3; Denetim 316 `DENETIM-ROL-SOZU-2-2026-10-16.md` §A · §B · §C · §F):
  T9  (b) loot "drop" TR'de «düşüş / düşer»: TR oyuncu metninde (bütün kapsamlar + landing) "drop"
      ailesi (drop · Drop'lar · Droplar · DROP) = 0. Kod/anahtar adı değer değil, taranmaz.
  T10 (f) "tap-chain" TR'de «dokunuş zinciri»: TR metinde (bütün kapsamlar + landing) = 0.
  T11 (c) Realized PnL = Settled = «sonuçlanmış»: TR metinde "gerçekleşen / gerçekleşmiş /
      gerçekleşmemiş" = 0 (T4'ün serbest bıraktığı sıfat artık bu rolde «sonuçlanmış»; ölçüldü
      2026-10-16: kapsamda yalnız realized rolünde 4 satır vardı, başka anlamı 0).
  T12 (a) gate TR'de «kapı»: seed `ITEM_TR` betiminin EN'i (`item.seed.json`) "gate" taşıyorsa TR'de
      «kilit / kontrol / geçit» 0 ve «kapı» var (künye REFINE_MASTER zaten «kapı»; aynı eşya, aynı söz).
  Landing (`src/features/app/landing.route.ts` `tr: {…}` bloğu) site kuralıyla taranır
  (T1 · T2 · T3 · T5 · T6 · T7 · T9 · T10 · T11; EN satırında yalnız T8).
Blok 335 (KARAR 104 b; web Blok 325 açığı): eşyaya verilen teklif «teklif», emir defteri tarafı «alış» —
  iki rol tek söze kaynaşmaz.
  T13 TR metinde (bütün kapsamlar + landing) «alış teklif-» ailesi (alış teklifi · alış teklifleri ·
      ALIŞ TEKLİFİ) = 0. «teklif» tek başına ve «alış emri» serbest (ölçüldü 2026-10-15: kapsamda yalnız
      ⓘ `ch.item.offers` nedir · nasil[1] taşıyordu).
  T14 (onay 45 D-5) şirketin günlük KEYS geri alımı defterdeki ALIŞ EMRİDİR (EN `urun` "KEYS/USDC order
      book"; web `transparency:today.queue` «şirketin alış emrini»): TR'de "USDC" geçen satırda «teklif» = 0
      (ölçüldü 2026-10-15: `transparency.buyback` nedir · nasil[1] + `wallet.keys` nasil[3]).

═══ KAPSAM (oyuncunun TR gördüğü Server metni) ═══════════════════════════════
  i18n       src/content/sk/i18n/tr/*.json                  `i18n:grup:anahtar`
  info       src/content/sk/info-tr/*.icerik.tr.json        `info:katalog:anahtar.alan[i]`
  seed       src/seed/content-translation.seed.ts ITEM_TR / GAME_TR (DB betimi)
  kaynak-izi src/content/sk/kaynak-izi/kayit.json — oyuncuya giden TR alanları
             (`balon.*.tr` · `canli_olcum.sonuc_dil.tr` · `gercek_karsilik.metin.tr`;
             `kaynak-izi.service.ts › oyuncuKaydi` ile aynı liste)
  train      src/content/sk/train/dersler/*.json `tr` alt ağaçları
  kunye      src/features/items/kunye/kunye.katalog.ts — `<ad>TR:` / `TR:` dize değerleri
             (yalnız T5 · T6; T1–T4 de koşar)
  site       src/features/app/site.route.ts — `  tr: {` … `  },` bloklarındaki dize değerleri
             (T1 · T2 · T3 · T5 · T6 · T7 · T9 · T10 · T11; T4 koşmaz)
  landing    src/features/app/landing.route.ts — `  tr: {` bloğu, site kuralıyla (Blok 321)
⚠ Kapsam DIŞI (ölçülmedi, nöbet tutmaz): `src/content/*/*.icerik.ts` TR dizeleri
  (alan yapısı EN/TR/iç not karışık; Denetim 274 elle saydı: oyuncu satırı 0).

Türkçe harf (ı/İ) git grep'te katlanmaz → tarama Python `re` (UTF-8) ile.

═══ İSTİSNALAR (adıyla, dar) ═════════════════════════════════════════════════
  MARKA      "TradingView" · "Trading MCP" — ürün adı (`marka/sozluk.json`), çevrilmez.
  API_SABITI boş (X54 · Onay 244 E-2): iki ölçüm satırı «12/12 işlemde» · «üçü de işlemde» oldu (KARAR 103 a);
             ham Binance «TRADING» yalnız `sonuc`/`kanit`ta (oyuncuya gitmez). İstisna geri gelirse yeniden onay ister.
  BARTER     "takas edilemez" üçlüsü + `ch.item.offers` takas satırları (eşyaya eşya).
  DOV_MECAZ  T5 "döv" yalnız reforge rolünü bağlar (KARAR 57 f). Rol dışı iki seed betimi bayt
             bayt geçer: ITM_003 EN "Street-forged." (bıçağın demirci dövmesi, eşya tadı) ·
             MERGEFALL EN oyunun birleştirme fiili ("tek parçaya döversin"). Değer değişirse istisna düşer.
  BLOK_251   barter dışı "takas"ın 5 satırını Blok 251 (`sk-server-251` f70991a8)
             "swap" yaptı; ajan satırı bu dalda da 251 metniyle bayt bayt yazıldı
             (orkestra 241 eki 3), kalan 4 kaynak izi balonu eski metni taşır. İstisna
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
SITE = KOK / "src/features/app/site.route.ts"
KAYNAK_IZI = KOK / "src/content/sk/kaynak-izi/kayit.json"
TRAIN = KOK / "src/content/sk/train/dersler"
KUNYE = KOK / "src/features/items/kunye/kunye.katalog.ts"
LANDING = KOK / "src/features/app/landing.route.ts"
ITEM_EN = KOK / "src/seed/item.seed.json"

ALANLAR = ("baslik", "nedir", "nasil", "prototip", "dengeler")

TRADE = re.compile(r"\btrad(e|ing|er)", re.IGNORECASE)
ALIM_SATIM = re.compile(r"al[ıiIİ]m[\s\-]*sat[ıiIİ]m|\bal-sat\b", re.IGNORECASE)
TAKAS = re.compile(r"takas", re.IGNORECASE)
TAKAS_EDILEMEZ = re.compile(r"takas edilemez", re.IGNORECASE)
# Türkçe İ, re.IGNORECASE ile i'ye katlanmaz → sınıf elle.
REALIZE = re.compile(r"realiz|ger[çÇ]ekle[şŞ]t[iİ]r", re.IGNORECASE)
DOV = re.compile(r"d[öÖ]v", re.IGNORECASE)
KIVRIK = "\u2019"
ITEM = re.compile(r"\b[iİ]tem", re.IGNORECASE)
# Blok 321 (KARAR 110). Türkçe İ elle sınıfta (re.IGNORECASE İ ↔ i katlamaz; Ç/Ş katlar).
DROP = re.compile(r"\bdrop", re.IGNORECASE)
TAP_CHAIN = re.compile(r"tap[\s\-]?chain", re.IGNORECASE)
GERCEKLESEN = re.compile(r"ger[çÇ]ekle[şŞ](?:en|m[iİ][şŞ]|mem[iİ][şŞ])", re.IGNORECASE)
ALIS_TEKLIF = re.compile(r"al[ıIiİ][şŞ]\s+tekl[iİıI][fv]", re.IGNORECASE)  # Türkçe ı/İ katlanmaz → açık sınıf
USDC = re.compile(r"\bUSDC\b")
TEKLIF = re.compile(r"tekl[iİıI][fv]", re.IGNORECASE)
GATE_EN = re.compile(r"\bgate\b", re.IGNORECASE)
GATE_YANLIS = re.compile(r"k[iİ]l[iİ][td]|kontrol|ge[çÇ][iİı][td]", re.IGNORECASE)  # kilit · kilidi · geçit · geçidi (ünsüz yumuşaması)
KAPI = re.compile(r"kap[ıI]", re.IGNORECASE)

MARKA = ("TradingView", "Trading MCP")
API_SABITI: dict[str, str] = {}  # X54 · Onay 244 E-2: «TRADING» ölçüm satırları TR'ye çekildi
DOV_MECAZ = {
    "seed:ITEM_TR.ITM_003": "Sokakta dövülmüş. Sade. Etkili.",
    "seed:GAME_TR.MERGEFALL": "Parçalar düşer. Sen onları tek parçaya döversin.",
}
BARTER = {
    "info:ch:ch.item.offers.nedir",
    "info:ch:ch.item.offers.nasil[3]",
}
BLOK_251 = {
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


def kunye_satirlari():
    metin = KUNYE.read_text(encoding="utf-8")
    sayac: dict[str, int] = {}
    for m in re.finditer(rf"^\s*(\w*TR):\s*({DIZE})", metin, re.M):
        satir = metin.count("\n", 0, m.start()) + 1
        ad = m.group(1)
        sayac[ad] = sayac.get(ad, 0) + 1
        yield f"kunye:{ad}@{satir}", m.group(2)[1:-1].replace("\\'", "'").replace('\\"', '"')


def site_satirlari(dil: str = "tr", onek: str = "site", dosya: Path | None = None):
    metin = (dosya or SITE).read_text(encoding="utf-8")
    for blok in re.finditer(rf"^  {dil}: \{{\n(.*?)^  \}},", metin, re.M | re.S):
        for m in re.finditer(DIZE, blok.group(1)):
            satir = metin.count("\n", 0, blok.start(1) + m.start()) + 1
            yield f"{onek}:{satir}", m.group(0)[1:-1].replace("\\'", "'").replace('\\"', '"')


ESYA_KODU = re.compile(r"\b[A-Z]+_[A-Z_]+\b")


T56_KAPSAM = ("kunye:", "seed:", "site:")
SITE_TR = ("site:", "landing:")
SITE_EN = ("site-en:", "landing-en:")


def gate_ciftleri():
    """Seed ITEM_TR ↔ item.seed.json EN: EN'i "gate" taşıyan betimler (T12)."""
    en = {i["itemCode"]: i["description"] for i in json.loads(ITEM_EN.read_text(encoding="utf-8"))}
    tr = {y.split(".", 1)[1]: v for y, v in seed_satirlari() if y.startswith("seed:ITEM_TR.")}
    return [(f"seed:ITEM_TR.{k}", tr[k]) for k, e in sorted(en.items()) if k in tr and GATE_EN.search(e)]


def rol_ihlalleri(yer, v):
    """Blok 321 (KARAR 110) — bütün TR kapsamlarında (site + landing dahil)."""
    out = []
    if DROP.search(v):
        out.append(("T9 drop → düşüş (KARAR 110 b)", yer, v))
    if TAP_CHAIN.search(v):
        out.append(("T10 tap-chain → dokunuş zinciri (KARAR 110 f)", yer, v))
    if GERCEKLESEN.search(v):
        out.append(("T11 gerçekleşen/gerçekleşmiş → sonuçlanmış (KARAR 110 c)", yer, v))
    if ALIS_TEKLIF.search(v):
        out.append(("T13 alış teklifi → teklif · alış emri (KARAR 104 b)", yer, v))
    if USDC.search(v) and TEKLIF.search(v):
        out.append(("T14 geri alım USDC teklifi → alış emri (KARAR 104 b)", yer, v))
    return out


def ihlaller(satirlar):
    out = []
    for yer, v in satirlar:
        if yer.startswith(SITE_TR + SITE_EN) and ESYA_KODU.search(v):
            out.append(("T8 site eşya kodu → katalog adı (KARAR 105)", yer, v))
        if yer.startswith(SITE_EN):  # EN yalnız T8
            continue
        out.extend(rol_ihlalleri(yer, v))
        if yer.startswith(SITE_TR):  # site + landing: T1 · T2 · T3 · T5 · T6 · T7 (T4 yok)
            if TRADE.search(v):
                out.append(("T1 site trade/trading/trader", yer, v))
            if ALIM_SATIM.search(v):
                out.append(("T2 site alım-satım", yer, v))
            if TAKAS.search(TAKAS_EDILEMEZ.sub("", v)):
                out.append(("T3 site barter dışı takas", yer, v))
            if DOV.search(v):
                out.append(("T5 site döv → reforge (KARAR 57 f)", yer, v))
            if KIVRIK in v:
                out.append(("T6 site kıvrık kesme (KARAR 91)", yer, v))
            if ITEM.search(v):
                out.append(("T7 site item → eşya (KARAR 94)", yer, v))
            continue
        temiz = v
        for m in MARKA:
            temiz = temiz.replace(m, "")
        if TRADE.search(temiz) and API_SABITI.get(yer) != v:
            out.append(("T1 trade/trading/trader", yer, v))
        if ALIM_SATIM.search(v):
            out.append(("T2 alım-satım", yer, v))
        if TAKAS.search(TAKAS_EDILEMEZ.sub("", v)) and yer not in BARTER and BLOK_251.get(yer) != v:
            out.append(("T3 barter dışı takas", yer, v))
        if REALIZE.search(v):
            out.append(("T4 realize = kapat (KARAR 104 c)", yer, v))
        if yer.startswith(T56_KAPSAM) and DOV.search(v) and DOV_MECAZ.get(yer) != v:
            out.append(("T5 döv → reforge (KARAR 57 f)", yer, v))
        if yer.startswith("seed:") and ITEM.search(v):
            out.append(("T7 seed item → eşya (KARAR 94)", yer, v))
        if yer.startswith(T56_KAPSAM) and KIVRIK in v:
            out.append(("T6 kıvrık kesme (KARAR 91)", yer, v))
    return out


def main() -> int:
    for p in (I18N_TR, INFO_TR, SEED, KAYNAK_IZI, TRAIN, KUNYE, SITE, LANDING, ITEM_EN):
        if not p.exists():
            print(f"⚪ ÖLÇÜLEMEDİ: {p.relative_to(KOK)} yok")
            return 2
    satirlar = [
        *i18n_satirlari(), *info_satirlari(), *seed_satirlari(), *kaynak_izi_satirlari(), *train_satirlari(),
        *kunye_satirlari(), *site_satirlari(), *site_satirlari("en", "site-en"),
        *site_satirlari("tr", "landing", LANDING), *site_satirlari("en", "landing-en", LANDING),
    ]
    kunye_say = sum(1 for y, _ in satirlar if y.startswith("kunye:"))
    if kunye_say < 20:  # ölçüldü 2026-10-15: 28 TR dizesi; ayrıştırıcı kırılırsa sessiz geçmesin
        print(f"⚪ ÖLÇÜLEMEDİ: künye TR dizesi {kunye_say} (< 20) — ayrıştırıcı kırık")
        return 2
    site_say = sum(1 for y, _ in satirlar if y.startswith("site:"))
    site_en_say = sum(1 for y, _ in satirlar if y.startswith("site-en:"))
    if site_say < 30 or site_en_say < 30:  # ölçüldü 2026-10-15: üç sayfanın TR dizeleri; ayrıştırıcı kırılırsa sessiz geçmesin
        print(f"⚪ ÖLÇÜLEMEDİ: site TR {site_say} / EN {site_en_say} dize (< 30) — ayrıştırıcı kırık")
        return 2
    landing_say = sum(1 for y, _ in satirlar if y.startswith("landing:"))
    landing_en_say = sum(1 for y, _ in satirlar if y.startswith("landing-en:"))
    if landing_say < 30 or landing_en_say < 30:  # ölçüldü 2026-10-16: TR 42 / EN 44 dize
        print(f"⚪ ÖLÇÜLEMEDİ: landing TR {landing_say} / EN {landing_en_say} dize (< 30) — ayrıştırıcı kırık")
        return 2
    gate = gate_ciftleri()
    if not gate:  # ölçüldü 2026-10-16: REFINE_MASTER (EN "level gate"); eşleşme 0 = ayrıştırıcı kırık
        print("⚪ ÖLÇÜLEMEDİ: seed'de EN'i gate taşıyan betim 0 — item.seed.json ↔ ITEM_TR eşleşmedi")
        return 2
    yerler = {y for y, _ in satirlar}
    # İstisna adı tuttuğu yeri bulamıyorsa liste bayatlamıştır (yer silinmiş/yeniden adlanmış).
    bayat = sorted((set(API_SABITI) | BARTER | set(DOV_MECAZ)) - yerler)
    hata = ihlaller(satirlar)
    for yer, v in gate:
        if GATE_YANLIS.search(v) or not KAPI.search(v):
            hata.append(("T12 gate → kapı (KARAR 110 a)", yer, v))
    for kural, yer, v in hata:
        print(f"🔴 {kural} · {yer} · {v}")
    for y in bayat:
        print(f"🔴 istisna yeri yok · {y}")
    acik_251 = sorted(y for y, v in satirlar if BLOK_251.get(y) == v)
    print(
        f"{'✅' if not hata and not bayat else '🔴'} TR işlem sözü (KARAR 103): {len(satirlar)} satır tarandı (TR + site EN) · "
        f"ihlal {len(hata)} · künye TR {kunye_say} · site TR {site_say} · site EN {site_en_say} · "
        f"landing TR {landing_say} · landing EN {landing_en_say} · gate {len(gate)} · Blok 251 istisnası açık {len(acik_251)}"
    )
    return 0 if not hata and not bayat else 1


if __name__ == "__main__":
    sys.exit(main())
