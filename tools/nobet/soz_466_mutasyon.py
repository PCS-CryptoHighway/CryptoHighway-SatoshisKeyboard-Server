#!/usr/bin/env python3
"""
Blok 466 · KARAR 133 S1 + KARAR 134 S1 mutasyon sınavı — `tests/sk/soz-466.test.ts` gerçekten yakalıyor mu?

Her mutasyon bir dizeyi değiştirir, yalnız soz-466'yı koşar, beklenen testlerin kırıldığını ölçer ve dosyayı
geri yazar (try/finally; yedek bellekte). Mutasyonlar yalnız dize literali değiştirir → tip olarak geçerli.
Kullanım:  npx dotenv -e .env.test -- python3 tools/nobet/soz_466_mutasyon.py
"""
from __future__ import annotations

import pathlib
import re
import subprocess
import sys

KOK = pathlib.Path(__file__).resolve().parents[2]
TEST = "tests/sk/soz-466.test.ts"
KARNE = KOK / "tools/nobet/soz-466-mutasyon-karnesi.txt"
FTR = "src/content/sk/info-tr/forge.icerik.tr.json"
LTR = "src/content/sk/info-tr/lfa.icerik.tr.json"
LEN = "src/content/sk/info/lfa.icerik.json"
OTR = "src/content/sk/info-tr/overlay.icerik.tr.json"
OEN = "src/content/sk/info/overlay.icerik.json"
I18N = "src/content/sk/i18n/tr/terminal.json"
ENGEL = "src/features/sk-forge/engel.rules.ts"
D466 = "tests/sk/soz-466.defter.ts"
ONAY = "src/content/sk/info-tr-onay.json"

# (ad, dosya, eski, yeni, beklenen kırmızı testler)
MUTASYONLAR = [
    ("M1 · ⓘ forge TR «maliyetler» geri gelir (KARAR 131 d baytı)", FTR, "Yalnız malzemeler tüketilir, bedeller harcanır.\",\n",
     "Yalnız malzemeler tüketilir, maliyetler harcanır.\",\n", {"B1", "B2"}),
    ("M2 · KAYIP_BEYANI.tr «maliyetler» geri gelir", ENGEL, "Malzemeler tüketilir, bedeller harcanır.",
     "Malzemeler tüketilir, maliyetler harcanır.", {"B1", "B2", "D1"}),
    ("M3 · i18n'de yeni C rolü «reforge maliyeti» (kural, bayt çapası yok)", I18N, "Yeni maliyetlere bakıp yeniden aç.\"",
     "Yeni reforge maliyetine bakıp yeniden aç.\"", {"B2"}),
    ("M4 · LSA bağı düşer (EN)", LEN, "\"nedir\": \"LSA: a timed session locked onto one coin.\"",
     "\"nedir\": \"A timed session locked onto one coin.\"", {"L1", "D1"}),
    ("M5 · TR «rütbe» geri gelir", OTR, "girdiğin kademenin yükseliş anı.", "girdiğin rütbenin yükseliş anı.", {"L2"}),
    ("M6 · EN \"rank\" geri gelir", OEN, "\"Four tiers: Basic,", "\"Four ranks: Basic,", {"L2", "D1"}),
    ("M7 · EN tuş cümlesi geri gelir (lfa.reflex)", LEN, "\"A slot's button fires the active power of the item in it, once per run.\"",
     "\"Keys 1, 2 and 3 fire the active power of the item in that slot, once per run.\"", {"L3", "D1"}),
    ("M8 · TR tuş cümlesi başka sayfada doğar (kural)", LTR, "\"Yanan tuşa bas ya da dokun. Yanlış tuş komboyu kırar.\"",
     "\"Yanan tuşa bas ya da dokun. 1, 2 ve 3 tuşları güç ateşler.\"", {"L3"}),
    ("M9 · onaylı TR ⓘ satırı onaysız deftere geri düşer (onay 116)", ONAY, '"onaysiz": {\n  "tr": []',
     '"onaysiz": {\n  "tr": ["lfa:lfa.powers.prototip"]', {"D1"}),
    ("M10 · EN defter sha'sı bozulur", D466, "sha: '7c84ea7844e9'", "sha: 'aaaaaaaaaaaa'", {"D1"}),
    ("KONTROL · T rolünde «maliyet» kalır (yasa kırılmaz)", I18N, "Yeni maliyetlere bakıp yeniden aç.\"",
     "Yeni maliyetlere bak, sonra yeniden aç.\"", set()),
]


def kos() -> set[str]:
    p = subprocess.run(["node", "./node_modules/jest/bin/jest.js", TEST, "--silent"], cwd=KOK,
                       capture_output=True, text=True)
    cikti = re.sub(r"\x1b\[[0-9;]*m", "", p.stdout + p.stderr)
    if "Tests:" not in cikti:
        print(cikti[-2000:])
        sys.exit("jest koşmadı — dotenv -e .env.test ile çağır")
    return set(re.findall(r"● .*› ([A-Z]\d)", cikti))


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
