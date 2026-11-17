#!/usr/bin/env python3
"""
EK 391 NÖBETİ — İngilizce söze TR ek · DERSLER KARAR 121 dalga 1 (+ 57 d · 59 c · 59 i · 60 b · 64 a · 57 f · 91)
(Blok 391; not `KARAR-NOTU-121-INGILIZCE-EK-2026-10-22.md`; aynı dosya iOS · RN · Server · web'de, depo kendini tanır)

═══ NEDEN ═════════════════════════════════════════════════════════════════
 KARAR 121: özel ad TR eki kesmeyle alır (Standard'a · Master'ı · Daily Streak'in · Binance'ten · LFA'ya);
 İngilizce cins isim ek almaz — TR sözü kararlıysa TR'ye çekilir (tier → kademe 59 c · tutorial → rehber 59 i ·
 forge → Quantum Reforge 57 f), değilse eksiz durur. Dalga 1 = TR sözü kararlı satırlar + token / coin tek biçim
 (kesmeli «token'lar» ve yapışık «tokenlar» ikisi de 0). Dalga 2 (~330 satır) terim ailesi başına ölçülür; o güne
 dek kalan cins isim satırları TABAN'da donar.

═══ YASALAR ═══════════════════════════════════════════════════════════════
  Y1 DALGA 1 — TR değerlerinde token/coin + TR ek (kesmeli ya da yapışık) 0 · tier/TIER + ek 0 · tutorial + ek 0 ·
     küçük harf «streak'» 0 (özel ad Streak büyük harfle) · küçük harf «forge'» 0.
  Y2 KESME — TR değerlerinde kıvrık ’ 0 (KARAR 91; hukuki onay satırı dahil).
  Y3 TABAN — «söz + ' + TR ek» kalıbının her eşleşmesi sınıflanır: özel ad / marka / kısaltma / sayı-biçim /
     Türkçe söz / EN iyelik serbest; cins isim (dalga 2) yalnız `ek391_taban.txt`deki satırda. Yeni cins isim
     satırı 🔴 · listede olmayan söz 🔴 («sınıflandır»: OZEL'e ya da CINS'e adıyla eklenir).
     Ters kural (onay 87 D-2): bir söz iki kümede birden olamaz ve tabanda kökü OZEL olan satır donmaz — COMBO kombo
     kademesinin ADIDIR (LEGENDARY · PRIMAL · ABSOLUTE ailesi), cins isim değil; tabana geri yazılırsa 🔴.
  Y6 KÜME KARARI (KARAR 123 d, Blok 406) — `KUME_KARARI`'ndaki her söz kendi kümesinde, öbüründe değil: COMBO ·
     Dash → OZEL; Restore · küçük master → CINS. Söz yanlış kümeye dönerse ya da kümesiz kalırsa 🔴.
  Y4 ÇAPA — bu deponun dalga 1 satırları yeni bayta bayt bayt eşit (`ek391_capa.json`). Aynı alan sonraki bir blokta
     yeniden yazıldıysa çapalar zincir olur (Blok 466): canlı bayta yalnız son halka eşit, her halkanın «yeni»si
     sonrakinin «eski»sine eşit (zincir kopamaz, ara bayt kaybolmaz).
  Y5 DEFTER — `ek391_onaysiz_tr.txt` çapa satırlarının hepsini taşır (yazan çıkaramaz — KARAR 81 c; onay 87).
  Y7 S2 DEVAMI (KARAR 123 a · 121 c, Blok 438-S; yalnız Server, öbür depolar ayna dalgasında açar) — TR değerlerinde
     ek almamış küçük harf «strike» 0 (tek oyun → vuruş) ve küçük harf «royale» 0 (mod adı → «Royale» / «Royale maçı»);
     426'nın nöbeti yalnız «söz + ' + ek»i görüyordu (onay 94-S §D-2). Kod kimliği (`grup` alanı, grup ya da `katalog:alan` kimlik değeri) dışarıda; TR metin
     modülleri (`*.tr.ts`) de taranır.
  Y8 BEDEL / MALİYET (KARAR 133 a, Blok 466; yalnız Server, öbür depolar ayna dalgasında açar) — oyuncunun bir işlem için
     ödediği fiyat «bedel», ticaret maliyeti «maliyet»: TR cümlede «maliyet» ile reforge / malzeme / feda / scroll
     birlikte 0. Vakum: «maliyet» geçen TR cümle ≥ 20 (T rolü taranıyor ama dokunulmuyor).
  Y9 YAPIŞIK EK (Onay 237 bulgusu, X32; yalnız Server, öbür depolar ayna dalgasında açar) — İngilizce cins isme (CINS)
     yapışık TR eki 0: «stopsuz», «stopun» Y3'ün kesme kalıbından kaçıyordu (Y1 yalnız token/coin'in yapışık hâlini
     görüyordu). Dışarıda: TR'de de kullanılan söz (`Y9_TR_SOZU`: bonus) ve eşleşmenin kendisi başka bir söz olduğunda
     (ticker = tick + er; eşleşen bütün söz CINS ya da OZEL'deyse). Deneme: `--y9-dene "metin"` eşleşmeleri basar.
  V1 VAKUM — TR değer sayısı ≥ depo tabanı · serbest sınıf eşleşmesi ≥ 150 (tarayıcı kalıbı görüyor).
"""
from __future__ import annotations
import json
import os
import pathlib
import plistlib
import re
import sys
import hashlib

BURASI = pathlib.Path(__file__).resolve().parent
KOK = pathlib.Path(os.environ.get("SK_EK391_KOK") or "")
if not str(KOK):
    k = BURASI
    while k != k.parent and not (k / ".git").exists():
        k = k.parent
    KOK = k
DEFTER_DIZIN = pathlib.Path(os.environ.get("SK_EK391_DEFTER") or BURASI)


def depo() -> str:
    if os.environ.get("SK_EK391_DEPO"):  # mutasyon kopyası: işaret klasörlerinin hepsi var, depo adı dışarıdan gelir
        return os.environ["SK_EK391_DEPO"]
    if (KOK / "CryptoHighway" / "Localization").exists():
        return "iOS"
    if (KOK / "src" / "sk" / "bilgi").exists() and (KOK / "src" / "localization").exists():
        return "RN"
    if (KOK / "src" / "content" / "sk" / "i18n").exists():
        return "Server"
    if (KOK / "src" / "i18n" / "tr").exists():
        return "web"
    return "?"


DEPO = depo()
VAKUM = {"iOS": 5000, "RN": 3000, "Server": 2000, "web": 3000}

TR_YOL = re.compile(r"(^|/)(tr|info-tr|icerik-tr|tr\.lproj)/|\.tr\.(json|strings)$|(^|/)tr\.json$")
DISARI = re.compile(r"(^|/)(\.git|node_modules|build|DerivedData|Pods|Yedek|Arsiv|karne|tools|tests?|__tests__|scripts?|coverage|dist|ios|android)(/|$)|test|guard|mutasyon|fixture|\.snap$", re.I)
TR_HARF = re.compile(r"[çğıöşüÇĞİÖŞÜ]")
SATIR = re.compile(r'^\s*"((?:[^"\\]|\\.)*)"\s*=\s*"((?:[^"\\]|\\.)*)"\s*;', re.M)
LIT = re.compile(r'"((?:[^"\\\n]|\\.)*)"')
Y8_MALIYET = re.compile(r"maliyet", re.I)
Y8_C_ROLU = re.compile(r"reforge|malzeme|feda|scroll", re.I)
S2_ESZIZ = re.compile(r"(?<![A-Za-z])(strike|royale)(?![A-Za-z'’])")
S2_KIMLIK = re.compile(r"(^|\.)grup$")
S2_TEK_KIMLIK = re.compile(r"[a-z][a-z0-9-]*(:[A-Za-z0-9_.\[\]-]+)?")  # kimlik değeri: grup (`info/index.json`) · alan yolu (`info-tr-onay.json`)
TR_TS = re.compile(r"\.tr\.ts$")
TR_ALAN = re.compile(r"(^|\.)(tr|TR|trMetin|[A-Za-z]+_TR)(\.|\[|$)")


def json_degerleri(o, k=""):
    if isinstance(o, str):
        yield k, o
    elif isinstance(o, dict):
        for kk, v in o.items():
            yield from json_degerleri(v, (k + "." if k else "") + str(kk))
    elif isinstance(o, list):
        for i, v in enumerate(o):
            yield from json_degerleri(v, f"{k}[{i}]")


def tr_degerleri():
    """(dosya, anahtar, değer) — değer kaynak dosyadaki ham bayttır (.strings / Swift kaçışlı, JSON çözülmüş)."""
    for kok, dizinler, dosyalar in os.walk(KOK):
        rel_kok = os.path.relpath(kok, KOK)
        rel_kok = "" if rel_kok == "." else rel_kok
        dizinler[:] = [d for d in dizinler if not DISARI.search((rel_kok + "/" + d).lstrip("/") + "/")]
        for ad in dosyalar:
            rel = (rel_kok + "/" + ad).lstrip("/")
            if DISARI.search(rel):
                continue
            yol = KOK / rel
            tr_dosya = bool(TR_YOL.search(rel))
            if rel.endswith(".swift") and DEPO == "iOS":
                t = yol.read_text(encoding="utf-8", errors="replace")
                if ".tr" not in t and "tr:" not in t:
                    continue
                for i, l in enumerate(t.split("\n"), 1):
                    if l.strip().startswith("//"):
                        continue
                    for m in LIT.finditer(l):
                        s = m.group(1)
                        if TR_HARF.search(s):
                            yield rel, "lit:" + hashlib.sha1(s.encode()).hexdigest()[:10], s
            elif rel.endswith(".strings") and tr_dosya:
                for m in SATIR.finditer(yol.read_text(encoding="utf-8", errors="replace")):
                    yield rel, m.group(1), m.group(2)
            elif rel.endswith(".stringsdict") and tr_dosya:
                try:
                    for k, v in json_degerleri(plistlib.loads(yol.read_bytes())):
                        yield rel, k, v
                except Exception:
                    continue
            elif rel.endswith(".json"):
                try:
                    o = json.loads(yol.read_text(encoding="utf-8"))
                except Exception:
                    continue
                for k, v in json_degerleri(o):
                    if tr_dosya or TR_ALAN.search(k):
                        yield rel, k, v


def tr_ts_degerleri():
    """(dosya, satır, literal) — Server TR metin modüllerinin (`*.tr.ts`) yorum dışı tek tırnaklı ve çift tırnaklı literalleri."""
    if DEPO != "Server":
        return
    for yol in sorted((KOK / "src").rglob("*.tr.ts")) if (KOK / "src").exists() else []:
        rel = yol.relative_to(KOK).as_posix()
        if DISARI.search(rel):
            continue
        for i, l in enumerate(yol.read_text(encoding="utf-8").split("\n"), 1):
            s = l.strip()
            if s.startswith(("//", "*", "/*")):
                continue
            for m in re.finditer(r"'((?:[^'\\\n]|\\.)*)'|\"((?:[^\"\\\n]|\\.)*)\"", l):
                yield rel, f"satır {i}", m.group(1) if m.group(1) is not None else m.group(2)


# ── sınıflar (KARAR 121 a–d; not §1.2) ──
def kume(s: str) -> set[str]:
    return set(s.split())


# OZEL — ürünün, kademenin, hamlenin, markanın ya da kısaltmanın adı: ek kesmeyle alır (121 a; COMBO · Dash 123 d).
OZEL = kume("""
Standard Paragon Legendary Ancient Primal Ultimate Premium Basic Pro ABSOLUTE PRIMAL GENESIS WANTING WITNESS MIND
VANGUARD Vanguard Founder FOUNDER ETERNITY LEGENDARY COMBO
Master Omegatsu Scroll SCROLL Keyboard KEYBOARD CREST Onegetsu Mugetsu Dash
Streak STREAK Ranked Fun Reforge REFORGE Terminal TERMINAL Arcade Arena Strike Pass PASS Train Wallet Order ORDER Royale
ROYALE OFFICIAL Dōjō dōjō DŌJŌ Barbell Strategy Signal Activity Showcase Market MARKET HIGHWAY Again AGAIN Classic
CLASSIC Merge Caravan CARAVAN Silkroad Highway Legacy Fall Clash Focus Laser LASER Launch Store
gold Gold GOLD KEYS KEY H2O
Satoshi SATOSHI Binance Jupiter Solana Bitcoin Hyperliquid TradingView Charts CryptoHighway CRYPTOHIGHWAY
CryptoTerminal CryptoMarket iOS ProMotion Web Ethereum Commander BTC ETH SOL USDC JUP PAXG Taleb Dalio Buffett Play
Bitget OKX Apple Google Firebase Kora AAPLB NVDAB SPCX Predict Studio Lock Reown MCP
Perps Mobile GitHub CoinGecko CoinDesk Tensor Swap Phantom Core Android Defiant Hub
LFA LFK NFT AI API UTC PnL PNL SL TP HXP RP EN TR T1 T9 M0 APS USDT XP ATR JSON
""")
# CINS — İngilizce cins isim: ek almaz, dalga 2'ye dek `ek391_taban.txt`de donar (121 b · 123 a/b; Restore · master 123 d).
CINS = kume("""
tier relic coin token strike reforge rug royale swap scroll sniper long short stop pump hash curve key nonce pop
roll ticker launchpad transaction oracle websocket render grant streak vesting Vesting VESTING Tutorial tutorial
Operator combo arcade jackpot forge Claim Pump Avatar Rug Stop Sniper Pop Token Coin COIN TOKEN Tier TIER
drop buff bonus boost tick spot slot perpetual Restore master
""")
# Y6 · KARAR 123 d: tartışılan sözler kümeye çivilenir; gerekçe tek satır (D11 Set Scope Boundaries).
KUME_KARARI = {
    "COMBO": ("OZEL", "merdiven kademesinin adı (LEGENDARY · PRIMAL · ABSOLUTE ailesi); mekanik söz «KOMBO», KARAR 122 c"),
    "Dash": ("OZEL", "Dōjō hamlesinin adı, büyük harfle (Onegetsu / Omegatsu ailesi); cins isim değil"),
    "Restore": ("CINS", "satın alımı geri yükleme düğmesinin EN adı, ürün adı değil; TR ikizi «geri yükleme» (123 a)"),
    "master": ("CINS", "küçük harfli kullanım cins isimdir (121 c); özel ad yalnız büyük harfli Master"),
}

# BIRIM — sayıdan sonra gelen birim ve imge: ek bilerek kesmeyle yazılır (sayı-biçim, 121 d).
BIRIM = kume("sn dk ms Hz pt SA DK SN sa ⓘ A R")
# TR_SOZ — TR harfi taşımayan Türkçe söz (ekran adı, ay, düğme): ek TR yazım kuralıyla gelir, serbest (121 d).
TR_SOZ = kume("Ayarlar HAYIR Salonu Ekim Mart Mod Emirler Abonelikler Bildirimler Rehberler Maksimum Merkez Gönder "
              "Başla Yükle Pazartesi Vadeli KAPAT SAKLA Operasyon Koruyucu KATIL BUL CANLI Cüzdan Çık Aç TEKLİFLER Şirket Boşluk")

KALIP = re.compile(r"([^\s'’\"«»(){}\[\],;:!?/\\]+)(['’])([a-zçğıöşüâîû]+)", re.I)
DALGA1 = [
    ("token/coin + ek", re.compile(r"(?<![\w.])([Tt]oken|[Cc]oin)['’]?(?!s\b)(lar|ler|ları|leri|ların|lerin|ın|in|ı|i|u|e|a|de|da|den|dan|le|la|dır|dir|daki|deki|ında|inde|ına|ine)[a-zçğıöşü]*(?![A-Za-z])")),
    ("TOKEN/COIN + ek", re.compile(r"(?<![\w.])(TOKEN|COIN)['’]?(?!S\b)(LER|LAR|İ|I|IN|İN|E|A|DE|DA|DEN|DAN)[A-ZÇĞİÖŞÜ]*(?![a-z])")),
    ("tier + ek", re.compile(r"(?<![\w.])(tier|Tier|TIER)['’]?(?!s\b)(lar|ler|ı|i|a|e|da|de|ın|in)[a-zçğıöşüA-ZÇĞİÖŞÜ]*")),
    ("tutorial + ek", re.compile(r"(?<![\w.])[Tt]utorial['’][a-zçğıöşü]")),
    ("küçük harf streak + ek", re.compile(r"(?<![\w.])streak['’][a-zçğıöşü]")),
    ("küçük harf forge + ek", re.compile(r"(?<![\w.])forge['’][a-zçğıöşü]")),
]
# Y9 · yapışık ek: token / coin Y1'de (DALGA1); bonus TR sözlüğünde de var («bonusu» TR yazımı).
Y9_TR_SOZU = kume("bonus")
Y9_EK = (r"(?:suz|süz|sız|siz|lu|lü|lı|li|un|ün|ın|in|nun|nün|u|ü|ı|i|a|e|ya|ye|da|de|ta|te|dan|den|tan|ten|"
         r"lar|ler|la|le|cu|cü|cı|ci|çu|çü|çı|çi|luk|lük|lık|lik)[a-zçğıöşü]*")
_Y9_SOZ = sorted(CINS - Y9_TR_SOZU - kume("coin token Coin Token COIN TOKEN"), key=len, reverse=True)
Y9_KALIP = re.compile(rf"(?<![\w.'’-])({'|'.join(map(re.escape, _Y9_SOZ))})({Y9_EK})(?![\w'’])")


def y9_eslesme(v: str) -> list[str]:
    return [m.group(0) for m in Y9_KALIP.finditer(v) if m.group(0) not in CINS | OZEL and m.group(0).lower() not in {c.lower() for c in CINS | OZEL}]


META = re.compile(r"KARAR \d|Blok \d|onay \d|20\d\d-\d\d-\d\d|\.swift|icerik\.json|denetleyen|\['’\]|\\[bdw]|\(\?:")


def sinif(kok: str, ek: str) -> str:
    if ek.lower() == "s":
        return "EN_iyelik"
    if kok in OZEL:
        return "ozel"
    if kok in CINS:
        return "cins"
    if kok in BIRIM or re.search(r"[\d%$+~<>{}@]", kok) or kok.startswith("*"):
        return "sayi"
    if TR_HARF.search(kok) or kok in TR_SOZ:
        return "tr"
    if re.fullmatch(r"[A-Z0-9]{2,6}", kok):
        return "kisaltma"
    return "?"


def oku_satirlar(ad: str) -> list[str]:
    f = DEFTER_DIZIN / ad
    if not f.exists():
        return []
    return [l.rstrip("\n") for l in f.read_text(encoding="utf-8").split("\n") if l.strip() and not l.startswith("#")]


def main() -> int:
    bulgu: list[str] = []
    degerler = list(tr_degerleri())
    serbest = 0
    taban = set(oku_satirlar("ek391_taban.txt"))
    gorulen_taban = set()
    for f, k, v in degerler:
        if META.search(v):
            continue
        for ad, rx in DALGA1:
            m = rx.search(v)
            if m:
                bulgu.append(f"Y1 {ad}: {f} {k} «{m.group(0)}» — {v[:90]}")
        if "’" in v:
            bulgu.append(f"Y2 kıvrık ’: {f} {k} — {v[:90]}")
        for m in KALIP.finditer(v):
            kok, _, ek = m.groups()
            s = sinif(kok, ek)
            if s == "cins":
                if any(rx.search(m.group(0)) for _, rx in DALGA1):
                    continue
                anahtar = f"{f}\t{k}\t{kok}"
                gorulen_taban.add(anahtar)
                if anahtar not in taban:
                    bulgu.append(f"Y3 yeni cins isim + ek (dalga 2 donuk): {f} {k} «{m.group(0)}»")
            elif s == "?":
                bulgu.append(f"Y3 sınıflandır: «{kok}» ({f} {k} «{m.group(0)}») — OZEL'e ya da CINS'e adıyla ekle")
            else:
                serbest += 1
    if DEPO == "Server":
        for f, k, v in degerler + list(tr_ts_degerleri()):
            if S2_KIMLIK.search(k) or S2_TEK_KIMLIK.fullmatch(v) or META.search(v):
                continue
            for m in S2_ESZIZ.finditer(v):
                hedef = "vuruş" if m.group(1) == "strike" else "Royale / Royale maçı"
                bulgu.append(f"Y7 eksiz küçük harf «{m.group(1)}» (KARAR 123 a · 121 c → {hedef}): {f} {k} — {v[max(0, m.start() - 40):m.end() + 30]}")
        y8_cumle = 0
        for f, k, v in degerler + list(tr_ts_degerleri()):
            if META.search(v):
                continue
            for c in re.split(r"(?<=[.;!?])\s+", v):
                if Y8_MALIYET.search(c):
                    y8_cumle += 1
                    if Y8_C_ROLU.search(c):
                        bulgu.append(f"Y8 bedel (KARAR 133 a → «bedel»): {f} {k} — {c[:110]}")
        if y8_cumle < 20:
            bulgu.append(f"V1 vakum: Y8 «maliyet» geçen TR cümle {y8_cumle} < 20")
        for f, k, v in degerler + list(tr_ts_degerleri()):
            if S2_KIMLIK.search(k) or S2_TEK_KIMLIK.fullmatch(v) or META.search(v):
                continue
            for e in y9_eslesme(v):
                bulgu.append(f"Y9 cins isme yapışık ek «{e}» (KARAR 121 b): {f} {k} — {v[:90]}")
    eski_taban = sorted(taban - gorulen_taban)
    for soz, (hedef, neden) in KUME_KARARI.items():
        ic = {"OZEL": soz in OZEL, "CINS": soz in CINS}
        if not ic[hedef] or ic["CINS" if hedef == "OZEL" else "OZEL"]:
            yer = " + ".join(k for k, v in ic.items() if v) or "kümesiz"
            bulgu.append(f"Y6 küme kararı: «{soz}» {yer}, olması gereken {hedef} — {neden}")
    for kesisen in sorted(OZEL & CINS):
        bulgu.append(f"Y3 ters kural: «{kesisen}» hem OZEL hem CINS")
    for t in sorted(taban):
        kok = t.split("\t")[-1]
        if kok in OZEL:
            bulgu.append(f"Y3 ters kural: tabanda özel ad «{kok}» donuyor ({t.replace(chr(9), ' ')}) — özel ad tabana girmez")
    # Y4 · Y5
    capa_f = DEFTER_DIZIN / "ek391_capa.json"
    capa = json.loads(capa_f.read_text(encoding="utf-8")) if capa_f.exists() else []
    if not capa:
        bulgu.append("Y4 çapa dosyası yok ya da boş: ek391_capa.json")
    dizin: dict[tuple[str, str], str] = {(f, k): v for f, k, v in degerler}
    swift_lit: dict[str, set[str]] = {}
    for f, k, v in degerler:
        if k.startswith("lit:"):
            swift_lit.setdefault(f, set()).add(v)
    defter = set(oku_satirlar("ek391_onaysiz_tr.txt"))
    onayli = set(oku_satirlar("ek391_onayli.txt"))
    son_halka: dict[tuple[str, str], int] = {}
    for i, c in enumerate(capa):
        onceki = son_halka.get((c["dosya"], c["anahtar"]))
        if onceki is not None and capa[onceki]["yeni"] != c["eski"]:
            bulgu.append(f"Y4 zincir koptu: {c['dosya']} {c['anahtar']} «{capa[onceki]['yeni'][:50]}» ≠ sonraki eski «{c['eski'][:50]}»")
        son_halka[(c["dosya"], c["anahtar"])] = i
    for i, c in enumerate(capa):
        f, k, yeni = c["dosya"], c["anahtar"], c["yeni"]
        if son_halka[(f, k)] != i:
            continue  # ara halka: canlı bayt sonraki halkanın işi
        if f.endswith(".swift"):
            if yeni not in swift_lit.get(f, set()):
                bulgu.append(f"Y4 çapa yok: {f} literal «{yeni[:70]}»")
        elif f.endswith(".ts"):
            if yeni not in {v for ff, _, v in tr_ts_degerleri() if ff == f}:
                bulgu.append(f"Y4 çapa yok: {f} literal «{yeni[:70]}»")
        elif dizin.get((f, k)) != yeni:
            bulgu.append(f"Y4 çapa: {f} {k} = «{(dizin.get((f, k)) or '—')[:70]}» ≠ «{yeni[:70]}»")
        sat = f"{f}\t{k}"
        if sat not in defter and sat not in onayli:
            bulgu.append(f"Y5 defter: {sat} onaysız defterde yok (yazan çıkaramaz; onay 87 ek391_onayli.txt'ye taşır)")
        if sat in defter and sat in onayli:
            bulgu.append(f"Y5 defter: {sat} hem onaysız hem onaylı")
    if len(degerler) < VAKUM.get(DEPO, 10 ** 9):
        bulgu.append(f"V1 vakum: {DEPO} TR değer {len(degerler)} < {VAKUM.get(DEPO)}")
    if serbest < 150:
        bulgu.append(f"V1 vakum: serbest sınıf eşleşmesi {serbest} < 150")
    print(f"ek_391 [{DEPO}] TR değer {len(degerler)} · serbest {serbest} · taban {len(taban)} (görülen {len(gorulen_taban & taban)}) · çapa {len(capa)} · defter {len(defter)}")
    if eski_taban:
        print(f"  not: tabanda {len(eski_taban)} satır artık yok — dalga 2 ya da yeniden yazım; ek391_taban.txt'den çıkar:")
        for e in eski_taban[:10]:
            print("   ", e.replace("\t", " "))
    if bulgu:
        for b in bulgu:
            print("🔴", b)
        print(f"🔴 ek_391: {len(bulgu)} bulgu")
        return 1
    print(f"✅ ek_391: TR değer {len(degerler)} · dalga 1 ihlal 0 · kıvrık ’ 0 · yeni cins isim 0 · çapa {len(capa)}/{len(capa)} · defter {len(defter)}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--y9-dene":
        print(json.dumps(y9_eslesme(sys.argv[2]), ensure_ascii=False))
        sys.exit(0)
    sys.exit(main())
