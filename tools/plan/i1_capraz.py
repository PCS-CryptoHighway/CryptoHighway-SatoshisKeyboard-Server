#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""İ1 ÇAPRAZI — 228 referans ekranı × 131 yüzeyimiz (indeks:21.0 · TALEP-44).

İndeks bu kalemi *"planın EN BÜYÜK TEK BOŞLUĞU"* diye adlandırıyor ve
Reader'ın kendi cümlesi (TALEP-44) işi tarif ediyor: *"Bu fotoğraflardan hem
hangi tuşun nerede olduğunu analiz edeceksin hem de BİZDE EKSİK OLAN
features'ları tespit edeceksin ki sonradan authenticity içe[risinde…]"*.

═══ NİYE BUGÜNE KADAR AÇILMADI, VE NİYE ARTIK AÇILABİLİR ═══════════════════
İş 228 ekran görüntüsüne bakmak sanılıyordu ve bu deponun kayıtlı kuralı onu
imkânsız kılıyor: *"3'ten fazla `Read` çıktıyı SESSİZCE boş döndürür; ajan
boşluğa bakıp UYDURUR"* ([[feedback_goruntu_okuma_uclu]]).

ÖLÇÜM (2026-09-09): görüntülere BAKMAYA GEREK YOK. `piksel/derinlik-ham.json`
228 ekranın ANALİZİNİ zaten taşıyor ve TAM: 228/228 `okundu`, her kalemde
`yuzey` · `mod` · `nesneSayisi` · `nesneOrnekleri` · `derinlikIzi` ·
`altSistemSayisi` · `oyuncuNeYapar` · `ilerleme` · `zaman` dolu (3.538 nesne ·
1.392 alt sistem). Yani çapraz METİN × METİN yapılabilir.

═══ BU ARACIN YAPTIĞI VE YAPMADIĞI ═════════════════════════════════════════
YAPAR: 228 ekranın `nesneOrnekleri` alanından NESNE AİLESİ sözlüğü türetir,
aileleri KAÇ EKRANDA geçtiğine göre sıralar ve her ailenin MOD dağılımını
(ücretsiz · kısmen-kilitli · ödeme-arkası) EKRAN BAŞINA sayar.

YAPMAZ: "bizde var mı" sorusuna kendi cevap vermez. O soru bir YARGIDIR ve
bu deponun kayıtlı dersi metin eşleşmesini reddediyor: referans kendi adlarını
kullanır ("Milestones", "Material Exchange"), bizim adlarımız başkadır; düz
arama gürültü üretir ([[feedback_varlik_sorgusu_kordur]]). Araç yargıyı
DEFTERE yazdırır ve defteri KAPI ile zorunlu kılar.

⚠ VE İŞ "KOPYALAMA" DEĞİL: bu deponun referans analizi kuralı ilke-çıkarmadır
ve bir de KOPYALANMAYACAKLAR listesi ister. Ölçüm o listenin ne kadar gerekli
olduğunu gösteriyor: referansın en çok ödeme arkasına konan aileleri
(`soul power` · `recruit` · `speed-up items` · `packs purchased`) tam olarak
bu projenin para etiğinin YASAKLADIĞI mekaniklerdir. Defterin `YAPILMAYACAK`
kovası bu yüzden bir kaçış değil, kalemin ASIL çıktısıdır.

Kullanım:
    python3 tools/plan/i1_capraz.py            # kapı (defteri sınar)
    python3 tools/plan/i1_capraz.py --liste    # sıralı aile tablosu
    python3 tools/plan/i1_capraz.py --eksik    # hükümsüz aileleri bas
"""
import io
import json
import os
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
REFERANS = PLANS / "piksel/derinlik-ham.json"
YUZEYLER = PLANS / "piksel/yuzeyler.json"
DEFTER = PLANS / "fazlar/I1-CAPRAZ-DEFTERI.md"

# Hüküm ZORUNLU olan eşik: bir aile bu kadar EKRANDA geçiyorsa, o referansın
# omurgasındandır ve hükümsüz bırakılamaz. Eşik ÖLÇÜMDEN: 618 ailenin 420'si
# tek ekranda geçiyor (kuyruk); 4+ ekranda geçen aile sayısı yönetilebilir.
ESIK_EKRAN = 4
MIN_EKRAN = 200          # vakum: referans korpusu budanmışsa ölçme
MIN_YUZEY = 100          # vakum: kendi envanterimiz budanmışsa ölçme

DURUMLAR = {"VAR", "YOK", "YAPILMAYACAK", "YINELENEN"}


def normalize(s: str) -> str:
    """Nesne adını aileye indirger.

    ⚠ SINIR YAZILI: bu bir dil modeli değil bir sadeleştiricidir. `learn ×`
    gibi artıklar kalabilir; eşik altı kuyruk zaten hükümsüz bırakılır.
    """
    s = s.strip().lower()
    s = re.split(r"[/(·|]", s)[0].strip()
    s = re.sub(r"[×✕✖]+", " ", s)
    s = re.sub(r"[\s.:,+\-]*\d[\d\-]*\s*$", "", s)   # "challenge 22-12" → "challenge"
    s = re.sub(r"[\s.:,]+$", "", s)
    s = re.sub(r"\s+", " ", s)
    return s


def referans_sozlugu():
    """(aile → {ekran kümesi, mod sayacı}) — mod EKRAN BAŞINA sayılır.

    🔴 İLK ÖLÇÜMÜM MODU TEKRAR BAŞINA SAYDI ve "6 ekran / 9 ücretsiz" gibi
    imkânsız satırlar üretti: bir aile aynı ekranda iki kez geçebiliyor.
    Bir dağılım, saydığı BİRİMİ yanlış seçerse toplamı kendi kümesini aşar
    ([[feedback_ham_sayi_yaniltir]]).
    """
    ham = json.loads(io.open(REFERANS, encoding="utf-8").read())
    ekran = defaultdict(set)
    mod = defaultdict(Counter)
    for k in ham:
        dosya = k.get("dosya")
        m = k.get("mod", "?")
        gorulen = set()
        for n in (k.get("nesneOrnekleri") or []):
            a = normalize(str(n))
            if len(a) < 3 or a in gorulen:
                continue
            gorulen.add(a)
            ekran[a].add(dosya)
            mod[a][m] += 1
    return ham, ekran, mod


def defter_oku():
    """Defterdeki hükümler: aile → durum."""
    if not DEFTER.exists():
        return None
    hukum = {}
    for satir in DEFTER.read_text(encoding="utf-8").splitlines():
        m = re.match(r"^\|\s*`([^`]+)`\s*\|\s*([A-ZĞÜŞİÖÇ\-]+)\s*\|", satir)
        if m and m.group(2) in DURUMLAR:
            hukum[m.group(1)] = m.group(2)
    return hukum


def main() -> int:
    # ═══ VAKUM ═══════════════════════════════════════════════════════════
    for p in (REFERANS, YUZEYLER):
        if not p.exists():
            print("🔴 VAKUM: %s yok — çapraz kurulamaz." % p.name)
            return 2
    ham, ekran, mod = referans_sozlugu()
    if len(ham) < MIN_EKRAN:
        print("🔴 VAKUM: referans korpusu %d ekran (beklenen ≥%d) — budanmış."
              % (len(ham), MIN_EKRAN))
        return 2
    okunmamis = [k.get("dosya") for k in ham if not k.get("okundu")]
    if okunmamis:
        print("🔴 VAKUM: %d ekran `okundu:false` — analiz TAM DEĞİL; "
              "eksik girdiyle çapraz kurmak boşluğu kapatmaz, gizler."
              % len(okunmamis))
        return 2

    yz = json.loads(io.open(YUZEYLER, encoding="utf-8").read())
    yuzeyler = yz.get("yuzeyler") or []
    if len(yuzeyler) < MIN_YUZEY:
        print("🔴 VAKUM: kendi envanterimiz %d yüzey (beklenen ≥%d)."
              % (len(yuzeyler), MIN_YUZEY))
        return 2

    zorunlu = sorted((a for a, e in ekran.items() if len(e) >= ESIK_EKRAN),
                     key=lambda a: (-len(ekran[a]), a))

    if "--liste" in sys.argv:
        print("═══ İ1 AİLELERİ · ≥%d ekran (%d aile) ═══" % (ESIK_EKRAN, len(zorunlu)))
        print("%-34s %6s  %s" % ("aile", "ekran", "ücretsiz/kısmen/ödeme"))
        for a in zorunlu:
            m = mod[a]
            print("  %-32s %4d    %d / %d / %d"
                  % (a[:32], len(ekran[a]), m.get("ucretsiz", 0),
                     m.get("kismen-kilitli", 0), m.get("odeme-arkasi", 0)))
        return 0

    hukum = defter_oku()
    if hukum is None:
        print("🔴 DEFTER YOK — `%s` kurulmadan bu kapı bir ÇAPRAZ değildir."
              % DEFTER.name)
        print("   Referans: %d ekran · %d aile · hüküm gereken %d"
              % (len(ham), len(ekran), len(zorunlu)))
        return 1

    eksik = [a for a in zorunlu if a not in hukum]
    if "--eksik" in sys.argv:
        for a in eksik:
            print("%-34s %d ekran" % (a[:34], len(ekran[a])))
        return 0 if not eksik else 1

    if eksik:
        print("🔴 İ1 ÇAPRAZI EKSİK — %d/%d aile HÜKÜMSÜZ"
              % (len(eksik), len(zorunlu)))
        for a in eksik[:12]:
            print("   ✕ %-30s %d ekran" % (a[:30], len(ekran[a])))
        if len(eksik) > 12:
            print("   … +%d" % (len(eksik) - 12))
        print("   Bir aile referansın omurgasında (≥%d ekran) ama bizde ne "
              "olduğu YAZILI DEĞİL. 'Bilmiyoruz' ile 'bilerek yok' aynı şey "
              "değildir." % ESIK_EKRAN)
        return 1

    dagilim = Counter(hukum[a] for a in zorunlu)
    print("✅ İ1 ÇAPRAZI TAM — %d aile (≥%d ekran) hükümlü · referans %d ekran "
          "· kendi envanterimiz %d yüzey"
          % (len(zorunlu), ESIK_EKRAN, len(ham), len(yuzeyler)))
    print("   " + " · ".join("%s %d" % (d, n) for d, n in dagilim.most_common()))
    return 0


sys.exit(main())
