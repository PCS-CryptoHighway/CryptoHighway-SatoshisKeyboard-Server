#!/usr/bin/env python3
"""
KAYIT SALONU — MUTASYON KOŞUCUSU
================================
Bir nöbetin YEŞİL olması onun ISIRDIĞINI kanıtlamaz. Bu betik bildirimi tek
tek bozar ve her bozmanın KENDİ yasasını kırdığını ölçer.

DİSK ÖNCE: yedek, mutasyon uygulanmadan ÖNCE diske yazılır ve her tur sonucu
ANINDA dosyaya eklenir — `finally` öldürülen süreçte KOŞMAZ, yedek koşar.

Kullanım:  python3 tools/nobet/kayit-salonu-mutasyon.py
Çıktı:     reports/kayit-salonu-mutasyon/sonuc.md
Yedek:     reports/kayit-salonu-mutasyon/yedek/kayit-salonu.icerik.ts.orig
"""
import io
import os
import re
import shutil
import subprocess
import sys

KOK = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HEDEF = os.path.join(KOK, "src/content/kayit-salonu/kayit-salonu.icerik.ts")
NOBET = "tests/icerik/kayit-salonu-nobet.test.ts"
CIKTI_DIZIN = os.path.join(KOK, "reports/kayit-salonu-mutasyon")
YEDEK = os.path.join(CIKTI_DIZIN, "yedek", "kayit-salonu.icerik.ts.orig")
SONUC = os.path.join(CIKTI_DIZIN, "sonuc.md")

# (ad, kırdığı yasa, eski, yeni) — her mutasyon KENDİ kuralını kırar.
MUTASYONLAR = [
    (
        "MB1",
        "YASA-3 (dört katman da ücretsiz)",
        "DÜŞÜŞ DOSYASI',\n    ucretli: false,",
        "DÜŞÜŞ DOSYASI',\n    ucretli: true,",
    ),
    (
        "MB2",
        "YASA-5 (dosya uydurmaz)",
        "kaynak: 'ActiveMission.closePrice',",
        "kaynak: 'ActiveMission.exitTick',",
    ),
    (
        "MB3",
        "YASA-8 (referans IP taşınmaz)",
        "enMetin: 'THE RECORD HALL',",
        "enMetin: 'THE RECORD HALL — BATTLE REPORT',",
    ),
    (
        "MB4",
        "YASA-9 (ölçülmemiş maliyet eklenmez)",
        "    rdlYolu: null,\n    durum: 'PARK-OLCUM',",
        "    rdlYolu: null,\n    durum: 'CANLI',",
    ),
    (
        "MB5",
        "YASA-4 (masa kurulu — kolon uydurulmaz)",
        "kolonlar: ['id', 'userId', 'score', 'mr', 'scoredAt']",
        "kolonlar: ['id', 'userId', 'score', 'mr', 'createdAt']",
    ),
    (
        "KONTROL",
        "— (hiçbir yasa kırılmamalı)",
        "Kayıt bir kupa değildir.",
        "Kayıt asla bir kupa değildir.",
    ),
]


def oku(yol):
    return io.open(yol, encoding="utf-8").read()


def yaz(yol, govde):
    io.open(yol, "w", encoding="utf-8").write(govde)


def nobet_kos():
    """Nöbeti koşar; (gecti, kirilan_test_adlari) döner."""
    p = subprocess.run(
        ["npx", "jest", NOBET, "--silent"],
        cwd=KOK,
        capture_output=True,
        text=True,
    )
    # ANSI renk kaçışları ayıklanmadan başlık kalıbı EŞLEŞMEZ: "kırılan test"
    # listesi sessizce boş döner ve karne, mutasyonun KENDİ yasasını kırdığını
    # gösteremez ([[feedback_vakum_basari]] — boş liste bir başarı değil körlük).
    cikti = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    kirilan = re.findall(r"●\s+KAYIT SALONU NÖBETİ ›\s+([^\n]+)", cikti)
    # aynı test hem özet hem detayda geçer — tekilleştir, sırayı koru
    tekil = list(dict.fromkeys(x.strip() for x in kirilan))
    return p.returncode == 0, tekil


def ekle(satir):
    with io.open(SONUC, "a", encoding="utf-8") as f:
        f.write(satir + "\n")
        f.flush()
        os.fsync(f.fileno())


def main():
    os.makedirs(os.path.dirname(YEDEK), exist_ok=True)

    # 1) DİSK ÖNCE — yedek, tek satır bile değiştirilmeden alınır.
    shutil.copyfile(HEDEF, YEDEK)
    orijinal = oku(HEDEF)

    yaz(SONUC, "# KAYIT SALONU — MUTASYON KARNESİ\n")
    ekle("Hedef: `src/content/kayit-salonu/kayit-salonu.icerik.ts`")
    ekle("Nöbet: `%s`" % NOBET)
    ekle("Yedek: `%s`\n" % os.path.relpath(YEDEK, KOK))

    gecti, _ = nobet_kos()
    ekle("## M0 — mutasyonsuz taban")
    ekle("- sonuç: **%s**\n" % ("YEŞİL" if gecti else "🔴 KIRMIZI (taban bozuk!)"))
    if not gecti:
        ekle("Taban kırmızıyken mutasyon ölçümü ANLAMSIZDIR. Durduruldu.")
        return 1

    tum_dogru = True
    for ad, yasa, eski, yeni in MUTASYONLAR:
        if eski not in orijinal:
            ekle("## %s — 🔴 UYGULANAMADI (kalıp bulunamadı)" % ad)
            ekle("- ⚠ Sıfırıncı soru: mutasyon gerçekten uygulandı mı? HAYIR.\n")
            tum_dogru = False
            continue

        yaz(HEDEF, orijinal.replace(eski, yeni, 1))
        gecti, kirilan = nobet_kos()
        # her turda ORİJİNALE dön — bir sonraki mutasyon temiz zeminde koşsun
        yaz(HEDEF, orijinal)

        beklenen_kirmizi = ad != "KONTROL"
        dogru = (not gecti) if beklenen_kirmizi else gecti
        tum_dogru = tum_dogru and dogru

        ekle("## %s — %s" % (ad, yasa))
        ekle("- mutasyon: `%s` → `%s`" % (eski.replace("\n", "⏎"), yeni.replace("\n", "⏎")))
        ekle("- nöbet: **%s**" % ("YEŞİL" if gecti else "KIRMIZI"))
        if kirilan:
            for k in kirilan:
                ekle("  - kırılan: %s" % k)
        ekle("- hüküm: %s\n" % ("✅ beklendiği gibi" if dogru else "🔴 YASA ISIRMADI"))

    # yedekten geri yükleme — dosya zaten orijinal, yine de kanıt için doğrula
    ekle("## Kapanış")
    ekle("- hedef dosya yedekle birebir: **%s**"
         % ("EVET" if oku(HEDEF) == oku(YEDEK) else "🔴 HAYIR — elle geri yükle"))
    ekle("- tüm hükümler beklendiği gibi: **%s**" % ("EVET" if tum_dogru else "🔴 HAYIR"))
    return 0 if tum_dogru else 2


if __name__ == "__main__":
    sys.exit(main())
