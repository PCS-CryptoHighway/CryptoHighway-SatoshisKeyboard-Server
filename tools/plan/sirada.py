#!/usr/bin/env python3
"""
sirada.py — SIRADAKİ İŞİ BEN DEĞİL BU SCRIPT SEÇER (2026-09-07).

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
Reader: *"duruyorsun sürekli **kafana göre**"*. Ölçtüm ve **haklıydı**:
`00-INDEKS.md`'nin sütunları `alt-faz | ad | durum | kanıt | kaynak` — bir
AĞIRLIK SÜTUNU YOK. Anayasanın merdiveni (1 sessiz kayıp … 6 cila) hiçbir
yerde makine-okunur değildi, dolayısıyla her turda sıradaki işi **ben**
seçtim ve imleç satırına "ağırlık merdiveniyle seçildi" yazdım — o merdiveni
her seferinde kafamda kurarak.

Bu script o seçimi **elimden alır**. `--neden` kararın gerekçesini basar.

═══ SEÇİMİN SONUCU DA ÖLÇÜLDÜ — VE MOTORUN ASIL SEBEBİ BUDUR ═══════════════
27 fazın **0'ı** %100. 375 alt-fazın 88'i bitti, **264'ü hiç dokunulmadı**.
Bitirdiğim 88 kalemin **57'si yalnız İKİ fazdan** (F20 sessiz kayıp avı +
F25 rekabet) — yani kendi seçtiğim iki fazı kazdım. **17 faz TAM SIFIR**,
aralarında F26 tasarım ekleri (46), F04 merdiven/streak (19), F24 görsel (11)
— hepsi oyuncunun GÖRDÜĞÜ fazlar.

⇒ Ağırlık merdivenine uymak TEK BAŞINA yetmez: en ağır kalemler de aynı
fazda toplanabilir. O yüzden iki çivi daha var:

  **AÇLIK KURALI** — `bitti=0` olan faz varken, demetin en az bir kalemi
  oradan gelir. Bir faz tek kalem bile almadan başka fazın 30. kalemi
  seçilemez. "F20'yi kazmaya devam et" MEKANİK OLARAK imkânsız olur.

  **OYUN ÇİVİSİ** — son 26 iOS commit'inde en çok dokunulan dizin
  `tools/numbers` (15) ve `View/` altında TEK dosya yok: atölyeyi inşa
  ettim, oyunu değil. Alet(5)/cila(6) merdivenin dibindedir ve demette
  oyuncu-görünür kalem varken alet kalemi öne geçemez.

═══ SIRALAMA — ANAYASANIN MERDİVENİ, KODA ÇİVİLİ ═══════════════════════════
    1. ağırlık ASC          (1 sessiz kayıp … 6 cila · null EN SONA)
    2. paraya yakınlık      (ekonomi/compliance sınıfı öne)
    3. kanıt borcu          (YAPILDI ama kanıtsız = iddia doğruluğu borcu)
    4. şiddet               (kritik>yüksek>orta>düşük · talepte tekrar sayısı)
    5. kaynak sırası        (Reader'ın kendi cümlesi > türetilmiş kalem)
    6. id                   (determinizm — aynı girdi aynı çıktı)

`PARK-*` olan hiçbir kalem seçilmez: motor DURMAZ, GEÇER.
`DAIMI` olan da seçilmez — ama GİZLENMEZ: her çıktının TEPESİNDE
banner olarak basılır. Daimî bir talep bir iş değil bir YASADIR;
kuyruğun maddesi olmaktan çıkıp kuyruğun üstündeki kural olur.
"""
import argparse, json, os, re, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from indeks_kapisi import oku_indeks
# 🔴 HAYALET İŞ SÜZGECİ — `bayat_avi`nin yol çözücüsü İÇE AKTARILIR, kopyalanmaz.
from bayat_avi import diskte, yorumsuz_yollar, KOKLER
from ios_koku import ios_koku, ios_kardes  # #419
IOS_AD = ios_koku().name      # iOS depo ailesinin kanonik adı
# Ana aile: kanonik ad (TİRELİ olabilir: `IOS-inis-tmp`), kardeş `IOS` ve kullanıcının
# kendi `CryptoHighwayIOS`. Yan depo = ana adlardan birinin BİLİNEN eki (-gorsel/-anatomi)
# ya da CHW_IOS_<EK>_KOK ile verilenin adı. Tireye değil bilinen eke bakılır.
_ANA = {IOS_AD, "IOS", "CryptoHighwayIOS"}
_EKLER = ("gorsel", "anatomi")


def _yan(ana=None) -> set:
    ana = _ANA if ana is None else ana
    return {f"{a}-{e}" for a in ana for e in _EKLER} | {ios_kardes(e).name for e in _EKLER}


def _aile(ad: str, ana=None) -> str:
    ana = _ANA if ana is None else ana
    if ad in ana or ad in _yan(ana):
        return "iOS"
    return ad.split("-")[0]


PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
DEFTER = PLANS / "is-defteri.jsonl"
IDX = PLANS / "fazlar/00-INDEKS.md"

# Kaynak önceliği: Reader'ın KENDİ cümlesi en üstte. Türetilmiş kalem en altta.
KAYNAK_SIRA = {"talep": 0, "pk": 1, "indeks": 2, "env": 3, "kapi": 4,
               "pnueli": 5, "yuzey": 6, "icerik": 7, "ryu": 8,
               "derinlik": 9, "gerek": 10, "gerekham": 11}
SIDDET_SIRA = {"kritik": 0, "yuksek": 1, "orta": 2, "dusuk": 3}
# Paraya yakınlık — anayasanın 3. basamağı. Sınıf adları veride yazılı.
PARA_SINIFLARI = {"ekonomi", "compliance"}
# Oyuncu-görünür sınıflar: oyuncunun EKRANINDA karşılığı olan iş.
OYUN_SINIFLARI = {"gorsel", "dil", "doktrin", "ekonomi"}


def oku():
    if not DEFTER.exists():
        sys.exit(f"🔴 defter yok: {DEFTER} — önce `defter_kur.py --yaz`")
    k = [json.loads(l) for l in DEFTER.read_text(encoding="utf-8").splitlines() if l.strip()]
    if not k:
        sys.exit("🔴 defter BOŞ — boş kümede her iddia doğrudur, seçim yapılamaz")
    return k


def siddet_sira(v):
    if v is None:
        return 9
    s = str(v).lower()
    if s in SIDDET_SIRA:
        return SIDDET_SIRA[s]
    if s.isdigit():           # talepte `tekrar` = Reader kaç kez söyledi
        return max(0, 5 - min(5, int(s)))
    return 8


def bayat_supheli(k) -> bool:
    """Kalemin ADIYLA andığı dosyaların HEPSİ diskte mi — yani iş ZATEN inmiş mi?

    🔴 NİYE VAR — ÖLÇÜLDÜ (2026-09-07): `defter-hukumleri.jsonl`deki 34
    kapanışın **21'i BAYATTI** — yani **%62'si hayalet işti.** Motor her tur
    ölçüm yapıp "bu zaten yapılmış" diye kapatıyordu; gerçek iş turların
    üçte birinden azını alıyordu.

    `bayat_avi.py` bunu ZATEN ölçüyordu (165 açık PK'nın %34'ü bayat-şüphesi)
    ama `sirada.py` onu HİÇ okumuyordu — iki alet aynı defteri paylaşmıyordu.
    Bu fonksiyon o boşluğu kapatır ve çözücüyü İÇE AKTARIR (ikinci kopya YOK).

    ⚠ Bu bir HÜKÜM DEĞİL bir SIRALAMA SİNYALİDİR. "Adı geçen nöbet diskte var"
    o nöbetin kuralı ölçtüğü anlamına gelmez ([[feedback_arac_kapsami]]);
    kalem GİZLENMEZ, yalnız temiz kalemlerin ARKASINA düşer ve `--bayat` kipiyle
    toplu doğrulanır. Bugün 21 kez elle yaptığım şey artık toplu yapılabilir.
    """
    yollar = yorumsuz_yollar(k.get("kapi") or "")
    if not yollar:
        return False           # yol adı yoksa ölçülemez — şüpheli SAYILMAZ
    return all(diskte(y) for y in yollar)


def bayat_isareti(k) -> str:
    """Kalemin bayatlık DURUMU — ve 'ölçemedim' ile 'şüphe yok' AYRI yazılır.

    🔴 NİYE VAR — ÖLÇÜLDÜ (2026-09-08): bugün kapatılan 99 kalemin **58'i
    (%59) ZATEN BİTMİŞTİ.** Sinyal (`bayat_supheli`) VARDI ve SIRALAMADA
    kullanılıyordu — ama DEMET ÇIKTISINDA HİÇ BASILMIYORDU. Yani kalem elime
    geldiğinde bayat olup olmadığını bilmiyordum; kodu soğuk okuyup on dakika
    sonra keşfediyordum. Üst üste DÖRT kalem böyle geldi (PK-guvenlik-01 ·
    PK-gorsel-26 · PK-guvenlik-04 · PK-guvenlik-05).

    🔴 VE ASIL YAPISAL BOŞLUK: o 58 hayaletin **28'inin `kapi` alanı BOŞ**,
    yani mevcut sinyal onları YAPISAL OLARAK göremiyor. Bugüne dek o hâl
    "şüphe yok" ile AYNI görünüyordu — aracın ölçememesi, ölçüp temiz bulması
    ile aynı şekle sahipti ([[feedback_vakum_basari]]). Artık AYRI yazılır.

    ⚠ ÖLÇÜLDÜ VE REDDEDİLDİ — İKİNCİ BİR SİNYAL DENENDİ, ÇÜRÜDÜ: "kalemin
    KİMLİĞİ kodda damgalı mı" (bu depoda kapanış gerekçeleri koda kimlikle
    yazılır). Kesinliği ölçüldü: motor araçları dahilken %55, çıkarıldığında
    **%46** — yazı-turadan kötü. Sebep: kimlik kodda GEÇMESİ 'iş yapılmış'
    değil 'kaleme DOKUNULMUŞ' demek; temiz kalemlerde bile %79 damga var.
    Sinyal GÖNDERİLMEDİ ve gerekçesi buraya yazıldı ki bir dahaki sefere
    yeniden denenmesin.
    """
    yollar = yorumsuz_yollar(k.get("kapi") or "")
    if not yollar:
        return "⚠ BAYAT ÖLÇÜLEMEDİ (kapı yolu yok — ÖNCE ELLE ÖLÇ)"
    var = sum(1 for y in yollar if diskte(y))
    if var == len(yollar):
        return f"🔴 BAYAT ŞÜPHESİ ({var}/{len(yollar)} yol diskte — ÖNCE ÖLÇ)"
    return f"· bayat değil ({var}/{len(yollar)} yol diskte)"


# 🔴 BLOKLU DEPO — motor kendi kuyruğunu tıkıyordu (2026-09-07, ölçüldü).
# iOS deposu bugün İTİLEMEZ hâle geldi: `build_borcu_guard` SIRA İHLALİ veriyor
# (build TestFlight'a gitti, TELEFONA kurulmadı) ve pre-push kancası push'u
# reddediyor. Sıralayıcı bunu BİLMİYORDU ve arka arkaya iki demetin TAMAMI iOS
# kalemi geldi — hiçbiri kapatılamazdı. "Park et, sıradakine geç" bir KURALDI
# ama motor onu UYGULAYAMIYORDU, çünkü sıradakini de aynı depodan seçiyordu.
#
# ⚠ GİZLEME DEĞİL GECİKTİRME — hayalet süzgeciyle aynı sınır: kalem KAYBOLMAZ,
#   yalnız çalışılabilir kalemlerin ARKASINA düşer ve blok kalkınca kendiliğinden
#   öne gelir. Ağırlık merdiveni bu basamağın ÜSTÜNDE kalır.
# ⚠ ÖLÇÜLEMEZSE BLOKLU SAYILMAZ: `kapi` nesrinde yol adı yoksa kalem hangi
#   depoya ait bilinemez ve dokunulmaz (S2 ile aynı kural).
_BLOK_ONBELLEK = {}


def depo_bloklu(kok_adi: str) -> bool:
    """`kok_adi` deposu ŞU AN itilebilir mi — ölçülür, varsayılmaz."""
    if kok_adi in _BLOK_ONBELLEK:
        return _BLOK_ONBELLEK[kok_adi]
    import subprocess
    kok = next((k for k in KOKLER if k.name == kok_adi), ios_koku().parent / kok_adi)
    nobet = kok / "tools/numbers/build_borcu_guard.py"
    if not nobet.exists():
        _BLOK_ONBELLEK[kok_adi] = False       # ölçemiyorsak bloklu SAYMA
        return False
    try:
        r = subprocess.run([sys.executable, str(nobet)], cwd=str(kok),
                           capture_output=True, text=True, timeout=120)
        _BLOK_ONBELLEK[kok_adi] = r.returncode != 0
    except Exception:
        _BLOK_ONBELLEK[kok_adi] = False       # araç düştüyse kalem cezalanmaz
    return _BLOK_ONBELLEK[kok_adi]


def hangi_depo(yol: str):
    """Bu yol HANGİ depoya ait — dosya henüz YOKSA bile.

    🔴 İLK HÂLİM KÖRDÜ: yalnız `diskte(yol)` soruyordu, yani dosya VARSA depo
    biliniyordu. Ama açık kalemlerin çoğu HENÜZ YAZILMAMIŞ bir nöbeti adıyla
    anıyor (`tools/numbers/zero_law_envanter_guard.py`) — tam da bloklu depoda
    çalışılacak kalemler. Sonuç: dedektör hiçbir kalemi bloklu bulamadı ve
    basamak SÜS oldu.
    ⇒ Dosya yoksa EN DERİN VAR OLAN ATASI ölçülür. `tools/numbers/` yalnız
      iOS'ta, `tools/plan/` yalnız sunucuda vardır — bu bir tahmin değil,
      diskten okunan bir ayrımdır.
    """
    from pathlib import PurePosixPath
    kok_adi = diskte(yol)
    if kok_adi:
        return kok_adi.split("~")[0]
    parcalar = PurePosixPath(yol).parts
    for kesme in range(len(parcalar) - 1, 0, -1):
        ata = "/".join(parcalar[:kesme])
        bulunanlar = [k.name for k in KOKLER if (k / ata).is_dir()]
        if not bulunanlar:
            continue
        # 🔴 "TEK KÖK" KURALI ELENDİ VE SEBEBİ ÖLÇÜLDÜ: `tools/numbers` ÜÇ
        # kökte birden var (iOS · -gorsel · -anatomi) — ama üçü de
        # AYNI PROJENİN aynalarıdır. "Birden fazla kök → ayırt edilemez" demek
        # dedektörü SÜSE çeviriyordu (hiçbir kalem bloklu bulunamadı).
        # Doğru soru: eşleşen köklerin hepsi AYNI DEPO AİLESİNDEN mi?
        aileler = {_aile(k) for k in bulunanlar}
        if len(aileler) == 1:
            return sorted(bulunanlar, key=lambda k: (k not in _ANA, k))[0]   # ana ad önce (tabanda da ilk sıraydı)
        return None                        # gerçekten iki AYRI depo → ayırt edilemez
    return None


def bloklu_depoda(k) -> bool:
    """Kalemin adıyla andığı dosyalar BLOKLU bir depoda mı?"""
    for y in yorumsuz_yollar(k.get("kapi") or ""):
        depo = hangi_depo(y)
        if depo and _aile(depo) == "iOS":
            # Yalnız TİRESİZ ana adlar kanonik IOS_AD'ye eşlenir; -gorsel/-anatomi
            # kendi adıyla yargılanır (ana iOS blokuyla cezalanmaz).
            return depo_bloklu(IOS_AD if depo in _ANA else depo)
    return False


def maliyet_sinifi(k):
    """Her kalem tam RİTİM'i hak etmiyor — bir dize çevirisi ile bir para
    yolu aynı bedeli ödememeli. Sınıf AĞIRLIKTAN türetilir, elle yazılmaz.

      AĞIR (1-2)  para/veri/hak/iddia → tam RİTİM + ≥2 mutasyon
      ORTA (3-4)  davranış            → nöbet + 1 mutasyon
      HAFİF (5-6) alet/cila/metin     → nöbet + toplu build
      null        ağırlıksız          → ORTA (şüphede pahalı olan seçilir)
    """
    a = k.get("agirlik")
    if a is None:
        return "ORTA"
    return "AĞIR" if a <= 2 else ("ORTA" if a <= 4 else "HAFİF")


def faz_no(k, altfaz_faz):
    aid = (k.get("indeks") or "").split(";")[0]
    return altfaz_faz.get(aid)


def anahtar(k):
    on = k["id"].split(":")[0]
    kanit_borcu = 0 if k["durum"] != "YAPILDI" else 1
    # 🔴 ÖLÇÜLMEMİŞ ÖNCE (2026-09-07 — motorun kendi kusuru):
    # Hüküm verilmiş ama AÇIK kalan kalem (ölçüldü, gerekçesi yazıldı, ama iş
    # bitmedi) her turda başa dönüyordu ve kuyruğu tıkıyordu — TALEP-40 iki
    # tur üst üste geldi, PK-compliance-31 ÜÇ tur. Bu, motorun kendi ürettiği
    # bir erteleme baskısıdır: hep aynı kalemi gösteren bir sıra, sırayı
    # kaldırmış olur.
    # ⇒ Hüküm TAŞIYAN açık kalem, hiç ölçülmemiş kalemin ARKASINA düşer.
    #   Gizlenmez, ertelenmez, sırasını KAYBETMEZ — yalnız ölçülmemiş olan
    #   önce görülür. Ağırlık merdiveni bu basamağın ÜSTÜNDE kalır.
    hukumlu = 1 if k.get("_hukum") else 0
    # 🔴 HAYALET İŞ ARKAYA (2026-09-07). Ölçüldü: 34 kapanışın 21'i BAYATTI —
    # kapatılanların **%62'si** zaten yapılmış işti ve her biri bir TUR yedi.
    # Adıyla andığı dosyaların HEPSİ diskteyse kalem büyük olasılıkla inmiştir;
    # GİZLENMEZ, yalnız temiz kalemlerin arkasına düşer (`--bayat` ile toplu
    # doğrulanır). Ağırlık merdiveni bu basamağın ÜSTÜNDE kalır.
    return (
        k["agirlik"] if k["agirlik"] is not None else 99,   # 1 · merdiven
        0 if k.get("sinif") in PARA_SINIFLARI else 1,       # 2 · paraya yakınlık
        kanit_borcu,                                        # 3 · kanıt borcu
        1 if bayat_supheli(k) else 0,                       # 4 · hayalet iş arkaya
        1 if bloklu_depoda(k) else 0,                       # 5 · bloklu depo arkaya
        hukumlu,                                            # 6 · ölçülmemiş önce
        siddet_sira(k.get("siddet")),                       # 7 · şiddet
        KAYNAK_SIRA.get(on, 20),                            # 8 · kaynak
        k["id"],                                            # 9 · determinizm
    )


def neden_metni(k, altfaz_faz):
    a = k["agirlik"]
    p = []
    p.append(f"ağırlık {a}" if a is not None else "AĞIRLIKSIZ (ağırlıklıların arkasında)")
    if k.get("sinif") in PARA_SINIFLARI:
        p.append(f"paraya yakın ({k['sinif']})")
    if k["durum"] == "YAPILDI":
        p.append("kanıt borcu")
    if k.get("siddet") is not None:
        p.append(f"şiddet={k['siddet']}")
    f = faz_no(k, altfaz_faz)
    if f is not None:
        p.append(f"F{f:02d}")
    if bloklu_depoda(k):
        p.append("DEPO BLOKLU (arkaya alındı, gizlenmedi)")
    p.append(f"maliyet={maliyet_sinifi(k)}")
    return " · ".join(p)


KILIT_FAZ = []


def faz_karnesi(kayitlar, altfaz_faz):
    """Her fazın DEFTERDEKİ hâli: (toplam, kapalı, açık kalem listesi).

    🔴 İNDEKSİN `durum` SÜTUNU DEĞİL, DEFTER OKUNUR. İndeks bir EKRAN;
    kalemlerin çoğu orada hâlâ 'ÖLÇÜLMEDİ' yazıyor oysa hüküm defterinde
    kapalı. Ekranı ölçüt saymak fazları olduğundan boş gösterirdi.
    """
    from collections import defaultdict
    toplam = defaultdict(int)
    kapali = defaultdict(int)
    aciklar = defaultdict(list)
    for k in kayitlar:
        if k["tur"] != "is":
            continue
        f = faz_no(k, altfaz_faz)
        if f is None:
            continue
        toplam[f] += 1
        if k["durum"] == "ACIK":
            aciklar[f].append(k)
        else:
            kapali[f] += 1
    return toplam, kapali, aciklar


def faz_sirasi(toplam, kapali, aciklar):
    """Hangi faz KİLİTLENİR — ve niye.

    🔴 READER'IN ŞİKÂYETİ (2026-09-08): *"fazlar n'oldu onu bile bilmiyorsun
    kayboldun… nasil nizami tamamlicaz?"* Ölçüm onu doğruladı: 450 alt-fazın
    79'u kapalıydı (%18) ve **hiçbir faz %100 DEĞİLDİ** — 27 fazın hepsi
    biraz açık, 10'u sıfırda. Sebep motorun kendisiydi: ağırlık merdiveni
    her tur GLOBAL en ağır kalemi seçiyordu, yani işi 27 faza SERPİYORDU.

    Serpiştirme tamamlama değildir. Sıra artık FAZ seçer:
      1) BİTMEYE EN YAKIN olan (kapalı oranı yüksek) — açık faz sayısı düşer
      2) eşitlikte KALANI AZ olan — kapanış hızlanır
      3) eşitlikte faz numarası — determinizm
    Sıfırdaki fazlar gizlenmez: kuyruk TAMAMEN basılır, sıraları gelir.
    """
    adaylar = [f for f in toplam if aciklar.get(f)]
    return sorted(
        adaylar,
        key=lambda f: (-(kapali[f] / toplam[f]), len(aciklar[f]), f),
    )


def sec(kayitlar, n, altfaz_faz, faz_bitti):
    """Demet seçer. AÇLIK KURALI burada uygulanır ve ihlali GÖRÜLÜR."""
    acik = [k for k in kayitlar
            if k["tur"] == "is" and k["durum"] in ("ACIK",)]
    acik.sort(key=anahtar)
    if not acik:
        return [], []

    secim, gerekce = [], []

    # 🔴 FAZ KİLİDİ (2026-09-08) — AÇLIK KURALININ YERİNE GEÇTİ.
    #
    # Açlık kuralı "hiçbir faz sıfırda kalmasın" diye demete zorla bir kalem
    # sokuyordu. Doğru bir sezgiydi ama YANLIŞ ÇÖZÜMDÜ: işi daha da SERPTİ.
    # Ölçüm (2026-09-08): 27 fazın hiçbiri %100 değil, 10'u sıfırda.
    # Artık motor bir FAZ kilitler ve o faz BİTENE KADAR ondan çıkmaz.
    # Sıfırdaki fazlar starve olmaz: kuyruk basılır, sıraları gelir ve
    # bitmeye yakın fazlar kapandıkça kuyruk HIZLA onlara iner.
    toplam, kapali, aciklar = faz_karnesi(kayitlar, altfaz_faz)
    kuyruk = faz_sirasi(toplam, kapali, aciklar)
    kilit = KILIT_FAZ[0] if KILIT_FAZ else (kuyruk[0] if kuyruk else None)

    if kilit is not None and aciklar.get(kilit):
        havuz = sorted(aciklar[kilit], key=anahtar)
        for k in havuz[:n]:
            secim.append(k)
            gerekce.append(
                "FAZ KİLİDİ F%02d — %d kalemin %d'i kapalı, kalan %d"
                % (kilit, toplam[kilit], kapali[kilit], len(aciklar[kilit])))
        # ⚠ FAZ TAŞMASI YOK: faz demeti dolduramıyorsa demet KÜÇÜK kalır.
        #   Boşluğu başka fazdan doldurmak kilidi anlamsız kılardı.
        return secim, gerekce

    # Kilitlenecek faz yoksa (fazsız kalemler) eski merdiven yürür.
    for k in acik:
        if len(secim) >= n:
            break
        secim.append(k)
        gerekce.append("merdiven (fazsız kalem)")
    return secim, gerekce


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--demet", type=int, default=1, help="kaç kalem (P6 hız)")
    ap.add_argument("--neden", action="store_true", help="gerekçeyi bas")
    ap.add_argument("--faz", type=int, default=None,
                    help="belirli bir fazı KİLİTLE (ör. --faz 12)")
    ap.add_argument("--karne", action="store_true",
                    help="YALNIZ faz karnesini bas, kalem seçme")
    ap.add_argument("--bayat", action="store_true",
                    help="YALNIZ hayalet-şüphelileri getir (ucuz toplu doğrulama turu)")
    a = ap.parse_args()

    kayitlar = oku()
    fazlar, altfaz, _, _ = oku_indeks(IDX)
    altfaz_faz = {r["id"]: r["faz"] for r in altfaz}
    # Faz başına "bitti" — indeksin KENDİ durumundan, defterin normalinden.
    faz_bitti = Counter()
    faz_toplam = Counter()
    for r in altfaz:
        faz_toplam[r["faz"]] += 1
        b = re.split(r"[(\s]", r["durum"])[0]
        if "İNMİŞ" in b or "KANITLI" in b or b.startswith("KAPANDI"):
            faz_bitti[r["faz"]] += 1
    for f in faz_toplam:
        faz_bitti.setdefault(f, 0)

    # ═══ FAZ KARNESİ — her turun İLK satırı (2026-09-08) ══════════════
    #
    # 🔴 READER: *"fazlar n'oldu onu bile bilmiyorsun kayboldun"* — ve
    # haklıydı: rapor her tur "şu kalem kapandı" diyordu ama HİÇBİR YERDE
    # "F06 kimlik %5" yazmıyordu. Ölçülmeyen şey yönetilmiyor; görülmeyen
    # şey ölçülmüş sayılmaz. Karne artık seçimden ÖNCE basılır.
    _top, _kap, _acik = faz_karnesi(kayitlar, altfaz_faz)
    _kuyruk = faz_sirasi(_top, _kap, _acik)
    if a.faz is not None:
        KILIT_FAZ.append(a.faz)

    print("═══ FAZ KARNESİ ═══")
    _tk = sum(_top.values())
    _kk = sum(_kap.values())
    print("  %d faz · %d kalem · %d kapalı (%%%d) · %%100 olan: %d"
          % (len(_top), _tk, _kk, round(100 * _kk / _tk) if _tk else 0,
             sum(1 for f in _top if not _acik.get(f))))
    for f in _kuyruk[:8]:
        isaret = "🔒" if (KILIT_FAZ and f == KILIT_FAZ[0]) or (
            not KILIT_FAZ and f == _kuyruk[0]) else "  "
        print("  %s F%02d · %2d/%2d kapalı (%%%d) · kalan %d"
              % (isaret, f, _kap[f], _top[f],
                 round(100 * _kap[f] / _top[f]), len(_acik[f])))
    if len(_kuyruk) > 8:
        print("     … +%d faz kuyrukta (gizlenmedi)" % (len(_kuyruk) - 8))
    _sifir = sorted(f for f in _top if _kap[f] == 0)
    if _sifir:
        print("  ⬜ SIFIRDA: " + " ".join("F%02d" % f for f in _sifir))
    print()

    if a.karne:
        return 0

    if a.bayat:
        # 🔴 UCUZ TUR — bu kalemler büyük olasılıkla ZATEN inmiş.
        # Ölçüldü (2026-09-07, 47 hüküm): kapanan kalemlerin %62'si HAYALET İŞTİ.
        # Tek tek sıraya sokup tam RİTİM koşmak yerine TOPLU doğrulanır.
        # ⚠ "Adı geçen dosya diskte VAR" bir HÜKÜM DEĞİLDİR: o dosyanın
        #   kuralı kalemin ölçtüğü şeyi ölçtüğü ayrıca doğrulanır
        #   ([[feedback_arac_kapsami]] — aracın kapsamı varlığından ayrıdır).
        acik = [k for k in kayitlar
                if k["tur"] == "is" and k["durum"] == "ACIK" and bayat_supheli(k)]
        acik.sort(key=anahtar)
        secim = acik[: a.demet]
        print(f"═══ HAYALET ŞÜPHELİSİ — {len(acik)} kalem, ilk {len(secim)} ═══")
        for i, k in enumerate(secim, 1):
            print(f"\n{i}. [{k['id']}]  {maliyet_sinifi(k)}")
            print(f"   {k['metin'][:150]}")
            for y in yorumsuz_yollar(k.get("kapi") or "")[:4]:
                print(f"     ✅ diskte: {y}")
        print("\n⚠ 'Dosya var' hüküm değil — her biri ELLE doğrulanır.")
        return 0

    secim, gerekce = sec(kayitlar, a.demet, altfaz_faz, faz_bitti)
    if not secim:
        print("🔴 AÇIK KALEM YOK — ya defter kırık ya iş bitti (ikisi aynı görünür)")
        return 1

    sifir = sorted(f for f, b in faz_bitti.items() if b == 0)

    # 🔴 DAİMÎ YASALAR — KUYRUĞUN MADDESİ DEĞİL, KUYRUĞUN ÜSTÜNDEKİ YASA.
    # Bunlar bir İŞ değil bir KURAL ("skill'i açık tut" · "bana sormayacaksın"):
    # her turda yeniden uygulanırlar ve ASLA bitmezler. `ACIK` yazıldıkları
    # sürece sıraya sonsuza dek geri dönüyorlardı ve 5'lik demetin 2 SLOTUNU
    # her turda yiyorlardı (%40) — motor üç tur üst üste AYNI demeti verdi.
    # Buraya taşınmaları bir GÖMME değil bir YÜKSELTMEDİR: artık HER demetin
    # tepesinde, seçilen kalemlerden ÖNCE okunuyorlar.
    daimi = [k for k in kayitlar if k["durum"] == "DAIMI"]
    if daimi:
        print(f"═══ DAİMÎ YASALAR ({len(daimi)}) — her demet bunlara UYARAK koşar ═══")
        for k in sorted(daimi, key=lambda x: x["id"]):
            print(f"  ⚖ [{k['id']}] {k['metin'][:110]}")
        print()

    print(f"═══ SIRADAKİ {len(secim)} KALEM ═══")
    for i, (k, g) in enumerate(zip(secim, gerekce), 1):
        print(f"\n{i}. [{k['id']}]  {maliyet_sinifi(k)}")
        print(f"   {k['metin'][:150]}")
        print(f"   kaynak: {k['kaynak']}")
        # 🔴 BAYATLIK İŞARETİ HER KALEMDE BASILIR — sinyal vardı ama
        # görünmüyordu; bugün kapananların %59'u zaten bitmişti.
        print(f"   BAYAT : {bayat_isareti(k)}")
        if a.neden:
            print(f"   NEDEN : {neden_metni(k, altfaz_faz)}  ← {g}")

    if a.neden:
        print(f"\n═══ AÇLIK DURUMU ═══")
        print(f"  bitti=0 olan faz: {len(sifir)}  → " +
              " ".join(f"F{f:02d}" for f in sifir))
        fs = {faz_no(k, altfaz_faz) for k in secim} - {None}
        print(f"  demetin dokunduğu faz: {sorted(fs) if fs else 'İNDEKSE BAĞLI DEĞİL'}")
        oy = sum(1 for k in secim if k.get("sinif") in OYUN_SINIFLARI)
        print(f"  oyuncu-görünür sınıflı kalem: {oy}/{len(secim)}")
        # Demetin kaçı BAYATLIK açısından KÖR — sessiz kalmasın.
        olcusuz = sum(1 for k in secim if not yorumsuz_yollar(k.get("kapi") or ""))
        supheli = sum(1 for k in secim if bayat_supheli(k))
        print(f"  bayat şüphelisi: {supheli}/{len(secim)} · "
              f"ÖLÇÜLEMEYEN: {olcusuz}/{len(secim)}"
              + ("  ⚠ kör kalemler ÖNCE ELLE ölçülür" if olcusuz else ""))

    park = Counter(k["durum"] for k in kayitlar
                   if k["durum"].startswith("PARK"))
    if park:
        print(f"\n═══ PARK KUYRUĞU (motor durmaz, GEÇER) ═══")
        for d, n in sorted(park.items()):
            print(f"  {d:<14} {n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
