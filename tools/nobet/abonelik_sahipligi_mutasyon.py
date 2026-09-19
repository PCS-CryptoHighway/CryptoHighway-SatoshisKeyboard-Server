#!/usr/bin/env python3
"""ABONELİK SAHİPLİĞİ + YENİ ÖDEME · MUTASYON SINAVI (2026-09-18 · hüküm 21.301)

Kalem: Apple kimliği bir, oyun hesabı iki. Ödeyen hesap imzalı jetonla
kanıtlanırsa abonelik ona devredilir; kanıt yoksa kilit (409) kalır; bildirim
ödemeden önce satırı "etkin" yapmış olsa bile aynı planla yapılan yeni ödeme
ödülünü alır.

Her mutasyon GERÇEK bir kusur sınıfını geri getirir ve KENDİ testini kırmalı
(yalnız "bir şey kırıldı" yetmez — kırılan testin adı da denetlenir):

  M1  devir hiç yapılmaz (eski hâl)        → ödeyen hesap 409 yer
  M2  jeton denetimi sökülür               → ele geçirilmiş işlem devredilir
  M3  "yeni ödeme" sinyali sökülür         → bildirim-önce yarışında ödül yok
  M4  yeni ödeme YENİLEMEYİ de sayar       → çift teslim
  M5  jeton biçimi bir bit kayar           → iOS ile sunucu ayrışır (toplu 403)
  M6  cihaz belgesi yok sayılır (21.302)   → etkin abonelik kalıcı çıkmaz
  M7  belge aboneliğe bakmadan kabul       → başka abonelik devredilir

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  python3 tools/nobet/abonelik_sahipligi_mutasyon.py
Karne:  tools/nobet/abonelik-sahipligi-mutasyon-karnesi.txt
"""
import os
import re
import shutil
import signal
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
SERVIS = KOK / "src/features/subscription/subscription-purchase.service.ts"
JETON = KOK / "src/features/store-provider/hesap-jetonu.ts"
SUITLER = ["tests/purchase/subscription-purchase.test.ts", "tests/store-provider/hesap-jetonu.test.ts"]
KARNE = Path(__file__).resolve().parent / "abonelik-sahipligi-mutasyon-karnesi.txt"


SURE_SINIRI_SN = 300  # temiz koşu ~10 sn sürüyor


def kos() -> tuple[str, str, list[str]]:
    # 🔴 İLK KOŞUM 69 DAKİKA TAKILDI (2026-09-18) ve sınav o sırada kaynak
    # dosyayı BOZUK tutuyordu — yayını da bekletti. Artık her koşu süre
    # sınırlı; aşılırsa bütün süreç grubu öldürülür (npm → jest çocukları
    # dahil) ve sonuç ZAMAN AŞIMI olarak AYRI basılır: kanıt DEĞİLDİR.
    p = subprocess.Popen(
        ["npm", "run", "test:izole", "--", *SUITLER],
        cwd=KOK, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
        start_new_session=True,
    )
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        cikti, _ = p.communicate()
        return "ZAMAN AŞIMI", f"{SURE_SINIRI_SN} sn içinde bitmedi", []
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    # 🔴 DERLENMEYEN MUTASYON KANIT DEĞİLDİR: "Tests: 0 total" bir körlüktür.
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " "), []
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    if " 0 total" in satir or "Test suite failed to run" in c:
        return "DERLENMEDİ", satir, []
    # Jest başarısız testi "✕" (verbose) ya da "● blok › test" başlığıyla yazar.
    kirilanlar = [l.strip() for l in c.splitlines()
                  if l.strip().startswith("✕") or (l.strip().startswith("● ") and "›" in l)]
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir, kirilanlar


# (ad, dosya, eski, yeni, kırılması beklenen testin adından bir parça)
MUTASYONLAR = [
    (
        "M1 · DEVİR YOK: her yabancı talep 409 (21.301 öncesi hâl)",
        SERVIS,
        # ⚠ `if (true)` DERLENMEZ (alttaki kod "ulaşılamaz") → Tests: 0 total ve
        #   jest asılı kalır; ilk koşum 69 dk böyle takıldı. Derlenen eşdeğeri:
        "          const odemeJetonu = jetonBuHesabinMi(validationResult.appAccountToken, userId);",
        "          const odemeJetonu = jetonBuHesabinMi(validationResult.appAccountToken, userId) && Boolean(0);",
        "ASIL İDDİA",
    ),
    (
        "M2 · JETON DENETİMİ SÖKÜLÜR: kim bildirirse satır onun olur",
        SERVIS,
        "          if (!odemeJetonu && !cihazBelgesiDogrulandi) {",
        "          if (!odemeJetonu && !cihazBelgesiDogrulandi && Boolean(0)) {",
        "VAKUM + KİLİT",
    ),
    (
        "M3 · YENİ ÖDEME SİNYALİ SÖKÜLÜR: yalnız satır durumuna bakılır",
        SERVIS,
        "          !planChanged && validationResult.transactionReason === 'PURCHASE';",
        "          false;",
        "YARIŞ",
    ),
    (
        "M4 · YENİLEME DE YENİ ÖDEME SAYILIR: çift teslim",
        SERVIS,
        "          !planChanged && validationResult.transactionReason === 'PURCHASE';",
        "          !planChanged && validationResult.transactionReason !== undefined;",
        "KONTROL: YENİLEME",
    ),
    (
        "M5 · JETON BİÇİMİ KAYAR: sürüm biti 8 yerine 4",
        JETON,
        "  b[6] = (b[6] & 0x0f) | 0x80; // sürüm 8",
        "  b[6] = (b[6] & 0x0f) | 0x40; // sürüm 8",
        "Python ile bağımsız",
    ),
    (
        "M6 · CİHAZ BELGESİ YOK SAYILIR (21.302 öncesi): etkin abonelik çıkmazda kalır",
        SERVIS,
        "        cihazBelgesiDogrulandi = belge.originalTransactionId === originalTransactionId;",
        "        cihazBelgesiDogrulandi = belge.originalTransactionId === originalTransactionId && Boolean(0);",
        "CİHAZ BELGESİ",
    ),
    (
        "M7 · BELGE HANGİ ABONELİĞİN OLURSA OLSUN KABUL: başka abonelik devredilir",
        SERVIS,
        "        cihazBelgesiDogrulandi = belge.originalTransactionId === originalTransactionId;",
        "        cihazBelgesiDogrulandi = Boolean(belge);",
        "BELGE BAŞKA ABONELİĞİN",
    ),
    (
        "KONTROL · yalnız yorum (yeşil KALMALI)",
        SERVIS,
        "          // Sessiz kalmaz: bir hakkın hesap değiştirmesi ölçülebilir olmalı.",
        "          // Sessiz kalmaz [kontrol mutasyonu]: hak değişimi ölçülür.",
        None,
    ),
]


def main() -> int:
    yedekler = {}
    for d in (SERVIS, JETON):
        y = d.with_suffix(d.suffix + ".MUTASYON_YEDEK")
        shutil.copy2(d, y)
        yedekler[d] = y
    satirlar = []
    kotu = 0
    try:
        durum, ozet, _ = kos()
        satirlar.append(f"M0 · dokunulmamış ağaç → {durum}  ({ozet})")
        print(satirlar[-1])
        if durum != "YEŞİL":
            satirlar.append("🔴 M0 YEŞİL DEĞİL — mutasyonlar anlamsız, sınav durduruldu.")
            print(satirlar[-1])
            return 1

        for ad, dosya, eski, yeni, beklenenTest in MUTASYONLAR:
            for d, y in yedekler.items():
                shutil.copy2(y, d)
            metin = yedekler[dosya].read_text(encoding="utf-8")
            if metin.count(eski) != 1:
                satirlar.append(f"{ad}\n    🔴 ÇAPA TUTMADI ({metin.count(eski)} eşleşme) — UYGULANMADI")
                print(satirlar[-1])
                kotu += 1
                continue
            dosya.write_text(metin.replace(eski, yeni, 1), encoding="utf-8")
            durum, ozet, kirilanlar = kos()
            if beklenenTest is None:
                iyi = durum == "YEŞİL"
                ek = ""
            else:
                kendi = any(beklenenTest in k for k in kirilanlar)
                iyi = durum == "KIRMIZI" and kendi
                ek = f"\n    kendi testi kırıldı mı ('{beklenenTest}'): {'EVET' if kendi else 'HAYIR'}"
                ek += "".join(f"\n      {k}" for k in kirilanlar[:6])
            kotu += 0 if iyi else 1
            satirlar.append(f"{ad}\n    {'✓' if iyi else '🔴'} {durum} — {ozet}{ek}")
            print(satirlar[-1])
    finally:
        for d, y in yedekler.items():
            shutil.copy2(y, d)
            y.unlink()

    KARNE.write_text(
        "ABONELİK SAHİPLİĞİ + YENİ ÖDEME · MUTASYON KARNESİ (21.301 + 21.302)\n\n"
        + "\n".join(satirlar)
        + f"\n\nSONUÇ: {'✓ tüm mutasyonlar kendi testini kırdı, kontrol yeşil' if kotu == 0 else f'🔴 {kotu} sorunlu satır'}\n",
        encoding="utf-8",
    )
    return 0 if kotu == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
