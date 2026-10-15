"""TR ONAY UYGULAMASI — mutasyon koşumu (Blok 127 · 2026-10-09; DERSLER KARAR 81 c).

Nöbetler: `tests/sk/i18n-tr-onay-124.test.ts` (O1 defter = 2 DÜZELT + events:soru ·
O2 onay okunan cümleyi bağlar · O3 kulvar.play "Kripto piyasası" · O4 sirada
sayım · O5 yazan onaylamaz), `tests/sk/i18n-boards-onaysiz.test.ts` (B1–B5),
`tests/sk/i18n-tohum-ayna.test.ts` (A1–A6; `CHW_IOS_KOK` aynalanmış kök),
`tests/sk/sk-tr-paket-forge.test.ts` (O1/A1 onaylı paket satırları),
`tests/sk/sk-tr-tek-cumle.test.ts` (events:soru defterde).

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır.
Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i + aynalanmış iOS kökü ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> CHW_IOS_KOK=<iOS kökü> \\
    python3 tools/nobet/tr_onay_124_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/i18n-tr-onay-124.test.ts",
    "tests/sk/i18n-boards-onaysiz.test.ts",
    "tests/sk/i18n-tohum-ayna.test.ts",
    "tests/sk/sk-tr-paket-forge.test.ts",
    "tests/sk/sk-tr-tek-cumle.test.ts",
]
SK = "src/content/sk"
MAN = f"{SK}/index.json"
# Blok 146: defter tek satır (Blok 140 kalan 12'yi onayladı; secici.trial 146'nın yazdığı).
# Çapa sonu açık (satır sonusuz): sonraki dilim satır eklerse çapa yine eşleşir.
DEFTER = '    "ors:secici.trial"'  # Blok 146 defteri (tarihçe)
# Blok 206: defter boş (TR onay 4 §E 8 `_one`u okudu) → mutasyon boş listeye satır ekler.
# Blok 251: defterde yalnız `ajan:oyunMuGercekMi` (KARAR 95 ek, yazan onaylamaz) → mutasyon satırı onun ÖNÜNE ekler.
BOS = '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]'
def ekle(*k: str) -> str:
    return '"onaysiz": {\n   "tr": [\n' + ',\n'.join(f'    "{x}"' for x in (*k, 'ajan:oyunMuGercekMi')) + '\n   ]'

MUTASYONLAR = [
    ("T1", "KIRMIZI", "K81c · onaylı satır deftere geri girdi", MAN,
     BOS, ekle("kesimKayit:odulYok")),
    ("T2", "KIRMIZI", "K81c · onaylı TR değişti, deftere girmedi", f"{SK}/i18n/tr/kesimKayit.json",
     '"baslik": "KESİM ÖDÜLLERİ"', '"baslik": "KESİM ÖDÜLÜ"'),
    ("T3", "KIRMIZI", "DÜZELT-1 geri · CryptoMarket", f"{SK}/i18n/tr/boards.json",
     '"kulvar.play": "Kripto piyasası"', '"kulvar.play": "CryptoMarket"'),
    ("T4", "KIRMIZI", "K57 · kardeş satır başka söz", f"{SK}/i18n/tr/kesimKayit.json",
     '"kulvar.play": "Fun · kripto piyasası"', '"kulvar.play": "Fun · kripto pazarı"'),
    ("T5", "KIRMIZI", "DÜZELT-2 geri · {{p1}} SIRADA", f"{SK}/i18n/tr/boards.json",
     '"sirada": "{{p1}} SIRALANDI"', '"sirada": "{{p1}} SIRADA"'),
    # Blok 146: DÜZELT'ler + events:soru Blok 140'ta onaylandı, defterden çıktı → mutasyon tersine döndü.
    ("T6", "KIRMIZI", "K81c · 140 onaylı DÜZELT deftere döndü", MAN,
     BOS, ekle("boards:kulvar.play")),
    ("T7", "KIRMIZI", "K81c · 140 onaylı events:soru deftere", MAN,
     BOS, ekle("events:soru")),
    ("T8", "KIRMIZI", "K81c · onaylı ors TR değişti", f"{SK}/i18n/tr/ors.json",
     '"engel.copyyok": "Copy Scroll kalmadı. Bir Scroll paketi aç."', '"engel.copyyok": "Copy Scroll yok. Bir Scroll paketi aç."'),
    ("T9", "KIRMIZI", "B2 · onaylı boards satırı deftere girdi", MAN,
     BOS, ekle("boards:kulvar.team")),
    ("T10", "KIRMIZI", "K81c · onaylı paket adı deftere girdi", MAN,
     BOS, ekle("paket:ad.scroll")),
    ("C1", "YESIL", "kontrol · 124 dışı yeni satır öne girer", MAN,
     BOS, ekle("bar:menu")),
    ("C2", "YESIL", "kontrol · 124 dışı yeni satır deftere girer", MAN,
     BOS, ekle("bar:menu", "bar:guide")),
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
