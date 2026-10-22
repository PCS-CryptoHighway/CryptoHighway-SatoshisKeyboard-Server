"""TOHUM DİLİMİ · Blok 380 — mutasyon koşumu (2026-10-22; orkestra; KARAR 16 · 81 c).

Nöbet: `tests/sk/tohum-380.test.ts` (T1 27 anahtar EN+TR · T2 TR onaylı bayt · T3 onaysız/bekleyen defterinde yok) ve
çapa: `tests/sk/i18n-tohum-ayna.test.ts` (Server tohumu = iOS `sk.*`, fark 0).

Her mutasyon tohumun bir parçasını geri alır; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı olmalı. Kontrol (C1)
davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri alınır
(`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/tohum_380_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/tohum-380-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "tohum-380-mutasyon-karnesi.txt"
JEST = {
    "tohum": "tests/sk/tohum-380.test.ts",
    "ayna": "tests/sk/i18n-tohum-ayna.test.ts",
}
EN = "src/content/sk/i18n/en"
TR = "src/content/sk/i18n/tr"
MANIFEST = "src/content/sk/index.json"
NOBET = "tests/sk/tohum-380.test.ts"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
MUTASYONLAR = [
    ("M1", "deneme TR satırı düşer (gorunum.pal)", f"{TR}/deneme.json",
     ',\n "gorunum.pal": "İçindekini zor tutuyor; her ek yerinden kor sızıyor."', "", {"tohum", "ayna"}),
    ("M2", "TR onaylı bayt değişir (düz kesme → kıvrık)", f"{TR}/deneme.json",
     "Standard'ın +0'da bekliyor.", "Standard’ın +0'da bekliyor.", {"tohum", "ayna"}),
    ("M3", "onaylı satır onaysız defterine yazılır", MANIFEST,
     '"onaysiz": {\n   "tr": []', '"onaysiz": {\n   "tr": [\n    "deneme:acilim.kusan"\n   ]', {"tohum"}),
    ("M4", "terminal EN satırı düşer (sonGorulenOnce)", f"{EN}/terminal.json",
     '\n "sonGorulenOnce": "last seen {{p1}} · {{p2}} ago",', "", {"tohum", "ayna"}),
    ("M5", "bar TR deneme çipi sözü değişir", f"{TR}/bar.json",
     '"trial.aria": "İlk 30 dakikan"', '"trial.aria": "İlk 30 dakika"', {"tohum", "ayna"}),
    ("C1", "KONTROL: nöbet üst yorumu genişler (davranış-nötr)", NOBET,
     " * Blok 380 · iOS 267/269 deneme satırları Server i18n evinde (2026-10-22)",
     " * Blok 380 · iOS 267/269 deneme satırları Server i18n evinde (2026-10-22; tohum)", set()),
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
