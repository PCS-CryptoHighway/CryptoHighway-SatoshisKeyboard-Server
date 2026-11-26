#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""FAZ KAYNAKLARI ÇÖZÜLEBİLİR — indeks hayalet belgeye işaret edemez.

🔴 NEDEN VAR — BUGÜN NEREDEYSE YANLIŞ BİR MANŞET YAZDIM (2026-09-09):
`00-INDEKS.md` her fazın kaynağını ÇIPLAK bir dosya adıyla anıyor
(`10-pazarlama-oyuncu-bulma-plani.md`, `Doctrine/ILK_OTURUM_CITA.md`…) ama
o dosyaların NEREDE yaşadığını hiçbir yer yazmıyor. Ben kaynakları aradım:

    1. tur — yalnız ~/.claude/plans          → 12 kaynak "YOK" çıktı
    2. tur — + iki depo                      → 4'e indi
    3. tur — + gorsel/anatomi/raporlar kökü  → 0. HEPSİ VARDI.

Birinci turda dursaydım *"186 alt-faz sahipsiz kaynağa bağlı"* diye
yazacaktım. Yokluk iddiası KAPSAM + YÖNTEM kanıtı ister
([[feedback_yokluk_iddiasi]]); ve yanlış alarm kapıyı öldürür.

⇒ Bu kapı iki işi birden yapar:
   · Her faz kaynağını ALTI KÖKTE çözer ve çözülemeyeni ADIYLA basar —
     böylece bir belge taşınır/yeniden adlandırılırsa indeks SESSİZCE
     çürümez (bugün o çürüme görünmez).
   · Çözülen yolları `fazlar/KAYNAK-HARITASI.md`ye yazar — bir sonraki
     oturum üç tur arama yapmaz, haritayı okur.

═══ 2026-10-02 · ÖLÇÜLEN İNDEKS 2.0'IN KENDİSİ (S-INDEKS-2.0) ══════════════
1.3'ün `fazlar/00-INDEKS.md`i ARŞİVDİR (Reader 2026-09-21: 1.3'ün planlama
belgeleri 2.0'ın girdisi değil) ve artık bu kapının konusu DEĞİLDİR. Kapı
`fazlar/00-INDEKS-2.0.md`i ölçer; üç yasa ona AYNEN uygulanır.

1.3'ün iki göndermesine (`YERLESIM-TABLOSU.md`, `anatomi-tuvali/SPEC.md`)
verilen geçici muafiyet — ad listesi + 2026-10-05 son kullanma — KOD
YOLUNDAN SÖKÜLDÜ. Kapının artık ne tarih dalı ne muafiyet listesi var: bir
hayalet ad, hangi gün olursa olsun, KIRMIZIDIR. İstisna kalıcılaşmadı,
kapandı (Server `DURUM.md` › AÇIK İSTİSNALAR #5).

Üç sıkılaşma geldi:
  · KÖK İLANI: 1.3'ün kusuru "dosyaların NEREDE yaşadığını hiçbir yer
    yazmıyor" idi. 2.0 indeksi köklerini `KÖK (2.0):` satırlarıyla YAZAR;
    kapı ilanla kendi KOKLER'ini birebir karşılaştırır.
  · SONEK EŞLEŞMESİ: ad, yolun SONEKİ olarak çözülür — `IOS/DURUM.md` yalnız
    `…/IOS/DURUM.md`'yi bulur, `IOS-m1c/DURUM.md`'yi değil. Eski çıplak ad
    eşlemesi `anatomi-tuvali/SPEC.md`i HERHANGİ bir `SPEC.md`ye bağlardı.
    Birden çok aday varsa kök sırası, sonra köke en yakın olan kazanır.
  · GEÇİCİ KOPYA TARANMAZ: `.git`'i DOSYA olan klasör bir worktree'dir
    (proje kökünde 210+ kopya, 2026-10-02 ölçümü); gizli klasörler (`.dd-*`
    türev veri, yedekler) de. İkisi de kaynak değildir ve aynı adın yüzlerce
    kopyası çözümü kumara çevirirdi.

Dört yasa:
  Y1  ÇÖZÜLÜR: indekste anılan her faz kaynağı ilan edilen köklerden birinde
      bulunur. Muafiyet YOK.
  Y2  HARİTA TAZE: `KAYNAK-HARITASI.md` indeksin bugünkü kaynak KÜMESİNİ
      taşır — eksik ya da fazla ad varsa kırmızı (harita bayatlarsa
      güvenilmez, güvenilmeyen harita aranmaz).
  Y3  VAKUM: indeks yoksa, okunamazsa ya da `KAYNAK (faz):` satırlarından
      5'ten az ad çıkıyorsa, kökler belge taşımıyorsa KIRMIZI — boş kümede
      her iddia doğrudur ([[feedback_vakum_basari]]).
  Y3b KÖK KAYBI: indeks kök ilan etmiyorsa, ilan edilen kök KOKLER'de ya da
      diskte yoksa, KOKLER ilan edilmemiş bir kökte arıyorsa KIRMIZI — ve
      mesaj "belge yok" DEMEZ: belgeler yerinde olabilir, kapsam kopmuştur.

Kullanım:  python3 tools/plan/kaynak_haritasi_kapisi.py [--yaz]
           `--yaz` haritayı günceller (kapı onsuz hiçbir şey yazmaz).
Sınav:     python3 tools/plan/kaynak_haritasi_mutasyon.py — dört yasa kopyada
           kırılır (hayalet · sonek · kök kaybı · vakum · harita), kapı sahte
           tarihlerde koşar (ikiz) ve AST'te tarih/muafiyet kalmadığı ölçülür.
"""
import os
import re
import sys
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

HOME = Path.home()
VARSAYILAN_PLANS = HOME / ".claude/plans"
PLANS = Path(os.environ.get("PLANS_DIR", VARSAYILAN_PLANS))
SK = HOME / "Desktop/CryptoHighway-SatoshisKeyboard"
IDX = PLANS / "fazlar/00-INDEKS-2.0.md"
HARITA = PLANS / "fazlar/KAYNAK-HARITASI.md"

# ⚠ ÇİPLAK AD ARANIR, YOL DEĞİL (2026-09-09): indeks `Doctrine/X.md` yazıyordu
# ama dosya iOS deposunun `Doctrine/X.md`'sindeydi; tam yolu eşlemeye
# çalışmak o günün yanılgısıydı. 2026-10-02'den beri ad yolun SONEKİ olarak
# eşlenir (`coz()`): çıplak ad hâlâ çalışır, klasörlü ad artık klasörüyle bağlar.
#
# 2.0'ın kökleri — indeksin `KÖK (2.0):` ilanıyla BİREBİR (Y3b). 1.3'ün dört
# `~/Documents` kökü burada YOK: o kökler 1.3 indeksine hizmet ediyordu; 2.0
# adı orada "çözülürse" 1.3 belgesine bağlanırdı — gevşeme olurdu.
KOKLER = [
    PLANS,  # plan §0 + arşiv + fazlar/
    SK,  # 2.0 proje kökü: mimari notları, DERSLER, M0/, icerik/, beş repo
]
ATLA = {"node_modules", ".git", "build", "DerivedData", "Pods", "__pycache__",
        ".build", "Assets.xcassets", "worktrees"}
UZANTI = (".md", ".json", ".jsonl", ".txt")
# ⚠ EŞİK ÖLÇÜMDEN GELİR, TAHMİNDEN DEĞİL ([[feedback_ham_sayi_yaniltir]]).
# 2026-10-02 ölçümü: iki kökte 2.112 belge (plans 123 · proje kökü 1.989;
# worktree'ler ve gizli klasörler hariç). Eşik yarısı.
BELGE_ESIGI = 1000


def kaynak_adlari(metin):
    """`KAYNAK (faz):` satırlarındaki dosya adları — brace genişletmeli."""
    adlar = set()
    for satir in re.findall(r"^KAYNAK \(faz\):\s*(.+)$", metin, re.M):
        for m in re.finditer(r"`([^`]+)`", satir):
            yol = m.group(1)
            b = re.search(r"\{([^}]+)\}", yol)
            hedefler = ([yol[:b.start()] + p.strip() + yol[b.end():]
                         for p in b.group(1).split(",")] if b else [yol])
            for h in hedefler:
                if h.endswith(UZANTI):
                    adlar.add(h)
    return adlar


def ilan_edilen_kokler(metin):
    """`KÖK (2.0):` satırları. `~/.claude/plans` PLANS'tır — `PLANS_DIR`
    aynası (depodaki öteki kapıların kopya üstünde sınanma yolu) dahil."""
    kokler = []
    for yol in re.findall(r"^KÖK \(2\.0\):\s*`([^`]+)`", metin, re.M):
        p = Path(os.path.expanduser(yol))
        kokler.append(PLANS if p == VARSAYILAN_PLANS else p)
    return kokler


def gecici_kopya(dizin):
    """`.git`'i DOSYA olan klasör bir worktree'dir: geçici kopya, kaynak değil."""
    return os.path.isfile(os.path.join(dizin, ".git"))


def indeksle():
    """Kökleri BİR KEZ gezip ad → [(kök sırası, yol), …] tablosu kurar."""
    tablo = {}
    for i, kok in enumerate(KOKLER):
        for dirpath, dirnames, filenames in os.walk(kok):
            dirnames[:] = sorted(
                d for d in dirnames
                if d not in ATLA and not d.startswith(".")
                and not gecici_kopya(os.path.join(dirpath, d)))
            for f in sorted(filenames):
                if f.endswith(UZANTI):
                    tablo.setdefault(f, []).append((i, os.path.join(dirpath, f)))
    return tablo


def coz(ad, tablo):
    """Ad yolun SONEKİ olarak eşleşir; adaylar arasında kök sırası, sonra
    köke en yakın yol kazanır (`IOS/DURUM.md` ≠ `IOS-m1c/DURUM.md`)."""
    sonek = os.sep + ad.strip("/")
    adaylar = [(i, p.count(os.sep), p) for i, p in tablo.get(Path(ad).name, ())
               if p.endswith(sonek)]
    return min(adaylar)[2] if adaylar else None


def _kisalt(p):
    return str(p).replace(str(HOME), "~")


def main() -> int:
    yaz = "--yaz" in sys.argv

    # ═══ Y3 · VAKUM ══════════════════════════════════════════════════════
    if not IDX.exists():
        print("🔴 VAKUM: %s yok — kapı ÖLÇEMEZ. (1.3'ün `00-INDEKS.md`i "
              "arşivdir; yerine geçmez.)" % _kisalt(IDX))
        return 2
    metin = IDX.read_text(encoding="utf-8")
    adlar = kaynak_adlari(metin)
    if len(adlar) < 5:
        print("🔴 VAKUM: indekste yalnız %d faz kaynağı ayrıştırıldı "
              "(beklenen ≥5) — desen bozulmuş olabilir; boş kümede her "
              "iddia doğrudur." % len(adlar))
        return 2

    # ═══ Y3b · KÖK KAYBI, BELGE KAYBI DEĞİLDİR ═══════════════════════════
    # 🔴 BU KURALI MUTASYON ÖĞRETTİ: `PLANS` kökünü sökünce kapı "8 belge
    # çözülemedi" dedi. Doğru cümle değil — belgeler yerinde, KAPSAM koptu.
    # O mesajla operatör belge aramaya çıkar; oysa arıza kökte. Bugünün
    # dersinin ta kendisi: yokluk iddiası önce KAPSAMINI sınamalı
    # ([[feedback_yokluk_iddiasi]]). 2026-10-02: kökü yalnız diskten değil
    # KOKLER listesinden sökmek de aynı sessiz yanılgıydı (kapı yine "N belge
    # çözülemedi" derdi) — indeksin kök ilanı onu da yakalar.
    ilan = ilan_edilen_kokler(metin)
    kokler = {Path(k).resolve() for k in KOKLER}
    ilan_c = {Path(k).resolve() for k in ilan}
    kapsamsiz = [k for k in ilan if Path(k).resolve() not in kokler]
    ilansiz = [k for k in KOKLER if Path(k).resolve() not in ilan_c]
    diskte_yok = [k for k in KOKLER if not Path(k).is_dir()]
    if not ilan or kapsamsiz or ilansiz or diskte_yok:
        print("🔴 KÖK KAYBI — kapsam koptu:")
        if not ilan:
            print("   ✕ indeks hiçbir `KÖK (2.0):` satırı taşımıyor — "
                  "kaynakların nerede yaşadığı yazılı değil")
        for k in kapsamsiz:
            print("   ✕ %s — indeks ilan ediyor, kapı ARAMIYOR (KOKLER'de yok)"
                  % _kisalt(k))
        for k in ilansiz:
            print("   ✕ %s — kapı arıyor, indeks İLAN ETMİYOR" % _kisalt(k))
        for k in diskte_yok:
            print("   ✕ %s — diskte yok" % _kisalt(k))
        print("   Bu bir 'kaynak eksik' bulgusu DEĞİLDİR: belgeler yerinde "
              "olabilir, arama onlara ULAŞAMIYOR. Önce kökü onar.")
        return 2

    tablo = indeksle()
    toplam = sum(len(v) for v in tablo.values())
    if toplam < BELGE_ESIGI:
        print("🔴 VAKUM: %d kökte yalnız %d belge bulundu (ölçüm 2.112, eşik "
              "%d) — kökler bağlı değil; 'kaynak yok' burada ÖLÇÜM DEĞİL."
              % (len(KOKLER), toplam, BELGE_ESIGI))
        return 2

    cozulen, cozulmeyen = {}, []
    for a in sorted(adlar):
        p = coz(a, tablo)
        if p:
            cozulen[a] = p
        else:
            cozulmeyen.append(a)

    # ═══ Y1 · ÇÖZÜLÜR ════════════════════════════════════════════════════
    if cozulmeyen:
        print("🔴 İNDEKS HAYALET KAYNAĞA İŞARET EDİYOR — %d belge "
              "çözülemedi" % len(cozulmeyen))
        print("   KAPSAM: %d belge · %d kök" % (toplam, len(KOKLER)))
        for a in cozulmeyen:
            print("   ✕ %s" % a)
        print("   ⇒ Belge taşındıysa indeks satırını düzelt; silindiyse "
              "satır kaynaksız kalır ve o fazın kalemleri ÖLÇÜLEMEZ.")
        return 1

    # ═══ Y2 · HARİTA TAZE ════════════════════════════════════════════════
    satirlar = ["# FAZ KAYNAK HARİTASI — 2.0 indeksinin adlarını DİSKTE çözer",
                "",
                "> Elle yazılmaz: Server'da `python3 tools/plan/kaynak_haritasi_kapisi.py --yaz`",
                "> üretir. İndeks: `fazlar/00-INDEKS-2.0.md` (1.3'ün `00-INDEKS.md`i",
                "> arşivdir, burada yok). Bir belge taşınırsa kapı kırmızı yanar ve",
                "> harita yenilenir. Bu dosya olmadan her oturum aramayı baştan yapar",
                "> — ve bir kez neredeyse *\"186 alt-faz sahipsiz\"* diye yanlış",
                "> bir manşete yol açtı.",
                "",
                "| indekste yazan | diskte |", "|---|---|"]
    for a, p in sorted(cozulen.items()):
        satirlar.append("| `%s` | `%s` |" % (a, _kisalt(p)))
    yeni = "\n".join(satirlar) + "\n"

    if yaz:
        HARITA.parent.mkdir(parents=True, exist_ok=True)
        HARITA.write_text(yeni, encoding="utf-8")
        print("✅ HARİTA YAZILDI → %s (%d kaynak)"
              % (HARITA.name, len(cozulen)))
        return 0

    if not HARITA.exists():
        print("🔴 HARİTA YOK — `--yaz` ile kurulmadan bu kapı yalnız yarım "
              "iş yapar (%d kaynak çözüldü ama kayıt yok)." % len(cozulen))
        return 1

    eski_adlar = set(re.findall(r"^\| `([^`]+)` \|", HARITA.read_text(
        encoding="utf-8"), re.M))
    if eski_adlar != adlar:
        eksik = sorted(adlar - eski_adlar)
        fazla = sorted(eski_adlar - adlar)
        print("🔴 HARİTA BAYAT — indeksin kaynak kümesiyle tutmuyor.")
        if eksik:
            print("   haritada YOK : %s" % " · ".join(eksik))
        if fazla:
            print("   indekste YOK : %s" % " · ".join(fazla))
        print("   ⇒ `--yaz` ile yenile. Güvenilmeyen harita aranmaz.")
        return 1

    print("✅ FAZ KAYNAKLARI ÇÖZÜLÜYOR — 2.0 indeksi: %d kaynağın %d'i diskte "
          "(%d belge · %d kök · muafiyet 0) · harita taze"
          % (len(adlar), len(cozulen), toplam, len(KOKLER)))
    return 0


sys.exit(main())
