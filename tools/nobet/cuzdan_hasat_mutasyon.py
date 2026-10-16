"""CÜZDAN HASAT · Blok 359 — mutasyon koşumu (2026-10-16; CLAUDE.md kural 7 + DERSLER KARAR 112).

Nöbetler: `tests/sk/sk-cuzdan-hasat.test.ts` (H1 hasat satırı · H2 izin listesi dar · H3 şeffaflık
kapsamı) + `tests/sk/sk-cuzdan.test.ts` (C2 misafir etkinliği boş · C13 SK_* satırları).

Her mutasyon `/sk/wallet` etkinlik okumasını bozar; BEKLENEN nöbetlerin HEPSİ kırmızı olmalı.
Kontrol (C1) davranış-nötr bir değişikliktir: hepsi YEŞİL kalmalı. Eşleşmeyen değiştirme
"UYGULANMADI" yazar ve karne kırmızıdır. Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`);
yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test \
    python3 tools/nobet/cuzdan_hasat_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/cuzdan-hasat-359-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "cuzdan-hasat-359-mutasyon-karnesi.txt"
JEST = {"hasat": "tests/sk/sk-cuzdan-hasat.test.ts", "cuzdan": "tests/sk/sk-cuzdan.test.ts"}
SVC = "src/features/sk-cuzdan/cuzdan.service.ts"
SORGU = "OR: [{ kind: { startsWith: 'SK_' } }, { kind: { in: [...ETKINLIK_EK_TURLERI] } }]"

# (ad, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("M1", "izin listesi boşaltılır (hasat yine görünmez)", SVC,
     "ETKINLIK_EK_TURLERI: readonly EconomyMutationKind[] = ['LFA_HARVEST'];",
     "ETKINLIK_EK_TURLERI: readonly EconomyMutationKind[] = [];", {"hasat"}),
    ("M2", "sorgu eski SK_ önek filtresine döner", SVC, SORGU, "kind: { startsWith: 'SK_' }", {"hasat"}),
    ("M3", "izin listesi her türe açılır (öneksiz CH türleri sızar)", SVC, SORGU,
     "OR: [{ kind: { startsWith: 'SK_' } }, { kind: { not: '' } }]", {"hasat"}),  # sk-cuzdan'da öneksiz satır yok (misafirin 30 $'ı defter dışı)
    ("M4", "SK_ öneki düşer, yalnız izin listesi kalır", SVC, SORGU,
     "OR: [{ kind: { in: [...ETKINLIK_EK_TURLERI] } }]", {"hasat", "cuzdan"}),
    ("M5", "hasat satırı var ama tutarı 0 yazılır", SVC,
     "usdCents: Math.round(Number(m.deltaP1x)),",
     "usdCents: m.kind === 'LFA_HARVEST' ? 0 : Math.round(Number(m.deltaP1x)),", {"hasat"}),
    ("C1", "KONTROL: OR dallarının sırası değişir (davranış-nötr)", SVC, SORGU,
     "OR: [{ kind: { in: [...ETKINLIK_EK_TURLERI] } }, { kind: { startsWith: 'SK_' } }]", set()),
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
