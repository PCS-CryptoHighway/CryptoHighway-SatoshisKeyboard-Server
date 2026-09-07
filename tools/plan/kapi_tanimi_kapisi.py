#!/usr/bin/env python3
"""
KAPI TANIMI KAPISI — "kaç kuralın kapısı var" sorusunun TEK cevabı olmalı.

═══ NEDEN VAR ══════════════════════════════════════════════════════════════
`karne.py` kendi çıktısında bunu AÇIK BORÇ olarak yazıyordu:
*"iki 'kapı var' tanımı ayrışıyor (hüküm 54 ↔ anayasa kaydı 758)"*.
Ölçümün PAYDASI kendisiyle çelişiyorsa *"ne kadarı bitti"* sorusunun cevabı
YOKTUR — ve bu proje tam olarak o soruyla yönetiliyor.

═══ ÖLÇÜM (2026-09-07) — ÜÇ AYRI SEBEP, TEK BAŞLIK ALTINDA ═════════════════
İki kaynak 468 ortak kuralda karşılaştırıldı; **92 kuralda zıt** dediler.
Sebep tek değil, üç:

  41 · ANAYASA BAYAT   — `mevcutKapi` hâlâ "YOK" diyor ama denetim kapıyı
                          BULMUŞ (KAPI-VAR). Kapı sonradan yazılmış, kayıt
                          güncellenmemiş.
  36 · DENETİM HAKLI   — anayasa bir nöbet ADI veriyor, dosya diskte VAR,
                          ama denetim KISMEN/KAPISIZ demiş. Denetimin kendi
                          notu bunu açıklıyor: *"'Kapıda anılıyor' bir kanıt
                          DEĞİLDİR; bu damgalar kapının GÖVDESİ okunarak
                          verildi."* ⇒ dosyanın VARLIĞI kuralın ÖLÇÜLDÜĞÜ
                          anlamına gelmez ([[feedback_arac_kapsami]]).
  15 · ÇÖZÜLEMEZ       — anayasa metninden çıkan ad jenerik (`test.ts`);
                          hangi dosya olduğu belirlenemiyor.

⇒ **HİÇBİR KAYNAK TOPYEKÛN HAKLI DEĞİL.** İkisi de ZIT YÖNLERDE bayat. Bu
yüzden bu kapı bir tarafı "doğru" ilan etmez; AYRIŞMAYI SAYAR ve büyümesini
yasaklar. Sayı düştükçe iki defter yakınsar.

═══ VE BİR ÖZET ALAN KENDİ SATIRLARIYLA ÇELİŞİYOR ══════════════════════════
`kapi-dogrulama.json` içindeki `dagilim` alanı KAPI-VAR **28** diyor;
`sonuclar` satırları sayıldığında **54**. Dolu bir alan, doğru bir değer
demek değildir ([[feedback_dolu_alan_dogru_deger_degil]]). `karne.py` bunu
zaten biliyor ve satırlardan sayıyor — bu kapı o davranışı ÇİVİLER: hiçbir
plan aracı `dagilim`i OKUYAMAZ.

⚠ KAYNAK DÜZELTİLMEZ: `kapi-dogrulama.json` TARİHLİ BİR ÖLÇÜMDÜR (2026-08-25).
Üzerine yazmak o tarihi yalanlar ve bayatlığı görünmez kılar. Doğru davranış
alanı YOK SAYMAK ve satırdan saymaktır.

MUTASYON KANITI:
  MT1 taban gevşetilir (93)                      → 🔴
  MT2 bir plan aracı `dagilim` okur              → 🔴
  MT3 kaynaklardan biri boşaltılır               → 🔴 vakum
  MT4 çelişki hesabı boşaltılır (dedektör kör)   → 🔴 vakum

Kullanım: python3 tools/plan/kapi_tanimi_kapisi.py [--mandalla]
"""
import argparse
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
PIKSEL = PLANS / "piksel"
ANAYASA = PIKSEL / "anayasa.json"
KAPI_DOG = PIKSEL / "kapi-dogrulama.json"
TABAN = Path(__file__).resolve().parent / "kapi_tanimi_taban.txt"
ARAC_DIZINI = Path(__file__).resolve().parent

VARSAYILAN_TABAN = 92          # ölçüldü 2026-09-07
EN_AZ_KURAL = 3500
EN_AZ_DENETIM = 400
# Bu dosyanın KENDİSİ `dagilim` kelimesini anlatırken kullanıyor; muafiyet
# TEK DOSYADIR ve adıyla yazılıdır — kapsamı genişletmek af olurdu.
DAGILIM_MUAF = {"kapi_tanimi_kapisi.py", "karne.py"}


def kapili_anayasa(k) -> bool:
    """Anayasanın İDDİASI: `mevcutKapi` dolu ve 'YOK' demiyor."""
    m = str(k.get("mevcutKapi") or "").strip()
    return bool(m) and not m.upper().startswith("YOK") and "KAPI YOK" not in m.upper()


def celiskiler(kurallar, sonuclar):
    kid = {k.get("id"): k for k in kurallar}
    return [s for s in sonuclar
            if s.get("id") in kid
            and (str(s.get("hukum")).upper() == "KAPI-VAR") != kapili_anayasa(kid[s["id"]])]


def taban_oku() -> int:
    if not TABAN.exists():
        return VARSAYILAN_TABAN
    for satir in TABAN.read_text(encoding="utf-8").splitlines():
        s = satir.strip()
        if s and not s.startswith("#"):
            return int(s)
    return VARSAYILAN_TABAN


def dagilim_okuyanlar():
    """Hangi plan aracı BAYAT `dagilim` alanını okuyor? (muaf olanlar hariç)"""
    suclu = []
    for p in sorted(ARAC_DIZINI.glob("*.py")):
        if p.name in DAGILIM_MUAF:
            continue
        for no, satir in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
            s = satir.strip()
            if s.startswith("#"):
                continue
            kod = satir.split("#", 1)[0]
            # `["dagilim"]` / `.get("dagilim")` — anayasanın KENDİ `dagilim`
            # değişkeni (sınıf öngörüsü) DEĞİL, JSON ALANI aranıyor.
            if re.search(r"""["']dagilim["']""", kod):
                suclu.append(f"{p.name}:{no}")
    return suclu


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mandalla", action="store_true",
                    help="düşen çelişki sayısını tabana çivile (YALNIZ düşürür)")
    a = ap.parse_args()

    for yol in (ANAYASA, KAPI_DOG):
        if not yol.exists():
            print(f"🔴 KAYNAK YOK: {yol} — kapı KOŞMADI (körlük, başarı değil)")
            return 1

    kurallar = json.loads(ANAYASA.read_text(encoding="utf-8")).get("kurallar", [])
    kd = json.loads(KAPI_DOG.read_text(encoding="utf-8"))
    sonuclar = kd.get("sonuclar", [])

    # ── VAKUM ───────────────────────────────────────────────────────────────
    if len(kurallar) < EN_AZ_KURAL:
        print(f"🔴 VAKUM: yalnız {len(kurallar)} kural okundu — ölçüm ŞÜPHELİ")
        return 1
    if len(sonuclar) < EN_AZ_DENETIM:
        print(f"🔴 VAKUM: yalnız {len(sonuclar)} denetim satırı — ölçüm ŞÜPHELİ")
        return 1

    # ── ÖZET ALAN KENDİ SATIRLARIYLA ÇELİŞİYOR MU (bilgi — kaynak DÜZELTİLMEZ)
    satirdan = Counter(str(s.get("hukum")) for s in sonuclar)
    ozet = kd.get("dagilim") or {}
    bayat = {k: (ozet.get(k), satirdan.get(k, 0))
             for k in set(ozet) | set(satirdan)
             if ozet.get(k) != satirdan.get(k, 0)}

    c = celiskiler(kurallar, sonuclar)
    taban = taban_oku()

    if a.mandalla:
        yeni = min(taban, len(c))
        TABAN.write_text(
            "# KAPI TANIMI ÇELİŞKİSİ — yalnız DÜŞER, asla yükselmez.\n"
            "# İki kaynak (anayasa.mevcutKapi ↔ kapi-dogrulama.hukum) aynı kural\n"
            "# için ZIT şey söylüyorsa 'ne kadarı bitti' sorusunun cevabı yoktur.\n"
            f"{yeni}\n", encoding="utf-8")
        print(f"🔩 MANDAL → çelişki tabanı {taban} → {yeni}")
        taban = yeni

    print(f"═══ KAPI TANIMI — çelişki {len(c)} / ortak {len(sonuclar)} (taban {taban}) ═══")
    print(f"   anayasa 'kapısı var' iddiası : "
          f"{sum(1 for k in kurallar if kapili_anayasa(k))} / {len(kurallar)}")
    print(f"   denetim  KAPI-VAR damgası    : {satirdan.get('KAPI-VAR', 0)} / {len(sonuclar)}")
    if bayat:
        print(f"   ⚠ `dagilim` ÖZETİ BAYAT (kaynak TARİHTİR, düzeltilmez): {bayat}")
        print("     ⇒ sayım DAİMA `sonuclar` satırlarından yapılır.")

    hata = []
    if len(c) > taban:
        hata.append(f"ÇELİŞKİ ARTTI: {len(c)} > taban {taban} — iki defter "
                    "birbirinden UZAKLAŞTI")
    if len(c) < taban:
        hata.append(f"TABAN GEVŞEDİ: {len(c)} < {taban}; kazanç KİLİTLENMEDİ — "
                    "`--mandalla` ile AYNI COMMIT'te sabitlenmeli")
    okuyan = dagilim_okuyanlar()
    if okuyan:
        hata.append(f"BAYAT ALAN OKUNUYOR: {okuyan} — `dagilim` kendi satırlarıyla "
                    "çelişiyor; sayım satırlardan yapılmalı")

    if hata:
        print(f"\n🔴 KAPI TANIMI KAPISI — {len(hata)} KUSUR")
        for h in hata:
            print(f"   · {h}")
        return 1

    print("\n✅ KAPI TANIMI SABİT — iki defter arasındaki çelişki büyümedi")
    return 0


if __name__ == "__main__":
    sys.exit(main())
