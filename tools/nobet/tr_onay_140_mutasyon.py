"""TR ONAY OKUMASI 2 UYGULAMASI — mutasyon koşumu (Blok 146 · 2026-10-09; DERSLER KARAR 57 d · 81 c).

Kaynak: `DENETIM-TR-ONAY-2-2026-10-09.md` (Blok 140) §A, §D (12 ONAY), §H SOR-2 · SOR-3 · Not-3.
Nöbetler: `tests/sk/i18n-tr-onay-140.test.ts` (P1 defter · P2 okunan cümle · P3 MASTER_TIER
klavye · P4 tek söz "reforge edilemez"), `tests/sk/tr-klavye-esya.test.ts` (K4 istisnasız ·
K6 TR + EN aynı söz · K7), `tests/sk/i18n-tr-onay-124.test.ts`, `tests/sk/i18n-boards-onaysiz.test.ts`,
`tests/sk/sk-tr-tek-cumle.test.ts`, `tests/sk/i18n-tohum-ayna.test.ts` (Server ↔ iOS; `CHW_IOS_KOK`
aynalanmış kök), `tests/sk/sk-tr-paket-forge.test.ts`.

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır.
Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i + aynalanmış iOS kökü ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> CHW_IOS_KOK=<iOS kökü> \\
    python3 tools/nobet/tr_onay_140_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/i18n-tr-onay-140.test.ts",
    "tests/sk/tr-klavye-esya.test.ts",
    "tests/sk/i18n-tr-onay-124.test.ts",
    "tests/sk/i18n-boards-onaysiz.test.ts",
    "tests/sk/sk-tr-tek-cumle.test.ts",
    "tests/sk/i18n-tohum-ayna.test.ts",
    "tests/sk/sk-tr-paket-forge.test.ts",
]
SK = "src/content/sk"
MAN = f"{SK}/index.json"
ORS = f"{SK}/i18n/tr/ors.json"
ENGEL = "src/features/sk-forge/engel.rules.ts"
# Blok 146 defteri: secici.trial (146'nın yazdığı); Blok 166 ardına 8 çoğul `_one` satırı ekledi.
# Blok 166 (TR onay okuması 3 §C3 R1) secici.trial'ı okudu → defterden çıktı; çapa artık
# defterin ilk satırı (çoğul `_one`, virgülle biter).
DEFTER = '    "arcade:tahta.oyuncu_one",\n'  # Blok 166 defteri (tarihçe)
# Blok 206: defter boş (TR onay 4 §E 8 `_one`u okudu) → mutasyon boş listeye satır ekler.
# Blok 251: defterde yalnız `ajan:oyunMuGercekMi` (KARAR 95 ek, yazan onaylamaz) → mutasyon satırı onun ÖNÜNE ekler.
BOS = '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]'
def ekle(*k: str) -> str:
    return '"onaysiz": {\n   "tr": [\n' + ',\n'.join(f'    "{x}"' for x in (*k, 'ajan:oyunMuGercekMi')) + '\n   ]'

MUTASYONLAR = [
    ("T1", "KIRMIZI", "K81c · 140 onaylı ors satırı deftere döndü", MAN,
     BOS, ekle("ors:secici.baslik")),
    ("T2", "KIRMIZI", "K81c · 140 onaylı boards satırı deftere", MAN,
     BOS, ekle("boards:sirada")),
    ("T3", "KIRMIZI", "K81c · 140 onaylı events:soru deftere", MAN,
     BOS, ekle("events:soru")),
    ("T4", "KIRMIZI", "K81c · 166 onaylı secici.trial deftere döndü", MAN,
     BOS, ekle("ors:secici.trial")),
    ("T5", "KIRMIZI", "K81c · onaylı TR değişti, deftere girmedi", ORS,
     '"durum.oturum": "Klavyelerini görmek için giriş yap."', '"durum.oturum": "Klavyelerini görmek için oturum aç."'),
    ("T6", "KIRMIZI", "SOR-2 geri · MASTER_TIER Keyboard için", ENGEL,
     "tr: `${t} klavye için önce ${t} Master gerekir.`", "tr: `${t} Keyboard için önce ${t} Master gerekir.`"),
    ("T7", "KIRMIZI", "SOR-2 · MASTER_TIER EN değişti", ENGEL,
     "en: `A ${t} keyboard needs a ${t} Master first.`", "en: `A ${t} Keyboard needs a ${t} Master first.`"),
    ("T8", "KIRMIZI", "SOR-3 geri · secici.trial edilmez", ORS,
     '"secici.trial": "Deneme · reforge edilemez"', '"secici.trial": "Deneme · reforge edilmez"'),
    ("T9", "KIRMIZI", "SOR-3 · kardeş i18n satırı edilmez", ORS,
     '"secici.kayipnosuz": "Kaybedildi · reforge edilemez"', '"secici.kayipnosuz": "Kaybedildi · reforge edilmez"'),
    ("T10", "KIRMIZI", "SOR-3 · ⓘ satırı edilmez", f"{SK}/info-tr/trial.icerik.tr.json",
     "Takas edilemez, reforge edilemez.", "Takas edilemez, reforge edilmez."),
    ("T11", "KIRMIZI", "SOR-3 · engelMetni TRIAL edilmez", ENGEL,
     "tr: 'Deneme klavyeleri reforge edilemez.' }", "tr: 'Deneme klavyeleri reforge edilmez.' }"),
    ("T12", "KIRMIZI", "Not-3 geri · TRIAL EN tipografik", ENGEL,
     "en: \"Trial keyboards can't be reforged.\"", "en: 'Trial keyboards can’t be reforged.'"),
    ("T13", "KIRMIZI", "Not-3 geri · LEGEND_LOST EN tipografik", ENGEL,
     "A lost keyboard can't be reforged.\",", "A lost keyboard can’t be reforged.\","),
    ("C1", "YESIL", "kontrol · 140 dışı yeni satır deftere girer", MAN,
     BOS, ekle("bar:menu")),
    ("C2", "YESIL", "kontrol · ors'ta olmayan engel EN tipografik", ENGEL,
     "{ en: 'That item isn’t an identical copy.',", "{ en: \"That item isn't an identical copy.\","),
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
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *nobetler],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    if not os.environ.get("CHW_IOS_KOK"):
        print("ÖLÇÜLEMEDİ: CHW_IOS_KOK yok (ayna nöbeti bu dalın aynasıyla koşmalı)")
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
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni in secili:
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
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
