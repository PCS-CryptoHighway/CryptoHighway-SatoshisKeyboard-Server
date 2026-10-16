"""ÜÇ ROL SÖZÜ · Blok 366 — mutasyon koşumu (2026-10-16; onay 63 §D D-9 · D-3 · D-4; DERSLER KARAR 22 d · 65 c · 59 g).

Nöbetler: `tests/sk/rol-366.test.ts` (K1–K3 Kasa tel adı + katalog rolü · Q1–Q3 QUEST_REWARD köken etiketi ·
P1–P4 keeper = koruyucu + defterler) ve rolün çapaları: `tests/item/kazanim-izi-tasima.test.ts` (Y10) ·
`tests/user/kazanim-muhru-icerigi.test.ts` (bugunkuEtiket kaynakta) · `tests/sk/info-tr-onay-defteri.test.ts`
(ⓘ TR mühür + defter) · `tests/sk/tr-onay-206.test.ts` (O1 i18n defteri) · `tests/sk/i18n-tohum-ayna.test.ts`
(Server i18n ↔ iOS aynası; `MUT_IOS` = bu dalın `ayna.py --i18n`'iyle tazelenmiş iOS kökü).

Her mutasyon bir rol sözünü geri alır ya da rolü bozar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı
olmalı. Kontrol (C1) davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı.
Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/rol_366_mutasyon.py
  MUT_SADECE=N1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/rol-366-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "rol-366-mutasyon-karnesi.txt"
JEST = {
    "rol": "tests/sk/rol-366.test.ts",
    "kazanim": "tests/item/kazanim-izi-tasima.test.ts",
    "muhur": "tests/user/kazanim-muhru-icerigi.test.ts",
    "defter": "tests/sk/info-tr-onay-defteri.test.ts",
    "i206": "tests/sk/tr-onay-206.test.ts",
    "tohum": "tests/sk/i18n-tohum-ayna.test.ts",
}
KASA = "src/features/marketplace/coin-kasa.ts"
QUEST = "src/features/quest/quest.service.ts"
MUHUR = "src/features/user/item/kazanim-muhru.ts"
KANAL = "src/features/user/item/kanal-haritasi.ts"
OV_TR = "src/content/sk/info-tr/overlay.icerik.tr.json"
LEG_TR = "src/content/sk/info-tr/legend.icerik.tr.json"
AJAN_EN = "src/content/sk/i18n/en/ajan.json"
AJAN_TR = "src/content/sk/i18n/tr/ajan.json"
DEFTER = "src/content/sk/info-tr-onay.json"
MANIFEST = "src/content/sk/index.json"
# ⓘ defteri boşsa `[]` → tek satır; doluysa (Blok 372: wallet.activity.nasil[0], onay 72'ye dek) satır başa eklenir.
_DEFTER_METNI = (KOK / DEFTER).read_text(encoding="utf-8")
if '"onaysiz": {\n  "tr": []\n }' in _DEFTER_METNI:
    ONAYSIZ_ESKI = '"onaysiz": {\n  "tr": []\n }'
    ONAYSIZ_YENI = '"onaysiz": {\n  "tr": [\n   "overlay:overlay.throne.nasil[0]"\n  ]\n }'
else:
    ONAYSIZ_ESKI = '"onaysiz": {\n  "tr": [\n'
    ONAYSIZ_YENI = '"onaysiz": {\n  "tr": [\n   "overlay:overlay.throne.nasil[0]",\n'

# (ad, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("N1", "KASA_ADI oyuncu sözüne çevrilir (tel sözleşmesi kırılır)", KASA,
     "export const KASA_ADI = 'Vault';", "export const KASA_ADI = 'Live price desk';", {"rol"}),
    ("N2", "i18n EN'de coin masası 'Vault' adıyla anılır", AJAN_EN,
     '"gorevler": "Your Daily Quests are on Activity."', '"gorevler": "Your Daily Quests and the Vault are on Activity."',
     {"rol", "tohum"}),
    ("N3", "KASA_ADI yorumu yine 'oyuncuya görünen ad' der", KASA,
     " * Telin `counterparty` değeri — KOD ADI,", " * Oyuncuya görünen ad — KOD ADI,", {"rol"}),
    ("N4", "QUEST_REWARD etiketi «Günün görevi»ne döner", QUEST,
     "      acquisitionLabel: 'Günlük Görevler',", "      acquisitionLabel: 'Günün görevi',", {"rol", "kazanim"}),
    ("N5", "mühür defteri bugunkuEtiket «Günün görevi»ne döner", MUHUR,
     "    bugunkuEtiket: 'Günlük Görevler',", "    bugunkuEtiket: 'Günün görevi',", {"rol", "muhur"}),
    ("N6", "kanal kartı TR satırı «Günün görevi»ne döner", KANAL,
     "satir: 'Günlük Görevlerinden biri kapandığında ödenir.'", "satir: 'Günün görevi kapandığında ödenir.'", {"rol"}),
    ("N7", "kanal kartı EN adı 'Quest Reward'a döner", KANAL,
     "en: { ad: 'Daily Quests Reward',", "en: { ad: 'Quest Reward',", {"rol"}),
    ("N8", "overlay.throne TR «Keeper numarası»na döner", OV_TR,
     "kalkan yayı ve yeni koruyucu numarası.", "kalkan yayı ve yeni Keeper numarası.", {"rol", "defter"}),
    ("N9", "overlay.throne TR keeper'ı owner sözüyle der («sahibinin»)", OV_TR,
     "talebi ve koruyucunun kalkanını kaydeder.", "talebi ve sahibinin kalkanını kaydeder.", {"rol", "defter"}),
    ("N10", "ajan:sozluk.keeper TR «sahibinin»e döner", AJAN_TR,
     "karşılığında, koruyucunun kalkanının indiği", "karşılığında, sahibinin kalkanının indiği", {"rol", "tohum"}),
    ("N11", "TERS KURAL: onay 68'in onayladığı satır ⓘ defterine geri yazılır", DEFTER,
     ONAYSIZ_ESKI, ONAYSIZ_YENI, {"rol", "defter"}),
    ("N12", "onay 66 geri alınır (i18n defteri yeniden ajan:sozluk.keeper)", MANIFEST,
     '  "onaysiz": {\n   "tr": []\n  },', '  "onaysiz": {\n   "tr": [\n    "ajan:sozluk.keeper"\n   ]\n  },', {"rol", "i206"}),
    ("N13", "katalogda yeni bir TR «Keeper» doğar (rol taraması)", LEG_TR,
     '"baslik": "Koruyucu ne alır"', '"baslik": "Keeper ne alır"', {"rol", "defter"}),
    ("N14", "onay 66 §B-1 virgülü düşer (öğe karışması geri)", OV_TR,
     "Bugün oyun sunucusu, talebi ve", "Bugün oyun sunucusu talebi ve", {"rol", "defter"}),
    ("C1", "KONTROL: Kasa ücret yorumu genişler (davranış-nötr)", KASA,
     "/** Kasa ücreti: %0,1 = 10 bps", "/** Kasa ücreti (yok edilir): %0,1 = 10 bps", set()),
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
