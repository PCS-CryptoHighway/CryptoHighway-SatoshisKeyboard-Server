"""SEFER TEÇHİZAT · Blok 410c — mutasyon koşumu (2026-10-23; orkestra; DERSLER KARAR 124 + 125; ölçüm 416 D-1/D-2).

Nöbet (+ onay 96 mührü `sefer-ret-onay-96.test.ts`, M7/M8): `tests/sefer/sefer-techizat-410c.test.ts` (C1 saf kural · C2 SK kozmetiği · C3 oyunsuz eşya · C4 GOLD tohumu ·
C5 Paragon teçhizat KABUL · C6 ret metni) + `sefer-tuketilir-410` · `sefer-acik-410b` · `sefer-yolu` (geri tepme).

M3 İZİN LİSTESİNİN kanıtıdır: kapı yasak listesine dönerse (yalnız `SK_COSMETIC` adıyla) tanınmayan oyunsuz eşya
kaçar. M4 ve M5 TERS KURALDIR: kapı teçhizatı reddederse geri tepme nöbetleri, tohum `false`a dönerse C4 kırmızı.
Kontrol (C1) davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri
alınır (`*.MUTYEDEK`, `finally`). Mutantlar derlenir (ts-jest `diagnostics` açık).

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/sefer_410c_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/sefer-410c-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "sefer-410c-mutasyon-karnesi.txt"
JEST = {
    "410c": "tests/sefer/sefer-techizat-410c.test.ts",
    "410": "tests/sefer/sefer-tuketilir-410.test.ts",
    "410b": "tests/sefer/sefer-acik-410b.test.ts",
    "yol": "tests/sefer/sefer-yolu.test.ts",
    "onay96": "tests/sefer/sefer-ret-onay-96.test.ts",
}
HESAP = "src/features/sefer/sefer.hesap.ts"
SERVIS = "src/features/sefer/sefer.service.ts"
TOHUM = "src/seed/master-items.seed.ts"
OYUN_KOLU = "  if (!item.gameId) return 'SEFER_TECHIZAT_DEGIL';"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
MUTASYONLAR = [
    ("M1", "para birimi kolu kalkar: GOLD bayrağı false iken geçer", HESAP,
     "  if (paraBirimiMi(item.itemCode) || item.consumable) return 'SEFER_TUKETILIR';",
     "  if (item.consumable) return 'SEFER_TUKETILIR';", {"410c"}),
    ("M2", "oyun kolu kalkar: kozmetik / oyunsuz eşya yine yola çıkar", HESAP,
     OYUN_KOLU, "  if (item.gameId === '') return 'SEFER_TECHIZAT_DEGIL';", {"410c"}),
    ("M3", "İZİN LİSTESİ yasak listesine döner (yalnız SK_COSMETIC adıyla): tanınmayan oyunsuz eşya kaçar", HESAP,
     OYUN_KOLU, "  if (item.itemCode === 'SK_COSMETIC') return 'SEFER_TECHIZAT_DEGIL';", {"410c"}),
    ("M4", "TERS KURAL: kapı teçhizatı reddeder (oyunlu eşya)", HESAP,
     OYUN_KOLU, "  if (item.gameId) return 'SEFER_TECHIZAT_DEGIL';", {"410c", "410", "410b", "yol"}),
    ("M5", "TERS KURAL: GOLD tohumu consumable false'a döner (D-2)", TOHUM,
     "      consumable: true, // GOLD harcanır", "      consumable: false, // GOLD harcanır", {"410c"}),
    ("M6", "servis teçhizat-değil sebebini atlar", SERVIS,
     "  if (nesneRedi === 'SEFER_TECHIZAT_DEGIL') {", "  if (nesneRedi === null && parca.id === '') {", {"410c"}),
    ("M7", "onay 96 DÜZELT baytı eskiye döner («Tüketilen»)", "src/features/sefer/sefer.icerik.ts",
     "  tuketilirRetTr: 'Harcanan eşya sefere girmez. Yol yalnız teçhizat alır.',",
     "  tuketilirRetTr: 'Tüketilen eşya sefere girmez. Yol yalnız teçhizat alır.',", {"onay96", "410"}),
    ("M8", "TERS KURAL: onaylı defterden satır silinir (onaysız ret baytı)", "tests/sefer/sefer-ret-onay.defter.ts",
     "  techizatDegilRetTr: { muhur: '6a32465ed1a5', onay: 96 },\n", "", {"onay96"}),
    ("M9", "TERS KURAL: onay 102 satırı onaysıza geri yazılır (iki defterde birden)", "tests/sefer/sefer-ret-onay.defter.ts",
     "export const SEFER_RET_ONAYSIZ: readonly string[] = [];",
     "export const SEFER_RET_ONAYSIZ: readonly string[] = ['tuketilirRetEn'];", {"onay96"}),
    ("C1", "KONTROL: yüklem yorumu değişir (davranış-nötr)", HESAP,
     "FAIL-CLOSED İZİN LİSTESİ (Blok 410c;", "FAIL-CLOSED İZİN LİSTESİ (Blok 410c · kontrol;", set()),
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
        f'export CHW_IOS_KOK={os.environ["MUT_IOS"]}; '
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
        if "node_modules" not in y.parts:
            shutil.move(str(y), str(y)[: -len(".MUTYEDEK")])
    secili = {s.strip() for s in os.environ.get("MUT_SADECE", "").split(",") if s.strip()}
    satirlar, hata = [], 0
    taban = jest(list(JEST.values()))
    if not all(taban.values()):
        print(f"🔴 TABAN kırmızı: {sorted(k for k, v in JEST.items() if not taban[v])}")
        return 1
    for ad, kural, dosya, eski, yeni, bekle in MUTASYONLAR:
        if secili and ad not in secili:
            continue
        yol = KOK / dosya
        metin = yol.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            satirlar.append(f"🔴 {ad} UYGULANMADI ({kural})")
            hata += 1
            print(satirlar[-1], flush=True)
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
    geri = jest(list(JEST.values()))
    satirlar.append(f"geri alma: {'✅ hepsi yeşil' if all(geri.values()) else '🔴 ' + str(sorted(k for k, v in JEST.items() if not geri[v]))}")
    if not all(geri.values()):
        hata += 1
    toplam = len([s for s in satirlar if not s.startswith("geri alma")])
    satirlar.append(f"SONUÇ {toplam - (hata - (0 if all(geri.values()) else 1))}/{toplam} · taban yeşil · {satirlar[-1]}")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print(satirlar[-1])
    return 1 if hata else 0


if __name__ == "__main__":
    sys.exit(main())
