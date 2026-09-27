#!/usr/bin/env python3
"""
SK TR PARİTE NÖBETİ — Türkçe katalog EN ile aynı iskeleti taşır
══════════════════════════════════════════════════════════════════════════════

═══ NEDEN VAR ════════════════════════════════════════════════════════════════
TR katalog EN'in ÇEVİRİSİdir, YENİ BİR METİN DEĞİL. Üç şey sessizce bozulur:

  1. **Satır kaybolur.** EN'de dört maddeli bir "nasıl" listesi TR'de üçe
     iner ve ekranda bir kural eksik anlatılır. Kimse fark etmez, çünkü iki
     dil ayrı dosyalarda yaşar.
  2. **Özel ad çevrilir.** "Satoshi's Keyboard" bir üründür, "KEYS" bir
     jetondur, "Gold" bir para birimidir; Türkçeleştirilirse oyuncu iki
     farklı şeyden bahsedildiğini sanır. Ticker'lar ve kademe adları da öyle.
  3. **Metin sığmaz.** Türkçe İngilizce'den uzundur; bir etiket %30 uzarsa
     tek satır sözleşmesi kırılır ve yazı kırpılır. Sığma kusuru ekranda
     görülene kadar görünmez — burada SAYIYLA görünür.

═══ DÖRT YASA ════════════════════════════════════════════════════════════════
  P1 İSKELET — TR'de olan her sayfa için: aynı alanlar, aynı DİZİ UZUNLUKLARI,
     boş dize yok. (Eksik sayfa kusur değildir: katalog `pending`; kapsam
     P4'te sayılır.)
  P2 ÖZEL AD — EN'de geçen korunmuş ad TR'de de AYNEN geçmeli. Liste
     Reader'ın (2026-09-21): ürün adı, jetonlar, mod adları, oyun adları,
     kademe adları, ticker'lar. Ad, İngilizce iyelik ekiyle geçse de sayılır
     (`Ranked's`, `Arcade's`) — 2026-09-22'ye dek saymıyordu, aşağıya bak.
  P3 SIĞMA — TR/EN uzunluk oranı 1,30'u aşan dizeler LİSTELENİR ve sayıları
     MANDALLIDIR (`sk_tr_uzunluk_taban.txt`): yalnız düşer.
  P4 KAPSAM — kaç sayfa çevrildi, yüzde kaç. Bu bir kapı değil bir SAYAÇ:
     `pending` bir durumdur, kusur değil — ama ölçülmeden "bitti" denemez.
  P5 ONAY + DİL ANAHTARI (2026-09-28) — dosya durumu yalnız `pending` ya da
     `onayli`; `onayli` dosya kendi EN grubunun BÜTÜN sayfalarını taşır
     (yarım grup onaylanamaz); `info/index.json` › `tr` dosyalardan türeyenle
     birebir (`cikar.mjs` üretir; elle yazılmış anahtar dosyalarla ayrışırsa
     kırmızı).

⚠ ÖLÇÜLEMEDİ ≠ TEMİZ: EN katalog yoksa nöbet 2 döner.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
EN = KOK / "src/content/sk/info"
TR = KOK / "src/content/sk/info-tr"
TABAN = Path(__file__).resolve().parent / "sk_tr_uzunluk_taban.txt"

ALANLAR = ("baslik", "nedir", "nasil", "prototip", "dengeler")
UZUNLUK_ORANI = 1.30

# ── KORUNMUŞ ADLAR (Reader 2026-09-21) ───────────────────────────────────
# ⚠ Bunlar çevrilmez. Ürün adı, jeton, mod, oyun ve kademe adları ile
#   ticker'lar: hepsi TEK bir şeye işaret eder; Türkçeleştirmek o şeyi ikiye
#   böler. ("Gold" para birimidir, "altın" değil.)
KORUNAN = [
    "Satoshi's Keyboard", "Satoshi’s Keyboard",
    "KEYS", "H2O", "Gold", "gold", "LFK", "LFA", "FUN", "RANKED", "Fun", "Ranked",
    "Arcade", "Merge Fall", "BTC Fall", "MineRift",
    "Standard", "Paragon", "Ancient", "Legendary", "Primal",
    "BTC", "ETH", "SOL", "JUP", "PAXG", "USDC",
]
# Çok kelimeli adlar önce denenir (Ancient Legendary, Primal Ancient Legendary).
KORUNAN.sort(key=len, reverse=True)


def olculemedi(m: str) -> int:
    print(f"🔴 ÖLÇÜLEMEDİ: {m}")
    return 2


def dizeler(kayit: dict) -> list[tuple[str, str]]:
    """(alan, dize) çiftleri — diziler indeksli."""
    out = []
    for alan in ALANLAR:
        v = kayit.get(alan)
        if v is None:
            continue
        if isinstance(v, list):
            out += [(f"{alan}[{i}]", s) for i, s in enumerate(v)]
        else:
            out.append((alan, v))
    return out


def taban_oku() -> int:
    if not TABAN.is_file():
        return 10**9
    for satir in TABAN.read_text(encoding="utf-8").splitlines():
        satir = satir.strip()
        if satir and not satir.startswith("#"):
            return int(satir)
    return 10**9


def main() -> int:
    if not EN.is_dir():
        return olculemedi(f"EN katalog yok: {EN}")
    TR.mkdir(parents=True, exist_ok=True)

    en_sayfa: dict[str, dict] = {}
    for p in sorted(EN.glob("*.icerik.json")):
        for k, e in json.loads(p.read_text(encoding="utf-8")).get("sayfalar", {}).items():
            en_sayfa[k] = e
    if len(en_sayfa) < 150:
        return olculemedi(f"EN katalogda yalnız {len(en_sayfa)} sayfa var")

    en_grup: dict[str, set[str]] = {}
    for p in sorted(EN.glob("*.icerik.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        en_grup[d.get("grup", p.name)] = set(d.get("sayfalar", {}))

    ihlaller: list[str] = []
    tr_sayfa: dict[str, dict] = {}
    onayli: list[str] = []
    bekleyen: list[str] = []
    for p in sorted(TR.glob("*.icerik.tr.json")):
        d = json.loads(p.read_text(encoding="utf-8"))
        grup, durum = d.get("grup"), d.get("durum")
        # P5 — onay durumu
        if durum not in ("pending", "onayli"):
            ihlaller.append(f"P5 ONAY: {p.name} durum `{durum}` (yalnız `pending` | `onayli`)")
        if durum == "onayli":
            eksik_s = sorted(en_grup.get(grup, set()) - set(d.get("sayfalar", {})))
            if eksik_s:
                ihlaller.append(f"P5 ONAY: {p.name} onaylı ama {len(eksik_s)} sayfa eksik ({eksik_s[0]}…)")
            onayli.append(grup)
        else:
            bekleyen.append(grup)
        for k, e in d.get("sayfalar", {}).items():
            tr_sayfa[k] = e

    # P5 — dil anahtarı dosyalardan türer
    beklenen = {
        "durum": "onayli" if not bekleyen and onayli else ("pending" if not onayli else "kismi"),
        "onayli": sorted(onayli),
        "bekleyen": sorted(bekleyen),
    }
    index = EN / "index.json"
    anahtar = json.loads(index.read_text(encoding="utf-8")).get("tr") if index.is_file() else None
    if anahtar != beklenen:
        ihlaller.append(f"P5 DİL ANAHTARI: index.json › tr {json.dumps(anahtar, ensure_ascii=False)[:80]} "
                        f"≠ dosyalardan türeyen (node tools/sk-icerik/cikar.mjs yeniden üretir)")
    uzun: list[tuple[float, str, str, str]] = []
    cevrilen_dize = 0

    for k, tr in sorted(tr_sayfa.items()):
        en = en_sayfa.get(k)
        if en is None:
            ihlaller.append(f"P1 İSKELET: `{k}` TR'de var, EN'de YOK")
            continue
        for alan in ALANLAR:
            ev, tv = en.get(alan), tr.get(alan)
            if ev is None and tv is None:
                continue
            if ev is None:
                ihlaller.append(f"P1 İSKELET: {k}.{alan} TR'de var, EN'de yok")
                continue
            if tv is None:
                ihlaller.append(f"P1 İSKELET: {k}.{alan} TR'de YOK")
                continue
            if isinstance(ev, list) != isinstance(tv, list):
                ihlaller.append(f"P1 İSKELET: {k}.{alan} tipi tutmuyor")
                continue
            if isinstance(ev, list) and len(ev) != len(tv):
                ihlaller.append(f"P1 İSKELET: {k}.{alan} uzunluk {len(tv)} ≠ {len(ev)}")

        en_d = dict(dizeler(en))
        for alan, s in dizeler(tr):
            cevrilen_dize += 1
            if not s.strip():
                ihlaller.append(f"P1 İSKELET: {k}.{alan} boş")
                continue
            kaynak = en_d.get(alan)
            if kaynak is None:
                continue
            # P2 — korunmuş adlar
            # ⚠ KESME İŞARETİ GLİFİ NORMALLEŞTİRİLİR: EN katalog tipografik
            #   kesme (’) kullanıyor, çeviri düz kesme (') yazabiliyor. İkisi
            #   AYNI ADdır; nöbet ikisini ayırırsa "Satoshi's Keyboard
            #   çevrilmiş" diye yanlış alarm verir (ölçüldü, iki isabet).
            #   Glif tutarlılığı ayrı bir tipografi işidir, bu kapının işi değil.
            kaynak_n = kaynak.replace("\u2019", "'")
            s_n = s.replace("\u2019", "'")
            for ham_ad in KORUNAN:
                ad = ham_ad.replace("\u2019", "'")
                # ⚠ İNGİLİZCE İYELİK EKİ (2026-09-22): arka bakış `(?![\w'])`
                #   adın hemen ardındaki kesmeyi de eliyordu; `Ranked's`,
                #   `Arcade's`, `Jupiter's` gibi geçişlerde nöbet adı KAYNAKTA
                #   HİÇ GÖRMÜYOR, yani kuralı o dizede hiç uygulamıyordu.
                #   Kural geçmiyordu — kural koşmuyordu. Mutasyonla bulundu:
                #   `Ranked'in` → `Sıralı'nın` yeşil kalmıştı (191 sayfada 21
                #   geçiş bu kör noktadaydı, içlerinde gerçek ihlal yoktu).
                #   `(?:'s)?` iyelik ekini adın PARÇASI sayar, ardını yine
                #   kelime sınırıyla kapatır: `Arcade's` görünür, `Arcaded`
                #   ve `KEYSTONE` yine görünmez.
                if re.search(rf"(?<![\w']){re.escape(ad)}(?:'s)?(?![\w'])", kaynak_n) and ad not in s_n:
                    # "gold" küçük harfli geçişte TR'de de küçük geçebilir;
                    # büyük/küçük ayrımı yapmadan ikinci bir şans verilir.
                    if ad.lower() not in s_n.lower():
                        ihlaller.append(f"P2 ÖZEL AD: {k}.{alan} → `{ad}` TR'de yok")
            # P3 — sığma
            if len(kaynak) >= 12:
                oran = len(s) / len(kaynak)
                if oran > UZUNLUK_ORANI:
                    uzun.append((oran, k, alan, s))

    kapsam = len(tr_sayfa) / len(en_sayfa) * 100 if en_sayfa else 0
    print(f"ⓘ SK TR PARİTE: {len(tr_sayfa)}/{len(en_sayfa)} sayfa (%{kapsam:.1f}) · "
          f"{cevrilen_dize} dize çevrildi · sığma aşan {len(uzun)} · "
          f"onaylı grup {len(onayli)}/{len(onayli) + len(bekleyen)}"
          + (f" (bekleyen: {', '.join(sorted(bekleyen))})" if bekleyen else ""))

    # ── P3 raporu ─────────────────────────────────────────────────────────
    if uzun:
        uzun.sort(reverse=True)
        print(f"   ── SIĞMA RAPORU (TR/EN > {UZUNLUK_ORANI:.2f}) — en uzun 10 ──")
        for oran, k, alan, s in uzun[:10]:
            print(f"      ×{oran:.2f}  {k}.{alan}  “{s[:58]}”")

    taban = taban_oku()
    if "--mandalla" in sys.argv:
        TABAN.write_text(
            "# SK TR SIĞMA MANDALI — TR/EN uzunluk oranı 1,30'u aşan dize sayısı.\n"
            "# Yalnız DÜŞER. Metin sığma sözleşmesi (hüküm 39) ekranda kırılmadan\n"
            "# önce burada görünür.\n"
            f"{len(uzun)}\n", encoding="utf-8")
        print(f"   ✅ sığma mandalı kuruldu: {len(uzun)}")
        taban = len(uzun)
    elif len(uzun) > taban:
        ihlaller.append(f"P3 SIĞMA: {len(uzun)} > taban {taban} — uzun TR dizesi ARTTI")

    if ihlaller:
        print(f"🔴 TR PARİTE İHLALİ: {len(ihlaller)}")
        for i in ihlaller[:15]:
            print(f"   ✕ {i}")
        if len(ihlaller) > 15:
            print(f"   … {len(ihlaller) - 15} ihlal daha")
        return 1

    eksik = len(en_sayfa) - len(tr_sayfa)
    if eksik:
        print(f"✅ TR PARİTE TUTUYOR — çevrilen {len(tr_sayfa)} sayfada iskelet, özel ad ve "
              f"sığma temiz. ⏸ {eksik} sayfa henüz çevrilmedi (durum: pending).")
    else:
        print(f"✅ TR PARİTE TUTUYOR — {len(tr_sayfa)}/{len(en_sayfa)} sayfa, tam kapsam.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
