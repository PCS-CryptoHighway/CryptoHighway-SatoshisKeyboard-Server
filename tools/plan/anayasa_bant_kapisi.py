#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""ANAYASA BANTLARI — 3.691 kuralın kapı kapsamı, SINIF SINIF ve MANDALLI.

İndeks kalemleri: **0.2** (`teknik` bandı, 705 kural) · **0.4**
(`dil`+`gorsel`+`skill-hukmu`, 848 kural).

🔴 NİYE VAR. Anayasa 3.691 kural taşıyor ve her kuralın kendi `mevcutKapi`
alanı var — ama o alan HİÇ TOPLUCA OKUNMAMIŞTI. Kapsam bir yerde SAYI
olarak durmadığı için ne iyileşiyor ne kötüleşiyordu; görünmeyen şey
yönetilmiyordu. Bu kapı o sayıyı görünür kılar ve MANDALLAR: kapsam
**düşemez**.

⚠ ÜÇ TUZAK ÖLÇÜLDÜ VE KAPATILDI (2026-09-08):

  T1 · DOLU ALAN ≠ KAPI. İlk sayımım `mevcutKapi` dolu olduğu için "kapı
       var" saydı ve 183/705 (%26) çıktı. Oysa değerlerin bir kısmı
       *"YOK (planlı: strings_doctor)"* ya da *"YOK — grep kapısı
       yazılabilir"* diyor: bunlar kapı DEĞİL, NİYET. Doğru sayı **123**
       (%20) ([[feedback_dolu_alan_dogru_deger_degil]]).

  T2 · DENETLENEMEYEN KURAL BORÇ DEĞİLDİR. `teknik`in 88'i, öteki bandın
       295'i `denetlenebilir: false`. Onları paydaya koymak borcu şişirir
       ve kapıyı ulaşılamaz bir hedefe bağlar. Payda **denetlenebilir**
       kümedir.

  T3 · İDDİA DENETLENDİ. `mevcutKapi` yazılmış bir CÜMLEDİR; adı geçen
       dosya diskte olmayabilir. Ölçüldü: dosya adı geçen **344 iddianın
       344'ü** diskte — **sıfır yalan**. (407 iddia dosya değil SEMBOL
       anıyor — `assertAdult` gibi; o ayrı bir eksendir ve bu kapı onu
       "kapı var" saymaz, AYRI raporlar.)

Üç yasa:
  Y1  Her bandın GERÇEK kapı sayısı tabandan AŞAĞI düşemez (mandal).
  Y2  `mevcutKapi`de adı geçen her DOSYA diskte olmalı — yalan iddia 0.
  Y3  VAKUM: anayasa okunamazsa / kural sayısı beklenenden azsa KIRMIZI.

Kapsamı yükseltmek serbesttir ve teşvik edilir; taban aynı commit'te
güncellenir ve sebebi yazılır.
"""
import json
import re
import sys
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

KOK = Path(__file__).resolve().parents[2]
AN = Path.home() / ".claude/plans/piksel/anayasa.json"
TABAN = Path(__file__).with_name("anayasa_bant_tabani.json")

KOKLER = [
    ios_koku(),
    KOK,
]
ATLA = {"node_modules", ".git", "build", "DerivedData", "Pods", "reports"}

# "kapı YOK" diyen değerler — dolu görünür ama kapı değildir.
YOK = re.compile(r"^\s*(YOK|HAYIR|-|NONE|—|planl[ıi])", re.I)
YOL = re.compile(r"[\w./-]+\.(?:py|ts|swift|sh|json|strings)")

BANTLAR = {
    "0.2-teknik": ["teknik"],
    "0.4-dil-gorsel-skill": ["dil", "gorsel", "skill-hukmu"],
}


def _dosya_indeksi():
    adlar, goreli = set(), set()
    for kok in KOKLER:
        if not kok.is_dir():
            continue
        for p in kok.rglob("*"):
            if not p.is_file() or any(a in p.parts for a in ATLA):
                continue
            adlar.add(p.name)
            try:
                goreli.add(str(p.relative_to(kok)))
            except ValueError:
                pass
    return adlar, goreli


def _sinifla(kurallar, siniflar):
    alt = [k for k in kurallar if k.get("sinif") in siniflar]
    den = [k for k in alt
           if str(k.get("denetlenebilir")).lower() in ("true", "evet")]
    gercek, kismi, yok = [], [], []
    for k in den:
        v = (k.get("mevcutKapi") or "").strip()
        if not v or YOK.match(v):
            yok.append(k)
        elif "KISMEN" in v.upper() or "kısmi" in v:
            kismi.append(k)
        else:
            gercek.append(k)
    return alt, den, gercek, kismi, yok


def main() -> int:
    if not AN.is_file():
        print("🔴 VAKUM: anayasa.json yok — %s" % AN)
        return 2
    try:
        kurallar = json.load(open(AN, encoding="utf-8"))["kurallar"]
    except Exception as e:
        print("🔴 VAKUM: anayasa.json okunamadı — %s" % e)
        return 2
    if len(kurallar) < 3000:
        print("🔴 VAKUM: anayasa %d kural taşıyor — çok az, ölçüm kör."
              % len(kurallar))
        return 2

    if not TABAN.is_file():
        print("🔴 VAKUM: taban dosyası yok — %s" % TABAN.name)
        print("   Mandalsız bir sayım, artışı da düşüşü de aynı gösterir.")
        return 2
    taban = json.load(open(TABAN, encoding="utf-8"))

    adlar, goreli = _dosya_indeksi()
    if len(adlar) < 1000:
        print("🔴 VAKUM: dosya indeksi %d ad — ağaç bulunamadı." % len(adlar))
        return 2

    ihlal = []
    satirlar = []

    # ═══ Y2 · İDDİA DENETİMİ (tüm anayasa) ═══════════════════════════
    yalan = []
    sembol = 0
    for k in kurallar:
        v = (k.get("mevcutKapi") or "").strip()
        if not v or YOK.match(v):
            continue
        yollar = [y.lstrip("`'\" ") for y in YOL.findall(v)]
        if not yollar:
            sembol += 1
            continue
        if not any(y in goreli or Path(y).name in adlar for y in yollar):
            yalan.append((k.get("id"), v))
    if yalan:
        ihlal.append(
            "YALAN KAPI İDDİASI: %d kural diskte OLMAYAN bir dosyayı kapı "
            "diye anıyor. Bir kapı iddiası, kapının kendisi kadar bağlayıcıdır."
            % len(yalan))
        for kid, v in yalan[:6]:
            ihlal.append("    · %s → %s" % (kid, v[:60]))

    # ═══ Y1 · BANT MANDALI ═══════════════════════════════════════════
    for ad, siniflar in BANTLAR.items():
        alt, den, gercek, kismi, yok = _sinifla(kurallar, siniflar)
        if not den:
            ihlal.append("VAKUM: %s bandında denetlenebilir kural 0." % ad)
            continue
        t = taban.get(ad)
        if t is None:
            ihlal.append("VAKUM: %s bandının tabanı yok." % ad)
            continue

        # 🔴 PAYDA DA ÇİVİLİ (2026-09-08, mutasyon MA3d'nin dersi).
        # İlk yazımım yalnız PAYI (gerçek kapı sayısı) mandallıyordu.
        # Mutasyon `denetlenebilir` süzgecini SÖKTÜ — payda 617'den 705'e
        # çıktı, yüzde %20'den %17'ye düştü, ama pay değişmediği için kapı
        # YEŞİL kaldı. Yani ölçünün kendisi sessizce değişebiliyordu ve
        # turlar arası yüzdeler KARŞILAŞTIRILAMAZ hâle geliyordu.
        # Bir sayı, paydası kayarken "aynı sayı" değildir.
        pt = taban.get(ad + "__payda")
        if pt is None:
            ihlal.append("VAKUM: %s bandının PAYDA tabanı yok." % ad)
        elif len(den) != pt:
            ihlal.append(
                "%s bandının PAYDASI DEĞİŞTİ: denetlenebilir %d ≠ taban %d. "
                "Korpus gerçekten değiştiyse tabanı SEBEBİYLE güncelle; "
                "değişmediyse süzgeç bozulmuştur." % (ad, len(den), pt))
        satirlar.append(
            "  %-22s %4d kural · denetlenebilir %3d · ✅ %3d (%%%d) · "
            "🟡 %2d · 🔴 %3d  [taban %d]"
            % (ad, len(alt), len(den), len(gercek),
               round(100 * len(gercek) / len(den)), len(kismi), len(yok), t))
        if len(gercek) < t:
            ihlal.append(
                "%s bandında GERÇEK kapı DÜŞTÜ: %d < taban %d — kapsam "
                "geriye gidemez." % (ad, len(gercek), t))
        elif len(gercek) > t:
            satirlar.append(
                "     ⚠ YÜKSELDİ: %d > taban %d — tabanı AYNI COMMIT'te "
                "güncelle ve SEBEBİNİ yaz." % (len(gercek), t))

    if ihlal:
        print("🔴 ANAYASA BANT KAPISI — %d KUSUR" % len(ihlal))
        for i in ihlal:
            print(("  ✕ " + i) if not i.startswith("    ") else i)
        return 1

    print("✅ ANAYASA BANTLARI ÖLÇÜLÜ — %d kural tarandı" % len(kurallar))
    for s in satirlar:
        print(s)
    print("  ⓘ dosya anan iddia: hepsi diskte (yalan 0) · sembol anan "
          "iddia: %d (ayrı eksen, 'kapı var' SAYILMADI)" % sembol)
    return 0


if __name__ == "__main__":
    sys.exit(main())
