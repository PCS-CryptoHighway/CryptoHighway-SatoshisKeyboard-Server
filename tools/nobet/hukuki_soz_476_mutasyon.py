#!/usr/bin/env python3
"""HUKUKİ TR SÖZ + VARY — mutasyon koşumu (Blok 476 · onay 117 Y-5 · 2026-10-26).

Nöbet: `tests/app/hukuki-soz-476.test.ts` (S1 «ticaret» / İngilizce cins isim +
kesme + ek 0 · S2 yazılan baytlar sha12 · V1/V2 `Vary: Accept-Language`).
Her mutasyon bir kuralı bozar; nöbet KIRMIZI olmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (her tur `scripts/test-izole.sh` ile kendi geçici test DB'sinde):
  python3 tools/nobet/hukuki_soz_476_mutasyon.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = "tests/app/hukuki-soz-476.test.ts"
LEG = "src/features/app/legal.route.ts"
CFG = "src/features/app/disclaimer.config.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "S1 · H5 drop'lar/tier'lar geri", LEG,
     "kombolar, düşüşler, kademeler, seriler", "kombolar, drop'lar, tier'lar, seriler"),
    ("M2", "KIRMIZI", "S1 · H6 ticaret aktiviten geri", LEG,
     "• Oyun içi işlemlerin ve", "• Oyun içi ticaret aktiviten ve"),
    ("M3", "KIRMIZI", "S1 · feragat «Gerçek ticaret» geri", CFG,
     "Gerçek işlem, transfer", "Gerçek ticaret, transfer"),
    ("M4", "KIRMIZI", "S1 · «token'ı» geri", LEG,
     "kullanılan push token ve ilgili cihaz tanımlayıcıları.",
     "kullanılan cihaz push bildirim token'ı ve ilgili cihaz tanımlayıcıları."),
    ("M11", "KIRMIZI", "S2 · B4 onay 121 öncesi bayta döner", LEG,
     "kullanılan push token ve ilgili cihaz tanımlayıcıları.",
     "kullanılan cihaz tanımlayıcıları (push bildirim token dahil)."),
    ("M12", "KIRMIZI", "S2 · E1 «takasın» geri", LEG,
     "Bir işlemin hiçbir tarafında", "Bir takasın hiçbir tarafında"),
    ("M13", "KIRMIZI", "S1 · E2 «Real World Trading» geri", LEG,
     "takas etmeye çalışmak (gerçek dünya işlemi);", "takas etmeye çalışmak (Real World Trading);"),
    ("M14", "KIRMIZI", "V3 · landing / Vary düşer", "src/features/app/landing.route.ts",
     "    res.vary('Accept-Language');\n    res.send(render(lang, sayac));", "    res.send(render(lang, sayac));"),
    ("M15", "KIRMIZI", "V3 · site sayfaları Vary düşer", "src/features/app/site.route.ts",
     "    res.vary('Accept-Language');\n    res.type('html')", "    res.type('html')"),
    ("M5", "KIRMIZI", "S1 · «backend'imiz» geri", LEG,
     "altyapısı — sunucularımız (", "altyapısı — backend'imiz ("),
    ("M6", "KIRMIZI", "S1 · «cascade'i» geri", LEG,
     "tam bir zincirleme veri silmesi tetikler", "tam bir veri cascade'i tetikler"),
    ("M10", "KIRMIZI", "S1 · Şartlar §11 «ticaret» geri", LEG,
     "finansal, yatırım, işlem, vergi", "finansal, yatırım, ticaret, vergi"),
    ("M7", "KIRMIZI", "S2 · kural dışı bayt kayması", LEG,
     "kombolar, düşüşler, kademeler ve lider", "kombolar, düşüşler ve lider"),
    ("M8", "KIRMIZI", "V1 · /privacy Vary düşer", LEG,
     "  // Blok 476: dil Accept-Language'dan seçilir → önbellek dile göre ayrışır.\n  res.vary('Accept-Language');\n", ""),
    ("M9", "KIRMIZI", "V1/V2 · /terms Vary düşer", LEG,
     "  res.vary('Accept-Language');\n  res.vary('X-Client-Platform');", "  res.vary('X-Client-Platform');"),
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
