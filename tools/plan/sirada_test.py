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

Mutasyon reçetesi (kanıt için, elle — her biri KENDİ sınavını kırmalı):
  MS1  `anahtar`tan 4. basamak (`bayat_supheli`) silinir          ⇒ S1 🔴
  MS2  `if not yollar: return False` → `return True`              ⇒ S2 🔴
  MS3  `all(diskte(y) …)` → `any(diskte(y) …)`                    ⇒ S3 🔴
  MS4  `sec()` şüphelileri `acik` listesinden ELER                ⇒ S4 🔴
  MS5  `bayat_supheli` gövdesi `return False`                     ⇒ S5 🔴
  MS6  4. basamak 1. sıraya alınır (ağırlığın ÜSTÜNE)             ⇒ S6 🔴
  MS7  `hangi_depo` 'tek kök' kuralına döner (üç ayna → None)     ⇒ S7 🔴
  MS8  bloklu basamağı merdivenden sökülür                       ⇒ S7 🔴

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
    sirada._BLOK_ONBELLEK["CryptoHighwayIOS"] = True      # blok SAHTE kurulur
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
    # Blok KALKINCA kalem kendiliğinden öne gelir — kalıcı ceza yok
    sirada._BLOK_ONBELLEK["CryptoHighwayIOS"] = False
    hata += bekle(not sirada.bloklu_depoda(b), "blok kalkınca kalem serbest")
    sirada._BLOK_ONBELLEK.clear()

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

    print()
    if hata:
        print(f"🔴 SIRADA SINAVI: {hata} kırık")
        return 1
    print("✅ SIRADA SINAVI: 8 sınav da geçti (hayalet + bloklu depo, ikisi de SINIRLI)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
