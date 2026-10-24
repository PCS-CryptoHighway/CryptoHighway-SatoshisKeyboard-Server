#!/usr/bin/env python3
"""FERAGAT PLATFORM SEÇİMİ — mutasyon koşumu (Blok 448 · onay 103 D-2 · onay 117 Y-3 · 2026-10-24).

Nöbet: `tests/app/disclaimer-platform.test.ts` (P1 Apple-only varsayılan · P2/P3
android seçimi · P4 idempotent). Her mutasyon `src/features/app/disclaimer.config.ts`
içinde bir kuralı bozar; nöbet KIRMIZI olmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (her tur `scripts/test-izole.sh` ile kendi geçici test DB'sinde):
  python3 tools/nobet/disclaimer_platform_mutasyon.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = "tests/app/disclaimer-platform.test.ts"
CFG = "src/features/app/disclaimer.config.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "P1 · Android eki herkese (ios/yok dahil)", CFG,
     "if (platform !== 'android') return p;", "if (platform === 'web') return p;"),
    ("M2", "KIRMIZI", "P2 · android ekini uygulamaz", CFG,
     ".split(m.apple).join(m.android) } };", ".split(m.apple).join(m.apple) } };"),
    ("M3", "KIRMIZI", "P3 · X-Client-Platform başlığı okunmaz", CFG,
     "?.['x-client-platform'];", "?.['x-platform'];"),
    ("M4", "KIRMIZI", "P4 · idempotent kapı kalkar (çift ekleme)", CFG,
     "  if (p.firstLaunch.body.includes(m.android)) return p;\n", ""),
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
    r = subprocess.run(["bash", "scripts/test-izole.sh", NOBET], cwd=KOK, capture_output=True, text=True,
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
