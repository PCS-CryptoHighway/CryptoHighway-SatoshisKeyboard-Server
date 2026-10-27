#!/usr/bin/env python3
"""CH «forge» kalanları → Quantum Reforge / reforge — mutasyon koşumu (Blok 494 · KARAR 57 f · 2026-10-27).

Nöbet: `tests/sk/quantum-reforge-adi.test.ts` Q7 (refinement + site + kavşak/kanıt katalogları + seed;
adlı istisnalar, ölü istisna kırmızı) ve EN baytını çivileyen `realize-kunye-289` + `rol-sozu-321`.
Her R mutasyonu bir kuralı bozar → nöbet KIRMIZI; K mutasyonları kontroldür → YESIL kalmalı.
Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Blok 498 (KARAR 136): R9 ters döndü (istisna artık yok; REFORGE MARK → FORGE MARK geri gelirse kırmızı);
R10–R16 Q8 (kanıt rafı + kavşak rotası + reviewer + KALANLAR), K3 yorum kontrolü.

Koşum (DB'siz saf testler; `.env.test` yalnız jest globalSetup için, içeriği okunmaz):
  SK_ENV_TEST=../Server/.env.test python3 tools/nobet/reforge_ch_494_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBET = ["tests/sk/quantum-reforge-adi.test.ts", "tests/sk/realize-kunye-289.test.ts", "tests/sk/rol-sozu-321.test.ts"]
ENV = os.environ.get("SK_ENV_TEST", ".env.test")
REF = "src/features/refinement/refinement.service.ts"
SITE = "src/features/app/site.route.ts"
PAKET = "src/seed/packdefinition.seed.json"
ESYA = "src/seed/item.seed.json"
KANIT = "src/features/user/item/kanit-raflari.katalog.ts"
KAVSAK = "src/features/season/kavsak.katalog.ts"
REVIEWER = "src/scripts/reviewer-setup.ts"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("R1", "KIRMIZI", "Q7 · defter açıklaması Quantum Forge", REF, "description: `Quantum Reforge (", "description: `Quantum Forge ("),
    ("R2", "KIRMIZI", "Q7 · başarı mesajı Quantum Forge", REF, "message: `Quantum Reforge: ", "message: `Quantum Forge: "),
    ("R3", "KIRMIZI", "Q7 · site «gets forged» döner", SITE, "gear gets reforged, reforged gear", "gear gets forged, forged gear"),
    ("R4", "KIRMIZI", "Q7 · Starter Pack «First forge»", PAKET, "First reforge provisions.", "First forge provisions."),
    ("R5", "KIRMIZI", "Q7 · Refine Master «cannot be forged»", ESYA, "cannot be reforged.", "cannot be forged."),
    ("R6", "KIRMIZI", "Q7 · yeni hata mesajı forge der", REF, "'Insufficient item quantity'", "'Not enough items to forge'"),
    ("R7", "KIRMIZI", "Q7 · başka paket açıklaması forge der", PAKET, "a small boost to begin the climb.", "a small boost to forge the climb."),
    ("R8", "KIRMIZI", "Q7 · şema mesajı forging der", "src/features/refinement/refinement.schema.ts",
     "'Either sacrificeUserItemId or useCopyScroll must be provided'", "'Either a sacrifice or a Copy Scroll is needed for forging'"),
    ("R9", "KIRMIZI", "Q7/Q8 · raf adı FORGE MARK'a döner", KANIT, "adEN: 'REFORGE MARK',", "adEN: 'FORGE MARK',"),
    ("R10", "KIRMIZI", "Q8 · raf TR adı DÖVME İZİ'ne döner", KANIT, "adTR: 'REFORGE İZİ',", "adTR: 'DÖVME İZİ',"),
    ("R11", "KIRMIZI", "Q7/Q8 · rota adı FORGE ROUTE'a döner", KAVSAK, "adEN: 'REFORGE ROUTE',", "adEN: 'FORGE ROUTE',"),
    ("R12", "KIRMIZI", "Q8 · rota TR adı OCAK ROTASI'na döner", KAVSAK, "adTR: 'REFORGE ROTASI',", "adTR: 'OCAK ROTASI',"),
    ("R13", "KIRMIZI", "Q7/Q8 · rota lore EN forge der", KAVSAK, "'The Reforge route pays in heat. ", "'The forge route pays in heat. "),
    ("R14", "KIRMIZI", "Q8 · rota lore TR Ocak der", KAVSAK, "'Reforge rotası ısıyla öder. ", "'Ocak rotası ısıyla öder. "),
    ("R15", "KIRMIZI", "Q7/Q8 · reviewer satırı forge der", REVIEWER, "for Quantum Reforge testing", "for forge testing"),
    ("R16", "KIRMIZI", "Q8 · KALAN misafir kod adı silinir", "src/features/user/guest-codename.ts", "'vector', 'forge',", "'vector',"),
    ("K1", "YESIL", "kontrol · yorum satırı forge der", REF, "// ─── Tier Boundaries ─", "// ─── Tier Boundaries (forge) ─"),
    ("K3", "YESIL", "kontrol · kavşak yorumu forge der", KAVSAK, "export const ROTALAR:", "// forge (yorum)\nexport const ROTALAR:"),
    ("K2", "YESIL", "kontrol · reforged sözü geçer", PAKET, "a small boost to begin the climb.", "a small boost, reforged for the climb."),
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
