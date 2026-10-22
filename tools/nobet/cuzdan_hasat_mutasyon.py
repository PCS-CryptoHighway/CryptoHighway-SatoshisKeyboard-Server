"""CÜZDAN GEÇMİŞİ · Blok 359 → 361 — mutasyon koşumu (2026-10-16; CLAUDE.md kural 7 + DERSLER KARAR 112 · 115).

Nöbetler: `tests/sk/sk-cuzdan-hasat.test.ts` (H1 hasat · H2 öneksiz ödül görünür · H3 şeffaflık
kapsamı · H4 iz adıyla dışarıda · H5 parasız öneksiz görünmez · H6 0 taşıyan SK izi görünür ·
H7 yalnız eşya / KEYS · H8 yalnız gold) + `tests/sk/cuzdan-gecmisi-361.test.ts` (G1 enum bölümlemesi ·
G2 iz listesi · G3 ⓘ) + `tests/sk/sk-cuzdan.test.ts` (C2 · C13).

Her mutasyon etkinlik kapsamını ya da ⓘ'yi bozar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı
olmalı. Kontrol (C2) davranış-nötr bir değişikliktir: hepsi YEŞİL kalmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`);
yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test \
    python3 tools/nobet/cuzdan_hasat_mutasyon.py
  MUT_SADECE=N1,C2 yalnız seçilenleri koşar. Karne: tools/nobet/cuzdan-gecmisi-361-mutasyon-karnesi.txt
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "cuzdan-gecmisi-361-mutasyon-karnesi.txt"
JEST = {
    "hasat": "tests/sk/sk-cuzdan-hasat.test.ts",
    "gecmis": "tests/sk/cuzdan-gecmisi-361.test.ts",
    "cuzdan": "tests/sk/sk-cuzdan.test.ts",
    "defter": "tests/sk/info-tr-onay-defteri.test.ts",
}
SVC = "src/features/sk-cuzdan/cuzdan.service.ts"
EKO = "src/features/memoryCore/economy.service.ts"
EN = "src/content/sk/info/wallet.icerik.json"
# ⓘ TR onay defteri boşsa `[]`, doluysa ilk satırın önüne eklenir (Blok 372: defterde wallet.activity.nasil[0], onay 72'ye dek).
_DEFTER_METNI = (KOK / "src/content/sk/info-tr-onay.json").read_text(encoding="utf-8")
if '"onaysiz": {\n  "tr": []' in _DEFTER_METNI:
    ONAYSIZ_ESKI, ONAYSIZ_EK = '"onaysiz": {\n  "tr": [', '"wallet:wallet.activity.nedir"'
else:
    ONAYSIZ_ESKI, ONAYSIZ_EK = '"onaysiz": {\n  "tr": [\n', '   "wallet:wallet.activity.nedir",\n'
TR = "src/content/sk/info-tr/wallet.icerik.tr.json"
IZ = """export const ETKINLIK_DISI_TURLERI: readonly EconomyMutationKind[] = [
  'TRIAL_GRANT',
  'TALLY_MARK',
  'STREAK_MILESTONE',
  'IDENTITY_RENAME',
  'SHOWCASE_SLOT_PURCHASE',
  'NAME_COLOR_PURCHASE',
  'CARAVAN_OFFICIAL_PURCHASE',
];"""
NOTIN = "    kind: { notIn: [...ETKINLIK_DISI_TURLERI] },\n"
SK = "      { kind: { startsWith: 'SK_' } },\n"
P1X = "      { deltaP1x: { not: 0 } },\n"
GOLD = "      { deltaGold: { not: 0 } },\n"
KEYS = "      { deltaKeyUnits: { not: BigInt(0) } },\n"
ESYA = "      { AND: [{ NOT: { itemsJson: { equals: Prisma.AnyNull } } }, { NOT: { itemsJson: { equals: [] } } }] },\n"
YUKLEM = NOTIN + "    OR: [\n" + SK + P1X + GOLD + KEYS + ESYA + "    ],\n"

# Blok 361 (KARAR 115 S1). 359'un M1–M5'i (izin listesi `ETKINLIK_EK_TURLERI`) bu kodla geçersiz;
# 359 karnesi git geçmişinde (c9686920). (ad, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("N1", "iz listesi boşaltılır", SVC, IZ, "export const ETKINLIK_DISI_TURLERI: readonly EconomyMutationKind[] = [];", {"hasat", "gecmis"}),
    ("N2", "iz türü ad filtresi düşer (para taşıyan iz sızar)", SVC, NOTIN, "", {"hasat"}),
    ("N3", "SK_ korunumu düşer (0 taşıyan SK izi kaybolur = eksiltme)", SVC, SK, "", {"hasat"}),
    ("N4", "P1X yüklemi düşer", SVC, P1X, "", {"hasat"}),
    ("N5", "gold yüklemi düşer", SVC, GOLD, "", {"hasat"}),
    ("N6", "KEYS yüklemi düşer", SVC, KEYS, "", {"hasat"}),
    ("N7", "eşya yüklemi düşer", SVC, ESYA, "", {"hasat"}),
    ("N8", "eşya yüklemi gevşer (boş dizi de sayılır)", SVC, ESYA,
     "      { NOT: { itemsJson: { equals: Prisma.AnyNull } } },\n", {"hasat"}),
    ("N9", "Blok 359 sorgusuna dönüş (SK_ + LFA_HARVEST)", SVC, YUKLEM,
     "    OR: [{ kind: { startsWith: 'SK_' } }, { kind: { in: ['LFA_HARVEST'] } }],\n", {"hasat"}),
    ("N10", "ⓘ EN nedir eski cümleye döner", EN, '"nedir": "Every change the game ledger records to your balances, newest first."',
     '"nedir": "Every change to your game balances, newest first."', {"gecmis"}),
    ("N11", "ⓘ TR nasil[0] eski cümleye döner", TR,
     '"Başlangıç paketi, Quantum Reforge vuruşları, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, Daily Streak, Günlük Operasyon, Highway Pass, Canlı Etkinlikler, VIP, Convergence galibiyetleri ve Laser Verimi birer satır alır."',  # Blok 372: reforge sözü = etiket
     '"Başlangıç paketi, reforge bedelleri, paket açılışları ve geri satışlar, Daily Streak gold\'u ve H2O alımları birer satır alır."', {"gecmis", "defter"}),  # TR mührü de tutmaz (defter N10)
    ("N13", "onay 61 §B-2 geri alınır (TR «Live Events» · «kazançları» · «piyasa dolumları»)", TR,
     '"Başlangıç paketi, Quantum Reforge vuruşları, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, Daily Streak, Günlük Operasyon, Highway Pass, Canlı Etkinlikler, VIP, Convergence galibiyetleri ve Laser Verimi birer satır alır."',  # Blok 372: reforge sözü = etiket
     '"Başlangıç paketi, reforge bedelleri, paket açılışları ve geri satışlar, H2O alımları, kesim ödülleri, Daily Streak, Günlük Operasyon, Highway Pass, Live Events, VIP, Convergence kazançları, Laser Verimi ve piyasa dolumları birer satır alır."', {"gecmis", "defter"}),  # TR mührü de tutmaz (defter N10)
    ("N14", "onay 61 §B-1 geri alınır (TR nedir iki okunan cümle)", TR,
     '"nedir": "Oyun defterine yazılan her bakiye değişikliği, en yenisi üstte."',
     '"nedir": "Oyun defterinin bakiyelerine yazdığı her değişiklik, en yenisi üstte."', {"gecmis", "defter"}),  # TR mührü de tutmaz (defter N10)
    ("N15", "EN örnek listesine \"and market fills\" geri döner (uç prod'da 404)", EN,
     "Convergence wins and Laser Yield each get a line.",
     "Convergence wins, Laser Yield and market fills each get a line.", {"gecmis"}),
    ("N16", "onay 62 geri alınır (nedir onaysız deftere döner)", "src/content/sk/info-tr-onay.json",
     ONAYSIZ_ESKI, ONAYSIZ_ESKI + ONAYSIZ_EK, {"defter"}),
    ("N12", "enum'a sınıflanmamış yeni tür eklenir (üçüncü hâl)", EKO, "  | 'SK_COIN_KASA_SELL';",
     "  | 'SK_COIN_KASA_SELL'\n  | 'YENI_SINIFSIZ_TUR';", {"gecmis"}),
    ("C2", "KONTROL: OR dallarının sırası değişir (davranış-nötr)", SVC, SK + P1X, P1X + SK, set()),
]


def jest(dosyalar: list[str]) -> dict[str, bool]:
    """Seçilen süitleri tek koşuda; dönüş: süit yolu → yeşil mi."""
    db = os.environ["MUT_DB"]
    if not db.endswith("_test"):
        sys.exit("MUT_DB _test ile bitmeli")
    cikti = Path(tempfile.mkdtemp()) / "jest.json"
    ic = (
        'export DATABASE_URL=$(printf %s "$DATABASE_URL" | sed -E "s#/[^/?]+(\\?|$)#/' + db + '\\1#"); '
        f'export REDIS_URL={os.environ["MUT_REDIS"]}; '
        'exec node --max-old-space-size=4096 ./node_modules/jest/bin/jest.js --json --outputFile=' + str(cikti) + ' "$@"'
    )
    subprocess.run(["npx", "dotenv", "-e", os.environ["MUT_ENV"], "--", "sh", "-c", ic, "sh", *dosyalar],
                   cwd=KOK, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        sonuc = json.loads(cikti.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {d: False for d in dosyalar}
    durum = {d: False for d in dosyalar}
    for s in sonuc.get("testResults", []):
        for d in dosyalar:
            if s["name"].endswith(d):
                durum[d] = s["status"] == "passed" and all(a["status"] == "passed" for a in s["assertionResults"])
    return durum


def main() -> int:
    for y in KOK.rglob("*.MUTYEDEK"):
        shutil.move(str(y), str(y)[: -len(".MUTYEDEK")])
    secili = {s.strip() for s in os.environ.get("MUT_SADECE", "").split(",") if s.strip()}
    satirlar, hata = [], 0
    for ad, kural, dosya, eski, yeni, bekle in MUTASYONLAR:
        if secili and ad not in secili:
            continue
        yol = KOK / dosya
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"🔴 {ad} UYGULANMADI ({kural})")
            hata += 1
            continue
        shutil.copy(yol, str(yol) + ".MUTYEDEK")
        try:
            yol.write_text(metin.replace(eski, yeni), encoding="utf-8")
            durum = jest(list(JEST.values()))
        finally:
            shutil.move(str(yol) + ".MUTYEDEK", yol)
        kirmizi = {k for k, v in JEST.items() if not durum[v]}
        tamam = kirmizi == bekle
        hata += 0 if tamam else 1
        isaret = "✅" if tamam else "🔴"
        satirlar.append(f"{isaret} {ad} {kural} · beklenen kırmızı {sorted(bekle) or '—'} · ölçülen {sorted(kirmizi) or '—'}")
        print(satirlar[-1], flush=True)
    toplam = len(satirlar)
    satirlar.append(f"SONUÇ {toplam - hata}/{toplam}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print(satirlar[-1])
    return 1 if hata else 0


if __name__ == "__main__":
    sys.exit(main())
