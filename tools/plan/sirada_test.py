#!/usr/bin/env python3
"""sirada_test.py — HAYALET İŞ SÜZGECİ'nin KENDİ sınavı (2026-09-07).

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
Ölçüm (bugün, 47 hüküm): motorun kapattığı kalemlerin **%62'si HAYALET İŞTİ**
— 21'i zaten inmişti, 13'ü gerçek işti, 11'i ölçülüp açık bırakıldı. Her
hayalet kalem bir TUR yedi. Ve sinyal ELİMDEYDİ: `bayat_avi.py` bunu ölçüyordu,
`sirada.py` onu HİÇ okumuyordu.

Süzgeç kuruldu. Ama bir süzgeç SINANMIYORSA "süzgeç var" bir iddiadır
([[feedback_varlik_sorgusu_kordur]] — doğru soru "geçiyor mu" değil
"kaç kez · nerede · hangi rolle"). Bu dosya altı şeyi ayrı ayrı sınar:

  S1 · ARKAYA DÜŞER      şüpheli kalem, her şeyi eşit temiz kalemin ARKASINDA
  S2 · ÖLÇÜLEMEZ ≠ ŞÜPHE `kapi` nesrinde yol adı yoksa kalem şüpheli SAYILMAZ
                         (yoksa nesirle yazılmış her kalem sessizce dibe iner)
  S3 · KISMEN ≠ BAYAT    iki dosyadan biri eksikse iş BİTMEMİŞTİR (`all`, `any` değil)
  S4 · GİZLEMEZ          şüpheli tek kalemse yine SEÇİLİR — süzgeç geciktirir, silmez
  S5 · CANLI SİNYAL      gerçek defterde şüpheli sayısı 0 da değil TAMAMI da değil
                         (vakum kapısı: 0 ⇒ basamak süs · tamamı ⇒ ayrım yok)
  S6 · MERDİVEN ÜSTTE    ağır şüpheli, hafif temizin ÖNÜNDE kalır — anayasanın
                         merdiveni bu basamağın ÜSTÜNDEDİR
  S7 · BLOKLU DEPO       itilemeyen depodaki kalem ARKAYA düşer (gizlenmez);
                         ve aynı dosya BİRDEN ÇOK aynada varsa AİLE tek sayılır
  S8 · KAPSAM DÜRÜSTLÜĞÜ basamağın eriştiği kalem oranı BASILIR — dar bir
                         sinyali geniş sanmak, sinyalin kendisinden pahalıdır
  S9 · DİZİNSİZ AD       `\u0060FPSCounterHUD.swift\u0060` gibi dizinsiz ad ÇÖZÜLÜR;
                         iki farklı dosyaya çözülüyorsa ATLANIR (belirsizlik
                         yanlış ölçümden iyidir). VE KOŞU HIZLI olmalı —
                         yavaş kapı, atlanan kapıya dönüşür

Mutasyon reçetesi (kanıt için, elle — her biri KENDİ sınavını kırmalı):
  MS1  `anahtar`tan 4. basamak (`bayat_supheli`) silinir          ⇒ S1 🔴
  MS2  `if not yollar: return False` → `return True`              ⇒ S2 🔴
  MS3  `all(diskte(y) …)` → `any(diskte(y) …)`                    ⇒ S3 🔴
  MS4  `sec()` şüphelileri `acik` listesinden ELER                ⇒ S4 🔴
  MS5  `bayat_supheli` gövdesi `return False`                     ⇒ S5 🔴
  MS6  4. basamak 1. sıraya alınır (ağırlığın ÜSTÜNE)             ⇒ S6 🔴
  MS7  `hangi_depo` 'tek kök' kuralına döner (üç ayna → None)     ⇒ S7 🔴
  MS8  bloklu basamağı merdivenden sökülür                       ⇒ S7 🔴
  MS9  `CIPLAK_AD` deseni sökülür (dizinsiz ad görünmez olur)    ⇒ S9 🔴
  MS10 belirsiz ad da kabul edilir (ilk eşleşme döner)           ⇒ S9 🔴

Kullanım: python3 tools/plan/sirada_test.py   (çıkış 0 = altı sınav da geçti)
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import sirada
from bayat_avi import yorumsuz_yollar

# ── sahte disk ───────────────────────────────────────────────────────────────
# Gerçek `diskte` 4 kökte `rglob` koşar (yavaş) ve sonucu MAKİNEYE bağlıdır.
# Sınav diski KENDİ kurar: böylece "geçti" makineye değil KURALA bağlı olur.
VAR = {"tools/plan/sirada.py", "tools/numbers/a_guard.py", "tests/x/b.test.ts"}


def sahte_diskte(yol):
    return "kusak-0" if yol in VAR else None


def kayit(kid, kapi="", agirlik=1, sinif=None, durum="ACIK", **ek):
    k = {"id": kid, "tur": "is", "durum": durum, "agirlik": agirlik,
         "sinif": sinif, "siddet": None, "kapi": kapi, "metin": kid,
         "kaynak": "sinav", "indeks": None}
    k.update(ek)
    return k


def bekle(kosul, ad, detay=""):
    if kosul:
        print(f"  ✅ {ad}")
        return 0
    print(f"  🔴 {ad}" + (f"\n     {detay}" if detay else ""))
    return 1


def main():
    hata = 0
    gercek_diskte = sirada.diskte
    sirada.diskte = sahte_diskte

    # ── S1 · ARKAYA DÜŞER ───────────────────────────────────────────────────
    # İki kalem HER BASAMAKTA eşit; tek fark biri hayalet-şüphelisi.
    print("S1 · şüpheli, eşdeğer temizin ARKASINA düşer")
    supheli = kayit("pk:AAA-1", kapi="nöbet: tools/numbers/a_guard.py yazılacak")
    temiz = kayit("pk:AAA-2", kapi="nöbet: tools/numbers/YOK_olan.py yazılacak")
    for giris in ([supheli, temiz], [temiz, supheli]):     # sıra bağımsız olmalı
        s = sorted(giris, key=sirada.anahtar)
        hata += bekle(s[0]["id"] == "pk:AAA-2",
                      f"temiz önce (giriş {[x['id'][-1] for x in giris]})",
                      f"gelen sıra: {[x['id'] for x in s]}")

    # ── S2 · ÖLÇÜLEMEZ ≠ ŞÜPHE ──────────────────────────────────────────────
    # `kapi` DOLU ama içinde yol adı yok. "Ölçemiyorum" ile "bitmiş" aynı şey
    # değildir; aksi hâlde nesirle yazılmış HER kalem sessizce dibe iner.
    print("S2 · yol adı YOKSA kalem şüpheli SAYILMAZ")
    nesir = kayit("pk:BBB-1", kapi="Bir nöbet yazılır ve oranı ölçer; dosya adı yok.")
    hata += bekle(not sirada.bayat_supheli(nesir), "nesir kalemi şüpheli değil")
    hata += bekle(not sirada.bayat_supheli(kayit("pk:BBB-2", kapi="")),
                  "boş kapı şüpheli değil")

    # ── S3 · KISMEN ≠ BAYAT ─────────────────────────────────────────────────
    print("S3 · dosyalardan BİRİ eksikse iş bitmemiştir")
    yarim = kayit("pk:CCC-1",
                  kapi="tools/numbers/a_guard.py + tests/x/YOK.test.ts gerekir")
    hata += bekle(not sirada.bayat_supheli(yarim), "yarım kalem şüpheli değil")
    tam = kayit("pk:CCC-2",
                kapi="tools/numbers/a_guard.py + tests/x/b.test.ts gerekir")
    hata += bekle(sirada.bayat_supheli(tam), "HEPSİ diskteyse şüpheli",
                  "iki dosya da var ama süzgeç ısırmadı — sinyal ölü")

    # ── S4 · GİZLEMEZ ───────────────────────────────────────────────────────
    # Süzgeç bir HÜKÜM değil bir SIRALAMA sinyalidir: kalem gecikir, KAYBOLMAZ.
    print("S4 · şüpheli kalem yine de SEÇİLİR (süzgeç silmez, geciktirir)")
    secim, _ = sirada.sec([supheli], 3, {}, {})
    hata += bekle([k["id"] for k in secim] == ["pk:AAA-1"],
                  "tek şüpheli kalem demete girdi", f"gelen: {secim}")

    # ── S6 · MERDİVEN ÜSTTE ─────────────────────────────────────────────────
    # Hayalet basamağı anayasanın ağırlık merdivenini EZEMEZ.
    print("S6 · ağır şüpheli, hafif temizin ÖNÜNDE kalır")
    agir_s = kayit("pk:DDD-1", agirlik=1, kapi="tools/numbers/a_guard.py")
    hafif_t = kayit("pk:DDD-2", agirlik=5, kapi="tools/numbers/YOK_olan.py")
    s = sorted([hafif_t, agir_s], key=sirada.anahtar)
    hata += bekle(s[0]["id"] == "pk:DDD-1", "ağırlık merdiveni üstte kaldı",
                  f"gelen sıra: {[x['id'] for x in s]}")

    # ── S7 · BLOKLU DEPO ────────────────────────────────────────────────────
    print("S7 · itilemeyen depodaki kalem ARKAYA düşer (gizlenmez)")
    sirada._BLOK_ONBELLEK.clear()
    sirada._BLOK_ONBELLEK[sirada.IOS_AD] = True      # blok SAHTE kurulur
    b = kayit("pk:EEE-1", kapi="nöbet: tools/numbers/yok_olan_nobet.py yazılacak")
    t = kayit("pk:EEE-2", kapi="nöbet: tools/plan/yok_olan_nobet.py yazılacak")
    hata += bekle(sirada.bloklu_depoda(b), "iOS kalemi BLOKLU sayıldı",
                  "`tools/numbers` üç aynada birden var; AİLE kuralı çalışmıyorsa "
                  "dedektör None döner ve basamak SÜS olur")
    hata += bekle(not sirada.bloklu_depoda(t), "sunucu kalemi bloklu DEĞİL")
    s7 = sorted([b, t], key=sirada.anahtar)
    hata += bekle(s7[0]["id"] == "pk:EEE-2", "çalışılabilir kalem ÖNCE",
                  f"gelen sıra: {[x['id'] for x in s7]}")
    # GİZLEMEZ: tek kalem bloklu bile olsa demete girer
    secim7, _ = sirada.sec([b], 3, {}, {})
    hata += bekle([x["id"] for x in secim7] == ["pk:EEE-1"],
                  "bloklu kalem yine de SEÇİLİR (geciktirme, gizleme değil)")
    # Tireli kanonik kök adı (IOS-inis-tmp) ANA aile sayılır; yan depo bilinen ekle ayrılır
    ana_t = {"IOS-inis-tmp", "IOS", "CryptoHighwayIOS"}
    hata += bekle(sirada._aile("IOS-inis-tmp", ana_t) == "iOS" and "IOS-inis-tmp" in ana_t,
                  "tireli kök adı ana aile sayıldı")
    hata += bekle(sirada._aile("IOS-inis-tmp-anatomi", ana_t) == "iOS"
                  and "IOS-inis-tmp-anatomi" in sirada._yan(ana_t),
                  "tireli kökün -anatomi yanı yan depo sayıldı (ana değil)")
    hata += bekle(sirada._aile("kusak-0", ana_t) == "kusak", "sunucu adı aileye karışmadı")
    # Alt depo (-anatomi) ana iOS blokuyla YARGILANMAZ; tiresiz ana ad (IOS · CryptoHighwayIOS) yargılanır
    gercek_hangi = sirada.hangi_depo
    try:
        sirada._BLOK_ONBELLEK["CryptoHighwayIOS-anatomi"] = False
        sirada.hangi_depo = lambda y: "CryptoHighwayIOS-anatomi"
        hata += bekle(not sirada.bloklu_depoda(b), "anatomi yolu ana iOS blokuyla yargılanmadı")
        for ana in (sirada.IOS_AD, "CryptoHighwayIOS"):
            sirada.hangi_depo = lambda y, ana=ana: ana
            hata += bekle(sirada.bloklu_depoda(b), f"tiresiz ana ad ({ana}) iOS blokuyla yargılandı")
    finally:
        sirada.hangi_depo = gercek_hangi
        sirada._BLOK_ONBELLEK.pop("CryptoHighwayIOS-anatomi", None)
    # Blok KALKINCA kalem kendiliğinden öne gelir — kalıcı ceza yok
    sirada._BLOK_ONBELLEK[sirada.IOS_AD] = False
    hata += bekle(not sirada.bloklu_depoda(b), "blok kalkınca kalem serbest")
    sirada._BLOK_ONBELLEK.clear()

    # ── S9 · DİZİNSİZ AD ────────────────────────────────────────────────────
    # 🔴 Bu sınav bir ÖLÇÜMDEN doğdu: bir demetin BEŞ kalemi de BAYAT çıktı ve
    # süzgeç hiçbirini arkaya atmamıştı. Sebep tek — kalemler dosyayı DİZİNSİZ
    # anıyordu (`FPSCounterHUD.swift`), çözücü ise dizin öneki ŞART koşuyordu.
    print("S9 · dizinsiz ad çözülür; BELİRSİZ olan atlanır")
    import bayat_avi
    gercek_ix = bayat_avi._AD_INDEKSI
    bayat_avi._AD_INDEKSI = {
        "TekDosya.swift": {"CryptoHighway/View/TekDosya.swift"},
        "Ikili.swift": {"A/Ikili.swift", "B/Ikili.swift"},   # BELİRSİZ
    }
    try:
        cozulen = bayat_avi.yorumsuz_yollar("`TekDosya.swift`'e alan ekle")
        hata += bekle(cozulen == ["CryptoHighway/View/TekDosya.swift"],
                      "dizinsiz ad TEK dosyaya çözüldü", f"gelen: {cozulen}")
        belirsiz = bayat_avi.yorumsuz_yollar("`Ikili.swift` düzeltilecek")
        hata += bekle(belirsiz == [], "BELİRSİZ ad ATLANDI (yanlış ölçüm yok)",
                      f"gelen: {belirsiz}")
        # Ters tırnaksız serbest metinden ad AVLANMAZ — yanlış alarm yasağı.
        serbest = bayat_avi.yorumsuz_yollar("TekDosya.swift diye bir şey")
        hata += bekle(serbest == [], "ters tırnaksız ad avlanmaz",
                      f"gelen: {serbest}")
    finally:
        bayat_avi._AD_INDEKSI = gercek_ix


    # ── S8 · KAPSAM DÜRÜSTLÜĞÜ ──────────────────────────────────────────────
    # Bu basamak DAR: açık kalemlerin yalnız küçük bir kısmı `kapi` nesrinde
    # yol adı taşır. Dar bir sinyali geniş sanmak, sinyalin kendisinden
    # pahalıdır — o yüzden oran ÖLÇÜLÜR ve BASILIR, iddia edilmez.
    print("S8 · basamağın ERİŞTİĞİ kalem oranı ölçülür")

    # ── S5 · CANLI SİNYAL (vakum kapısı) ────────────────────────────────────
    # Buraya kadar her şey SAHTE diskte koştu. Bu sınav GERÇEK defteri ve
    # GERÇEK diski kullanır: sinyal canlı veride ayrım yapmıyorsa basamak süstür.
    # [[feedback_vakum_basari]] — boş kümede her iddia doğrudur.
    print("S5 · gerçek defterde sinyal AYRIM yapıyor mu (vakum kapısı)")
    sirada.diskte = gercek_diskte
    try:
        kayitlar = sirada.oku()
    except Exception as e:                                   # defter yoksa sınav KÖRDÜR
        return bekle(False, "defter okunamadı", str(e)) + hata
    acik = [k for k in kayitlar if k["tur"] == "is" and k["durum"] == "ACIK"]
    sup = [k for k in acik if sirada.bayat_supheli(k)]
    yollu = [k for k in acik if yorumsuz_yollar(k.get("kapi") or "")]
    print(f"     açık kalem {len(acik)} · hayalet-şüphelisi {len(sup)} · "
          f"yol adı taşıyan {len(yollu)} (%{100*len(yollu)/max(1,len(acik)):.1f})")
    hata += bekle(len(acik) >= 50, "defter dolu (açık kalem ≥ 50)")
    hata += bekle(len(sup) > 0, "sinyal ÖLÜ DEĞİL (şüpheli > 0)",
                  "hiçbir kalem şüpheli çıkmadı — basamak hiç ısırmıyor")
    hata += bekle(len(sup) < len(acik), "sinyal AYRIM yapıyor (hepsi değil)",
                  "tüm kalemler şüpheli — basamak hiçbir şeyi ayırmıyor")

    # ── S9b · HIZ — yavaş kapı, ATLANAN kapıya dönüşür ──────────────────────
    # 🔴 ÖLÇÜLDÜ: ad indeksi kurulmadan önce tek `sirada.py` koşusu
    # **6 dk 24 sn** sürüyordu (`diskte()` her yol için 4 kökte `rglob`).
    # Bu kapı her MOTOR TURU'nda koşuyor; o hızda atlanmaya başlardı ve
    # atlanan bir kapı ARTIK YOKTUR (`nobetler.sh` 33 sn → 7 sn dersi).
    import time as _t
    t0 = _t.time()
    for k in acik:
        sirada.bayat_supheli(k)
    gecen = _t.time() - t0
    print(f"     {len(acik)} kalem tarandı: {gecen:.2f} sn")
    hata += bekle(gecen < 10.0, "defter taraması 10 sn altında",
                  f"{gecen:.1f} sn — kapı atlanır hâle geliyor, indeks kırık olabilir")

    # ── S10 · BAYAT İŞARETİ ÜÇ HÂLİ AYIRIR ────────────────────────────────
    # 🔴 NİYE VAR — ÖLÇÜLDÜ (2026-09-08): bugün kapatılan 99 kalemin 58'i
    # (%59) ZATEN BİTMİŞTİ. Sinyal VARDI ve sıralamada kullanılıyordu ama
    # DEMET ÇIKTISINDA BASILMIYORDU; üst üste dört kalem böyle geldi.
    # Ve o 58 hayaletin 28'inin `kapi` alanı BOŞ — yani sinyal onları
    # YAPISAL OLARAK göremiyor. Bugüne dek "göremedim" ile "temiz buldum"
    # AYNI görünüyordu ([[feedback_vakum_basari]]).
    # Bu sınav ÜÇ HÂLİN DE AYRI yazıldığını çiviler.
    supheli_k = kayit("s10:supheli", kapi="`tools/plan/sirada.py`")
    # ⚠ İKİNCİ YOL GERÇEK BİR ŞEKİLDE olmalı: ilk yazımda `yok/olmayan.ts`
    # yazdım ve çözücü onu YOL SAYMADI (1/1 çıktı) — yani sınav kendi
    # fixture'ıyla yanıldı. Şekil tanınmayan bir yol, YOK sayılan bir yol
    # değildir ([[feedback_vakum_basari]]).
    temiz_k = kayit("s10:temiz",
                    kapi="`tools/plan/sirada.py` · `tools/plan/olmayan_xyz.py`")
    korr_k = kayit("s10:olculemez", kapi="")

    i_s = sirada.bayat_isareti(supheli_k)
    i_t = sirada.bayat_isareti(temiz_k)
    i_k = sirada.bayat_isareti(korr_k)

    hata += bekle("BAYAT ŞÜPHESİ" in i_s, "S10a: tüm yolları diskte olan kalem ŞÜPHELİ", i_s)
    hata += bekle("ÖLÇÜLEMEDİ" in i_k, "S10b: `kapi` BOŞ olan kalem ÖLÇÜLEMEDİ der", i_k)
    hata += bekle("ÖLÇÜLEMEDİ" not in i_t and "BAYAT ŞÜPHESİ" not in i_t,
                  "S10c: kısmen diskte olan kalem ŞÜPHELİ DE ÖLÇÜLEMEZ DE değil", i_t)
    # 🔴 ASIL İDDİA: üç hâl BİRBİRİNDEN AYRI. İkisi aynı dizeye düşerse
    # kapı "bir şey ölçüyor" gibi görünür ama körlüğü gizler.
    hata += bekle(len({i_s, i_t, i_k}) == 3,
                  "S10d: üç hâl de FARKLI metin üretir (körlük gizlenmez)",
                  f"{i_s!r} · {i_t!r} · {i_k!r}")

    print()
    if hata:
        print(f"🔴 SIRADA SINAVI: {hata} kırık")
        return 1
    print("✅ SIRADA SINAVI: 14 sınav da geçti "
          "(hayalet · bloklu depo · dizinsiz ad · HIZ · BAYAT İŞARETİ)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
