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

Üç yasa:
  Y1  ÇÖZÜLÜR: indekste anılan her faz kaynağı altı kökten birinde bulunur.
  Y2  HARİTA TAZE: `KAYNAK-HARITASI.md` indeksin bugünkü kaynak KÜMESİNİ
      taşır — eksik ya da fazla ad varsa kırmızı (harita bayatlarsa
      güvenilmez, güvenilmeyen harita aranmaz).
  Y3  VAKUM: indeks okunamaz ya da hiç `KAYNAK (faz):` satırı yoksa
      KIRMIZI — boş kümede her iddia doğrudur ([[feedback_vakum_basari]]).

Kullanım:  python3 tools/plan/kaynak_haritasi_kapisi.py [--yaz]
           `--yaz` haritayı günceller (kapı onsuz hiçbir şey yazmaz).
"""
import os
import re
import sys
from pathlib import Path

HOME = Path.home()
D = HOME / "Documents"
PLANS = Path(os.environ.get("PLANS_DIR", HOME / ".claude/plans"))
IDX = PLANS / "fazlar/00-INDEKS.md"
HARITA = PLANS / "fazlar/KAYNAK-HARITASI.md"

# ⚠ ÇİPLAK AD ARANIR, YOL DEĞİL: indeks `Doctrine/X.md` yazıyor ama dosya
# `~/Documents/CryptoHighwayIOS/Doctrine/X.md`te. Yolu eşlemeye çalışmak
# bugünkü yanılgının ta kendisiydi.
KOKLER = [
    PLANS,
    D / "CryptoHighwayIOS",
    D / "CryptoH1/CryptoHighwayServer",
    D / "CryptoHighwayIOS-gorsel",
    D / "CryptoHighwayIOS-anatomi",
    D / "CryptoHighwayRaporlari",
]
ATLA = {"node_modules", ".git", "build", "DerivedData", "Pods", "__pycache__",
        ".build", "Assets.xcassets", "worktrees"}
UZANTI = (".md", ".json", ".jsonl", ".txt")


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


def indeksle():
    """Altı kökü BİR KEZ gezip ad → yol tablosu kurar."""
    tablo = {}
    for kok in KOKLER:
        if not kok.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(kok):
            dirnames[:] = [d for d in dirnames if d not in ATLA]
            for f in filenames:
                if f.endswith(UZANTI) and f not in tablo:
                    tablo[f] = os.path.join(dirpath, f)
    return tablo


# ─────────────────────────────────────────────────────────────────────────────
# 1.3 ARŞİVİ — 2.0'DA GEÇERSİZ GÖNDERMELER (Reader hükmü 2026-09-21)
#
# `fazlar/00-INDEKS.md` iki belgeye işaret ediyor ve ikisi de hiçbir deponun
# git geçmişinde yok: eski makinede İZLENMEYEN dosyalardı. Reader hükmü:
#   "YERLESIM-TABLOSU.md ve anatomi-tuvali/SPEC.md 1.3'ün PLANLAMA
#    belgeleridir, 2.0'ın tasarım girdisi DEĞİLDİR. 2.0'ın anatomisinin tek
#    kaynağı ~/.claude/plans/humming-yawning-moon.md §0.3 ve M0 taslaklarıdır;
#    eski düzen yalnız Classic kabuğunda, KODDAKİ hâliyle yaşar."
# Yani bu iki ad aranacak bir kayıp değil, kapanmış bir dönemin başlığıdır.
# Eski hesaptan başka hiçbir şey alınmayacak (aynı hüküm).
#
# 🔴 KALICI DEĞİL — İKİ YOLDAN ÖLÜR:
#   (a) 2.0 KENDİ KAYNAK HARİTASINI yazınca: `fazlar/00-INDEKS-2.0.md`
#       doğduğu an muafiyet düşer ve kapı o haritayı ölçmeye başlar.
#       2.0'ın kaynağı plan §0 + repo CLAUDE.md/DURUM.md'dir; M1-B'de o
#       harita yazılacak ve bu istisna onunla birlikte sona erecek.
#   (b) SON KULLANMA 2026-10-05 (14 gün) — harita yazılmazsa kapı kırmızı
#       yanar ve hiçbir şey onu susturmaz.
ARSIV_1_3 = {
    "YERLESIM-TABLOSU.md": "1.3 yerleşim planı · 2.0 anatomisi plan §0.3 + M0 taslakları",
    "anatomi-tuvali/SPEC.md": "1.3 anatomi tuvali · 2.0'da geçersiz (Classic kabuğu kodda yaşar)",
}
INDEKS_2_0 = PLANS / "fazlar/00-INDEKS-2.0.md"
ARSIV_SON_KULLANMA = (2026, 10, 5)


def main() -> int:
    yaz = "--yaz" in sys.argv

    # ═══ Y3 · VAKUM ══════════════════════════════════════════════════════
    if not IDX.exists():
        print("🔴 VAKUM: %s yok — kapı ÖLÇEMEZ." % IDX)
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
    # ([[feedback_yokluk_iddiasi]]).
    yok_kok = [k for k in KOKLER if not k.exists()]
    if yok_kok:
        print("🔴 KAPSAM KOPTU — %d kök diskte yok:" % len(yok_kok))
        for k in yok_kok:
            print("   ✕ %s" % str(k).replace(str(HOME), "~"))
        print("   Bu bir 'kaynak eksik' bulgusu DEĞİLDİR: belgeler yerinde "
              "olabilir, arama onlara ULAŞAMIYOR. Önce kökü onar.")
        return 2

    tablo = indeksle()
    # ⚠ EŞİK ÖLÇÜMDEN GELİR, TAHMİNDEN DEĞİL: ilk yazımda 500 koydum çünkü
    # aklımda "8539 dosya" vardı — ama o TÜM dosyalardı; bu tablo yalnız
    # BELGELERİ (.md/.json/.txt) sayıyor ve ölçüm 306. Uydurma bir eşik,
    # kapıyı daha ilk koşuda vakuma düşürdü ([[feedback_ham_sayi_yaniltir]]).
    if len(tablo) < 150:
        print("🔴 VAKUM: altı kökte yalnız %d belge bulundu (ölçüm 306, "
              "eşik 150) — kökler bağlı değil; 'kaynak yok' burada ÖLÇÜM "
              "DEĞİL." % len(tablo))
        return 2

    cozulen, cozulmeyen = {}, []
    for a in sorted(adlar):
        p = tablo.get(Path(a).name)
        if p:
            cozulen[a] = p
        else:
            cozulmeyen.append(a)

    # ═══ 1.3 ARŞİVİ — muaf, ama yalnız iki koşul birden dururken ═════════
    import datetime as _dt
    _son = _dt.date(*ARSIV_SON_KULLANMA)
    _harita_var = INDEKS_2_0.exists()
    _suresi_doldu = _dt.date.today() > _son
    _muaf = [a for a in cozulmeyen if a in ARSIV_1_3]
    if _muaf and not _harita_var and not _suresi_doldu:
        # SESSİZ MUAFİYET YOK: gerekçe ve ölüm koşulu HER KOŞUDA basılır.
        print("ⓘ 1.3 ARŞİVİ (%d) — indeks göndermesi 2.0'da GEÇERSİZ (Reader 2026-09-21):" % len(_muaf))
        for a in _muaf:
            print("   · %s — %s" % (a, ARSIV_1_3[a]))
        print("   2.0'ın anatomisi: plan §0.3 + M0 taslakları. Eski düzen yalnız Classic kabuğunda, kodda.")
        print("   Düşme koşulu: %s doğduğu an, ya da %s (kalan %d gün)."
              % (INDEKS_2_0.name, _son, (_son - _dt.date.today()).days))
        cozulmeyen = [a for a in cozulmeyen if a not in ARSIV_1_3]
    elif _muaf and _harita_var:
        print("ⓘ 1.3 arşivi muafiyeti DÜŞTÜ: %s yazılmış — kapı 2.0'ın kendi haritasını ölçüyor."
              % INDEKS_2_0.name)

    # ═══ Y1 · ÇÖZÜLÜR ════════════════════════════════════════════════════
    if cozulmeyen:
        print("🔴 İNDEKS HAYALET KAYNAĞA İŞARET EDİYOR — %d belge "
              "çözülemedi" % len(cozulmeyen))
        print("   KAPSAM: %d belge · %d kök" % (len(tablo), len(KOKLER)))
        for a in cozulmeyen:
            print("   ✕ %s" % a)
        print("   ⇒ Belge taşındıysa kökü ekle; silindiyse indeks satırı "
              "kaynaksız kalır ve o fazın kalemleri ÖLÇÜLEMEZ.")
        return 1

    # ═══ Y2 · HARİTA TAZE ════════════════════════════════════════════════
    satirlar = ["# FAZ KAYNAK HARİTASI — indeksin adlarını DİSKTE çözer",
                "",
                "> Elle yazılmaz: `python3 tools/plan/kaynak_haritasi_kapisi.py --yaz`",
                "> üretir. Bir belge taşınırsa kapı kırmızı yanar ve harita",
                "> yenilenir. Bu dosya olmadan her oturum aramayı baştan yapar",
                "> — ve bir kez neredeyse *\"186 alt-faz sahipsiz\"* diye yanlış",
                "> bir manşete yol açtı.",
                "",
                "| indekste yazan | diskte |", "|---|---|"]
    for a, p in sorted(cozulen.items()):
        satirlar.append("| `%s` | `%s` |" % (a, p.replace(str(HOME), "~")))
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

    print("✅ FAZ KAYNAKLARI ÇÖZÜLÜYOR — %d kaynağın %d'i diskte bulundu "
          "(%d belge · %d kök) · harita taze"
          % (len(adlar), len(cozulen), len(tablo), len(KOKLER)))
    return 0


sys.exit(main())
