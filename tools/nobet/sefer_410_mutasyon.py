"""SEFER TÜKETİLİR · Blok 410 — mutasyon koşumu (2026-10-23; orkestra; DERSLER KARAR 125).

Nöbet: `tests/sefer/sefer-tuketilir-410.test.ts` (T1 satın alınmış GOLD + 1 kazanılmış birim · T2 gerçek Basic drop ·
T3 Boost Scroll · T4 kazanılmış teçhizat KABUL · T5 ret metni tek kaynak) ve `tests/sefer/sefer-yolu.test.ts`
(kazanılmış teçhizatla S1–S7).

Her mutasyon kapının bir kolunu bozar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı olmalı. M2 TERS KURALDIR:
kapı tersine dönüp teçhizatı reddederse geri tepme nöbetleri (T4 + sefer-yolu) kırmızı. Kontrol (C1) davranış-nötr:
hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri alınır (`*.MUTYEDEK`,
`finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/sefer_410_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/sefer-410-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "sefer-410-mutasyon-karnesi.txt"
JEST = {
    "410": "tests/sefer/sefer-tuketilir-410.test.ts",
    "yol": "tests/sefer/sefer-yolu.test.ts",
}
SERVIS = "src/features/sefer/sefer.service.ts"
ICERIK = "src/features/sefer/sefer.icerik.ts"
HESAP = "src/features/sefer/sefer.hesap.ts"
TUKETIR = "  if (paraBirimiMi(item.itemCode) || item.consumable) return 'SEFER_TUKETILIR';"
KAPI = "  if (nesneRedi === 'SEFER_TUKETILIR') {"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
# 410c'den beri kural saf yüklemde (`sefer.hesap.ts` `seferNesneRedi`); servis yalnız sebebi koda çevirir.
MUTASYONLAR = [
    ("M1", "tüketilir kolu kalkar: tüketilen eşya yine yola çıkar (ya da başka sebeple düşer)", HESAP,
     TUKETIR, "  if (item.itemCode === '') return 'SEFER_TUKETILIR';", {"410"}),
    ("M2", "TERS KURAL: yüklem tersine döner, teçhizatı tüketilir sayar (geri tepme)", HESAP,
     TUKETIR, "  if (!item.consumable) return 'SEFER_TUKETILIR';", {"410", "yol"}),
    ("M3", "kapı yalnız satın alınmış izde bakar (kazanılmış consumable kaçar)", SERVIS,
     KAPI, "  if (nesneRedi === 'SEFER_TUKETILIR' && !parca.acquisition.startsWith('EARNED_')) {", {"410"}),
    ("M4", "ret mesajı tek kaynaktan kopar (eski metin)", SERVIS,
     "throw new HttpError(422, SEFER_METINLERI.tuketilirRetEn, undefined, 'SEFER_TUKETILIR');",
     "throw new HttpError(422, 'The road takes only what you won', undefined, 'SEFER_TUKETILIR');", {"410"}),
    ("M5", "TR ret baytı değişir (onay 96 çapası)", ICERIK,
     "tuketilirRetTr: 'Tüketilen eşya sefere girmez. Yol yalnız teçhizat alır.',",
     "tuketilirRetTr: 'Tüketilen eşya sefere girmez.',", {"410"}),
    ("C1", "KONTROL: kapı yorumu değişir (davranış-nötr)", SERVIS,
     "// 🔴 YOL YALNIZ TEÇHİZAT ALIR (KARAR 125).", "// 🔴 YOL YALNIZ TEÇHİZAT ALIR (KARAR 125; kontrol).", set()),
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
