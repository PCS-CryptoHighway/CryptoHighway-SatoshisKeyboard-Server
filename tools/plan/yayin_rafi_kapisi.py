#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""YAYIN GÜNÜ RAFA BAKAR — Apple tarafı koşucuda ve BLOKLAYICI (PK-ekonomi-13).

🔴 KUSUR: `scripts/yayin-gunu.sh` yayın gününü DÖRT soruyla kapatıyordu —
sürüm durumu · APPLE_IAP · mağaza metni · /health. Dördü de SUNUCU tarafına
bakar. Apple'ın rafında ürünlerin gerçekten satılabilir olup olmadığını
hiçbiri sormuyordu. Sürüm READY_FOR_SALE olabilir, metin 0 sapma verebilir,
`apple.env=production` olabilir — ve raf BOŞ olabilir. Gelir 0 çıkar, her
kapı yeşil yanar. Ağırlık merdiveninin 1. basamağı: para SÖYLENMEDEN
kaybedilir.

⚠ BOŞLUĞU MUTABAKAT SCRIPT'İNİN KENDİ BAŞLIĞI ADLANDIRMIŞ (bir kayıt,
benim tahminim değil — [[feedback_karar_kaydi_once]]):
    "Canlı durum `storefront-guard` + `/health` işidir; bu script onun
     GÖREMEDİĞİ tarafı (Apple) görür. İkisi birlikte tam resmi verir."
Koşucu ikinci yarıyı koşuyordu, birincisini değil.

⚠ ARACIN VARLIĞI KAPSAMI DEĞİLDİR ([[feedback_arac_kapsami]]):
`asc-catalog-reconcile.ts` aylardır yazılıydı ve `npm run kapi:asc` de
vardı — ama HİÇBİR koşucuda değildi. Yazılı olmak koşuluyor olmak değildir.

Dört yasa:
  Y1  VAR: koşucu mutabakatı KOD satırında çağırır (yorumda anılmak sayılmaz
      — bu depo yasaklarını yorumda yazar, [[feedback_yorum_kodu_taklit_eder]]).
  Y2  BLOKLAYICI: çağrının başarısızlığı `exit 1`e bağlanır ve `|| true`
      gibi bir susturucuyla nötrlenmemiştir. Koşan ama durdurmayan kapı,
      kapı değil süstür.
  Y3  SIRA: mutabakat, ilk YAZMADAN (APPLE_IAP=production) ÖNCE koşar.
      Satılamaz bir rafın önünde kapıyı açmak, sıranın kendisidir.
  Y4  VAKUM: dosya okunamaz, kod satırları boşalmış ya da yazma adımı hiç
      bulunamıyorsa KIRMIZI — boş kümede her iddia doğrudur
      ([[feedback_vakum_basari]]).
"""
import re
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KOSUCU = KOK / "scripts/yayin-gunu.sh"

# Mutabakatı çağırmanın iki kabul edilen şekli. Küme BOŞALIRSA kapı ölçmez.
CAGRI = ("kapi:asc", "asc-catalog-reconcile")
# İlk YAZMA — bu satırdan sonrası "yayın kararı verilmiş" bölgedir.
#
# 🔴 ÇAPA BİR JETON DEĞİL BİR EYLEMDİR. İlk yazımım `"APPLE_IAP=production"`
# metnini arıyordu ve kapı KENDİ HATA MESAJINA çapalandı: yeni adımın
# `echo "  Satılamaz bir rafın önünde APPLE_IAP=production yazılmaz."`
# satırı jetonu taşıyor ve 96. satırda "yazma" sanıldı — gerçek yazma
# 115'teki `sed -i`. Dize kodu taklit eder ([[feedback_yorum_kodu_taklit_eder]]);
# `build_borcu_guard` aynı tuzağı üç kez yaşamış ve deftere yazmıştı.
# ⇒ Aranan şey PROD .env'i DEĞİŞTİREN satırdır: `sed -i` + APPLE_IAP.
YAZMA_DESENI = r"sed\s+-i\b.*APPLE_IAP"
YAZMA_ADI = "APPLE_IAP=production yazması (`sed -i`)"
# Nötrleyiciler: çağrıyı koşturur ama hükmünü yutar.
SUSTURUCU = ("|| true", "|| :", "|| echo", "2>/dev/null")


def kod_satirlari(metin):
    """Yalnız KOD satırları — tam satır yorumları düşer.

    ⚠ SINIR dürüstçe: satır SONU yorumları ayıklanmaz (tırnak içindeki `#`
    bir yorum değildir ve onu ayırmak kabuk ayrıştırıcısı ister). Bu kapının
    ısırdığı desen — yasağı anlatan blok yorumları — tam satır olduğundan
    kapsam yeterlidir; sınır gizlenmiyor, YAZILIYOR.
    """
    return [(i, l) for i, l in enumerate(metin.splitlines())
            if l.strip() and not l.lstrip().startswith("#")]


def main() -> int:
    if not KOSUCU.exists():
        print("🔴 VAKUM: %s yok — kapı ÖLÇEMEZ." % KOSUCU.name)
        return 2

    ham = KOSUCU.read_text(encoding="utf-8")
    kod = kod_satirlari(ham)

    # ═══ Y4 · VAKUM — kapı önce KENDİNİ sınar ════════════════════════════
    if not CAGRI or not YAZMA_DESENI:
        print("🔴 VAKUM: kural kümesi boşalmış — bu kapı ÖLÇMÜYOR.")
        return 2
    if len(kod) < 40:
        print("🔴 VAKUM: koşucuda yalnız %d kod satırı var — beklenen ≥40. "
              "Dosya budanmış olabilir; 'ihlal yok' burada iyi haber DEĞİL."
              % len(kod))
        return 2

    yazmalar = [i for i, l in kod if re.search(YAZMA_DESENI, l)]
    if not yazmalar:
        print("🔴 VAKUM: koşucuda %s BULUNAMADI — sıra kuralı ölçülemez. "
              "Adım yeniden yazıldıysa bu kapı da güncellenir; ölçemeyen bir "
              "kapı 'temiz' DEMEZ." % YAZMA_ADI)
        return 2
    yazma_satiri = yazmalar[0]

    ihlal = []

    # ═══ Y1 · VAR — mutabakat KOD satırında çağrılıyor ═══════════════════
    cagri_satiri = next(
        (i for i, l in kod if any(c in l for c in CAGRI)), None)
    if cagri_satiri is None:
        ihlal.append(
            "Yayın günü koşucusu ASC mutabakatını HİÇ çağırmıyor (%s). Sürüm "
            "READY_FOR_SALE, metin 0 sapma ve apple.env=production olabilir "
            "— ve raf BOŞ olabilir; gelir 0 çıkar, her kapı yeşil yanar."
            % " · ".join(CAGRI))
    else:
        # ═══ Y2 · BLOKLAYICI ═════════════════════════════════════════════
        # Blok: çağrıdan bir sonraki bölüm başlığına kadar.
        #
        # ⚠ İLK YAZIMIM KENDİ TUZAĞINA DÜŞTÜ: sınırı `kod` listesinde
        # arıyordum — ama bölüm başlıkları YORUMDUR ve o liste yorumları
        # AYIKLAMIŞTI. Sınır asla bulunamıyor, blok dosya sonuna taşıyor ve
        # kapı sonraki adımların `2>/dev/null`unu bu çağrıya yazıyordu.
        # Yanlış alarm kapıyı öldürür; sınır HAM satırlarda aranır.
        hamsatir = ham.splitlines()
        son = len(hamsatir)
        for i in range(cagri_satiri + 1, len(hamsatir)):
            if re.match(r"^#\s*──\s*\d", hamsatir[i]):
                son = i
                break
        blok = [l for i, l in kod if cagri_satiri <= i < son]
        govde = "\n".join(blok)

        if not re.search(r"^\s*exit 1\s*$", govde, re.M):
            ihlal.append(
                "Mutabakat çağrılıyor ama başarısızlığı `exit 1`e BAĞLI "
                "DEĞİL — koşan ama durdurmayan bir kapı, kapı değil süstür; "
                "satılamaz raf yine de yayına çıkar.")
        for s in SUSTURUCU:
            if s in govde:
                ihlal.append(
                    "Mutabakat çağrısı `%s` ile NÖTRLENMİŞ — hüküm yutuluyor; "
                    "'bakamadım' sessizce 'temiz' sayılır." % s)

        # ═══ Y3 · SIRA — yazmadan ÖNCE ═══════════════════════════════════
        if cagri_satiri > yazma_satiri:
            ihlal.append(
                "Mutabakat, `%s` YAZMASINDAN SONRA koşuyor (satır %d > %d). "
                "Satılamaz bir rafın önünde kapıyı açmak, sıranın kendisidir."
                % (YAZMA_ADI, cagri_satiri + 1, yazma_satiri + 1))

    if ihlal:
        print("🔴 YAYIN GÜNÜ RAFA BAKMIYOR — %d kusur" % len(ihlal))
        for i in ihlal:
            print("  ✕ " + i)
        return 1

    print("✅ YAYIN GÜNÜ RAFA BAKIYOR — ASC mutabakatı koşucuda (satır %d), "
          "bloklayıcı (`exit 1`), ve `%s` yazmasından (satır %d) ÖNCE."
          % (cagri_satiri + 1, YAZMA_ADI, yazma_satiri + 1))
    return 0


sys.exit(main())
