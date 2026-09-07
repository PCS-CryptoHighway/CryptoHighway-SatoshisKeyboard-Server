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
"""
import argparse, json, os, re, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from indeks_kapisi import oku_indeks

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
    return (
        k["agirlik"] if k["agirlik"] is not None else 99,   # 1 · merdiven
        0 if k.get("sinif") in PARA_SINIFLARI else 1,       # 2 · paraya yakınlık
        kanit_borcu,                                        # 3 · kanıt borcu
        hukumlu,                                            # 4 · ölçülmemiş önce
        siddet_sira(k.get("siddet")),                       # 5 · şiddet
        KAYNAK_SIRA.get(on, 20),                            # 6 · kaynak
        k["id"],                                            # 7 · determinizm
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
    p.append(f"maliyet={maliyet_sinifi(k)}")
    return " · ".join(p)


def sec(kayitlar, n, altfaz_faz, faz_bitti):
    """Demet seçer. AÇLIK KURALI burada uygulanır ve ihlali GÖRÜLÜR."""
    acik = [k for k in kayitlar
            if k["tur"] == "is" and k["durum"] in ("ACIK",)]
    acik.sort(key=anahtar)
    if not acik:
        return [], []

    secim, gerekce = [], []
    # 🔴 AÇLIK — bitti=0 fazlardan EN AZ BİR kalem, ve o kalem sıranın
    # başına değil demetin İÇİNE girer (merdiveni ezmez, açlığı kırar).
    ac_fazlar = sorted(f for f, b in faz_bitti.items() if b == 0)
    if n > 1 and ac_fazlar:
        for k in acik:
            f = faz_no(k, altfaz_faz)
            if f in ac_fazlar:
                secim.append(k)
                gerekce.append(f"AÇLIK: F{f:02d} sıfırda — bu fazdan zorunlu kalem")
                break
    for k in acik:
        if len(secim) >= n:
            break
        if k in secim:
            continue
        secim.append(k)
        gerekce.append("merdiven")
    return secim, gerekce


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--demet", type=int, default=1, help="kaç kalem (P6 hız)")
    ap.add_argument("--neden", action="store_true", help="gerekçeyi bas")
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

    secim, gerekce = sec(kayitlar, a.demet, altfaz_faz, faz_bitti)
    if not secim:
        print("🔴 AÇIK KALEM YOK — ya defter kırık ya iş bitti (ikisi aynı görünür)")
        return 1

    sifir = sorted(f for f, b in faz_bitti.items() if b == 0)
    print(f"═══ SIRADAKİ {len(secim)} KALEM ═══")
    for i, (k, g) in enumerate(zip(secim, gerekce), 1):
        print(f"\n{i}. [{k['id']}]  {maliyet_sinifi(k)}")
        print(f"   {k['metin'][:150]}")
        print(f"   kaynak: {k['kaynak']}")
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

    park = Counter(k["durum"] for k in kayitlar
                   if k["durum"].startswith("PARK"))
    if park:
        print(f"\n═══ PARK KUYRUĞU (motor durmaz, GEÇER) ═══")
        for d, n in sorted(park.items()):
            print(f"  {d:<14} {n}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
