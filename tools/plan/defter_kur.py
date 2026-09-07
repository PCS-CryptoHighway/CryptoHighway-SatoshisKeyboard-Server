#!/usr/bin/env python3
"""
defter_kur.py — TEK DEFTER: Reader'ın külliyatındaki HER kayıt tek bir yere (2026-09-07).

═══ NEDEN VAR ═══════════════════════════════════════════════════════════════
Reader: *"tüm planlarımı, artifactlerimi, taleplerimi, isteklerimi,
talimatlarımı **kaybolmadan** … implement etmeni istiyorum"*.

Bu iddia bugüne kadar **kanıtlanamazdı**: külliyat ~10.000 kayıt, çalıştığım
liste (`fazlar/00-INDEKS.md`) 375 satır ve **hiçbir yerde "şu kaynaktaki şu
kayıt yapıldı / planlandı / gerekçeyle yapılmayacak" diyen bir defter yoktu.**
Kanıtlanamayan iddia yazılmaz — o yüzden önce defter kurulur.

Çıktı: `~/.claude/plans/is-defteri.jsonl` (satır başına bir kayıt).

═══ İKİ AYRI SAYI — VE KARIŞTIRILMASI EN PAHALI HATA ═══════════════════════
 · **ALINAN/BEKLENEN** → ingest sağlığı. Bir kaynak 0/N ise ingest KIRIKTIR,
   "kaynak boş" değil ([[feedback_vakum_basari]]: boş kümede her iddia doğrudur).
 · **BAĞLI/İŞ**        → GERÇEK kapsam: kaç iş kalemi indeksteki bir alt-faza
   bağlanmış. Cırcır budur, **düşemez**.
Bir kaydın "deftere alınmış" olması işinin YAPILDIĞI anlamına GELMEZ.

═══ AĞIRLIK KAFADAN YAZILMAZ — VERİDEN TÜRETİLİR ═══════════════════════════
Anayasanın merdiveni (1 sessiz kayıp … 6 cila) bugüne kadar hiçbir yerde
makine-okunur değildi; her turda **ben kafamda** kuruyordum ve Reader bunu
*"kafana göre"* diye bildirdi — teknik olarak haklıydı.

Üç kaynak ağırlığı ZATEN taşıyor (`piksel-plani` 256 · `talepler` 75 ·
`kapi-dogrulama` 468 şiddet ekseninde). Taşımayanlar için ağırlık **elle
eşlenmez**: `piksel-plani`nin 256 etiketli kaleminden `sinif → ağırlık`
DAĞILIMI ölçülür ve çoğunluk kullanılır ([[feedback_hatirlamak_mekanizma_degil]]
— kapsamı elle yazma, DESENDEN türet). Eşleme her koşuda basılır: denetlenebilir.

⚠ `kapi-dogrulama`nın `agirlik`i BAŞKA BİR EKSENDİR (kritik/yüksek/orta/düşük
= şiddet). Ağırlık merdiveniyle aynı sütuna yazmak iki ölçeği karıştırmak
olurdu ([[feedback_olcek_sessiz_yuvarlar]]); `siddet` alanında ayrı durur ve
yalnız **eşit ağırlıkta sıra bozucu** olarak kullanılır.
"""
import argparse, json, os, re, sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from indeks_kapisi import oku_indeks, altfaz_idleri  # tek ayrıştırıcı — ikinci kopya YOK

PLANS = Path(os.environ.get("PLANS_DIR", Path.home() / ".claude/plans"))
DEFTER = PLANS / "is-defteri.jsonl"
HUKUMLER = PLANS / "defter-hukumleri.jsonl"
IDX = PLANS / "fazlar/00-INDEKS.md"

# ── KAPALI SÖZLÜK — serbest metin BİTER ────────────────────────────────────
# İndeksin `durum` sütununda bugün aynı hâl 18 ayrı yazımla geçiyor
# (`KANITLI·KOD İNMİŞ` · sondaki boşluklu · `KANITLI · KOD İNMİŞ`) ve hiçbir
# kapı sözlük dayatmıyor. Bir seçici script böyle bir veriyle YAZILAMAZ.
# 🔴 SEKİZİNCİ DURUM: `DAIMI` (2026-09-07 — motorun KENDİ hızını yiyordu).
# Bazı talepler bir İŞ değil bir KURALDIR ("skill'i açık tut" · "bana
# sormayacaksın"): her turda yeniden uygulanırlar ve ASLA bitmezler. Hükümleri
# `ACIK` yazılınca sıraya SONSUZA DEK geri dönüyorlardı — ölçüldü: 5'lik
# demetin 2 SLOTU her turda aynı iki talebe gidiyordu (%40 kayıp) ve motor üç
# tur üst üste AYNI demeti verdi.
# ⇒ `DAIMI` bir kapanış DEĞİL, bir SINIFLANDIRMADIR: kalem kuyruktan çıkar ama
#   `sirada.py` onu HER ÇIKTININ TEPESİNDE banner olarak basar. Yani kural
#   gizlenmez — kuyruğun bir maddesi olmaktan çıkıp kuyruğun ÜSTÜNDEKİ yasa
#   olur. Gömülmesi değil, YÜKSELTİLMESİDİR.
DURUMLAR = ["ACIK", "YAPILDI", "PARK-READER", "PARK-PROD", "PARK-ARAC",
            "YAPILMAYACAK", "YINELENEN", "DAIMI"]
# `ilke` iş kuyruğuna GİRMEZ ama defterden DÜŞMEZ — kaybolmama şartı budur.
TURLER = ["is", "ilke"]


def J(rel):
    p = PLANS / rel
    if not p.exists():
        return None
    return json.loads(p.read_text(encoding="utf-8"))


def agirlik_sayi(v):
    """'1-sessiz-kayip' → 1 · '4' → 4 · None → None. İki yazım da veride var."""
    if v is None:
        return None
    m = re.match(r"^\s*(\d)", str(v))
    return int(m.group(1)) if m and 1 <= int(m.group(1)) <= 6 else None


def sinif_ongoru_gucu(kalemler):
    """`sinif` ağırlığı ÖNGÖRÜYOR MU — ölçer ve CEVABI VERİR (harita üretmez).

    🔴 ÖLÇÜM SONUCU (2026-09-07): **HAYIR.** 256 etiketli kalemde en iyi sınıf
    (`surec`) ağırlığın yalnız **%41'ini** tutturuyor, kör tahmin **%28** —
    ve sekiz sınıfın ÜÇÜ berabere (compliance 1×9/2×9 · gorsel 1×9/2×9 ·
    guvenlik 1×11/2×11). Berabereyi sözlük sırası bozuyordu, yani "ölçüm"
    diye yazdığım şey aslında **insertion order**'dı.

    ⇒ Bu haritayı KURMUYORUM. Sınıftan ağırlık türetmek %28→%41'lik bir
    tahmini KESİNLİK kılığına sokmak olurdu ([[feedback_dolu_alan_dogru_deger_degil]]
    — dolu alan doğru değer değildir). Ağırlığı OLMAYAN kalem `agirlik: null`
    kalır ve `sirada.py` onu ağırlıklıların ARKASINA koyar, sebebini yazarak.

    Ağırlık yalnız üç yoldan gelir, üçü de VERİDE yazılı:
      1. kalemin kendi `agirlik` alanı (piksel-plani 256 · talepler 75)
      2. indeks satırına bağlı PK/TALEP'ten MİRAS (en ağırı kazanır)
      3. hiçbiri yoksa → null (uydurulmaz)
    """
    say = defaultdict(Counter)
    for k in kalemler:
        a = agirlik_sayi(k.get("agirlik"))
        if a and k.get("sinif"):
            say[k["sinif"]][a] += 1
    tum = Counter()
    for c in say.values():
        tum.update(c)
    kor = max(tum.values()) / max(1, sum(tum.values()))
    en_iyi = max((c.most_common(1)[0][1] / sum(c.values())) for c in say.values()) if say else 0
    return say, kor, en_iyi


def kapi_durumu(ham):
    """`mevcutKapi` bir BOOLEAN DEĞİL, bir METİNDİR — ve 2937'si "YOK" der.

    🔴 KENDİ KUSURUM (2026-09-07): ilk yazdığımda `if k.get("mevcutKapi")`
    yazmıştım. Alan 3691/3691 DOLU olduğu için anayasanın TAMAMI "YAPILDI"
    sayıldı ve YAPILDI sayacı 4052'ye şişti. Dolu alan doğru değer değildir
    ([[feedback_dolu_alan_dogru_deger_degil]]).

    Gerçek dağılım: `YOK` 2937 · `VAR`/`VAR:` 169 · `KISMEN` 54 · geri kalan
    531 doğrudan bir kapı/dosya/komut ADI veriyor (`tools/…`, `tests/…`,
    `grep …`) — o da bir kapıdır.
    ⇒ Kapalı kural: **YOK · KISMEN · boş → AÇIK**, geri kalan → YAPILDI.
    KISMEN bilerek AÇIK'ta: yarım kapı bir kapı değildir.
    """
    s = (ham or "").strip().upper()
    if not s or s.startswith("YOK") or s.startswith("KISMEN"):
        return "ACIK"
    return "YAPILDI"


def norm_durum(ham, kaynak_turu):
    """Her kaynağın kendi lehçesini KAPALI sözlüğe indirger.

    🔴 ÖNEK AYIKLAMA — KENDİ KUSURUM (2026-09-07, motorun ikinci turu):
    `talepler.json`ın `durum`u SÜSLÜ yazılmış: `"✅ İNMİŞ — build 250
    arşivlendi"` · `"⏸ PARK"` · `"🔴 …"` · `"▸ …"`. `startswith("İNMİŞ")`
    bunların HİÇBİRİNİ yakalamıyordu ve **34/75 kayıt** yanlış okunuyordu —
    TALEP-72 bu yüzden "açık" görünüp sıraya girdi, oysa build 250 ile
    kapanmıştı. Motor hayalet iş seçiyordu ve sebebi kaynağın verisi değil
    BENİM AYRIŞTIRICIMDI.

    ⇒ Harf/rakam gelene kadar baştaki her şey atılır. Emoji bir durum
    değildir, bir süstür ([[feedback_dolu_alan_dogru_deger_degil]] — alanın
    dolu olması doğru okunduğu anlamına gelmez).
    """
    s = re.sub(r"^[^0-9A-Za-zÇĞİÖŞÜçğıöşü]+", "", (ham or "").strip()).upper()
    if kaynak_turu == "indeks":
        b = re.split(r"[(\s]", s)[0]
        if "İNMİŞ" in b or "KANITLI" in b or b.startswith("KAPANDI"):
            return "YAPILDI"
        if "READER" in b:
            return "PARK-READER"
        if "PARK" in b:
            return "PARK-ARAC"
        return "ACIK"          # ÖLÇÜLMEDİ · AÇIK · KISMEN → hepsi açık iştir
    if s.startswith(("INMIS", "İNMİŞ", "KAPANDI", "CLOSED", "DONE")):
        return "YAPILDI"
    if s.startswith("READER"):
        return "PARK-READER"
    if s.startswith(("BLOCKED", "BLOKLU")):
        return "PARK-ARAC"
    if s.startswith(("PARK", "ERTELEND")):
        return "PARK-ARAC"     # `⏸ PARK` — önek ayıklandıktan sonra görünür
    # 🔴 İLK YARGI OKUNUR, İLK KELİME DEĞİL (2026-09-07, ikinci normalleştirici
    # kusuru). `startswith` şunları kaçırıyordu:
    #   "✅ KÖK NEDEN KAPANDI (2026-08-24)…"  → TALEP-51, kök neden + fix + nöbet
    #   "✅ SORULDU VE CEVAPLANDI (2026-08-24)…" → TALEP-32
    # Kapanış kelimesi cümlenin BAŞINDA olmak zorunda değil; ama GEREKÇEDE
    # geçmesi de kapanış SAYILMAZ (her gerekçe "kapandı" kelimesini anar).
    # ⇒ Yalnız İLK YARGI taranır: parantez/tire ile başlayan gerekçeden ÖNCESİ.
    # Ölçüldü: bu kural 75 talebin TAM 2'sini değiştiriyor, ikisi de elle
    # doğrulandı. Geniş bir kural olsaydı sayı büyük olurdu — dar olduğu
    # SAYIYLA gösterildi ([[feedback_ham_sayi_yaniltir]]).
    ilk_yargi = re.split(r"[(—–-]", s)[0].strip()
    if any(k in ilk_yargi for k in
           ("KAPANDI", "CEVAPLANDI", "İNMİŞ", "INMIS", "TAMAMLANDI", "UYGULANDI")):
        return "YAPILDI"
    # ⚠ `YÜRÜYOR` (41 talep) ve `STALE` (10 envanter kaydı) bilerek AÇIK:
    # yürüyen iş bitmiş iş değildir, bayat kayıt da kapanmış sayılmaz.
    return "ACIK"              # DAİMÎ dâhil: bitmeyen talep kapanmaz ama İŞTİR


# Motorun KENDİ kalemlerinin tek meşru öneki. Bunun dışındaki her eşleşmeyen
# hüküm kimliği bir YAZIM HATASIDIR ve kapı onu kırmızı yakar (K7).
MOTOR_ONEKI = "motor:"


def kayit(id_, kaynak, metin, **kw):
    r = {"id": id_, "kaynak": kaynak, "metin": (metin or "")[:400],
         "agirlik": None, "siddet": None, "sinif": None, "efor": None,
         "kapi": None,
         "tur": "is", "durum": "ACIK", "indeks": None, "gerekce": None}
    r.update(kw)
    return r


def topla():
    kayitlar, rapor = [], []

    # ── 1 · PİKSEL PLANI (256) — ağırlık ve efor BURADAN gelir, harita da ──
    pp = J("piksel-plani-2026-08-19.json")
    kalemler = (pp or {}).get("kalemler", [])
    dagilim, kor, en_iyi = sinif_ongoru_gucu(kalemler)
    for k in kalemler:
        kayitlar.append(kayit(
            "pk:" + k["id"], "piksel-plani-2026-08-19.json#" + k["id"],
            k.get("ne"), agirlik=agirlik_sayi(k.get("agirlik")),
            sinif=k.get("sinif"), efor=k.get("efor"),
            # 🔴 `kapi` DEFTERE ALINIR (2026-09-07): kalemin ADIYLA andığı
            # nöbet/test yolları burada yaşar ve `sirada.py` onlardan HAYALET
            # İŞ süzgecini kurar. Ölçüldü: 34 kapanışın 21'i BAYATTI (%62) —
            # motor her tur "bu zaten yapılmış" demek için tur harcıyordu.
            kapi=k.get("kapi"),
            durum=norm_durum(k.get("durum"), "pk")))
    rapor.append(("piksel-plani", len(kalemler), 256))

    # ── 2 · TALEPLER (75) — Reader'ın KENDİ cümleleri, en ağır kaynak ──────
    tl = (J("piksel/talepler.json") or {}).get("talepler", [])
    for t in tl:
        kayitlar.append(kayit(
            "talep:" + t["id"], "piksel/talepler.json#" + t["id"], t.get("metin"),
            agirlik=agirlik_sayi(t.get("agirlik")), sinif=t.get("sinif"),
            siddet=t.get("tekrar"),          # Reader kaç kez söyledi = baskı
            durum=norm_durum(t.get("durum"), "talep")))
    rapor.append(("talepler", len(tl), 75))

    # ── 3 · ANAYASA (3691) — çoğu İLKE'dir; iş kuyruğuna girmez, defterde durur
    an = (J("piksel/anayasa.json") or {}).get("kurallar", [])
    for k in an:
        kayitlar.append(kayit(
            "gerek:" + k["id"], "piksel/anayasa.json#" + k["id"], k.get("kural"),
            sinif=k.get("sinif"), siddet=k.get("tekrar"),
            # 🔴 `mevcutKapi` DURUM için okunuyordu ama METİN olarak DÜŞÜYORDU.
            # Ölçüldü: 3742 kaydın 816'sı uzun nesir, **120'si dosya YOLU**
            # içeriyor ("tools/numbers/…_guard.py"). O yollar deftere hiç
            # girmediği için hayalet süzgeci bu kaynakta KÖRDÜ.
            # ⚠ `kapi_durumu()` aynı alanı DURUM olarak okumaya devam eder —
            #   iki okuma AYNI kaynaktan, farklı sorulara cevap veriyor.
            kapi=(k.get("mevcutKapi") or None),
            tur="is" if k.get("denetlenebilir") else "ilke",
            durum=kapi_durumu(k.get("mevcutKapi"))))
    rapor.append(("anayasa", len(an), 3691))

    # ── 4 · KAPI DOĞRULAMA (468) — şiddet ekseni AYRI sütunda kalır ────────
    kd = (J("piksel/kapi-dogrulama.json") or {}).get("sonuclar", [])
    for s in kd:
        # 🔴 `kapi` ALANI DÜŞÜYORDU VE BU ÖLÇÜLDÜ (2026-09-07).
        # Bu kaynağın 468 kaydı, kapının NE OLMASI GEREKTİĞİNİ `onerilenKapi`
        # alanında, NEYİN ÖLÇÜLDÜĞÜNÜ `kanit` alanında taşıyor — ikisi de
        # DOSYA YOLU dolu. Defter ikisini de almıyordu, dolayısıyla hayalet
        # süzgeci ve bloklu-depo basamağı bu 468 kalemde KÖRDÜ.
        # Ölçüm: açık 4299 kalemin 4173'ünün (%97,1) `kapi` alanı boştu ve
        # 451'i TAM BU KAYNAKTANDI — yani en büyük tek boşluk buydu.
        # ⚠ İkisi BİRLEŞTİRİLİR: `onerilenKapi` gelecekteki kapıyı, `kanit`
        #   bugünkü kapıyı adlandırır; süzgeç "dosya diskte mi" diye sorduğu
        #   için ikisi de geçerli adrestir.
        kapi_metni = " · ".join(
            x for x in (s.get("onerilenKapi"), s.get("kanit")) if x)
        kayitlar.append(kayit(
            "kapi:" + s["id"], "piksel/kapi-dogrulama.json#" + s["id"], s.get("hukum"),
            siddet=s.get("agirlik"),         # kritik/yüksek/orta/düşük — BAŞKA ÖLÇEK
            kapi=kapi_metni or None,
            durum="YAPILDI" if s.get("dogrulandi") else "ACIK"))
    rapor.append(("kapi-dogrulama", len(kd), 468))

    # ── 5 · ENVANTER (966) — dört kova, id YOK → sıra numarası kimlik olur ─
    env = J("autenticity-envanter-2026-08-16.json") or {}
    kovalar = (("ACIK", "ACIK"), ("READER", "PARK-READER"),
               ("BLOKLU", "PARK-ARAC"), ("kapaliKalemler", "YAPILDI"))
    for kova, drm in kovalar:
        for i, e in enumerate(env.get(kova, [])):
            # ⚠ Kovanın ADI değil KAYDIN verdict'i esastır: ACIK kovasında
            # CLOSED kayıtlar duruyor ([[feedback_dolu_alan_dogru_deger_degil]]).
            # Ölçüldü (966 kayıt): OPEN 425 · CLOSED 200 · READER 172 ·
            # BLOCKED 154 · STALE 10 · KISMEN 2 · DARALTILDI 2 · AÇIK 1 —
            # yani verdict kovadan BAĞIMSIZ bir eksen. Kovaya düşmek yalnız
            # verdict tanınmadığında olur.
            v = re.sub(r"^[^0-9A-Za-z]+", "", (e.get("verdict") or "")).upper()
            if v.startswith(("CLOSED", "KAPANDI", "DONE")):
                d = "YAPILDI"
            elif v.startswith("READER"):
                d = "PARK-READER"
            elif v.startswith(("BLOCKED", "BLOKLU")):
                d = "PARK-ARAC"
            elif v.startswith(("OPEN", "AÇIK", "ACIK", "STALE", "KISMEN")):
                d = "ACIK"     # STALE ve KISMEN kapanmış SAYILMAZ
            else:
                d = drm        # verdict tanınmadı → kovanın adı
            kayitlar.append(kayit(
                f"env:{kova}:{i}", f"autenticity-envanter-2026-08-16.json#{kova}[{i}]",
                e.get("claim"), durum=d))
    rapor.append(("envanter", sum(len(env.get(k, [])) for k, _ in kovalar), 966))

    # ── 6 · GEREK-HAM (3742) — anayasanın ham hâli; YİNELENEN olarak girer ─
    # Silinmez: "kaybolmadan" ancak her kayıt SAYILIRSA kanıtlanır. Ama iş
    # kuyruğunu ikiye katlamaması için durumu YINELENEN'dir.
    gh = J("piksel/gerek-ham.json") or []
    for i, k in enumerate(gh):
        kayitlar.append(kayit(
            f"gerekham:{i}", f"piksel/gerek-ham.json#[{i}]", k.get("kural"),
            sinif=k.get("sinif"), tur="ilke", durum="YINELENEN",
            gerekce="anayasa.json'un kimliksiz kopyası (aynı 9 sınıf, aynı gövde)"))
    rapor.append(("gerek-ham", len(gh), 3742))

    # ── 7 · DERİNLİK (228) · YÜZEYLER (131) · RYU (22) · İÇERİK (16) ───────
    dh = J("piksel/derinlik-ham.json") or []
    for i, d in enumerate(dh):
        # `dosya` zaten METİN olarak geçiyordu ama `kapi` boş kalıyordu;
        # süzgeç `kapi`ye bakar, dolayısıyla 228 kaydın hepsi görünmezdi.
        # Aynı değer İKİ alana yazılır çünkü iki AYRI soruya cevap veriyor:
        # `metin` "bu kalem ne", `kapi` "hangi dosya".
        kayitlar.append(kayit(f"derinlik:{i}", f"piksel/derinlik-ham.json#[{i}]",
                              d.get("dosya"), sinif="gorsel",
                              kapi=(d.get("dosya") or None)))
    rapor.append(("derinlik", len(dh), 228))

    yz = (J("piksel/yuzeyler.json") or {}).get("yuzeyler", [])
    for y in yz:
        ad = str(y.get("ad"))
        kayitlar.append(kayit("yuzey:" + ad, "piksel/yuzeyler.json#" + ad,
                              y.get("dosya"), sinif=y.get("sinif")))
    rapor.append(("yuzeyler", len(yz), 131))

    ry = J("piksel/ryu-initiatives.json") or []
    for i, r in enumerate(ry):
        kayitlar.append(kayit(f"ryu:{i}", f"piksel/ryu-initiatives.json#[{i}]",
                              r.get("baslik"), sinif="doktrin", siddet=r.get("impact")))
    rapor.append(("ryu", len(ry), 22))

    ic = (J("icerik-uretimi-2026-08-19.json") or {}).get("kalemler", [])
    for k in ic:
        kayitlar.append(kayit("icerik:" + k["id"], "icerik-uretimi-2026-08-19.json#" + k["id"],
                              k.get("ne"), sinif="gorsel", efor=k.get("efor")))
    rapor.append(("icerik-uretimi", len(ic), 16))

    # ── 8 · PNUELİ (626 başlık) — 🔓 T19: Reader kilidi AÇTI (2026-09-07) ──
    # "Aç — iş kaynağı olsun". Dosyanın KENDİSİ hâlâ salt-okur: yeniden
    # adlandırılmaz, üzerine yazılmaz, başka plana kopyalanmaz. Değişen tek
    # şey: içinden İŞ ÇIKARILABİLİR.
    pn = PLANS / "ARSIV-continue-nifty-pnueli.md"
    if not pn.exists():
        pn = PLANS / "continue-nifty-pnueli.md"
    n_pn = 0
    if pn.exists():
        for i, l in enumerate(pn.read_text(encoding="utf-8").splitlines()):
            if re.match(r"^#+ ", l):   # 626 başlık: h1..h6 — {2,4} 79 tanesini DÜŞÜRÜYORDU
                kayitlar.append(kayit(f"pnueli:{i}", f"{pn.name}#L{i}",
                                      l.lstrip("#").strip()))
                n_pn += 1
    rapor.append(("pnueli", n_pn, 626))

    # ── 9 · İNDEKS (375) — EKRAN; defterle eşlenir, silinmez ──────────────
    fazlar, altfaz, pk_t, talep_t = oku_indeks(IDX)
    for r in altfaz:
        kayitlar.append(kayit(
            "indeks:" + r["id"], f"fazlar/00-INDEKS.md#{r['id']}", r["ad"],
            durum=norm_durum(r["durum"], "indeks"), indeks=r["id"]))
    rapor.append(("indeks", len(altfaz), 375))

    return kayitlar, rapor, (dagilim, kor, en_iyi), (fazlar, altfaz, pk_t, talep_t)


def bagla(kayitlar, tablolar):
    """Kaynak kaydı → indeks alt-fazı köprüsü. BAĞLI/İŞ oranı buradan çıkar."""
    _, altfaz, pk_t, talep_t = tablolar
    ids = {r["id"] for r in altfaz}
    kopru = {}
    for t in (pk_t, talep_t):
        for r in t:
            hedef = [x for x in altfaz_idleri(r["altfaz"]) if x in ids]
            if hedef:
                on = "pk:" if r["id"].startswith("PK-") else "talep:"
                kopru[on + r["id"]] = ";".join(hedef)
    n = 0
    for k in kayitlar:
        if k["id"] in kopru:
            k["indeks"] = kopru[k["id"]]
            n += 1
    return n


def damga_sinifi(kayitlar, tablolar):
    """İNDEKSİN KENDİ DAİMÎ SINIFLANDIRMASI DEFTERE İNER.

    🔴 NEDEN VAR — ELLE YAPTIĞIM İŞİN 44'TE 7'SİYDİ (2026-09-08, ölçüldü):
    `00-INDEKS.md`in TALEP tablosu her satıra bir `damga` yazıyor ve **44
    satır `DAİMÎ→<alt-faz>`** diyor — yani "bu bir İŞ değil bir KURAL, ve
    ihlalini şu alt-fazın kapısı ölçer". `indeks_kapisi` bunu ZATEN okuyor
    ve raporunda basıyor ("TALEP 75/75 · DAİMÎ 43"). Ama `defter_kur` o
    sütunu HİÇ okumuyordu: 44 daimî kural `ACIK` doğuyor, merdivenin
    tepesinde duruyor ve HER DEMETTE slot yiyordu.
    Ben onları TEK TEK, TURDA BİR TANE elle sınıflandırıyordum — yedisini
    öyle yaptım. Kusur ikinci kez olduysa ilk çözüm bir YORUMDU
    ([[feedback_hatirlamak_mekanizma_degil]]); burada üçüncü kez oldu ve
    çözüm artık DESENDEN türetiliyor.

    ⚠ KURAL DAR VE TEK YÖNLÜ (miras kuralının birebir kardeşi):
      · YALNIZ `talep:` kalemlerine bakar — `damga` sözlüğü o tabloya aittir.
      · YALNIZ `ACIK` satırı sınıflandırır; kapanmış bir kalemi geri açmaz.
      · ÜSTÜNE HÜKÜM YAZILMIŞ satıra DOKUNMAZ (`_hukum`): açık bir karar
        türetilmiş bir sınıfı EZER. Bu fonksiyon `hukumleri_uygula`dan SONRA
        koşar; sıra ölçülerek çivilendi (aynı kusur mirasta yaşandı).
      · Damga `DAİMÎ` ile BAŞLAMIYORSA dokunmaz — "içinde geçiyor" YETMEZ
        ([[feedback_varlik_sorgusu_kordur]]: X geçiyor mu bir süstür).
    """
    _, _, _, talep_t = tablolar
    daimi_idler = {
        "talep:" + r["id"]
        for r in talep_t
        if str(r.get("damga") or "").strip().upper().startswith(("DAİMÎ", "DAIMI"))
    }
    n = 0
    for k in kayitlar:
        if k["id"] not in daimi_idler or k["durum"] != "ACIK" or k.get("_hukum"):
            continue
        k["durum"] = "DAIMI"
        k["_damga_sinifi"] = True
        k["gerekce"] = ((k.get("gerekce") or "")
                        + " [DAİMÎ: indeks damgası bu talebi bir KURAL sayıyor —"
                          " iş kuyruğuna girmez, sirada.py banner'ında durur]").strip()
        n += 1
    return n


def durum_mirasi(kayitlar):
    """İndeks satırı, kendisine BAĞLI kalemlerin hepsi kapandıysa KAPANIR.

    🔴 NEDEN VAR — MOTORUN KENDİ TEKRARI (2026-09-07, ölçüldü):
    Bir demet ARKA ARKAYA İKİ KEZ AYNI geldi. Sebep: bağlı PK'lara hüküm
    yazıyordum ama İNDEKS SATIRI kendi kimliğiyle AÇIK kalıyordu — yani
    ölçülmüş, gerekçesi yazılmış bir iş sıraya geri dönüyordu. Bu, motorun
    kendi ürettiği bir erteleme baskısıdır ve `_hukum` basamağının çözemediği
    bir sınıftır (hüküm PK'da, kimlik indekste).

    ⚠ KURAL DAR VE TEK YÖNLÜ:
      · Bağlı kalemi OLMAYAN satıra DOKUNULMAZ (miras uydurulmaz).
      · Yalnız HEPSİ terminal ise devralır; biri bile ACIK'sa satır AÇIK kalır.
      · Hepsi YAPILDI → YAPILDI. İçlerinde PARK varsa → EN BLOKLAYICI PARK
        devralınır: park bir kapanış DEĞİLDİR, bir bekleyiştir ve bunu
        'YAPILDI' diye yazmak sessiz kayıp olurdu.
      · ÜSTÜNE HÜKÜM YAZILMIŞ satıra dokunulmaz — açık hüküm mirası EZER
        (`hukumleri_uygula` bu fonksiyondan SONRA koşar zaten).
    """
    TERMINAL = {"YAPILDI", "PARK-READER", "PARK-PROD", "PARK-ARAC"}
    # Park'ın önceliği: en bloklayıcı olan devralınır (Reader > Prod > Araç).
    ONCELIK = ["PARK-READER", "PARK-PROD", "PARK-ARAC"]
    ind = {k["id"]: k for k in kayitlar if k["id"].startswith("indeks:")}
    havuz = defaultdict(list)
    for k in kayitlar:
        if k["indeks"] and not k["id"].startswith("indeks:"):
            for a in str(k["indeks"]).split(";"):
                havuz[a].append(k["durum"])
    n = 0
    for aid, durumlar in havuz.items():
        hedef = ind.get("indeks:" + aid)
        # AÇIK HÜKÜM MİRASI EZER: indeks satırına ELLE hüküm yazılmışsa
        # (ör. "ölçüldü, açık bırakıldı ve sebebi şu") miras onu KAPATAMAZ.
        # Bir kararın üstüne türetilmiş bir durum yazmak, kararı silmektir.
        if not hedef or hedef["durum"] != "ACIK" or not durumlar:
            continue
        if hedef.get("_hukum"):
            continue
        if not all(d in TERMINAL for d in durumlar):
            continue
        park = next((p for p in ONCELIK if p in durumlar), None)
        hedef["durum"] = park or "YAPILDI"
        hedef["_durum_mirasi"] = True
        hedef["gerekce"] = (
            (hedef.get("gerekce") or "")
            + " [DURUM MİRASI: bağlı kalemlerin hepsi terminal — "
            + ", ".join(sorted(set(durumlar))) + "]"
        ).strip()
        n += 1
    return n


def agirlik_mirasi(kayitlar, tablolar):
    """İndeks satırı, kendisine bağlı PK/TALEP'in EN AĞIRINI devralır.

    Bu bir tahmin değil bir JOIN'dir: TABLO 3/4 zaten "hangi PK'yı hangi
    alt-faz kapatıyor" diyor, PK de kendi ağırlığını taşıyor. Bugüne kadar
    bu iki bilgi **hiç birleştirilmemişti**; ağırlık merdiveni verideydi ama
    çalıştığım listeye hiç inmiyordu.

    ⚠ Bir alt-faz birden çok ağırlık miras alabilir (ör. 3.0 → 1,4,5,6).
    Kural: **EN AĞIRI (en küçük sayı) kazanır** — anayasa çakışmada üstteki
    kazanır der; gevşek olan seçilirse sessiz kayıp cilanın arkasına düşer.
    """
    _, altfaz, _, _ = tablolar
    ind = {k["id"]: k for k in kayitlar if k["id"].startswith("indeks:")}
    havuz = defaultdict(list)
    for k in kayitlar:
        if k["indeks"] and k["agirlik"] and not k["id"].startswith("indeks:"):
            for a in str(k["indeks"]).split(";"):
                havuz[a].append(k["agirlik"])
    n = 0
    for aid, agirliklar in havuz.items():
        hedef = ind.get("indeks:" + aid)
        if hedef and hedef["agirlik"] is None:
            hedef["agirlik"] = min(agirliklar)   # en ağır = en küçük
            hedef["_miras"] = True
            n += 1
    return n


def hukumleri_uygula(kayitlar):
    """KARARLAR KAYNAĞA YAZILMAZ, ÜSTÜNE BİNER (`defter-hukumleri.jsonl`).

    🔴 Bu katman olmadan motor **hafızasızdır**: `defter_kur.py` her koşuda
    defteri kaynaklardan YENİDEN üretir, dolayısıyla deftere yazılan bir
    "YAPILDI" bir sonraki koşuda silinirdi. Aynı kalem sonsuza dek yeniden
    seçilir ve *"asla tamamlamadan durmama"* bir DÖNGÜYE dönüşürdü.

    Neden kaynağa yazmıyorum: `piksel-plani-2026-08-19.json` **tarihli bir
    ölçümdür** — 19 Ağustos'ta neyin açık olduğunun kaydı. Üzerine yazmak o
    tarihi yalanlar ve bayatlığı görünmez kılar. Kaynak TARİHTİR, hüküm
    BUGÜNDÜR; ikisi ayrı dosyada durur.

    Satır biçimi (en son satır kazanır — append-only günlük):
      {"id":"pk:PK-compliance-02","durum":"YAPILDI",
       "gerekce":"…ölçüldü: .storekit'te 4/4 introductoryOffer DOLU…",
       "kanit":"…", "tarih":"2026-09-07"}

    ⚠ `YAPILMAYACAK` gerekçesiz kabul edilmez — `defter_kapisi.py` K2 yakalar.
    """
    if not HUKUMLER.exists():
        return 0, []
    ind = {k["id"]: k for k in kayitlar}
    n, yetim = 0, []
    for l in HUKUMLER.read_text(encoding="utf-8").splitlines():
        if not l.strip():
            continue
        h = json.loads(l)
        hid = h.get("id") or ""
        k = ind.get(hid)
        if not k and hid.startswith(MOTOR_ONEKI):
            # 🔧 MOTORUN KENDİ İŞİ — kaynağı yoktur, çünkü kaynağı BU DEFTERDİR.
            # Ağırlığı 5 (ALET) SABİTTİR ve elle verilemez: anayasanın merdiveni
            # aleti cilanın hemen üstüne koyar. Böylece motorun kendi kalemi
            # oyuncunun gördüğü hiçbir kalemin ÖNÜNE geçemez — atölyeyi kurup
            # oyunu kurmama kusuru (F26 46→0) MEKANİK olarak tekrarlanamaz.
            k = kayit(hid, HUKUMLER.name + "#" + hid, h.get("gerekce") or hid,
                      agirlik=5, sinif="surec")
            kayitlar.append(k)
            ind[hid] = k
        if not k:
            # 🔴 YETİM HÜKÜM — eskiden burada `continue` vardı ve yorumu
            # "bayat hüküm … sessiz geçilir" diyordu. O yorum kusuru MEŞRU
            # gösteriyordu: aynı `continue` İKİ ayrı olayı yutuyor —
            #   (a) kaynağı gerçekten düşmüş kalem  → bayat, zararsız
            #   (b) HİÇBİR ZAMAN eşleşmemiş kimlik  → KAYBOLMUŞ KARAR
            # (b) olduğunda ölçüm yazılır, "temiz" basılır, kalem AÇIK kalır ve
            # bir sonraki tur onu yeniden getirir. Motorun kendisi hayalet iş
            # üretir. Artık SAYILIR ve `defter_kapisi.py` K7 ile KIRMIZIDIR.
            yetim.append(hid)
            continue
        if h.get("durum"):
            k["durum"] = h["durum"]
        if h.get("gerekce"):
            k["gerekce"] = h["gerekce"]
        if h.get("kanit"):
            k["kanit"] = h["kanit"]
        k["_hukum"] = h.get("tarih") or True
        n += 1
    return n, yetim


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rapor", action="store_true")
    ap.add_argument("--yaz", action="store_true")
    a = ap.parse_args()

    kayitlar, rapor, olcum, tablolar = topla()
    bagla(kayitlar, tablolar)
    n_miras = agirlik_mirasi(kayitlar, tablolar)
    n_hukum, yetim = hukumleri_uygula(kayitlar)  # kaynaklardan SONRA — hüküm kazanır
    # 🔴 SIRA ÖLÇÜLEREK DÜZELTİLDİ: miras önce koşuyordu ve BUGÜNKÜ hükümler
    # yayılmıyordu. Ölçüm: `pk:PK-ekonomi-03` miras anında KAYNAK durumuyla
    # ACIK'tı; onu YAPILDI yapan şey HÜKÜMDÜ. Miras artık hükümden SONRA.
    n_durum = durum_mirasi(kayitlar)
    # İndeksin DAİMÎ damgası — hükümden SONRA (açık karar türetilmişi EZER).
    n_damga = damga_sinifi(kayitlar, tablolar)

    kirik = [ad for ad, n, _ in rapor if n == 0]
    print("═══ KAYNAK KAPSAMI (alınan / beklenen) ═══")
    for ad, n, bek in rapor:
        im = "✅" if n == bek else ("🔴" if n == 0 else "⚠")
        print(f"  {im} {ad:<18} {n:>5} / {bek}")
    print(f"  {'─'*34}\n     TOPLAM DEFTER      {len(kayitlar):>5} kayıt")
    if n_damga:
        print(f"  ⚖ İNDEKS DAMGASI: {n_damga} talep DAİMÎ sınıfına alındı "
              "(iş kuyruğundan çıktı, banner'a girdi)")

    isler = [k for k in kayitlar if k["tur"] == "is" and k["durum"] != "YINELENEN"]
    bagli = [k for k in isler if k["indeks"]]
    print("\n═══ GERÇEK KAPSAM ═══")
    print(f"  iş kalemi (ilke ve yineleyen HARİÇ) : {len(isler)}")
    print(f"  indekse BAĞLI                       : {len(bagli)}  "
          f"(%{100*len(bagli)/max(1,len(isler)):.1f})  ← CIRCIR, düşemez")
    print(f"  ilke (iş kuyruğuna girmez, sayımda) : "
          f"{sum(1 for k in kayitlar if k['tur']=='ilke')}")
    print("  durum: " + " · ".join(
        f"{d}={sum(1 for k in kayitlar if k['durum']==d)}" for d in DURUMLAR))
    print(f"  DURUM MİRASI (bağlı kalemler terminal): {n_durum}  "
          "(indeks satırı kendi kimliğiyle açık kalmaz)")
    print(f"  ÜSTE BİNEN HÜKÜM                    : {n_hukum}  "
          f"({HUKUMLER.name} — kaynak TARİHTİR, hüküm BUGÜNDÜR)")
    im = "🔴" if yetim else "✅"
    print(f"  {im} YETİM HÜKÜM (hedefi YOK)          : {len(yetim)}"
          + ("   ← KAYBOLMUŞ KARAR: " + ", ".join(sorted(set(yetim))[:5]) if yetim else ""))

    dagilim, kor, en_iyi = olcum
    print("\n═══ AĞIRLIK — NEREDEN GELİYOR ═══")
    print(f"  kendi alanından  : {sum(1 for k in isler if k['agirlik'] and not k.get('_miras'))}")
    print(f"  PK/TALEP MİRASI  : {n_miras}   (indeks satırı bağlı olduğu en ağır kalemi devralır)")
    print(f"  AĞIRLIKSIZ       : {sum(1 for k in isler if k['agirlik'] is None)} / {len(isler)}"
          "   ← uydurulmadı; sıralamada ağırlıklıların ARKASINA düşer")
    print(f"\n  ⚠ `sinif`ten ağırlık TÜRETİLMEDİ ve sebebi ölçüldü: en iyi sınıf "
          f"%{100*en_iyi:.0f} tutturuyor, kör tahmin %{100*kor:.0f} — 8 sınıfın 3'ü BERABERE.")
    print("     Berabereyi sözlük sırası bozuyordu; o bir ölçüm değil insertion order'dır.")
    for sn in sorted(dagilim):
        c = dagilim[sn]; n = sum(c.values()); top, tn = c.most_common(1)[0]
        be = "  ⚠BERABERE" if sum(1 for v in c.values() if v == tn) > 1 else ""
        print(f"     {sn:<12} n={n:<3} en çok {top} (%{100*tn/n:.0f}){be}")

    if kirik:
        print(f"\n🔴 INGEST KIRIK — 0 kayıt dönen kaynak: {kirik}")
        print("   (0 'kaynak boş' DEĞİL 'okuma kırık' demektir — "
              "boş kümede her iddia doğrudur)")
        return 1

    if a.yaz:
        with DEFTER.open("w", encoding="utf-8") as f:
            for k in kayitlar:
                f.write(json.dumps(k, ensure_ascii=False) + "\n")
        print(f"\n✅ YAZILDI → {DEFTER}  ({len(kayitlar)} satır)")
    else:
        print("\n(salt-okur — yazmak için --yaz)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
