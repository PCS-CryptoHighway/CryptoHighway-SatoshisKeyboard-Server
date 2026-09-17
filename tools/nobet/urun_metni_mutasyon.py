#!/usr/bin/env python3
"""ÜRÜN METNİ HÜKMÜ — MUTASYON SINAVI (2026-09-17 · hüküm 21.276)

Soru: `tests/store/urun-metni-hukmu.test.ts` gerçekten ısırıyor mu?
Her mutasyon hükmün BİR yasasını bozar ve kendi testini KIRMALIDIR.

En önemlisi M4: kapının ilk koşumda ürettiği YALANCI KIRMIZIYI geri getirir
(başka ürünün gerçek değerine yapılan atıf → sapma sayılır). O mutasyon
kırmızı yanmıyorsa, doğru cümleyi kırmızı yakan kapıya geri dönmüşüz demektir.

KONTROL: yalnız yorum değişir — yeşil kalmalı.

Koşum:  python3 tools/nobet/urun_metni_mutasyon.py
Karne:  tools/nobet/urun-metni-mutasyon-karnesi.txt
"""
import shutil
import subprocess
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
HEDEF = KOK / "scripts/asc-urun-metni-oku.ts"
SUIT = "tests/store/urun-metni-hukmu.test.ts"


def kos() -> tuple[str, str]:
    r = subprocess.run(
        ["npm", "run", "test:izole", "--", SUIT], cwd=KOK, capture_output=True, text=True
    )
    c = r.stdout + r.stderr
    if "Tests:" not in c:
        return "DERLENMEDİ", c[-400:].replace("\n", " ")
    satir = [l for l in c.splitlines() if "Tests:" in l][-1].strip()
    return ("KIRMIZI" if "failed" in satir else "YEŞİL"), satir


MUTASYONLAR = [
    (
        "M1 · Gold eşiği 1000 → 10 (scroll adedi Gold vaadi sayılır)",
        "YASA-5 · kapsam",
        "export const GOLD_ESIGI = 1000;",
        "export const GOLD_ESIGI = 10;",
    ),
    (
        "M2 · SAPMA önceliği kalksın (uydurma sayı ATIF'a gizlensin)",
        "YASA-4 · ağır olan kazanır",
        "  if (sapanlar.length) return { tur: 'SAPMA', sapanlar, atiflar: [] };",
        "  if (false) return { tur: 'SAPMA', sapanlar, atiflar: [] };",
    ),
    (
        "M3 · ATIF hükmü UYUMLU'ya eritilsin (başka ürünün sayısı görünmez olsun)",
        "YASA-3 · atıf görünür",
        "  return { tur: atiflar.length ? 'ATIF' : 'UYUMLU', sapanlar: [], atiflar };",
        "  return { tur: 'UYUMLU', sapanlar: [], atiflar: [] };",
    ),
    (
        "M4 · YALANCI KIRMIZIYI GERİ GETİR: sapma ölçütü katalog yerine KENDİ",
        "YASA-3 · doğru cümle kırmızı yanmaz",
        "  const sapanlar = buyukler.filter(n => !katalog.includes(n));",
        "  const sapanlar = buyukler.filter(n => !kendi.includes(n));",
    ),
    (
        "M6 · TEKİLLEŞTİRME KALKSIN (aynı ürün+yerel iki kez sayılsın)",
        "YASA-6 · sayım olgudur, sayaç değil",
        "    if (gorulen.has(anahtar)) continue;",
        "    if (false) continue;",
    ),
    (
        "M5 · TR binlik ayracı okunmasın (7.500 → 7,5)",
        "YASA-5 · iki dil aynı okunur",
        "    .map(x => Number(x.replace(/[.,]/g, '')))",
        "    .map(x => Number(x.replace(/,/g, '')))",
    ),
]

KONTROL = (
    "KONTROL · yalnız yorum değişir",
    " * HİÇBİR ŞEY YAZMAZ — `ALLOW_WRITE` diye bir dalı yoktur.",
    " * HİÇBİR ŞEY YAZMAZ. (kontrol mutasyonu — yalnız bu yorum değişti)",
)


def main() -> None:
    ham = HEDEF.read_text(encoding="utf-8")
    yedek = HEDEF.with_suffix(".ts.MUT.YEDEK")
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
    (KOK / "tools/nobet/urun-metni-mutasyon-karnesi.txt").write_text(
        "CANLI ÜRÜN METNİ HÜKMÜ — MUTASYON KARNESİ (2026-09-17 · hüküm 21.276)\n"
        "Hedef: scripts/asc-urun-metni-oku.ts (saf çekirdek) · Süit: " + SUIT + "\n"
        "M4 kapının ilk koşumdaki YALANCI KIRMIZISINI geri getirir.\n"
        "M6 tekilleştirmeyi söker: aynı (ürün, yerel) çifti iki kez sayılır —\n"
        "2026-09-17'de kapı '18 yerel' derken tekil çift 14'tü.\n\n"
        + "\n".join(karne)
        + ozet
        + "\n",
        encoding="utf-8",
    )
    print("→ karne: tools/nobet/urun-metni-mutasyon-karnesi.txt")


if __name__ == "__main__":
    main()
