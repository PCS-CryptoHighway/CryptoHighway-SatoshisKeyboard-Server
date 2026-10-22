"""ÇETELE RELIC · Blok 413 — mutasyon koşumu (2026-10-23; orkestra; DERSLER KARAR 126 c).

Nöbetler: `tests/tally/cetele-relic-413.test.ts` (R1 Basic GOLD düşüşü · R2 kazanılmış H2O · R3 geri tepme:
kazanılmış teçhizat YAZAR · R4 yazılmış iz düşmez), `tests/icerik/tally-kasasi-nobet.test.ts` (YASA-T6: kural tek
kaynaktan ithal ve çağrı) ve `tests/keep/keep-nobeti.test.ts` (K13 · K13b · K13d: FIRST_RELIC aynı süzgeç).

Her mutasyon kuralın bir kolunu bozar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı olmalı. M2 TERS KURALDIR:
kural tersine dönüp teçhizatı reddederse geri tepme nöbetleri (R3 + K13d) kırmızı. Kontrol (C1) davranış-nötr: hepsi
YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`);
yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/cetele_413_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/cetele-413-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "cetele-413-mutasyon-karnesi.txt"
JEST = {
    "413": "tests/tally/cetele-relic-413.test.ts",
    "tally": "tests/icerik/tally-kasasi-nobet.test.ts",
    "keep": "tests/keep/keep-nobeti.test.ts",
}
SERVIS = "src/features/tally/tally.service.ts"
KAZANIM = "src/features/user/item/kazanim.ts"
HAT = "src/features/keep/keep.hatti.ts"
KATALOG = "src/features/keep/keep.katalogu.ts"
CAGRI = "relicSayilirMi(e.acquisition, e.item.consumable)"
KURAL = "  return kazanilmisMi(a) && !consumable;"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
MUTASYONLAR = [
    ("M1", "çetele consumable'ı sormaz (süzgeç kalkar)", SERVIS,
     CAGRI, "relicSayilirMi(e.acquisition, false)", {"413", "tally"}),
    ("M2", "TERS KURAL: yalnız consumable relic sayılır, teçhizat reddedilir (geri tepme)", KAZANIM,
     KURAL, "  return kazanilmisMi(a) && consumable;", {"413", "keep"}),
    ("M3", "kopya kural geri döner: çetele kendi EARNED_ önekine bakar", SERVIS,
     CAGRI, "e.acquisition.startsWith('EARNED_')", {"413", "tally"}),
    ("M4", "tek kaynak consumable'ı unutur (kural yalnız kazanılmış)", KAZANIM,
     KURAL, "  return kazanilmisMi(a) || (consumable && !consumable);", {"413", "keep"}),
    ("M5", "Keep kapısı süzgeci yok sayar (FIRST_RELIC consumable sayar)", HAT,
     "  if (kaynak.tuketilirHaric) return relicSayilirMi(acquisition, consumable);",
     "  if (kaynak.tuketilirHaric) return kazanilmisMi(acquisition) || relicSayilirMi(acquisition, consumable);", {"keep"}),
    ("M6", "katalogda FIRST_RELIC süzgeci kapanır", KATALOG,
     "    kapiKaniti: 'relicSayilirMi',\n    tuketilirHaric: true,",
     "    kapiKaniti: 'relicSayilirMi',\n    tuketilirHaric: false,", {"keep"}),
    ("C1", "KONTROL: servis yorumu değişir (davranış-nötr)", SERVIS,
     "// Kazanım kuralı TEK KAYNAK (`kazanim.ts`, KARAR 126 c): burada kopya yazılmaz.",
     "// Kazanım kuralı TEK KAYNAK (`kazanim.ts`, KARAR 126 c; kontrol): burada kopya yazılmaz.", set()),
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
