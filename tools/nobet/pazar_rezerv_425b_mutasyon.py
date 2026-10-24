"""PAZARDAKİ KOPYA PAZARDA KALIR · Blok 425b — mutasyon koşumu (2026-10-24; DERSLER KARAR 130 b).

Nöbet: `tests/marketplace/pazar-rezerv-425b.test.ts` (B1/B1b Reforge hedefi · B2 feda · B3/B4 transfer · B5 yakma ·
B6 tüketim · B7 SK hediye · B8 eski vitrin rezervi · B9 söz (onay 110 defteri) · K1 kilit yok · K2/K3 geri tepme) ve
`tests/marketplace/pazar-seviye-425.test.ts` (425a; R1 savunması kapının görmediği yoldan).

Her geçidin kapısı AYRI mutantla sökülür. M7 ve M8 TERS KURALDIR: kapı yığının tamamını kilitlerse (kısmi yığın)
ya da eski vitrin rezervini saymazsa kırmızı. Kontrol (C1) davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme
"UYGULANMADI" yazar, karne kırmızı. Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık
yedeği açılışta geri yüklenir. Mutantlar derlenir (ts-jest `diagnostics` açık).

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/pazar_rezerv_425b_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/pazar-rezerv-425b-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "pazar-rezerv-425b-mutasyon-karnesi.txt"
JEST = {
    "425b": "tests/marketplace/pazar-rezerv-425b.test.ts",
    "425a": "tests/marketplace/pazar-seviye-425.test.ts",
}
KAPI = "src/features/user/item/rezerv.kapisi.ts"
ITEM = "src/features/user/item/user.item.service.ts"
REF = "src/features/refinement/refinement.service.ts"

# (ad, kural, dosya, eski, yeni, beklenen kırmızı)
MUTASYONLAR = [
    ("M1", "kapı hiç kapanmaz", KAPI,
     "  if (adet > 0 && satir.quantity - adet < istenen) {", "  if (adet < 0 && satir.quantity - adet < istenen) {", {"425b"}),
    ("M2", "transfer geçidinden kapı sökülür", ITEM,
     "  await pazarRezervKapisi(tx, fromUserItemId, quantity); // KARAR 130 b", "  // sokuldu", {"425b"}),
    ("M3", "tüketim geçidinden kapı sökülür", ITEM,
     "    await pazarRezervKapisi(tx, userItem.id, quantity); // KARAR 130 b", "    // sokuldu", {"425b"}),
    ("M4", "yakma / feda geçidinden kapı sökülür", REF,
     "  await pazarRezervKapisi(tx, itemId, qty); // KARAR 130 b", "  // sokuldu", {"425b"}),
    ("M5", "Reforge hedefinin erken kapısı sökülür (sebep malzemeye kayar)", REF,
     "    await pazarRezervKapisi(tx, targetItem.id, 1);\n", "    void targetItem.id;\n", {"425b"}),
    ("M6", "SK hediyeden kapı sökülür", "src/features/sk-buyume/hediye.service.ts",
     "    await pazarRezervKapisi(tx, satir.id, qty); // KARAR 130 b", "    // sokuldu", {"425b"}),
    ("M7", "TERS KURAL: rezervli yığının tamamı kilitlenir (serbest kopya da geçmez)", KAPI,
     "  if (adet > 0 && satir.quantity - adet < istenen) {", "  if (adet > 0) {", {"425b"}),
    ("M8", "TERS KURAL: eski vitrin rezervi sayılmaz", KAPI,
     "    adet: vitrinHold + pazarHold,", "    adet: pazarHold + 0 * vitrinHold,", {"425b"}),
    ("M9", "söz baytı değişir (sha çapası)", KAPI,
     "until the listing ends.", "until the listing closes.", {"425b"}),
    ("M10", "detay ucu hesabı ithal etmez (availableQuantity rezervi görmez)", ITEM,
     "    const available = Math.max(userItem.quantity - hold.adet, 0);", "    const available = Math.max(userItem.quantity - 0 * hold.adet, 0);", {"425b"}),
    ("M11", "onay 110: onaylı satır onaysız deftere geri yazılır", "tests/marketplace/pazar-rezerv-425b.defter.ts",
     "export const PAZAR_425B_ONAYSIZ: { yer: string; sha: string }[] = [];",
     "export const PAZAR_425B_ONAYSIZ: { yer: string; sha: string }[] = [{ yer: 'geri', sha: 'e0f5b53fde59' }];", {"425b"}),
    ("C1", "KONTROL: kapı yorumu değişir (davranış-nötr)", KAPI,
     "PAZARDAKİ KOPYA PAZARDA KALIR — rezerv kapısı (DERSLER KARAR 130 b · Blok 425b).",
     "PAZARDAKİ KOPYA PAZARDA KALIR — rezerv kapısı (DERSLER KARAR 130 b · Blok 425b; kontrol).", set()),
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
