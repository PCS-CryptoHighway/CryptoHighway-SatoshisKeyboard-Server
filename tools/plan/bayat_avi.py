#!/usr/bin/env python3
"""
bayat_avi.py — AÇIK GÖRÜNEN İŞİN KAÇI ZATEN İNMİŞ (2026-09-07).

═══ NİYE VAR — MOTORUN İLK TURU BUNU BAĞIRDI ════════════════════════════════
`sirada.py` ilk demetini seçti (5 kalem, merdiven + açlık kuralı). Beşini de
ölçtüm: **BEŞİ DE BAYAT** — kod zaten inmişti.

  PK-ekonomi-04     `catalog_parity` koşucuda VAR ve yeşil koşuyor
  PK-compliance-01  `subs.trial.line` = "%1$d days free · then %2$@/mo ·
                    auto-renews · cancel in Settings" — süre + otomatik
                    ücrete dönüşüm ifşası MEVCUT
  PK-compliance-02  `.storekit`te 4/4 abonelikte `introductoryOffer` DOLU
                    (P1W · free) — "null" iddiası çürüdü
  PK-compliance-04  `allowedTopics @default([SYSTEM, MARKETPLACE, TRADE,
                    SOCIAL, SIGNAL])` — MARKETING 2026-08-22'de çıkarılmış
  PK-compliance-07  `forge.compliance.currency` QuantumForgeView'ün KALICI
                    gövdesinde, koşulsuz (kalemin istediğinden de sağlam)

⚠ n=5 bir ORAN DEĞİLDİR ([[feedback_ham_sayi_yaniltir]] — "N tane" diyen
kalemin N'i ÖNCE sınıflandırılır). Ama bir SİNYALDİR: açık listesi
**2026-08-19** tarihli ve o tarihten bu yana 19 gün kod indi. Motor bu veriyle
koşarsa **hayalet iş** seçer ve 165 turu boşa harcar.

═══ NASIL ÖLÇÜLÜR — VE İDDİANIN SINIRI ═════════════════════════════════════
Her AÇIK PK'nın `kapi` alanı DOLU (165/165) ve içinde **somut yollar** var:
nöbet dosyaları (`tools/…_guard.py`), testler (`tests/….test.ts`), kaynak
dosyalar. Bu yolları çıkarıp diskte ARARIZ.

🔴 İDDİANIN SINIRI — ve bu satır kasten burada:
**Adı geçen nöbetin VAR OLMASI, o nöbetin KURALI ÖLÇTÜĞÜ anlamına GELMEZ**
([[feedback_arac_kapsami]] — aracın kapsamı varlığından ayrıdır; tsc VARDI ve
`scripts/` hiç derlenmiyordu). Bu alet bir TARAMADIR, bir hüküm değil. Çıktısı:

  BAYAT-ŞÜPHESİ   kapının adı geçen dosyaların HEPSİ diskte  → elle doğrula
  AÇIK-DOĞRULANDI en az bir dosya YOK                        → iş gerçekten açık
  ÖLÇÜLEMEDİ      `kapi` hiç yol adı vermiyor (düz nesir)     → elle okunur

Üç kova da SAYIYLA basılır; "bazıları bayat" gibi bir cümle çıkmaz.
"""
import argparse, json, os, re, sys
from collections import Counter
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
PP = PLANS / "piksel-plani-2026-08-19.json"
KOKLER = [
    Path.home() / "Documents/CryptoH1/CryptoHighwayServer/.claude/worktrees/kusak-0",
    Path.home() / "Documents/CryptoHighwayIOS",
    Path.home() / "Documents/CryptoHighwayIOS-gorsel",
    Path.home() / "Documents/CryptoHighwayIOS-anatomi",
]
# Yol gibi görünen jetonlar. Uzantı ZORUNLU: `tools/storekit/` gibi bir dizin
# adı "dosya var mı" sorusuna cevap veremez.
YOL = re.compile(
    r"\b((?:tools|tests|src|prisma|scripts|CryptoHighway|Doctrine|docs)"
    r"/[A-Za-z0-9_./\-]+\.(?:py|ts|tsx|swift|prisma|json|strings|sh|md))")


def yorumsuz_yollar(kapi: str):
    """`kapi` nesrinden dosya yollarını çıkarır (yinelemesiz, sırayı korur)."""
    gor, out = set(), []
    for m in YOL.findall(kapi or ""):
        t = m.rstrip(".,;:)'\"")
        if t not in gor:
            gor.add(t)
            out.append(t)
    return out


def diskte(yol: str):
    """Yol herhangi bir kökte var mı — VAR ise hangi kökte."""
    for k in KOKLER:
        if (k / yol).exists():
            return str(k.name)
    # `tools/numbers/x.py` iOS'ta, sunucuda `tools/plan/x.py` olabilir:
    # yalnız DOSYA ADIYLA da ara, ama bunu AYRI işaretle.
    ad = Path(yol).name
    for k in KOKLER:
        for aday in k.rglob(ad):
            if "node_modules" not in str(aday) and "/build/" not in str(aday):
                return f"{k.name}~ad"
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--ayrinti", action="store_true")
    ap.add_argument("--kova", choices=["bayat", "acik", "olculemedi"])
    a = ap.parse_args()

    kalemler = json.loads(PP.read_text(encoding="utf-8"))["kalemler"]
    acik = [k for k in kalemler if k.get("durum") == "ACIK"]
    if not acik:
        print("🔴 VAKUM: AÇIK kalem 0 — 'hepsi bitti' ile 'okuma kırık' aynı görünür")
        return 1

    kovalar = {"bayat": [], "acik": [], "olculemedi": []}
    for k in acik:
        yollar = yorumsuz_yollar(k.get("kapi"))
        if not yollar:
            kovalar["olculemedi"].append((k, [], []))
            continue
        var = [(y, diskte(y)) for y in yollar]
        yok = [y for y, d in var if d is None]
        (kovalar["acik"] if yok else kovalar["bayat"]).append((k, var, yok))

    n = len(acik)
    print(f"═══ BAYAT AVI — {n} AÇIK PK, kaynak {PP.name} ═══")
    print(f"  🟡 BAYAT-ŞÜPHESİ   {len(kovalar['bayat']):>3}  "
          f"(%{100*len(kovalar['bayat'])/n:.0f})  kapının adı geçen dosyaların HEPSİ diskte")
    print(f"  🟢 AÇIK-DOĞRULANDI {len(kovalar['acik']):>3}  "
          f"(%{100*len(kovalar['acik'])/n:.0f})  en az bir dosya YOK → iş gerçekten açık")
    print(f"  ⚪ ÖLÇÜLEMEDİ      {len(kovalar['olculemedi']):>3}  "
          f"(%{100*len(kovalar['olculemedi'])/n:.0f})  `kapi` yol adı vermiyor (düz nesir)")
    print("\n  ⚠ BAYAT-ŞÜPHESİ bir HÜKÜM DEĞİL bir TARAMADIR: adı geçen nöbetin")
    print("    VAR OLMASI kuralı ÖLÇTÜĞÜ anlamına gelmez (aracın kapsamı")
    print("    varlığından ayrıdır). Her biri kapatılmadan önce elle doğrulanır.")

    sinif = Counter(k["sinif"] for k, _, _ in kovalar["bayat"])
    print(f"\n  bayat-şüphesinin sınıfları: {dict(sinif.most_common())}")

    if a.kova:
        print(f"\n═══ {a.kova.upper()} KOVASI ═══")
        for k, var, yok in kovalar[a.kova]:
            print(f"\n  {k['id']}  [{k['sinif']} · ağırlık {k.get('agirlik')}]")
            print(f"    {(k.get('ne') or '')[:130]}")
            if a.ayrinti:
                for y, d in var:
                    print(f"      {'✅' if d else '❌'} {y}" + (f"  ({d})" if d else ""))
    return 0


if __name__ == "__main__":
    sys.exit(main())
