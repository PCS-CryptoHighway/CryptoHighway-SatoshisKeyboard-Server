"""TEST SAATİ + MATCH_MARKET `marketId` — mutasyon koşumu (Blok 136 · 2026-10-09).

Nöbetler: `tests/sk/sk-saat-test.test.ts` (S1 düzenek · S2 koşu saati · S3 göreli
ofset · S4 gerçek saat istisnası · S5 sentetik) + davranış: `sk-kesim-tohum`,
`sk-kesim` (gece yarısı anında), `sk-details-acik` (D3 envanter), `sk-arena` +
`sk-lfk` (`MATCH_MARKET` gövdesi `details.marketId`).

Koşum UTC 23:59:30'a kaydırılmış saatte (`SK_TEST_NOW`, verilmezse bu an) — saat
bağımlı fikstür geri gelirse davranış nöbeti de kırmızı olmalı. Her mutasyon
kararın bir maddesini bozar; nöbet KIRMIZI olmalı. Kontroller YEŞİL kalmalı.
Eşleşmeyen değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Yedek önce diske
(`*.MUTYEDEK`). Her mutasyon DERLENİR — kırmızı iddiadan. T17/T18 kendi anlarında
koşar (efsane 2027-06-10, kesim 00:00:30) — o anda ısıran davranış.

Koşum (kendi test DB'si + kendi Redis'i ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> python3 tools/nobet/saat_marketid_mutasyon.py
"""
from __future__ import annotations

import os
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
NOBETLER = [
    "tests/sk/sk-saat-test.test.ts",
    "tests/sk/sk-kesim-tohum.test.ts",
    "tests/sk/sk-kesim.test.ts",
    "tests/sk/sk-details-acik.test.ts",
    "tests/sk/sk-arena.test.ts",
    "tests/sk/sk-lfk.test.ts",
    "tests/sk/sk-efsane.test.ts",
    "tests/caravan/item/caravan.item.test.ts",
]
AN = os.environ.get("SK_TEST_NOW") or "2026-10-09T23:59:30Z"
SAAT = "tests/setup/saat.ts"
JEST = "jest.config.js"
NOBET = "tests/sk/sk-saat-test.test.ts"
TOHUM = "tests/sk/sk-kesim-tohum.test.ts"
KESIM = "tests/sk/sk-kesim.test.ts"
ARENA_T = "tests/sk/sk-arena.test.ts"
TERM = "src/features/sk-terminal/terminal.service.ts"
DETAY = "tests/sk/sk-details-acik.test.ts"
BUYUME = "tests/sk/sk-buyume.test.ts"
CARAVAN = "tests/caravan/item/caravan.item.test.ts"
EFSANE = "tests/sk/sk-efsane.test.ts"

MUTASYONLAR = [
    ("T1", "KIRMIZI", "düzenek sökülür (setupFiles)", JEST,
     "setupFiles: ['<rootDir>/tests/setup/saat.ts', '<rootDir>/tests/setup/test-env.ts'],",
     "setupFiles: ['<rootDir>/tests/setup/test-env.ts'],"),
    ("T2", "KIRMIZI", "düzenek ikinci sırada", JEST,
     "setupFiles: ['<rootDir>/tests/setup/saat.ts', '<rootDir>/tests/setup/test-env.ts'],",
     "setupFiles: ['<rootDir>/tests/setup/test-env.ts', '<rootDir>/tests/setup/saat.ts'],"),
    ("T3", "KIRMIZI", "kaydırma ofsetsiz (gerçek saat)", SAAT,
     "const simdi = () => gercekNow() + ofset;", "const simdi = () => gercekNow() + 0 * ofset;"),
    ("T4", "KIRMIZI", "argümanlı kurucu da kayar", SAAT,
     "return Reflect.construct(Gercek, args.length === 0 ? [simdi()] : args, new.target);",
     "return Reflect.construct(Gercek, [simdi()], new.target);"),
    ("T5", "KIRMIZI", "saat durur (işlemez)", SAAT,
     "const simdi = () => gercekNow() + ofset;", "const sabit = gercekNow() + ofset; const simdi = () => sabit;"),
    ("T5b", "KIRMIZI", "now yazılamaz getter (Proxy kusuru geri)", SAAT,
     "(SaatliDate as unknown as { now: () => number }).now = simdi;",
     "Object.defineProperty(SaatliDate, 'now', { get: () => simdi });"),
    ("T6", "KIRMIZI", "tohum testi göreli ofsete döner", TOHUM,
     "process.env[SAAT_OFSET_DEGISKENI] = String(D0 + DAY_MS + 60_000 + ms - Date.now());",
     "process.env[SAAT_OFSET_DEGISKENI] = String(DAY_MS + 60_000 + ms);"),
    ("T7", "KIRMIZI", "kesim testi göreli ofsete döner", KESIM,
     "process.env[SAAT_OFSET_DEGISKENI] = String(D0 + gunSayisi * DAY_MS + 60_000 - Date.now());",
     "process.env[SAAT_OFSET_DEGISKENI] = String(gunSayisi * DAY_MS + 60_000);"),
    ("T8", "KIRMIZI", "yeni göreli ofset yazımı", ARENA_T,
     "    process.env.SK_CLOCK_OFFSET_MS = '5000';\n",
     "    process.env.SK_CLOCK_OFFSET_MS = '5000';\n    process.env.SK_CLOCK_OFFSET_MS = '5000';\n"),
    ("T9", "KIRMIZI", "bayat istisna (dosya yok)", NOBET,
     "export const GORELI_OFSET: Record<string, [number, string]> = {\n",
     "export const GORELI_OFSET: Record<string, [number, string]> = {\n  'tests/sk/yok.test.ts': [1, 'artık var olmayan bir dosyanın gerekçesi'],\n"),
    ("T10", "KIRMIZI", "gerekçesiz istisna", NOBET,
     "'saat kaydırması yalnız üretim dışı': saatKaydirmasiMs() sayıyı geri okur; şimdi okunmuyor\"",
     "\""),
    ("T11", "KIRMIZI", "MATCH_MARKET işaret düşer", TERM,
     "throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: mac.market }, 'MATCH_MARKET');",
     "throw new HttpError(409, `This match is played on ${mac.market}`, { marketId: mac.market }, 'MATCH_MARKET');"),
    ("T12", "KIRMIZI", "MATCH_MARKET yanlış piyasa (istenen)", TERM,
     "throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: mac.market }, 'MATCH_MARKET');",
     "throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: market.id }, 'MATCH_MARKET');"),
    ("T13", "KIRMIZI", "MATCH_MARKET iç bilgi sızar", TERM,
     "throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: mac.market }, 'MATCH_MARKET');",
     "throw istemciHatasi(409, `This match is played on ${mac.market}`, { marketId: mac.market, matchId: b.matchId }, 'MATCH_MARKET');"),
    ("T14", "KIRMIZI", "envanter satırı düşer", DETAY,
     "'MARGIN_TOO_SMALL', 'MATCH_MARKET', 'NO_BATTERY',", "'MARGIN_TOO_SMALL', 'NO_BATTERY',"),
    ("T15", "KIRMIZI", "DB saati istisnası listeden düşer (bayat)", BUYUME,
     "    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)\n      expect(h.expiresAt",
     "    await (async () => {\n      expect(h.expiresAt"),
    ("T16", "KIRMIZI", "sabit ileri tarih geri gelir (caravan)", CARAVAN,
     "      startsAt: ileri(30, 5),\n      endsAt: ileri(31, 6),\n    });\n    expect(res.status).toBe(201);",
     "      startsAt: '2026-11-02T00:05:00.000Z',\n      endsAt: ileri(31, 6),\n    });\n    expect(res.status).toBe(201);"),
    ("T17", "KIRMIZI", "efsane G10 gerçek saatte (2027-06-10'da)", EFSANE,
     "      now: gun(4),\n", "      now: Date.now(),\n", "2027-06-10T00:00:00Z"),
    ("T18", "KIRMIZI", "kesim K2 fikstürü dünkü pencereye (00:00:30'da)", KESIM,
     "return new Date(t >= D0 ? t : Math.min(Date.now(), D0 + 1_000 - sn));", "return new Date(t);", "2026-10-10T00:00:30Z"),
    ("C1", "YESIL", "kontrol · düzenekte yorum", SAAT,
     "export const TEST_SAATI_DEGISKENI = 'SK_TEST_NOW';",
     "// kontrol yorumu\nexport const TEST_SAATI_DEGISKENI = 'SK_TEST_NOW';"),
    ("C2", "YESIL", "kontrol · yorumda göreli ofset", ARENA_T,
     "    process.env.SK_CLOCK_OFFSET_MS = '5000';\n",
     "    process.env.SK_CLOCK_OFFSET_MS = '5000';\n    // process.env.SK_CLOCK_OFFSET_MS = String(DAY_MS);\n"),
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


def kos(an: str = AN) -> tuple[bool, str]:
    nobetler = [n for n in os.environ.get("MUT_NOBET", "").split(",") if n] or NOBETLER
    r = subprocess.run(
        ["npx", "dotenv", "-e", ".env.test", "--", "node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js",
         "--verbose=false", *nobetler],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL, env={**os.environ, "SK_TEST_NOW": an},
    )
    cikti = r.stdout + r.stderr
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    return r.returncode == 0, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    artik_geri_yukle()
    karne: list[str] = [f"SK_TEST_NOW={AN}"]
    yesil, sayim = kos()
    karne.append(f"M0    taban                                   bekle=YESIL   sonuc={'YESIL' if yesil else 'KIRMIZI'}  {sayim}")
    if not yesil:
        print("\n".join(karne))
        print("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni, *ozel in secili:
        an = ozel[0] if ozel else AN
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            yesil, sayim = kos(an)
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        sonuc = "YESIL" if yesil else "KIRMIZI"
        hukum = "TUTTU" if sonuc == bekle else "!!! KACIRDI !!!"
        if sonuc == bekle:
            tuttu += 1
        else:
            kacirdi += 1
        karne.append(f"{ad:5} {kural:40} bekle={bekle:7} sonuc={sonuc:7}  {hukum}  {sayim}{'' if an == AN else '  @' + an}")
    yesil_son, sayim_son = kos()
    karne.append(f"M0'   geri alındı, taban                       bekle=YESIL   sonuc={'YESIL' if yesil_son else 'KIRMIZI'}  {sayim_son}")
    if not yesil_son:
        kacirdi += 1
    karne.append(f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
