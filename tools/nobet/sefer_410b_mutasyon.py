"""SEFER AÇIK · Blok 410b — mutasyon koşumu (2026-10-23; orkestra; DERSLER KARAR 126 b).

Nöbet: `tests/sefer/sefer-acik-410b.test.ts` (A1 transfer · A2 SK hediye · A3 pazar ilanı · A4 eski vitrin
rezervasyonu · A5 yakma · A6 tüketim · A7 `seferTopla` adet 0 ödemez · A8 geri tepme yok) ve `tests/sefer/sefer-yolu.test.ts`
(S1–S7, normal ödeme).

Her geçidin kapısı AYRI mutantla sökülür: biri sökülünce yalnız o geçidin satırı kırmızı olmalı. M9 ve M10 TERS KURALDIR:
kapı toplanmış seferi de sayarsa ya da `seferTopla` fazla adet isterse geri tepme nöbetleri kırmızı. Kontrol (C1)
davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri alınır
(`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir. Mutantlar derlenir (ts-jest
`diagnostics` açık: tip hatası süiti 0 testle düşürür, kanıt sayılmaz).

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/sefer_410b_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/sefer-410b-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "sefer-410b-mutasyon-karnesi.txt"
JEST = {
    "410b": "tests/sefer/sefer-acik-410b.test.ts",
    "yol": "tests/sefer/sefer-yolu.test.ts",
}
SERVIS = "src/features/sefer/sefer.service.ts"
ITEM = "src/features/user/item/user.item.service.ts"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
MUTASYONLAR = [
    ("M1", "kapı hiç kapanmaz (açık sefer sayılmaz)", SERVIS,
     "  if (n > 0) throw new HttpError(422, 'Already out on the road', undefined, 'SEFER_ACIK');",
     "  if (n < 0) throw new HttpError(422, 'Already out on the road', undefined, 'SEFER_ACIK');", {"410b"}),
    ("M2", "transfer geçidinden kapı sökülür", ITEM,
     "  await seferAcikKapisi(tx, fromUserItemId); // KARAR 126 b", "  // sokuldu (tx, fromUserItemId); // KARAR 126 b", {"410b"}),
    ("M3", "tüketim geçidinden kapı sökülür", ITEM,
     "    await seferAcikKapisi(tx, userItem.id); // KARAR 126 b: yoldaki satır harcanmaz", "    // sokuldu", {"410b"}),
    ("M4", "eski vitrin rezervasyonundan kapı sökülür", ITEM,
     "    await seferAcikKapisi(tx, data.userItemId); // KARAR 126 b", "    // sokuldu", {"410b"}),
    ("M5", "SK hediyeden kapı sökülür", "src/features/sk-buyume/hediye.service.ts",
     "    await seferAcikKapisi(tx, satir.id); // KARAR 126 b", "    // sokuldu", {"410b"}),
    ("M6", "pazar ilanından kapı sökülür", "src/features/marketplace/deployment/market.deployment.service.ts",
     "        await seferAcikKapisi(tx, userItem.id); // KARAR 126 b", "        // sokuldu", {"410b"}),
    ("M7", "yakma geçidinden kapı sökülür", "src/features/refinement/refinement.service.ts",
     "  await seferAcikKapisi(tx, itemId);\n", "  void itemId;\n", {"410b"}),
    ("M8", "seferTopla parça kontrolü kalkar (aktarılmışa yine öder)", SERVIS,
     "    if (parcaYerinde === 0) {", "    if (parcaYerinde < 0) {", {"410b"}),
    ("M9", "TERS KURAL: kapı toplanmış seferi de sayar (dönen parça kilitli kalır)", SERVIS,
     "  const n = await db.sefer.count({ where: { userItemId, claimedAt: null } });",
     "  const n = await db.sefer.count({ where: { userItemId } });", {"410b"}),
    ("M10", "TERS KURAL: seferTopla 2 adet ister (tek parçaya ödemez)", SERVIS,
     "where: { id: sefer.userItemId, userId, quantity: { gte: 1 } }",
     "where: { id: sefer.userItemId, userId, quantity: { gte: 2 } }", {"410b", "yol"}),
    ("C1", "KONTROL: kapı yorumu değişir (davranış-nötr)", SERVIS,
     "YOLDAKİ PARÇA OYUNDAN ÇIKAMAZ (KARAR 126 b; Blok 410b)", "YOLDAKİ PARÇA OYUNDAN ÇIKAMAZ (KARAR 126 b; Blok 410b; kontrol)", set()),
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
