#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""İ1 ÇAPRAZI — *"oyuncu ne yapar?"* (indeks:21.0 · TALEP-44).

İndeks bu kalemi *"planın EN BÜYÜK TEK BOŞLUĞU"* diye adlandırıyor ve Reader'ın
kendi cümlesi (TALEP-44) işi tarif ediyor: *"Bu fotoğraflardan hem hangi tuşun
nerede olduğunu analiz edeceksin hem de BİZDE EKSİK OLAN features'ları tespit
edeceksin ki sonradan authenticity içe[risinde…]"*.

═══ 🔴 EKSEN BİR KEZ DEĞİŞTİ — VE DEĞİŞTİREN SORU READER'INDI ══════════════
Bu kapının İLK sürümü YANLIŞ EKSENDEYDİ. Referansın `nesneOrnekleri` alanından
NESNE aileleri türetiyor, onları bizim `yuzeyler.json`daki `an` alanıyla
(oyuncu orada ne ANLIYOR) karşılaştırmayı öneriyordu. Yani bir tarafın
NESNELERİNİ öbür tarafın ANLAMIYLA ölçüyordu.

Reader tek cümleyle düzeltti: *"bunu söyledin iyi dedin. **oyuncu ne yapar?**"*

Referansın kaydında zaten doğru alan vardı: `oyuncuNeYapar`. Anlamak bir eksen
değil bir SONUÇTUR; eksen FİİLDİR. Çapraz yeniden kuruldu ve defter artık
fiil ailelerini taşıyor.

═══ BU KAPININ YAPTIĞI ═════════════════════════════════════════════════════
Kapı çaprazı KENDİ KURMAZ — kuramaz da: 228 ekranın fiil çıkarımı ve bizim
tarafın eylem envanteri çok-ajanlı bir okumadır ve yargı içerir. Kapı o
yargının DEFTERE yazıldığını ve defterin BOZULMADIĞINI sınar.

⚠ Ve "bizde var mı" sorusunun cevabını metin eşleşmesiyle ARAMAZ: referans
kendi adlarını kullanır ("Milestones", "Material Exchange"), bizim adlarımız
başkadır; düz arama gürültü üretir ([[feedback_varlik_sorgusu_kordur]]).

═══ İŞ "KOPYALAMA" DEĞİL ═══════════════════════════════════════════════════
Bu deponun referans analizi kuralı ilke-çıkarmadır ve bir de KOPYALANMAYACAKLAR
listesi ister. Ölçüm o listenin ne kadar gerekli olduğunu gösterdi: reddedilen
üç fiilin üçü de aynı iki kaldıracı satıyor — *para → şans* ve *para → zaman*.
`YAPILMAYACAK` kovası bu yüzden bir kaçış değil, kalemin ASIL çıktısıdır. Ve
kapı o kovaya gerekçe ZORUNLU kılar (Y5): anayasadan gelmeyen bir ret, iş
kaçırmaktır.

Kullanım:
    python3 tools/plan/i1_capraz.py            # kapı
    python3 tools/plan/i1_capraz.py --liste    # defterin özeti
    python3 tools/plan/i1_capraz.py --eksik    # kusurlu hükümleri bas
"""
import io
import json
import os
import re
import sys
from collections import Counter
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
REFERANS = PLANS / "piksel/derinlik-ham.json"
YUZEYLER = PLANS / "piksel/yuzeyler.json"
DEFTER = PLANS / "fazlar/I1-CAPRAZ-DEFTERI.md"

MIN_EKRAN = 200          # vakum: referans korpusu budanmışsa ölçme
MIN_YUZEY = 100          # vakum: kendi envanterimiz budanmışsa ölçme

# ── KAPSAM MANDALI ─────────────────────────────────────────────────────────
# Ölçüm (2026-09-09, çok-ajanlı koşu): 228 ekrandan 149 fiil ailesi çıktı,
# tekilleştirme sonrası 133. Bu sayı bir HEDEF değil bir GERİ GİDİŞ ALARMI:
# defter yeniden üretilir ve kapsam DÜŞERSE kapı kırılır. Düşürmek serbesttir
# ama AYNI commit'te gerekçesiyle — taban bir SAYI değil bir DEFTERDİR.
MIN_AILE = 133

DURUMLAR = {"VAR", "KISMEN", "YOK", "YAPILMAYACAK"}
KAZANIM_ISTEYEN = {"KISMEN", "YOK"}

# Y5 — `YAPILMAYACAK` gerekçesi anayasaya DAYANMALI. Sözlük dar tutuldu:
# geniş bir sezgi ("kötü", "uygun değil") her reddi meşrulaştırırdı.
ANAYASA_JETONLARI = (
    "loot box", "loot-box", "gacha", "rastgele", "kıtlık", "whale",
    "pay-to-win", "p1x satılmaz", "skor satın", "zorluk sat", "erteleme",
    "para → şans", "para → zaman", "sahte",
)

MIN_GEREKCE = 40         # gerekçe bir CÜMLE olmalı; "yok" bir gerekçe değil


def defter_oku():
    """Defterdeki hükümler — `### `aile` — DURUM` bloklarından."""
    if not DEFTER.exists():
        return None
    ham = DEFTER.read_text(encoding="utf-8")
    # Sentez bölümü hüküm değil; kapının kapsamı dışında.
    govde = ham.split("\n## SENTEZ")[0]
    bloklar = re.split(r"\n### ", govde)[1:]
    hukumler = []
    for b in bloklar:
        bas = b.splitlines()[0]
        m = re.match(r"`([^`]+)`\s*—\s*([A-ZĞÜŞİÖÇ]+)\s*$", bas.strip())
        if not m:
            hukumler.append({"aile": bas.strip()[:40], "durum": None})
            continue
        # 🔴 İLK SÜRÜM SATIR SONUNU AŞIYORDU. Desen `\s*(.+)` idi ve `\s*`
        # SATIR SONUNU da yutuyor: boş bırakılmış bir `**Kanıt:**` alanı,
        # bir SONRAKİ satırın metnini kanıt sanıyordu. Mutasyon (MI6) kanıtı
        # sildi ve kapı YEŞİL KALDI — yasa vardı, ısırmıyordu.
        # Artık alan KENDİ SATIRINDA aranır: yatay boşluk (`[^\S\n]`) evet,
        # satır sonu HAYIR.
        alan = lambda ad: (re.search(r"\*\*%s[^:\n]*:\*\*[^\S\n]*([^\n]+)" % ad, b)
                           or [None, ""])[1].strip()
        hukumler.append({
            "aile": m.group(1),
            "durum": m.group(2),
            "fiil": alan("Oyuncu ne yapar"),
            "gerekce": alan("Hüküm"),
            "kanit": alan("Kanıt"),
            "kazanim": alan("Kazanım yolu"),
        })
    return hukumler


def kusurlar(hukumler):
    """Her hükmü BEŞ yasaya karşı sınar."""
    ihlal = []
    for h in hukumler:
        ad = h["aile"]
        if h["durum"] not in DURUMLAR:
            ihlal.append("Y2 `%s` durumu sözlük DIŞI: %s" % (ad, h["durum"]))
            continue
        # Y3 — eksen fiildir; fiilsiz hüküm yanlış eksendedir.
        if not h.get("fiil"):
            ihlal.append("Y3 `%s` FİİLSİZ — 'oyuncu ne yapar' yazılmamış" % ad)
        if len(h.get("gerekce") or "") < MIN_GEREKCE:
            ihlal.append("Y2 `%s` gerekçesi bir cümle değil" % ad)
        # Y7 — kanıtsız hüküm bir iddiadır.
        if not h.get("kanit"):
            ihlal.append("Y7 `%s` KANITSIZ" % ad)
        # Y4 — boşluk KAZANIMLA kapatılır; satış istisnadır.
        if h["durum"] in KAZANIM_ISTEYEN and not h.get("kazanim"):
            ihlal.append("Y4 `%s` (%s) KAZANIM YOLU yazılmamış" % (ad, h["durum"]))
        # Y5 — ret anayasadan gelmeli.
        if h["durum"] == "YAPILMAYACAK":
            metin = (h.get("gerekce") or "").lower()
            if not any(j in metin for j in ANAYASA_JETONLARI):
                ihlal.append("Y5 `%s` reddi ANAYASAYA dayanmıyor — iş kaçırma "
                             "ile ayırt edilemez" % ad)
    return ihlal


def main() -> int:
    # ═══ Y1 · VAKUM ══════════════════════════════════════════════════════
    for p in (REFERANS, YUZEYLER):
        if not p.exists():
            print("🔴 VAKUM: %s yok — çapraz kurulamaz." % p.name)
            return 2
    ham = json.loads(io.open(REFERANS, encoding="utf-8").read())
    if len(ham) < MIN_EKRAN:
        print("🔴 VAKUM: referans korpusu %d ekran (beklenen ≥%d) — budanmış."
              % (len(ham), MIN_EKRAN))
        return 2
    okunmamis = [k.get("dosya") for k in ham if not k.get("okundu")]
    if okunmamis:
        print("🔴 VAKUM: %d ekran `okundu:false` — analiz TAM DEĞİL; eksik "
              "girdiyle çapraz kurmak boşluğu kapatmaz, GİZLER." % len(okunmamis))
        return 2

    yz = json.loads(io.open(YUZEYLER, encoding="utf-8").read())
    yuzeyler = yz.get("yuzeyler") or []
    if len(yuzeyler) < MIN_YUZEY:
        print("🔴 VAKUM: kendi envanterimiz %d yüzey (beklenen ≥%d)."
              % (len(yuzeyler), MIN_YUZEY))
        return 2

    # `oyuncuNeYapar` bu çaprazın EKSENİ — boşsa eksen yok demektir.
    fiilsiz = [k.get("dosya") for k in ham if not (k.get("oyuncuNeYapar") or "").strip()]
    if fiilsiz:
        print("🔴 VAKUM: %d ekranda `oyuncuNeYapar` BOŞ — çaprazın ekseni bu "
              "alandır, boşken kurulan çapraz `an` eksenine geri düşer."
              % len(fiilsiz))
        return 2

    hukumler = defter_oku()
    if hukumler is None:
        print("🔴 DEFTER YOK — `%s` kurulmadan bu kapı bir ÇAPRAZ değildir."
              % DEFTER.name)
        print("   Referans %d ekran · kendi envanterimiz %d yüzey."
              % (len(ham), len(yuzeyler)))
        return 1

    ihlal = kusurlar(hukumler)
    dagilim = Counter(h["durum"] for h in hukumler)

    if "--liste" in sys.argv:
        print("═══ İ1 DEFTERİ · %d aile ═══" % len(hukumler))
        for durum in ("VAR", "KISMEN", "YOK", "YAPILMAYACAK"):
            print("  %-14s %d" % (durum, dagilim.get(durum, 0)))
        print("\n  YOK / YAPILMAYACAK olanlar:")
        for h in hukumler:
            if h["durum"] in ("YOK", "YAPILMAYACAK"):
                print("   %-14s %-28s %s" % (h["durum"], h["aile"][:28],
                                             (h.get("fiil") or "")[:60]))
        return 0

    if "--eksik" in sys.argv:
        for s in ihlal:
            print(" ", s)
        return 0 if not ihlal else 1

    # ═══ Y6 · KAPSAM MANDALI ═════════════════════════════════════════════
    if len(hukumler) < MIN_AILE:
        print("🔴 KAPSAM DÜŞTÜ — defterde %d aile var, taban %d."
              % (len(hukumler), MIN_AILE))
        print("   Bir mandal '<' ile kendi düşüşünü saklamaz: kapsam düşecekse")
        print("   AYNI commit'te gerekçesiyle düşürülür.")
        return 1

    if ihlal:
        print("🔴 İ1 DEFTERİ KUSURLU — %d ihlal" % len(ihlal))
        for s in ihlal[:12]:
            print("   ✕", s)
        if len(ihlal) > 12:
            print("   … +%d" % (len(ihlal) - 12))
        return 1

    print("✅ İ1 ÇAPRAZI TAM — %d fiil ailesi hükümlü · referans %d ekran "
          "(hepsi `oyuncuNeYapar` dolu) · kendi envanterimiz %d yüzey"
          % (len(hukumler), len(ham), len(yuzeyler)))
    print("   " + " · ".join("%s %d" % (d, n) for d, n in dagilim.most_common()))
    return 0


sys.exit(main())
