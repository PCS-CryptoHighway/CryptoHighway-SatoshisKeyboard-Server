#!/usr/bin/env python3
"""ASC BELGESİ ↔ SUNUCU — MUTASYON SINAVI (2026-09-17 · hüküm 21.275)

Soru: parite nöbetine eklenen ÜÇÜNCÜ YÜZEY bloğu gerçekten ısırıyor mu?
Her mutasyon belgeye BİR yalan sokar ve kendi testini KIRMALIDIR.

En önemlisi M1: 2026-08-12'den beri belgede duran GERÇEK kusuru geri koyar
(Ultimate 225.000 → 10.000.000, yani 44×). O mutasyon kırmızı yanmıyorsa bu
nöbet hiçbir şey korumuyor demektir.

KONTROL: sayı iddiası taşımayan bir metin değişikliği YEŞİL kalmalı — yoksa
kapı anlama değil şekle bakıyordur.

Koşum:  python3 tools/nobet/asc_belgesi_mutasyon.py
Karne:  tools/nobet/asc-belgesi-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "docs/asc-product-metadata.md"
SUIT = "tests/subscription/store-promise-parity.test.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, bozulan yasa, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · GERÇEK KUSURU GERİ KOY: Ultimate ilk ay 225.000 → 10.000.000 (44×)",
        "EN ilk ay = sunucu",
        "• 225,000 Gold (virtual in-game currency)",
        "• 10,000,000 Gold (virtual in-game currency)",
    ),
    (
        "M2 · TR Basic ilk ay 1.500 → 200 (eski merdiven)",
        "TR ilk ay = sunucu",
        "• 1.500 Gold (oyun içi sanal para birimi)",
        "• 200 Gold (oyun içi sanal para birimi)",
    ),
    (
        "M3 · Ultimate AYLIK vaadi 225.000 → 1.000.000",
        "EN aylık = sunucu",
        "• 225,000 Gold\n",
        "• 1,000,000 Gold\n",
    ),
    (
        "M4 · belge tek kaynağı ADIYLA söylemesin",
        "TEK KAYNAK",
        "`TIER_GRANTS`",
        "yapılandırma dosyası",
    ),
]

KONTROL = (
    "KONTROL · sayı iddiası taşımayan metin değişir",
    "**Subtitle:** `Endgame — full arsenal on day one`",
    "**Subtitle:** `Endgame — the full arsenal on day one`",
)


def main() -> None:
    ham = HEDEF.read_text(encoding="utf-8")
    yedek = HEDEF.with_suffix(".md.MUT.YEDEK")
    shutil.copy2(HEDEF, yedek)
    karne: list[str] = []
    try:
        for ad, yasa, eski, yeni in MUTASYONLAR:
            if ham.count(eski) != 1:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            HEDEF.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            HEDEF.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, eski, yeni = KONTROL
        if ham.count(eski) != 1:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez)")
        else:
            HEDEF.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            HEDEF.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "YEŞİL" else "❌"
            karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        shutil.copy2(yedek, HEDEF)
        yedek.unlink()
        assert HEDEF.read_text(encoding="utf-8") == ham, "GERİ ALINAMADI"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"\nKARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print(ozet)
    (KOK / "tools/nobet/asc-belgesi-mutasyon-karnesi.txt").write_text(
        "ASC ÜRÜN METİN BELGESİ ↔ SUNUCU — MUTASYON KARNESİ (2026-09-17 · hüküm 21.275)\n"
        "Hedef: docs/asc-product-metadata.md · Süit: " + SUIT + "\n"
        "M1 belgede 2026-08-12'den beri duran GERÇEK kusuru geri koyar (44× yanlış beyan).\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/asc-belgesi-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
