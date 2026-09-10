#!/usr/bin/env python3
"""
SAHİPSİZ YÜZEY KAPISI — hiçbir kuralın anmadığı ekran (PK-surec-16, 2026-09-07)

═══ ÖLÇÜM ══════════════════════════════════════════════════════════════════
131 yüzeyin **23'ü** 3691 kurallık külliyatın HİÇBİR satırında anılmıyor.
Kalem bu sayıyı söylüyordu ve ölçüm onu BİREBİR doğruladı.

Sahipsiz yüzey şu demek: o ekran sürüme girebilir, değişebilir, bozulabilir —
ve hiçbir kural onun ne yapması gerektiğini söylemediği için kimse bir ihlal
GÖREMEZ. Kapının olmadığı yerde kusur da yoktur; yalnız sürpriz vardır.

═══ 🔴 JETON NORMALLEŞTİRİLMEDEN SAYILMAZ ══════════════════════════════════
İlk ölçümüm **86** buldu ve kalemi haksız çıkaracaktı. Kusur bendeydi: `ad`
alanı `AccountInfo#alert` gibi bir YÜZEY KİMLİĞİDİR (dosya + sunum türü),
dosya adı değil — kuralların gövdesinde `#alert` eki geçmez. Ham jetonla
arama, yüzeylerin ÜÇTE İKİSİNİ yanlışlıkla "sahipsiz" gösteriyordu.
⇒ Bir yüzey, şu adlardan HERHANGİ BİRİ külliyatta geçiyorsa ANILMIŞ sayılır:
   `ad` · `ad`ın `#` öncesi · `dosya` · dosya adı · uzantısız dosya adı
([[feedback_ham_sayi_yaniltir]] — kalem "N tane" diyorsa N'i ÖNCE sınıflandır.)

═══ NİYE CIRCIR, NİYE 23'Ü BUGÜN YAZMIYORUM ════════════════════════════════
23 kural yazmak bir İÇERİK işidir ve SKILL kararıdır; bu kapı onu yapmaz.
Yaptığı şey daha ucuz ve daha kalıcı: sayının BÜYÜMESİNİ imkânsız kılar.
Yüzey #132 sahipsiz doğamaz — çünkü bu kapı kırmızı yanar.

MUTASYON KANITI:
  MY1 taban gevşetilir (24)                    → 🔴
  MY2 normalleştirme sökülür (ham `ad`)        → 🔴 (sayı 86'ya fırlar)
  MY3 yüzey listesi boşaltılır                 → 🔴 vakum
  MY4 kural gövdesi boşaltılır                 → 🔴 vakum
  MY5 KONTROL: uydurma yüzey sahipsiz BULUNUR  → 🟢 (dedektör kör değil)

═══ EK KÜLLİYAT (2026-09-10) — kapı İLK KEZ haklı yere kırmızı yandı ═════
F21 içerik hattı 8 yüzey + 2 dialog doğurdu; hiçbir kural anmıyordu: 23 → 33.
`anayasa.json` 2026-08-20 tarihli bir ÇIKARIMDIR, sonradan doğan yüzeyi
anamaz ve kaynak JSON'a YAZILMAZ (kaynak TARİHTİR). Yeni kurallar
`piksel/anayasa-ek*.json` dosyalarında durur: tarihli (`uretildi`), her kuralı
bir nöbete bağlı (`mevcutKapi` boş/YOK olamaz). Ek bir AF değildir — kural
yüzeyi külliyata BAĞLAR, yasa icat etmez. Mutasyon karnesi
(`tools/plan/kanit/sahipsiz-ek-mutasyon-2026-09-10.txt`):
  ME1 ek kuralın `mevcutKapi`si YOK            → 🔴 KAPISIZ
  ME2 ek dosya `uretildi`siz                   → 🔴 TARİHSİZ
  ME3 ek'ten AnteroomGate kuralı çıkarılır     → 🔴 24 > 23
  KONTROL ek'e ilgisiz kural eklenir           → 🟢 (sayı değişmez)

Kullanım: python3 tools/plan/sahipsiz_yuzey_kapisi.py [--mandalla]
"""
import argparse
import json
import os
import re
import sys
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans")) / "piksel"
YUZEYLER = PLANS / "yuzeyler.json"
ANAYASA = PLANS / "anayasa.json"
TABAN = Path(__file__).resolve().parent / "sahipsiz_yuzey_taban.txt"

# Ölçüldü 2026-09-07. Bu sayı YALNIZ DÜŞEBİLİR.
VARSAYILAN_TABAN = 23
# Vakum eşikleri — külliyat ya da yüzey listesi daralırsa ölçüm ŞÜPHELİDİR.
EN_AZ_YUZEY = 120
EN_AZ_KURAL = 3500


def adaylar(y: dict) -> set:
    """Bu yüzeyin külliyatta geçebileceği TÜM makul adları."""
    out = set()
    for alan in ("ad", "dosya"):
        v = str(y.get(alan) or "")
        if not v:
            continue
        out.add(v)
        tab = v.split("#")[0]                  # `AccountInfo#alert` → `AccountInfo`
        out.add(tab)
        out.add(Path(tab).name)
        out.add(re.sub(r"\.swift$", "", Path(tab).name))
    return {a for a in out if len(a) >= 4}


def sahipsizler(kalemler, govde: str):
    out = []
    for y in kalemler:
        adlar = adaylar(y)
        if not adlar:
            continue
        if not any(a in govde for a in adlar):
            out.append(str(y.get("ad") or y.get("dosya")))
    return sorted(out)


def taban_oku() -> int:
    if not TABAN.exists():
        return VARSAYILAN_TABAN
    for satir in TABAN.read_text(encoding="utf-8").splitlines():
        s = satir.strip()
        if s and not s.startswith("#"):
            return int(s)
    return VARSAYILAN_TABAN


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--mandalla", action="store_true",
                    help="düşen sayıyı tabana çivile (YALNIZ düşürür)")
    a = ap.parse_args()

    for yol in (YUZEYLER, ANAYASA):
        if not yol.exists():
            print(f"🔴 KAYNAK YOK: {yol} — kapı KOŞMADI (bu bir körlüktür)")
            return 1

    ham = json.loads(YUZEYLER.read_text(encoding="utf-8"))
    kalemler = ham if isinstance(ham, list) else (
        ham.get("yuzeyler") or ham.get("kalemler") or [])
    kurallar = json.loads(ANAYASA.read_text(encoding="utf-8")).get("kurallar", [])
    # ── EK KÜLLİYAT (2026-09-10) ─────────────────────────────────────────────
    # `anayasa.json` 2026-08-20 tarihli bir ÇIKARIMDIR ve o tarihten sonra
    # doğan yüzeyi anamaz; F21 hattı 10 yüzey doğurdu, kapı 23→33 ile haklı
    # yere kırmızı yandı. Kaynak JSON'a YAZILMAZ (kaynak TARİHTİR); yeni
    # kurallar `anayasa-ek*.json` dosyalarında, tarihli ve `mevcutKapi`li
    # durur. Ek bir AF değildir: `mevcutKapi`si boş ya da "YOK" olan bir ek
    # kuralı sayılmaz — kural burada yüzeyi külliyata BAĞLAR, yasa icat etmez.
    ek_kural, ek_dosya = [], []
    for ek in sorted(PLANS.glob("anayasa-ek*.json")):
        d = json.loads(ek.read_text(encoding="utf-8"))
        if not d.get("uretildi"):
            print(f"🔴 EK KÜLLİYAT TARİHSİZ: {ek.name} — `uretildi` yok, ek sayılmaz")
            return 1
        gecerli = [k for k in d.get("kurallar", [])
                   if str(k.get("mevcutKapi") or "").strip() not in ("", "YOK")]
        if len(gecerli) != len(d.get("kurallar", [])):
            print(f"🔴 EK KÜLLİYAT KAPISIZ: {ek.name} — "
                  f"{len(d.get('kurallar', [])) - len(gecerli)} kuralın `mevcutKapi`si yok; "
                  "ek kural bir nöbete bağlanmadan yüzeye sahip çıkamaz")
            return 1
        ek_kural += gecerli
        ek_dosya.append(f"{ek.name}:{len(gecerli)}")
    govde = json.dumps(kurallar + ek_kural, ensure_ascii=False)

    # ── VAKUM: boş kümede her iddia doğrudur ────────────────────────────────
    if len(kalemler) < EN_AZ_YUZEY:
        print(f"🔴 VAKUM: yalnız {len(kalemler)} yüzey okundu "
              f"({EN_AZ_YUZEY} bekleniyordu) — ölçüm ŞÜPHELİ")
        return 1
    if len(kurallar) < EN_AZ_KURAL:
        print(f"🔴 VAKUM: yalnız {len(kurallar)} kural okundu "
              f"({EN_AZ_KURAL} bekleniyordu) — ölçüm ŞÜPHELİ")
        return 1

    # ── KONTROL ÖRNEĞİ: dedektör GERÇEKTEN sahipsiz bulabiliyor mu? ─────────
    # Bu satır olmadan "sahipsiz 0" ile "dedektör kırık" aynı şekle sahip olur.
    uydurma = {"ad": "ZZKontrolOrnegiYuzeyi#alert",
               "dosya": "View/ZZKontrolOrnegiYuzeyi.swift"}
    if not sahipsizler([uydurma], govde):
        print("🔴 VAKUM: dedektör UYDURMA bir yüzeyi bile sahipsiz bulamadı — kör")
        return 1
    # …ve gerçekten anılan bir yüzeyi sahipsiz SAYMAMALI (yanlış alarm yasağı).
    anilan = next((y for y in kalemler if not sahipsizler([y], govde)), None)
    if anilan is None:
        print("🔴 VAKUM: HİÇBİR yüzey anılmıyor görünüyor — eşleştirme kırık")
        return 1

    bulunanlar = sahipsizler(kalemler, govde)
    taban = taban_oku()

    if a.mandalla:
        yeni = min(taban, len(bulunanlar))
        TABAN.write_text(
            "# SAHİPSİZ YÜZEY TABANI — yalnız DÜŞER, asla yükselmez.\n"
            "# Düşürmek bir KUSURDUR, bir ayar değil; kirli ağaçta alınan\n"
            "# kilit sahte olur — sayı düştüğü commit'te güncellenir.\n"
            f"{yeni}\n", encoding="utf-8")
        print(f"🔩 MANDAL → sahipsiz yüzey tabanı {taban} → {yeni}")
        taban = yeni

    print(f"═══ SAHİPSİZ YÜZEY — {len(bulunanlar)} / {len(kalemler)} "
          f"(taban {taban}) ═══")
    print(f"   külliyat: {len(kurallar)} kural · {len(govde)} karakter"
          + (f" · ek: {' '.join(ek_dosya)}" if ek_dosya else " · ek: yok"))
    for b in bulunanlar:
        print(f"   · {b}")

    if len(bulunanlar) > taban:
        print(f"\n🔴 SAHİPSİZ YÜZEY ARTTI: {len(bulunanlar)} > taban {taban} — "
              "yeni bir ekran hiçbir kuralın anmadığı hâlde doğdu")
        return 1
    if len(bulunanlar) < taban:
        print(f"\n⚠ TABAN GEVŞEDİ: {len(bulunanlar)} < {taban}. Kazanç KİLİTLENMEDİ — "
              "`--mandalla` ile AYNI COMMIT'te sabitlenmeli.")
        return 1

    print("\n✅ SAHİPSİZ YÜZEY SABİT — yayılmadı (kapı: sayı yalnız düşebilir)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
