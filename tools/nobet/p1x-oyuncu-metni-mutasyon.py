#!/usr/bin/env python3
"""P1X OYUNCU METNİ NÖBETİ — mutasyon koşumu (2026-10-02).

Nöbetler: `tests/icerik/p1x-oyuncu-metni.test.ts` (statik + kurulan metin) ve
`tests/reward/kampanya-metni-uc.test.ts` (uç, test DB'si).

Her mutasyon P1X'i oyuncuya giden bir dizeye geri koyar (ya da tarayıcıyı
kör eder) ve nöbet KIRMIZI olmalı; kontroller (yorum, iç defter dizesi) YEŞİL
kalmalı. Eşleşmeyen bir değiştirme "UYGULANMADI" yazar ve karne kırmızıdır —
dosyaya değmeyen mutasyon kanıt değildir.

YEDEK ÖNCE DİSKE: süreç öldürülürse `finally` koşmaz; yedek `*.MUTYEDEK`
dosyasında durur ve bir sonraki koşu önce onu geri yükler.

Koşum (test DB'si + kendi Redis'i ortamda, ORKESTRA.md › Tuzaklar):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port>/0 \
    python3 tools/nobet/p1x-oyuncu-metni-mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/icerik/p1x-oyuncu-metni.test.ts", "tests/reward/kampanya-metni-uc.test.ts"]
TEST = "tests/icerik/p1x-oyuncu-metni.test.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "Y2/Y4 tohum açıklaması P1X literaline döndü", "src/seed/start.ts",
     "description: kampanyaAciklamasi('reward-campaign-new-user-daily', 'en', { gunlukP1x: 10, gun: 7 }),",
     "description: 'Ten P1X a day for your first seven days.',"),
    ("M2", "KIRMIZI", "Y1 ⓘ EN sayfasında P1X", "src/content/sk/info/ch.icerik.json",
     "no Gold, no virtual $, no items", "no Gold, no P1X, no items"),
    ("M3", "KIRMIZI", "Y1 ⓘ TR sayfasında P1X", "src/content/sk/info-tr/ch.icerik.tr.json",
     "\"Sanal $ burada satılmaz.\"", "\"P1X burada satılmaz.\""),
    ("M4", "KIRMIZI", "Y2 künye şablonu P1X", "src/features/items/kunye/kunye.katalog.ts",
     "sablonEN: 'Ultimate pays +{n}% Virtual $.',", "sablonEN: 'Ultimate pays +{n}% P1X.',"),
    ("M5", "KIRMIZI", "Y2 gün defteri cümlesi (birleştirilmiş dize) P1X",
     "src/content/gun-defteri/gun-defteri.icerik.ts",
     "'Your runs still count: score, Virtual $ and drop", "'Your runs still count: score, P1X and drop"),
    ("M6", "KIRMIZI", "Y3 HttpError mesajı P1X", "src/features/marketplace/coin-emri.ts",
     "`Minimum order value is ${sanalDolarMetni(ASGARI_EMIR_P1X, 'en')}`",
     "`Minimum order value is ${ASGARI_EMIR_P1X} P1X`"),
    ("M7", "KIRMIZI", "Y4 kampanya içerik metni P1X", "src/content/odul-kampanya/odul-kampanya.icerik.ts",
     "'{gunluk} a day in virtual $ for your first {gun} days.", "'{gunluk} P1X a day for your first {gun} days."),
    ("M8", "KIRMIZI", "Y4 ödül özeti P1X yazıyor", "src/features/leaderboard/reward/odul-ozeti.ts",
     "return Number.isFinite(p1x) ? sanalDolarMetni(p1x, dil) : soz.bilinmeyenTutar;",
     "return `${o.amount ?? '?'} P1X`;"),
    ("M9", "KIRMIZI", "Y4 biçimleyici ÷100 yapmıyor (sayı 100 kat)", "src/features/sk-cekirdek/para.rules.ts",
     "grupla(Math.floor(cent / P1X_PER_DOLAR), binlik)", "grupla(Math.floor(cent), binlik)"),
    # f7b4404f (2026-10-02) TR'yi ayrı turda onayladı → yasa tersine döndü: onaylı TR sessizce pending'e düşemez.
    ("M10", "KIRMIZI", "Y4 onaylı TR sessizce pending (KARAR 23 turu)", "src/content/odul-kampanya/odul-kampanya.icerik.ts",
     "durum: 'onayli',", "durum: 'pending',"),
    ("M11", "KIRMIZI", "Y5 istisna bayat (birim artık P1X değil)", "src/content/sk/i18n/en/birim.json",
     "\"p1x\": \"P1X\"", "\"p1x\": \"$\""),
    ("M12", "KIRMIZI", "Y6 vakum: tarayıcı oyuncu alanı görmüyor", TEST,
     "const oyuncu = OYUNCU_ALANLARI.includes(anahtar) ||", "const oyuncu = OYUNCU_ALANLARI.includes(anahtar + '·') ||"),
    ("M13", "KIRMIZI", "uç eski DB metnini geçiriyor (içerik kaynağı atlandı)",
     "src/features/reward/campaign/reward.campaign.service.ts",
     "return aciklama == null ? kampanya : { ...kampanya, description: aciklama };",
     "return kampanya;"),
    ("M14", "KIRMIZI", "uç günlük ödülü uyduruyor (ortalama)", "src/features/reward/campaign/kampanya-metni.ts",
     "return degerler.every(d => d === degerler[0]) ? degerler[0] : null;",
     "return degerler.reduce((a, b) => a + b, 0) / degerler.length;"),
    ("M15", "KIRMIZI", "Y1 Train ders metninde P1X (src/content/sk/train)", "src/content/sk/train/dersler/p01.json",
     "\"Each round risks VIRTUAL $100 at SL.\"", "\"Each round risks 10000 P1X at SL.\""),
    ("K1", "YESIL", "KONTROL: yorumdaki P1X oyuncuya gitmez", "src/features/marketplace/coin-emri.ts",
     "import { sanalDolarMetni } from '../sk-cekirdek/para.rules';\n",
     "import { sanalDolarMetni } from '../sk-cekirdek/para.rules';\n// kontrol: 'P1X' yorumda\n"),
    ("K2", "YESIL", "KONTROL: iç defter açıklaması (description) oyuncuya gitmez",
     "src/features/reward/reward.service.ts",
     "description: 'P1X reward granted',", "description: 'P1X reward granted (kontrol P1X)',"),
]


def yedek_yolu(p: Path) -> Path:
    return p.with_name(p.name + ".MUTYEDEK")


def artik_geri_yukle() -> None:
    for p in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in p.parts:
            continue
        hedef = p.with_name(p.name[: -len(".MUTYEDEK")])
        shutil.move(str(p), str(hedef))
        print(f"  ↺ yarım kalan mutasyon geri yüklendi: {hedef.relative_to(KOK)}")


def kos() -> tuple[bool, str]:
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *NOBETLER],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    for ad, bekle, kural, dosya, eski, yeni in MUTASYONLAR:
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            yesil, sayim = kos()
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        sonuc = "YESIL" if yesil else "KIRMIZI"
        hukum = "TUTTU" if sonuc == bekle else "!!! KACIRDI !!!"
        if sonuc == bekle:
            tuttu += 1
        else:
            kacirdi += 1
        karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc={sonuc:7}  {hukum}  {sayim}")
    karne.append(f"TUTTU {tuttu}/{len(MUTASYONLAR)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
