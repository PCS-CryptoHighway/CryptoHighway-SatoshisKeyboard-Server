#!/usr/bin/env python3
"""KEYS TEK BİÇİM NÖBETİ — mutasyon koşumu (DERSLER KARAR 79 · Blok 105 · 2026-10-08).

Nöbetler: `tests/sk/sk-keys-hane.test.ts` (H1 iOS vektörü · H2 kaynak taraması ·
H3 kesim özeti · H4 ⓘ), `tests/sk/sk-kesim.test.ts` (K12: `summary` isteğin
dilinde), `tests/icerik/sayi-bicimi.test.ts`.

Her mutasyon kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller
(yorum, "~" yaklaşık değer) YEŞİL kalmalı. Eşleşmeyen değiştirme "UYGULANMADI"
yazar ve karne kırmızıdır. Yedek önce diske (`*.MUTYEDEK`).

Koşum (kendi test DB'si + kendi Redis'i ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> \
    python3 tools/nobet/keys_hane_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/sk-keys-hane.test.ts",
    "tests/sk/sk-kesim.test.ts",
    "tests/icerik/sayi-bicimi.test.ts",
]
ENGEL = "src/features/sk-forge/engel.rules.ts"
KESIM = "src/features/sk-kesim/kesim.rules.ts"
SERVIS = "src/features/sk-kesim/kesim.service.ts"
DENETCI = "src/features/sk-kesim/kesim.controller.ts"
AJAN = "src/features/sk-ajan/ajan.rules.ts"
EFSANE = "src/features/sk-efsane/efsane.service.ts"
EN = "src/content/sk/info"
TR = "src/content/sk/info-tr"

# (ad, beklenen, kural, dosya, eski, yeni)
MUTASYONLAR = [
    ("K1", "KIRMIZI", "a · keysMetni kayan nokta toFixed", ENGEL,
     "  const n = m + KEYS_ADIMI / 2\n  const onBinde = (n - (n % KEYS_ADIMI)) / KEYS_ADIMI // tam sayı bölmesi (`%` kesin)",
     "  const onBinde = Math.round(Number((m / KEY_PER_KEYS).toFixed(4)) * 10_000)"),
    ("K2", "KIRMIZI", "a · hane parametresi geri geldi", ENGEL,
     "export function keysMetni(keyUnits: number, dil: SayiDili): string {",
     "export function keysMetni(keyUnits: number, dil: SayiDili, _hane = 4): string {"),
    ("K3", "KIRMIZI", "a · 2 hane", ENGEL,
     "const KEYS_ADIMI = KEY_PER_KEYS / 10_000", "const KEYS_ADIMI = KEY_PER_KEYS / 100"),
    ("K4", "KIRMIZI", "a · yarım sıfıra doğru", ENGEL,
     "  const n = m + KEYS_ADIMI / 2\n", "  const n = m + KEYS_ADIMI / 2 - 1\n"),
    ("K5", "KIRMIZI", "a · kesim özeti kendi 2 haneli kopyası", KESIM,
     "t.keyUnits > 0 ? `+${keysMetni(t.keyUnits, dil)}` : '',",
     "t.keyUnits > 0 ? `+${sayiMetni(t.keyUnits / KEY_PER_KEYS, dil, { min: 2, max: 2 })} KEYS` : '',"),
    ("K6", "KIRMIZI", "b · saklı summary TR'de de EN", KESIM,
     "    summary: kesimOzetMetni({ keyUnits: totalKey, h2o, gold: goldTamSayi(gold) }, 'en'),",
     "    summary: kesimOzetMetni({ keyUnits: totalKey, h2o, gold: goldTamSayi(gold) }, 'tr'),"),
    ("K7", "KIRMIZI", "b · DTO summary dili sabit EN", SERVIS,
     "gold: r.goldPaid }, dil),", "gold: r.goldPaid }, 'en'),"),  # Blok 113: goldPaid (KARAR 84)
    ("K8", "KIRMIZI", "b · DTO saklı summary'yi döndürür", SERVIS,
     "  summary: kesimOzetMetni({ keyUnits: Number(r.totalKey), h2o: r.h2oCenti / 100, gold: r.goldPaid }, dil),",
     "  summary: dil ? r.summary : '',"),
    ("K9", "KIRMIZI", "b · denetleyici dili okumaz", DENETCI,
     "const dilOf = (req: AuthRequest): 'en' | 'tr' => (req.locale === 'tr' ? 'tr' : 'en');",
     "const dilOf = (_req: AuthRequest): 'en' | 'tr' => 'en';"),
    ("K10", "KIRMIZI", "b · ajan TR eski fmtNum 2 hane", AJAN,
     "tr: kesimOzetMetni(t, 'tr') }", "tr: `+${fmtNum(v.keys, 'tr', 2)} KEYS` }"),
    ("K11", "KIRMIZI", "a · efsane gerekçesi elle 0.21", EFSANE,
     "en: `Not enough KEYS: the handoff costs ${devirBedeli('en')}.`",  # Blok 113: EN + TR (KARAR 84)
     "en: `Not enough KEYS: the handoff costs 21,000,000 key (0.21 KEYS).`"),
    ("K12", "KIRMIZI", "c · ⓘ EN legend 2 hane", f"{EN}/legend.icerik.json",
     "21,000,000 key (0.2100 KEYS) takes it", "21,000,000 key (0.21 KEYS) takes it"),
    ("K13", "KIRMIZI", "c · ⓘ TR paket 1 hane", f"{TR}/packs.icerik.tr.json",
     "30 H2O ya da 1,5000 KEYS", "30 H2O ya da 1,5 KEYS"),
    ("K14", "KIRMIZI", "c · ⓘ EN birimsiz devam 2.5", f"{EN}/wallet.icerik.json",
     "2.5000 for a Cosmetic Pack", "2.5 for a Cosmetic Pack"),
    ("K15", "KIRMIZI", "c · ⓘ TR ayraç EN (0.2100)", f"{TR}/vote.icerik.tr.json",
     "0,2100 KEYS", "0.2100 KEYS"),
    ("C1", "YESIL", "kontrol · keysMetni yorumu", ENGEL,
     "/** 4 sabit hane: 1 KEYS = 1e8 keyUnits → 0,0001 KEYS = 1e4 keyUnits. */",
     "/** 4 sabit hane (KARAR 79): 1 KEYS = 1e8 keyUnits → 0,0001 KEYS = 1e4 keyUnits. */"),
    ("C2", "YESIL", "kontrol · ~ yaklaşık değer kendi hanesinde", f"{EN}/craft.icerik.json",
     "#100 ~1.2 KEYS", "#100 ~1.20 KEYS"),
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
    # MUT_NOBET=tests/icerik/sayi-bicimi.test.ts → yalnız o nöbet (DB'siz alt küme; paylaşılan test DB'sine dokunmaz)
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
    artik_geri_yukle()
    karne: list[str] = []
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    # MUT_SADECE=M37,M38,K4 → yalnız adı verilen mutasyonlar (alt küme karnesi)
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
    # GERİ AL: mutasyonlar geri yüklendikten sonra taban yeniden yeşil olmalı
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
