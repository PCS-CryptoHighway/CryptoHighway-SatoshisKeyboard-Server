#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""CANLIYA İNİŞ MALİYETİ — entegrasyon dalı sessizce pahalanmasın (indeks:7.18).

🔴 NEDEN VAR — VE BİR SAYIYI DÜZELTTİ (2026-09-09):
Yeni anatomi (matruşka omurga) `IOS-anatomi @ feat/ev-ekrani`
hattında büyüyor. Bu hattın canlıya nasıl ineceği HİÇBİR PLANDA yazılı değil
ve kayıtlı ders şu: *"karar geciktikçe pahalanır"*.

Dün bu ayrışmayı `main`e karşı ölçtüm ve **905 commit** dedim. YANLIŞTI:
her iki depoda da `main` ÜÇ AY BAYAT (son commit 2026-06-13); canlı hat
`feat/simulated-framing-compliance`. Bayat bir tabana karşı ölçülen mesafe
bir maliyet değil bir yanılsamadır ([[feedback_push_dogrulama]] ile aynı
sınıf: bu depoda `main` bir üretim dalı DEĞİLDİR).

GERÇEK ÖLÇÜM (aynı gün, doğru tabanla):
    ortak ata 2026-08-29 · canlı→183 commit · anatomi→18 commit
    anatomi 29 dosyaya dokundu · canlı 335 · ÇAKIŞMA 14 (9'u kod, 5'i defter)
Yani iniş, 905 commit'lik bir uzlaştırma değil **9 kod dosyalık bir birleşme**.
Sayı, kararı tersine çevirecek kadar farklıdır.

═══ KURAL ═══════════════════════════════════════════════════════════════════
Bu bir MANDAL DEĞİL. Çakışma yüzeyi doğal olarak büyür (canlı hat her gün
dosyaya dokunur) ve büyümeyi "ihlal" saymak gürültü üretir; gürültülü kapı
bir gün susturulur. Kapının ölçtüğü tek şey ŞU: **inmemiş bir entegrasyon
dalı, ortak atasından ne kadar uzaklaştı.**

  Y1  YAŞ: anatomi hattında inmemiş commit VARSA, ortak ata `ESIK_GUN`den
      eski olamaz. Bir aydan yaşlı entegrasyon dalı bilinen bir tuzaktır:
      maliyet lineer değil, çakışan dosya başına ÜSTEL büyür.
  Y2  TABAN DOĞRU: karşılaştırma `main`e karşı YAPILMAZ — bu depoda `main`
      bir üretim dalı değildir ve bayattır. Kapı bunu KENDİ sınar.
  Y3  VAKUM: iki dal da çözülemiyorsa ya da ortak ata yoksa KIRMIZI;
      "ölçemedim" ile "sorun yok" aynı şey değildir.
  Y4  İNİŞİ TANI (2026-09-29): "inmemiş" = canlıda KARŞILIĞI OLMAYAN commit,
      soy (ancestry) değil. Dal commit'i canlıda aynı YAZAR TARİHİ + aynı
      BAŞLIKLA varsa inmiştir (cherry-pick ikisini de korur — deterministik
      git gerçeği, elle yazılmış muafiyet değil). Yalnız DEFTER dosyalarına
      dokunan commit KOD değildir: iniş onu bilerek atlar, ayrı raporlanır.
      Karşılığı olmayan tek bir KOD commit'i Y1'i yeniden açar (kendiliğinden
      kapanır: dal canlıdan tazelenmeden büyürse kapı yine kırmızı).

🔴 Y4 NEDEN VAR — TAKVİM BOMBASI (2026-09-29):
Hat 2026-09-11'de İNDİ: `merge(inis/anatomi-1)` `7248457c` — dalın 18
commit'inin 15'i cherry-pick'le canlıya taşındı, 3 salt-defter commit'i
bilerek atlandı. Cherry-pick soy kurmaz; `rev-list` 18'i hâlâ "inmemiş"
saydı, iniş dosyaları "ÇAKIŞMA 23 KOD" diye büyüttü ve ortak ata 30 günü
geçtiği gün (09-29) inmiş bir hat için her Server push'u reddedildi.
Kapı "done"ın ne demek olduğunu bilmiyordu. Karar: DERSLER.md KARAR 26.

Kullanım:  python3 tools/plan/inis_maliyeti_kapisi.py [--bugun YYYY-MM-DD]
           `--bugun` YALNIZ mutasyon sınavı içindir (yaş kuralını sınamak).
"""
import os
import subprocess
import sys
from datetime import date, datetime
from pathlib import Path
import sys as _sys
_sys.path.insert(0, str(Path(__file__).resolve().parent))
from ios_koku import ios_koku, ios_kardes  # noqa: E402  (#419)

# `INIS_ANATOMI_DEPO` YALNIZ mutasyon sınavı içindir (sentetik depo).
# #419 düzeltmesi (alfa iniş zinciri 11-26): anatomi deposu bu makinede kullanıcının KENDİ
# ~/Documents/CryptoHighwayIOS-anatomi klasöründe (başka kullanıcının değil). Kardeş
# IOS-anatomi yoksa oraya bakılır; o da yoksa kardeş yol döner → Y3 VAKUM (sessiz yeşil yok).
_ANATOMI_KARDES = ios_kardes("anatomi")
_ANATOMI_EV = Path.home() / "Documents" / "CryptoHighwayIOS-anatomi"
ANATOMI_DEPO = Path(os.environ.get("INIS_ANATOMI_DEPO")
                    or (_ANATOMI_KARDES if _ANATOMI_KARDES.exists() or not _ANATOMI_EV.exists()
                        else _ANATOMI_EV))
CANLI = "feat/simulated-framing-compliance"
DAL = "feat/ev-ekrani"
ESIK_GUN = 30
YABANCI_GIT_ORTAMI = {k: v for k, v in os.environ.items() if k not in ("GIT_DIR", "GIT_WORK_TREE", "GIT_INDEX_FILE")}
# Motor/defter dosyaları çakışma sayılır ama KOD değildir — ayrı raporlanır.
DEFTER = ("DURUM.md", "CEVAPLAR.md", "CLAUDE.md", "HUKUM-DEFTERI.md",
          "THE_NEW_READER.md")


def git(*a):
    # Başka depoya bakan git: kancanın dışa verdiği GIT_DIR/GIT_WORK_TREE/GIT_INDEX_FILE o depoyu ezmesin (pre-push 2026-09-25).
    r = subprocess.run(["git", "-C", str(ANATOMI_DEPO), *a],
                       capture_output=True, text=True, env=YABANCI_GIT_ORTAMI)
    return r.stdout.strip() if r.returncode == 0 else None


def yalniz_defter(h):
    dosyalar = (git("diff-tree", "--no-commit-id", "--name-only", "-r", h)
                or "").splitlines()
    return bool(dosyalar) and all(Path(p).name in DEFTER for p in dosyalar)


def inis_ayrimi(ata):
    """Y4 · dalın canlıda olmayan commit'lerini üçe ayırır:
    inmiş (yazar tarihi + başlık canlıda) · inmemiş defter · inmemiş KOD."""
    canli_imza = set((git("log", "--format=%ad%x09%s", "--date=raw",
                          "%s..%s" % (ata, CANLI)) or "").splitlines())
    inmis, defter, kod = [], [], []
    for satir in (git("log", "--format=%h%x09%ad%x09%s", "--date=raw",
                      "%s..%s" % (CANLI, DAL)) or "").splitlines():
        h, ad, konu = satir.split("\t", 2)
        if "%s\t%s" % (ad, konu) in canli_imza:
            inmis.append(h)
        elif yalniz_defter(h):
            defter.append("%s %s" % (h, konu))
        else:
            kod.append("%s %s" % (h, konu))
    return inmis, defter, kod


def main() -> int:
    bugun = date.today()
    if "--bugun" in sys.argv:
        bugun = datetime.strptime(
            sys.argv[sys.argv.index("--bugun") + 1], "%Y-%m-%d").date()

    # ═══ Y3 · VAKUM ══════════════════════════════════════════════════════
    if not ANATOMI_DEPO.exists():
        print("🔴 VAKUM: anatomi deposu yok (%s) — kapı ÖLÇEMEZ." % ANATOMI_DEPO)
        return 2
    for d in (CANLI, DAL):
        if git("rev-parse", "--verify", d) is None:
            print("🔴 VAKUM: `%s` dalı çözülemedi — 'ayrışma yok' DEMEK "
                  "DEĞİLDİR." % d)
            return 2
    ata = git("merge-base", CANLI, DAL)
    if not ata:
        print("🔴 VAKUM: ortak ata bulunamadı — ölçüm kurulamıyor.")
        return 2

    # ═══ Y2 · TABAN DOĞRU — `main` bir üretim dalı DEĞİLDİR ══════════════
    # Kapı kendi tabanını sınar: `main` canlı hattan geride ise ona karşı
    # ölçülen her mesafe yanılsamadır (bu kapı 905'lik bir yanılsamayı
    # düzeltmek için doğdu).
    main_ata = git("merge-base", "main", CANLI)
    if main_ata and main_ata != git("rev-parse", CANLI):
        geride = git("rev-list", "--count", "main..%s" % CANLI)
        if geride and int(geride) > 0:
            print("ⓘ TABAN NOTU: `main` canlı hattan %s commit GERİDE — "
                  "karşılaştırma `%s` ile yapılıyor." % (geride, CANLI))

    ata_tarih = git("log", "-1", "--format=%cs", ata)
    yas = (bugun - datetime.strptime(ata_tarih, "%Y-%m-%d").date()).days

    sayim = git("rev-list", "--left-right", "--count", "%s...%s" % (CANLI, DAL))
    sol, sag = (int(x) for x in sayim.split())

    inmis, inmemis_defter, inmemis_kod = inis_ayrimi(ata)

    ana_d = set((git("diff", "--name-only", "%s..%s" % (ata, DAL)) or "").splitlines())
    canli_d = set((git("diff", "--name-only", "%s..%s" % (ata, CANLI)) or "").splitlines())
    ortak = sorted(x for x in ana_d & canli_d if x)
    kod = [x for x in ortak if Path(x).name not in DEFTER]
    defter = [x for x in ortak if Path(x).name in DEFTER]

    print("══ CANLIYA İNİŞ MALİYETİ ══  %s ← %s" % (CANLI, DAL))
    print("   ortak ata      : %s (%s · %d gün)" % (ata[:8], ata_tarih, yas))
    print("   canlıda fazla  : %d commit" % sol)
    print("   soyda olmayan  : %d commit · %d dosya" % (sag, len(ana_d)))
    print("   Y4 ayrımı      : %d inmiş (cherry-pick) · %d inmemiş defter · "
          "%d inmemiş KOD" % (len(inmis), len(inmemis_defter), len(inmemis_kod)))

    if sag == 0:
        print("\n✅ İNMEMİŞ İŞ YOK — entegrasyon dalı canlıyla aynı noktada.")
        return 0

    if not inmemis_kod:
        # Ortak dosyalar burada çakışma DEĞİL, inişin kendisidir — listelenmez.
        print("\n✅ HAT İNDİ (Y4) — dalın %d commit'i canlıda aynı yazar tarihi "
              "+ başlıkla var; %d salt-defter commit'i inmez (bilerek)."
              % (len(inmis), len(inmemis_defter)))
        for p in inmemis_defter:
            print("      · defter %s" % p[:100])
        print("   ⓘ Yaş kuralı (Y1) uyur: ortak ata %d gün, ama inmemiş KOD yok. "
              "Dala canlıda karşılığı olmayan KOD commit'i gelirse kapı "
              "yeniden ölçer." % yas)
        return 0

    print("   ÇAKIŞMA        : %d (%d KOD · %d defter)"
          % (len(ortak), len(kod), len(defter)))
    for p in kod:
        print("      ✕ %s" % p)
    print("   temiz taşınır  : %d dosya" % len(ana_d - canli_d))
    print("   inmemiş KOD commit'leri:")
    for p in inmemis_kod:
        print("      ✕ %s" % p[:100])

    # ═══ Y1 · YAŞ ════════════════════════════════════════════════════════
    if yas > ESIK_GUN:
        print("\n🔴 ENTEGRASYON DALI YAŞLANDI — ortak ata %d gün (eşik %d)."
              % (yas, ESIK_GUN))
        # ⚠ BU ÜÇ SATIR BİR KEZ ÇÖKTÜ: `%d` bir satırdaydı, `% len(kod)`
        # diğerinde — kırmızı yol `TypeError` fırlatıyordu. Mutasyon sınavı
        # rc=1 gördü ve "geçti" sandı; oysa kapı hükmünü HİÇ BASMAMIŞTI.
        # Kırmızı yolu çöken bir kapı, mesajını hiç vermemiş bir kapıdır
        # ([[feedback_kapi_kanit_imha]]) — ve çıkış kodu ikisini AYNI gösterir.
        print("   İniş maliyeti lineer değil ÇAKIŞAN DOSYA BAŞINA büyür: "
              "bugün %d kod dosyası çakışıyor ve canlı hat her gün yenisine "
              "dokunuyor. Kayıtlı ders: 'karar geciktikçe pahalanır'."
              % len(kod))
        print("   ⇒ Ya iniş yapılır ya dal canlıdan TAZELENİR; beklemek üçüncü")
        print("     bir seçenek değil, en pahalı seçenektir.")
        return 1

    print("\n✅ İNİŞ MALİYETİ ÖLÇÜLÜ VE TAZE — ata %d gün ≤ eşik %d · "
          "%d kod dosyası çakışıyor" % (yas, ESIK_GUN, len(kod)))
    return 0


sys.exit(main())
