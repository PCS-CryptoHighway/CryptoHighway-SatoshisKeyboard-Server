#!/usr/bin/env python3
"""ŞARTLAR PLATFORM SEÇİMİ + AÇILIŞ P1X — mutasyon koşumu (Blok 474 · onay 117 Y-1 + Y-4 · 2026-10-26).

Nöbetler: `tests/app/terms-platform.test.ts` (T1 Apple-only varsayılan · T2/T3 android
seçimi · T4 kaynak aynen · T5 Vary + dil düğmesi) ve `tests/app/acilis-p1x-474.test.ts`
(A1 P1X 0 · A2 alt metin baytı). Her mutasyon bir kuralı bozar; nöbet KIRMIZI olmalı.
Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (her tur `scripts/test-izole.sh` ile kendi geçici test DB'sinde):
  python3 tools/nobet/terms_platform_474_mutasyon.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = ["tests/app/terms-platform.test.ts", "tests/app/acilis-p1x-474.test.ts"]
LEGAL = "src/features/app/legal.route.ts"
LANDING = "src/features/app/landing.route.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "T1 · Android maddesi ios dışı herkese", LEGAL,
     "if (platform === 'android') return sections;", "if (platform !== 'ios') return sections;"),
    ("M2", "KIRMIZI", "T1 · seçim maddeyi çıkarmaz", LEGAL,
     ".filter((l) => l !== madde)", ".filter(() => true)"),
    ("M3", "KIRMIZI", "T1 · TR rotası platformu yok sayar", LEGAL,
     "termsPlatformaGore(TERMS_TR, 'tr', platform)", "termsPlatformaGore(TERMS_TR, 'tr', 'android')"),
    ("M4", "KIRMIZI", "T1 · EN rotası TR maddesini arar", LEGAL,
     "termsPlatformaGore(TERMS_EN, 'en', platform)", "termsPlatformaGore(TERMS_EN, 'tr', platform)"),
    ("M5", "KIRMIZI", "T3 · X-Client-Platform okunmaz", LEGAL,
     "const platform = istemciPlatformu(req.query, req.headers);", "const platform = istemciPlatformu(req.query, {});"),
    ("M6", "KIRMIZI", "T5 · Vary düşer", LEGAL,
     "  res.vary('X-Client-Platform');\n", ""),
    ("M7", "KIRMIZI", "T5 · dil düğmesi Android'i unutur", LEGAL,
     "androidEki ? `/terms?lang=tr&amp;${androidEki}` : '/terms?lang=tr'", "'/terms?lang=tr'"),
    ("M8", "KIRMIZI", "A1/A2 · EN alt metni P1X'e döner", LANDING,
     "one rule: Virtual $ is never sold", "one rule: P1X is never sold"),
    ("M9", "KIRMIZI", "A1/A2 · TR alt metni P1X'e döner", LANDING,
     "tek kural: Sanal $ asla satılmaz", "tek kural: P1X asla satılmaz"),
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
    r = subprocess.run(["bash", "scripts/test-izole.sh", *NOBET], cwd=KOK, capture_output=True, text=True,
                       stdin=subprocess.DEVNULL)
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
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
