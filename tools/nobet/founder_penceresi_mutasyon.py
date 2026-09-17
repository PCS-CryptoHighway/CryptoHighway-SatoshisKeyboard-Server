#!/usr/bin/env python3
"""FOUNDER PENCERESİ — MUTASYON SINAVI (2026-09-17 · hüküm 21.278)

Soru: `tests/purchase/founder-penceresi.test.ts` ısırıyor mu — hem SAF
çekirdekte hem de kapının ÇAĞRILDIĞI yerde?

En önemlisi M5: kapıyı söker. Kapı sökülünce süit kırmızı yanmıyorsa,
"pencere satın almada uygulanıyor" cümlesi bir SÜSTÜR — ve tam da bugün
kapatılan kusur geri gelir (sahte kıtlık).

İki hedef dosya var; her mutasyon kendi dosyasını taşır.
KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/founder_penceresi_mutasyon.py
Karne:  tools/nobet/founder-penceresi-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
CEKIRDEK = KOK / "src/features/purchase/founder-window.ts"
SERVIS = KOK / "src/features/purchase/purchase.service.ts"
SUIT = "tests/purchase/founder-penceresi.test.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


# (ad, bozulan yasa, hedef, eski, yeni)
MUTASYONLAR = [
    (
        "M1 · sınır anı AÇILSIN (>= → >): pencerenin son saniyesinde satış geçsin",
        "YASA-4 · sınır kapalı",
        CEKIRDEK,
        "  return simdi.getTime() >= biter;",
        "  return simdi.getTime() > biter;",
    ),
    (
        "M2 · 0/negatif saat satışı KAPATSIN (veri hatası para kaybına dönsün)",
        "YASA-6 · saçma yapılandırma",
        CEKIRDEK,
        "  if (!(founderWindowHours > 0)) return false;",
        "  if (!(founderWindowHours > 0)) return true;",
    ),
    (
        "M3 · süresiz paketler de ENGELLENSİN (null pencere 'kapalı' sayılsın)",
        "YASA-1 · pencere yoksa karar yok",
        CEKIRDEK,
        "  if (founderWindowHours === null || founderWindowHours === undefined) return false;",
        "  if (founderWindowHours === null || founderWindowHours === undefined) return true;",
    ),
    (
        "M4 · satın alma yolu kararı SORMASIN (hesap sabit false olsun)",
        "ÇAĞRI · karar gerçekten sorulur",
        SERVIS,
        "          ? founderPenceresiKapandiMi(pack.founderWindowHours, alici.createdAt, new Date())",
        "          ? false",
    ),
    (
        "M5 · KAPIYI SÖK: pencere dolsa bile satış geçsin",
        "YASA-3/5 · kapı var ve restore'dan sonra",
        SERVIS,
        "    if (packWindowClosed) {",
        "    if (false && packWindowClosed) {",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir",
    CEKIRDEK,
    "/** Bir saatin milisaniyesi — çarpan satır içinde tekrarlanmaz. */",
    "/** Bir saatin milisaniyesi. (kontrol mutasyonu — yalnız bu yorum değişti) */",
)


def main() -> None:
    hamlar = {CEKIRDEK: CEKIRDEK.read_text(encoding="utf-8"), SERVIS: SERVIS.read_text(encoding="utf-8")}
    for yol, ham in hamlar.items():
        shutil.copy2(yol, yol.with_suffix(yol.suffix + ".MUT.YEDEK"))
    karne: list[str] = []
    try:
        for ad, yasa, hedef, eski, yeni in MUTASYONLAR:
            ham = hamlar[hedef]
            if ham.count(eski) != 1:
                karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez) · yasa {yasa}")
                print(karne[-1], flush=True)
                continue
            hedef.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            hedef.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "KIRMIZI" else "❌"
            karne.append(f"{isaret} {ad} [{yasa}] → {hukum} · {kanit}")
            print(karne[-1], flush=True)

        ad, hedef, eski, yeni = KONTROL
        ham = hamlar[hedef]
        if ham.count(eski) != 1:
            karne.append(f"❌ {ad} → ÇAPA BULUNAMADI ({ham.count(eski)} kez)")
        else:
            hedef.write_text(ham.replace(eski, yeni, 1), encoding="utf-8")
            hukum, kanit = kos()
            hedef.write_text(ham, encoding="utf-8")
            isaret = "✅" if hukum == "YEŞİL" else "❌"
            karne.append(f"{isaret} {ad} → {hukum} · {kanit}")
        print(karne[-1], flush=True)
    finally:
        for yol, ham in hamlar.items():
            yedek = yol.with_suffix(yol.suffix + ".MUT.YEDEK")
            shutil.copy2(yedek, yol)
            yedek.unlink()
            assert yol.read_text(encoding="utf-8") == ham, f"GERİ ALINAMADI: {yol.name}"

    isirdi = sum(1 for s in karne[:-1] if s.startswith("✅"))
    ozet = f"\nKARNE: {isirdi}/{len(MUTASYONLAR)} mutasyon kendi yasasını kırdı · kontrol {karne[-1][0]}"
    print(ozet)
    (KOK / "tools/nobet/founder-penceresi-mutasyon-karnesi.txt").write_text(
        "FOUNDER PENCERESİ SATIN ALMA KAPISINDA — MUTASYON KARNESİ (2026-09-17 · hüküm 21.278)\n"
        "Hedefler: src/features/purchase/founder-window.ts · purchase.service.ts\n"
        "Süit: " + SUIT + "\n"
        "M5 kapıyı söker: kırmızı yanmazsa 'pencere satın almada uygulanıyor' bir SÜSTÜR.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/founder-penceresi-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
