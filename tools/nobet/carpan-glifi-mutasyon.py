#!/usr/bin/env python3
"""ÇARPAN GLİFİ NÖBETİ — mutasyon koşumu (DERSLER KARAR 62 · S-info-x · 2026-10-08;
M20–M26 + K3–K4 Blok 75 `sk-carpan-x`: dil önekli alanlar ve `'a' + 'b'`).

Nöbetler (DB'siz): `tests/icerik/carpan-glifi-nobet.test.ts` + Train zili
`tests/sk/train-zil-metni.test.ts` (K6 sanal $: `tur.service` `dolar()` →
`sanalDolarMetni`, aynı dilim). Her mutasyon
kuralın bir maddesini bir kökte bozar; nöbet KIRMIZI olmalı. Kontroller
(oyuncuya gitmeyen alan, boşluklu aritmetik) YEŞİL kalmalı. Eşleşmeyen
değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske
(`*.MUTYEDEK`).

Koşum (DB'ye uzanmaz; kilit `_test` adı ister, porta kimse bakmaz):
  DATABASE_URL=postgresql://x@127.0.0.1:9/chw_dbsiz_test REDIS_URL=redis://127.0.0.1:9/0 \
    python3 tools/nobet/carpan-glifi-mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = ["tests/icerik/carpan-glifi-nobet.test.ts", "tests/sk/train-zil-metni.test.ts"]
KUNYE = "src/features/items/kunye/kunye.katalog.ts"
BALON = "src/content/sk/kaynak-izi/kayit.json"
GUN_DEFTERI = "src/content/gun-defteri/gun-defteri.icerik.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "b · ⓘ TR sonda × geri geldi", "src/content/sk/info-tr/train.icerik.tr.json",
     "ortalamanın 1,5x, 2x ya da 2,5x'i", "ortalamanın 1,5×, 2× ya da 2,5×'i"),
    ("M2", "KIRMIZI", "b · ⓘ EN önde × geri geldi", "src/content/sk/info/strike.icerik.json",
     "shown from 3x.", "shown from ×3."),
    ("M3", "KIRMIZI", "c · Arcade seri etiketi önde x", "src/content/sk/i18n/en/arcade.json",
     "{{p1}} {{p2}}x", "{{p1}} x{{p2}}"),
    ("M4", "KIRMIZI", "c · i18n TR adet önde ×", "src/content/sk/i18n/tr/ors.json",
     "Boost Scroll {{p1}}x", "Boost Scroll ×{{p1}}"),
    ("M5", "KIRMIZI", "b · Train TR kaldıraç ×", "src/content/sk/train/dersler/p08.json",
     "1x ile 50x arası", "1× ile 50× arası"),
    ("M6", "KIRMIZI", "c · Train EN şablon ATR katı ×", "src/content/sk/train/dersler/p05.json",
     "{{x}}x ATR past", "{{x}}×ATR past"),
    ("M7", "KIRMIZI", "b · balon TR ×", BALON, "en çok 11.011x", "en çok 11.011×"),
    ("M8", "KIRMIZI", "b · balon EN ×", BALON, "up to 11,011x;", "up to 11,011×;"),
    ("M9", "KIRMIZI", "b · künye TR önde ×{n}", KUNYE, "{n}x ile açar", "×{n} ile açar"),
    ("M10", "KIRMIZI", "c · künye EN önde ×", KUNYE, "rises from 10x to {n}x.", "rises from ×10 to ×{n}."),
    ("M11", "KIRMIZI", "a · ⓘ TR noktalı kaldıraç", "src/content/sk/info-tr/strike.icerik.tr.json",
     "5,0x'te açar", "5.0x'te açar"),
    ("M12", "KIRMIZI", "a · ⓘ EN virgüllü kaldıraç", "src/content/sk/info/forge.icerik.json",
     "Ancient +1 is 10.1x.", "Ancient +1 is 10,1x."),
    ("M13", "KIRMIZI", "b · glif ad olarak (the × multiplier)", "src/content/sk/info/overlay.icerik.json",
     "counts up the multiplier", "counts up the × multiplier"),
    ("M14", "KIRMIZI", "c · eski CH TR önde x", "src/seed/content-translation.seed.ts",
     "Omegatsu faz tabanı 10x'ten", "Omegatsu faz tabanı x10'dan"),  # Blok 318: PRISM cümlesi motora çekildi
    ("M15", "KIRMIZI", "c · eski CH EN önde x", "src/seed/item.seed.json",
     "rises from 10x by +1x", "rises from x10 by x1"),  # Blok 318: PRISM cümlesi motora çekildi
    ("M16", "KIRMIZI", "c · ödül özeti adedi × (kurulan metin)", "src/features/leaderboard/reward/odul-ozeti.ts",
     "${carpanMetni(o.amount, dil)} `", "${sayiMetni(o.amount, dil)}× `"),
    ("M17", "KIRMIZI", "K6 · Train zili TR'de en-US tutar", "src/features/sk-train/zil.metni.ts",
     "${net('tr')}", "${net('en')}"),
    ("M18", "KIRMIZI", "K6 · Train zili eski yerel dolar() geri geldi", "src/features/sk-train/zil.metni.ts",
     "const m = sanalDolarMetni(p1x, dil);", "const m = `${p1x < 0 ? '-' : ''}$${(Math.abs(p1x) / 100).toFixed(2)}`; void dil;"),
    ("M19", "KIRMIZI", "K6 · Train zili $ iki kez (KARAR 52 g)", "src/features/sk-train/zil.metni.ts",
     "isaretliSanalDolar(Number(tur.netP1x), dil)} · ${ROL_TERIMI[dil]}`", "isaretliSanalDolar(Number(tur.netP1x), dil)} ${ROL_TERIMI[dil]}`"),
    ("M20", "KIRMIZI", "b · Gün Defteri enMetin önde × (Blok 75)", GUN_DEFTERI,
     "During a 2x window", "During a ×2 window"),
    ("M21", "KIRMIZI", "b · Gün Defteri trMetin önde × (Blok 75)", GUN_DEFTERI,
     "2x penceresinde", "×2 penceresinde"),
    ("M22", "KIRMIZI", "b · enMetin 2. parça ('a' + 'b')", GUN_DEFTERI,
     "'cap stays exactly where it was.'", "'cap stays at ×1 exactly where it was.'"),
    ("M23", "KIRMIZI", "b · trMetin 2. parça ('a' + 'b')", GUN_DEFTERI,
     "'tavan olduğu yerde kalır.'", "'tavan 1× olduğu yerde kalır.'"),
    ("M24", "KIRMIZI", "c · enSaat önde x", GUN_DEFTERI,
     "enSaat: 'Turns at 00:00 UTC.'", "enSaat: 'Turns x2 at 00:00 UTC.'"),
    ("M25", "KIRMIZI", "b · trEtiket sonda ×", GUN_DEFTERI,
     "trEtiket: 'KAÇIRILDI'", "trEtiket: 'KAÇIRILDI 2×'"),
    ("M26", "KIRMIZI", "b · başka içerik dosyasında trMetin ×", "src/content/agirlik-kapisi/agirlik-kapisi.icerik.ts",
     "trMetin: 'AĞIRLIK KAPISI'", "trMetin: 'AĞIRLIK KAPISI ×2'"),
    ("K1", "YESIL", "KONTROL: kararRef (oyuncu dışı) yapışık ×", "src/content/sk/info/overlay.icerik.json",
     "12 × 0,5 s", "12×0,5 s"),
    ("K2", "YESIL", "KONTROL: boşluklu aritmetik serbest", "src/content/sk/info-tr/terminal.icerik.tr.json",
     "Fun: kaldıraç × 1 gold", "Fun: kaldıraç × 2 gold"),
    ("K3", "YESIL", "KONTROL: dilsiz kod alanı (kaynakSembolu) ×", GUN_DEFTERI,
     "kaynakSembolu: 'bugunkuZincir'", "kaynakSembolu: 'bugunkuZincir×2'"),
    ("K4", "YESIL", "KONTROL: kod yorumu ×", GUN_DEFTERI,
     "olayın DEĞERİ değişir.", "olayın DEĞERİ ×2 değişir."),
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
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(MUTASYONLAR)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
