#!/usr/bin/env python3
"""
Blok 436-S · KARAR 131 mutasyon sınavı — `tests/sk/soz-436.test.ts` kuralı gerçekten yakalıyor mu?

Her mutasyon bir dizeyi değiştirir, yalnız soz-436'yı koşar, beklenen testlerin kırıldığını ölçer ve dosyayı
geri yazar (try/finally; yedek bellekte). Mutasyonlar yalnız dize literali değiştirir → tip olarak geçerli.
Kullanım:  npx dotenv -e .env.test -- python3 tools/nobet/soz_436_mutasyon.py
"""
from __future__ import annotations

import pathlib
import re
import subprocess
import sys

KOK = pathlib.Path(__file__).resolve().parents[2]
TEST = "tests/sk/soz-436.test.ts"
KARNE = KOK / "tools/nobet/soz-436-mutasyon-karnesi.txt"
FTR = "src/content/sk/info-tr/forge.icerik.tr.json"
FEN = "src/content/sk/info/forge.icerik.json"
TTR = "src/content/sk/info-tr/terminal.icerik.tr.json"
ENGEL = "src/features/sk-forge/engel.rules.ts"
D436 = "tests/sk/soz-436.defter.ts"
ONAY = "src/content/sk/info-tr-onay.json"

# (ad, dosya, eski, yeni, beklenen kırmızı testler)
MUTASYONLAR = [
    ("M1 · TR «tükenir» geri gelir (terminal ⓘ)", TTR, "malzemesi olarak tüketilen klavyedeki",
     "malzemesi olarak tükenir; klavyedeki", {"T2"}),
    ("M2 · EN «consumed» geri gelir (forge.copy ⓘ)", FEN, "It is used up, and its batteries",
     "It is consumed, and its batteries", {"T2"}),
    ("M3 · TR malzeme «harcanır» (tüketil yok)", FTR, "Tüketilir ve bataryaları",
     "Malzeme harcanır ve bataryaları", {"T2"}),
    ("M4 · EN material «spent» (used up yok)", FEN, "It is used up, and its batteries",
     "It is spent as material, and its batteries", {"T2"}),
    ("M5 · KAYIP_BEYANI.tr malzemeyi harcatır (466 baytı)", ENGEL, "Malzemeler tüketilir, bedeller harcanır.",
     "Malzemeler ve bedeller harcanır.", {"T1", "T2", "T3"}),
    ("M6 · onaylı defter satırının sha'sı bozulur", D436,
     "ch.pro.edge.nasil[3]', sha: '8ab15f1f1dae'", "ch.pro.edge.nasil[3]', sha: 'aaaaaaaaaaaa'", {"T3"}),
    ("M7 · onaylı TR ⓘ satırı onaysız deftere geri düşer", ONAY, '"onaysiz": {\n  "tr": [\n',
     '"onaysiz": {\n  "tr": [\n   "ch:ch.pro.edge.nasil[3]",\n', {"T3"}),
    ("M8 · onaylı defterden satır düşer", D436,
     "  { yer: 'sk-forge/engel.rules.ts › KAYIP_BEYANI.tr', sha: '6b5fe845b145', onay: 'onay 100' },\n", "", {"T3"}),
    ("KONTROL · bedel cümlesi «spent» kalır (yasa kırılmaz)", FEN,
     "The cost is shown before every strike", "The cost is always shown before every strike", set()),
]


def kos() -> set[str]:
    p = subprocess.run(["node", "./node_modules/jest/bin/jest.js", TEST, "--silent"], cwd=KOK,
                       capture_output=True, text=True)
    cikti = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    if "Tests:" not in cikti:
        print(cikti[-2000:])
        sys.exit("jest koşmadı — dotenv -e .env.test ile çağır")
    return set(re.findall(r"● .*› (T\d)", cikti))


def main() -> int:
    satirlar = []
    taban = kos()
    satirlar.append(f"M0 (taban) : {'YEŞİL' if not taban else 'KIRMIZI ' + str(sorted(taban))}")
    if taban:
        KARNE.write_text("\n".join(satirlar) + "\nTABAN KIRMIZI — durduruldu.\n", encoding="utf-8")
        return 1
    tamam = True
    for ad, dosya, eski, yeni, beklenen in MUTASYONLAR:
        yol = KOK / dosya
        asil = yol.read_text(encoding="utf-8")
        if asil.count(eski) != 1:
            satirlar.append(f"{ad}\n    ÇAPA TUTMUYOR ({asil.count(eski)} isabet) ✗")
            tamam = False
            continue
        try:
            yol.write_text(asil.replace(eski, yeni), encoding="utf-8")
            kirmizi = kos()
        finally:
            yol.write_text(asil, encoding="utf-8")
        ok = kirmizi == beklenen
        tamam &= ok
        satirlar.append(f"{ad}\n    beklenen: {sorted(beklenen) or 'YEŞİL'} · sonuç: {sorted(kirmizi) or 'YEŞİL'} · {'✓' if ok else '✗'}")
    satirlar.append(f"\nSONUÇ: {'TÜM MUTASYONLAR KANITLI' if tamam else 'KANITSIZ MUTASYON VAR'} ({len(MUTASYONLAR)})")
    KARNE.write_text("\n".join(satirlar) + "\n", encoding="utf-8")
    print("\n".join(satirlar))
    return 0 if tamam else 1


if __name__ == "__main__":
    sys.exit(main())
