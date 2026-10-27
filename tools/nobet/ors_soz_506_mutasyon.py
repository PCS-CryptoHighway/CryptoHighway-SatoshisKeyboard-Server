#!/usr/bin/env python3
"""ORS «revealed» = «açıklanan» — mutasyon koşumu (Blok 506 · KUYRUK 4 · DERSLER KARAR 16 · 2026-10-27).

Nöbet: `tests/sk/ors-soz-506.test.ts` (S1 bayt · S2 rol i18n + ⓘ · D1 onay 152 mührü) ve ORS baytını çivileyen
`tr-onay-206` + `tr-dilim-166`. Her R mutasyonu bir kuralı bozar → nöbet KIRMIZI; K mutasyonları kontroldür →
YESIL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (DB'siz saf testler; `.env.test` yalnız jest globalSetup için, içeriği okunmaz):
  SK_ENV_TEST=../Server/.env.test python3 tools/nobet/ors_soz_506_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = ["tests/sk/ors-soz-506.test.ts", "tests/sk/tr-onay-206.test.ts", "tests/sk/tr-dilim-166.test.ts"]
ENV = os.environ.get("SK_ENV_TEST", ".env.test")
ORS_TR = "src/content/sk/i18n/tr/ors.json"
ORS_EN = "src/content/sk/i18n/en/ors.json"
FORGE_TR = "src/content/sk/info-tr/forge.icerik.tr.json"
MANIP_TR = "src/content/sk/info-tr/manip.icerik.tr.json"
MANIFEST = "src/content/sk/index.json"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("R1", "KIRMIZI", "S1/S2 · bekliyor «açığa çıkan»a döner", ORS_TR, "Doğrula, açıklanan her", "Doğrula, açığa çıkan her"),
    ("R2", "KIRMIZI", "S1/S2 · donus «açılmasına» döner", ORS_TR, '"Tohumun açıklanmasına"', '"Tohumun açılmasına"'),
    ("R3", "KIRMIZI", "S1/S2 · hicyok «açığa çıkan»a döner", ORS_TR, "Henüz açıklanan atış yok", "Henüz açığa çıkan atış yok"),
    ("R4", "KIRMIZI", "S1/S2 · tutuyor_other «açık atış»a döner", ORS_TR,
     '"adalet.tutuyor_other": "{{p1}} / {{p2}} açıklanan', '"adalet.tutuyor_other": "{{p1}} / {{p2}} açık'),
    ("R5", "KIRMIZI", "S1 · tutmuyor_one başka söz der", ORS_TR,
     '"adalet.tutmuyor_one": "{{p1}} / {{p2}} açıklanan', '"adalet.tutmuyor_one": "{{p1}} / {{p2}} görünen'),
    ("R6", "KIRMIZI", "S2 · ⓘ forge zarı «açığa çıkar» der", FORGE_TR, "20 atıştan sonra tohum açıklanır", "20 atıştan sonra tohum açığa çıkar"),
    ("R7", "KIRMIZI", "S1 · EN donus değişir", ORS_EN, '"Seed reveals in"', '"Seed opens in"'),
    ("R8", "KIRMIZI", "D1 · onaylı satır deftere geri girer", MANIFEST,
     '"onaysiz": {\n   "tr": []', '"onaysiz": {\n   "tr": ["ors:adalet.tutuyor_one"]'),
    ("K1", "YESIL", "kontrol · tohumsuz «reveal» (manip) başka söz", MANIP_TR, "ertesi açar.", "ertesi gösterir."),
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
    r = subprocess.run(["npx", "dotenv", "-e", ENV, "--", "npx", "jest", *NOBET], cwd=KOK, capture_output=True, text=True,
                       stdin=subprocess.DEVNULL)
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                    bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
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
    karne.append(f"M0'   geri alındı, taban                        bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(MUTASYONLAR)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
