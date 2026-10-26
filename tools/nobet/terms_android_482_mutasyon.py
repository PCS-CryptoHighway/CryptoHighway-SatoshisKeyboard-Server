#!/usr/bin/env python3
"""ŞARTLAR §4/§5/§6/§7 ANDROID EŞİ + §3/feragat «PAZAR» — mutasyon koşumu (Blok 482 · onay 125 Y-1 + Y-2; Blok 485 · onay 126 Y-1 + Y-2 · 2026-10-26).

Nöbetler: `tests/app/terms-android-482.test.ts` (H1 Android'de Apple-only 0 · H2 iOS taban baytı
· H3 eş konumu ve çıktı farkı · H4 Pazar/Marketplace + TR belge adı) ve `tests/app/terms-platform.test.ts`
(Blok 474). Her mutasyon bir kuralı bozar; nöbet KIRMIZI olmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (her tur `scripts/test-izole.sh` ile kendi geçici test DB'sinde):
  python3 tools/nobet/terms_android_482_mutasyon.py
"""
from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = ["tests/app/terms-android-482.test.ts", "tests/app/terms-android-485.test.ts", "tests/app/terms-platform.test.ts"]
FERAGAT = "src/features/app/disclaimer.config.ts"
LEGAL = "src/features/app/legal.route.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "H1 · Android'de Apple satırı kalır", LEGAL,
     "(android ? [e.apple] : e.android === null ? [] : [e.android])", "(android ? [] : e.android === null ? [] : [e.android])"),
    ("M2", "KIRMIZI", "H2 · iOS'a Android eşi sızar", LEGAL,
     "(android ? [e.apple] : e.android === null ? [] : [e.android])", "(android ? [e.apple] : [])"),
    ("M3", "KIRMIZI", "H1 · §6 Android başlığı seçilmez", LEGAL,
     "title: android && androidTitle ? androidTitle : s.title,", "title: s.title,"),
    ("M4", "KIRMIZI", "H1 · EN §7 Android eşi Apple'a yollar", LEGAL,
     "To request a refund, follow Google Play's refund process", "To request a refund, use https://reportaproblem.apple.com"),
    ("M5", "KIRMIZI", "H1 · TR §4 Android eşi StoreKit der", LEGAL,
     "Android'de Uygulama, Google tarafından Google Play Billing ile", "Android'de Uygulama, Google tarafından StoreKit ile"),
    ("M6", "KIRMIZI", "H2 · iOS çıktısında bir bayt kayar", LEGAL,
     "or contact Apple Support.\n", "or contact Apple Support!\n"),
    ("M7", "KIRMIZI", "H4 · TR §3 «pazar yeri»ne döner", LEGAL,
     "• Pazar. Uygulama,", "• Oyuncu pazar yeri. Uygulama,"),
    ("M8", "KIRMIZI", "H4 · EN §3 \"Player marketplace\"a döner", LEGAL,
     "• Marketplace. The App includes", "• Player marketplace. The App includes"),
    ("M9", "KIRMIZI", "H4 · TR belge adı iki biçime döner", LEGAL,
     "headerTitle: 'Kullanım Şartları',", "headerTitle: 'Kullanım Şartları ve Koşulları',"),
    ("M10", "KIRMIZI", "K1 · §5 eşsiz Apple düşüşü sökülür (485)", LEGAL,
     "    ...essizler(TERMS_EN, ['• Payment is charged to your Apple Account', '• Your Apple Account is charged for renewal']),\n", ""),
    ("M11", "KIRMIZI", "K1 · §5 Android yenileme eşi 24 saat der", LEGAL,
     "shown on Google Play unless you cancel it.", "shown on Google Play unless cancelled at least 24 hours before the period ends."),
    ("M12", "KIRMIZI", "K1 · TR §5 yenileme eşi App Store der", LEGAL,
     "iptal etmedikçe Google Play'de gösterilen", "iptal etmedikçe App Store'da gösterilen"),
    ("M13", "KIRMIZI", "K2 · iOS §5 bir bayt kayar", LEGAL,
     "at confirmation of purchase.\n", "at confirmation of purchase!\n"),
    ("M14", "KIRMIZI", "K3 · feragat EN «player marketplace»a döner", FERAGAT,
     "(Quantum Reforge upgrades and the Marketplace)", "(Quantum Reforge upgrades and the player marketplace)"),
    ("M15", "KIRMIZI", "K3 · feragat TR «oyuncu pazarı»na döner", FERAGAT,
     "(Quantum Reforge yükseltmeleri ve Pazar)", "(Quantum Reforge yükseltmeleri ve oyuncu pazarı)"),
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
