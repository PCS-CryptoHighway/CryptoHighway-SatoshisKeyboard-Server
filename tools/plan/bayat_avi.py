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
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
PP = PLANS / "piksel-plani-2026-08-19.json"
# 🔴 SUNUCU KÖKÜ WORKTREE'YE ÇİVİLİYDİ (2026-09-21 düzeltmesi).
#   Eski makinede sunucu deposu `.claude/worktrees/kusak-0` altında açıktı ve
#   kök doğrudan oraya yazılmıştı. 2.0 klonunda o worktree YOK; kök çözülmeyince
#   `tools/plan/...` hiçbir köke düşmüyordu ve bir üst basamak (`tools`) yalnız
#   iOS aynalarında bulunduğu için SUNUCU kalemi iOS AİLESİNE yazılıyordu.
#   Ölçülen sonuç: `sirada_test` S7 — "sunucu kalemi bloklu DEĞİL" kırık.
#   ⇒ Kök artık DEPONUN KENDİSİ; worktree varsa o da ayrıca eklenir (eski
#     makinede davranış aynı kalır, yeni makinede doğru çalışır).
_SRV = Path.home() / "Documents/CryptoH1/CryptoHighwayServer"
_SRV_WT = _SRV / ".claude/worktrees/kusak-0"
KOKLER = [
    *( [_SRV_WT] if _SRV_WT.is_dir() else [] ),
    _SRV,
    ios_koku(),
    ios_kardes("gorsel"),
    ios_kardes("anatomi"),
]
# Yol gibi görünen jetonlar. Uzantı ZORUNLU: `tools/storekit/` gibi bir dizin
# adı "dosya var mı" sorusuna cevap veremez.
YOL = re.compile(
    r"\b((?:tools|tests|src|prisma|scripts|CryptoHighway|Doctrine|docs)"
    r"/[A-Za-z0-9_./\-]+\.(?:py|ts|tsx|swift|prisma|json|strings|sh|md))")


# 🔴 DİZİNSİZ DOSYA ADI (2026-09-07) — süzgecin en büyük kör noktası.
# Ölçüldü: bir demetin BEŞ kalemi de BAYAT çıktı ve süzgeç hiçbirini arkaya
# atmamıştı. Sebep tek: kalemler dosyayı DİZİNSİZ anıyordu —
#   "`FPSCounterHUD.swift`'e `hitchMsPerSec` ekle, `FpsCounterOverlay.swift` SİL"
# Yukarıdaki `YOL` deseni dizin öneki ŞART koşuyor, dolayısıyla bu üç kalemin
# 300+ karakterlik tarifinden SIFIR yol çıkıyordu.
#
# ⚠ KASTEN DAR: yalnız TERS TIRNAK içindeki, uzantılı, tek parçalı adlar.
#   Serbest metinden dosya adı avlamak yanlış alarm üretir; ters tırnak bu
#   projede "bu bir semboldür" işaretidir ve kalemlerin tamamı onu kullanıyor.
CIPLAK_AD = re.compile(r"`([A-Za-z0-9_\-]+\.(?:py|ts|tsx|swift|prisma|json|strings|sh|md))`")


def yorumsuz_yollar(kapi: str):
    """`kapi` nesrinden dosya yollarını çıkarır (yinelemesiz, sırayı korur)."""
    gor, out = set(), []
    for m in YOL.findall(kapi or ""):
        t = m.rstrip(".,;:)'\"")
        if t not in gor:
            gor.add(t)
            out.append(t)
    # Dizinsiz adlar: yalnız TEK bir dosyaya çözülüyorsa eklenir. İki dosya
    # aynı adı taşıyorsa hangisinin kastedildiği BİLİNEMEZ ve atlanır —
    # ölçememek, yanlış ölçmekten iyidir.
    for ad in CIPLAK_AD.findall(kapi or ""):
        if ad in gor:
            continue
        cozum = ciplak_ad_coz(ad)
        if cozum:
            gor.add(ad)
            out.append(cozum)
    return out


# 🔴 TEK SEFERLİK AD İNDEKSİ — "yavaş kapı, atlanan kapıya dönüşür".
# İlk hâlim her çıplak ad için 4 kökte `rglob` koşuyordu; 4315 kalemlik
# defterde ölçüm DAKİKALARA çıktı ve `sirada.py` her MOTOR TURU'nda koşuyor.
# Bu projenin kendi dersi (`nobetler.sh` 73 nöbet 33 sn → 7 sn): bir kapı
# yavaşlığı yüzünden atlanmaya başlarsa o kapı ARTIK YOKTUR.
# ⇒ Kökler BİR KEZ yürünür, `dosya adı → göreli yollar` haritası kurulur.
_AD_INDEKSI = None
# İndeks DİSKTE de tutulur: `sirada.py` her MOTOR TURU'nda koşuyor ve dört
# kökü yürümek ölçüldü — **5 dk 31 sn**. Bu, kapıyı atlanır hâle getirirdi.
# TTL kısa tutulur (1 saat): bayat bir indeks "dosya yok" derse kalem
# yanlışlıkla TEMİZ sayılır ve süzgeç sessizce ters yöne çalışır.
_INDEKS_DOSYASI = PLANS / ".ad-indeksi.json"
_INDEKS_TTL_SN = 3600
# Yalnız ilgilendiğimiz uzantılar — ağacın tamamını yürümek gereksiz.
_ILGILI_UZANTI = {".py", ".ts", ".tsx", ".swift", ".prisma", ".json",
                  ".strings", ".sh", ".md"}


def _ad_indeksi():
    global _AD_INDEKSI
    if _AD_INDEKSI is not None:
        return _AD_INDEKSI

    import json as _json
    import time as _time
    if _INDEKS_DOSYASI.exists():
        yas = _time.time() - _INDEKS_DOSYASI.stat().st_mtime
        if yas < _INDEKS_TTL_SN:
            try:
                ham = _json.loads(_INDEKS_DOSYASI.read_text(encoding="utf-8"))
                _AD_INDEKSI = {k: set(v) for k, v in ham.items()}
                return _AD_INDEKSI
            except Exception:
                pass                       # bozuk önbellek → yeniden kur

    ix = {}
    for k in KOKLER:
        if not k.is_dir():
            continue
        for aday in k.rglob("*"):
            if aday.suffix not in _ILGILI_UZANTI:
                continue
            p = str(aday)
            if "node_modules" in p or "/build/" in p or "/.git/" in p:
                continue
            if not aday.is_file():
                continue
            ix.setdefault(aday.name, set()).add(str(aday.relative_to(k)))
    _AD_INDEKSI = ix
    try:
        _INDEKS_DOSYASI.write_text(
            _json.dumps({k: sorted(v) for k, v in ix.items()}, ensure_ascii=False),
            encoding="utf-8")
    except Exception:
        pass                               # yazamazsak bellekte kalır, koşu sürer
    return ix


def ciplak_ad_coz(ad: str):
    """`FPSCounterHUD.swift` → depoya göreli TEK yol; belirsizse None.

    Aynı dosya birden çok AYNADA olabilir; GÖRELİ YOL aynıysa belirsizlik
    yoktur. İki FARKLI göreli yol varsa hangisinin kastedildiği BİLİNEMEZ
    ve atlanır — ölçememek, yanlış ölçmekten iyidir.
    """
    yollar = _ad_indeksi().get(ad)
    if not yollar or len(yollar) != 1:
        return None
    return next(iter(yollar))


def diskte(yol: str):
    """Yol herhangi bir kökte var mı — VAR ise hangi kökte."""
    for k in KOKLER:
        if (k / yol).exists():
            return str(k.name)
    # `tools/numbers/x.py` iOS'ta, sunucuda `tools/plan/x.py` olabilir:
    # yalnız DOSYA ADIYLA da ara, ama bunu AYRI işaretle.
    #
    # 🔴 BURASI DARBOĞAZDI VE ÖLÇÜLDÜ. Eskiden her çağrıda 4 kökte `rglob`
    # koşuyordu; `sirada.py` bunu defterdeki HER kalem için çağırıyor ve tek
    # koşu **6 dk 24 sn** sürüyordu. Bu projenin kendi dersi: "yavaş kapı,
    # atlanan kapıya dönüşür" (`nobetler.sh` 33 sn → 7 sn). Aynı ad indeksi
    # bu yolu da besler — tarama BİR KEZ yapılır, sonuç diskte önbelleklenir.
    ad = Path(yol).name
    yollar = _ad_indeksi().get(ad)
    if not yollar:
        return None
    # Hangi kökte olduğunu söylemek için ilk eşleşen kökü bul (göreli yol
    # elimizde; `exists` kontrolü tek dosyadır, ucuzdur).
    for k in KOKLER:
        for goreli in yollar:
            if (k / goreli).exists():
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
