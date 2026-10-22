"""SÖZ DİLİMİ · Blok 372 — mutasyon koşumu (2026-10-16; orkestra; DERSLER KARAR 57 d · 116 c · 58 b · 81 c).

Nöbetler: `tests/sk/soz-372.test.ts` (R1–R4 relic'e TR ek yok · W1–W3 ⓘ wallet.activity reforge sözü = etiket) ve
çapalar: `tests/sk/cuzdan-gecmisi-361.test.ts` (G3/G4 ⓘ bayt) · `tests/sk/info-tr-onay-defteri.test.ts` (ⓘ TR mühür +
defter) · `tests/kozmetik/kanit-raflari.test.ts` (katalog sözleşmesi; söz değişikliği onu kırmamalı).

Her mutasyon bir sözü geri alır ya da taramanın bir kolunu sınar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı
olmalı. Kontrol (C1) davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı.
Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/soz_372_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/soz-372-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "soz-372-mutasyon-karnesi.txt"
JEST = {
    "soz": "tests/sk/soz-372.test.ts",
    "cuzdan": "tests/sk/cuzdan-gecmisi-361.test.ts",
    "defter": "tests/sk/info-tr-onay-defteri.test.ts",
    "kanit": "tests/kozmetik/kanit-raflari.test.ts",
}
KAT = "src/features/user/item/kanit-raflari.katalog.ts"
EN = "src/content/sk/info/wallet.icerik.json"
TR = "src/content/sk/info-tr/wallet.icerik.tr.json"
INV_TR = "src/content/sk/info-tr/inventory.icerik.tr.json"
PAKET_TR = "src/content/sk/i18n/tr/paket.json"
AV = "src/content/av-defteri/av-defteri.icerik.ts"
DEFTER = "src/content/sk/info-tr-onay.json"
CH_TR = "src/content/sk/info-tr/ch.icerik.tr.json"
KOKEN = "src/content/koken-muhru/koken-muhru.icerik.ts"
# K4: kapılı tasarımdaki worn floor karosunun tam bloğu (dosyadan okunur; yoksa mutasyon UYGULANMADI yazar)
_KAT_METNI = (KOK / KAT).read_text(encoding="utf-8")
_WB = _KAT_METNI.find("      {\n        kod: 'gild_count_worn_floor',")
WORN = _KAT_METNI[_WB:_KAT_METNI.index("\n      },\n", _WB) + len("\n      },\n")] if _WB >= 0 else "<worn floor bloğu yok>"

# (ad, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("M1", "karo şartı «BİR RELIC’İ YALDIZLA.»ya döner (kıvrık ’ + ek)", KAT,
     "tr: 'BİR RELIC YALDIZLA.',", "tr: 'BİR RELIC’İ YALDIZLA.',", {"soz"}),
    ("M2", "canlı BUSHIDO karosu relic’e ek alır («RELIC’İ»)", KAT,
     "tr: 'BİR BUSHIDO RELIC YALDIZLA.',", "tr: 'BİR BUSHIDO RELIC’İ YALDIZLA.',", {"soz"}),
    ("M3", "kapılı TETSU şartı düz kesmeyle ek alır (kaynakta \\' kaçışlı: ham tarama görmez, değer taraması görür)", KAT,
     "tr: 'TETSU HATTINDAN BEŞ RELIC YALDIZLA.',", "tr: 'BEŞ TETSU RELIC\\'İNİN HEPSİNİ YALDIZLA.',", {"soz"}),
    ("M4", "loreTR «relic’e»ye döner", KAT,
     "'Yaldız bir relic üstüne eklenmez,", "'Yaldız bir relic’e eklenmez,", {"soz"}),
    ("M5", "ⓘ TR başka bir sayfada relic + ek doğar", INV_TR,
     '"baslik": "Eşya geçmişi"', '"baslik": "Relic\'in geçmişi"', {"soz", "defter"}),
    ("M6", "i18n TR değerinde RELIC\'LER doğar", PAKET_TR,
     '"nadirlik.relic": "Kalıntı"', '"nadirlik.relic": "RELIC\'LER"', {"soz"}),
    ("M7", "defter modülünün TR alanında relic’in doğar", AV,
     "adTR: 'Kilitli relic',", "adTR: 'Relic’in kilidi',", {"soz"}),
    ("M8", "ölü istisna: gerekçe satırı düzelir, ISTISNA satırı kalır", KAT,
     "'Ön koşul: takılı bir kimlik hattı relic’i.',", "'Ön koşul: kimlik hattından takılı bir relic.',", {"soz"}),
    ("M9", "ⓘ EN nasil[0] \"reforge costs\"a döner", EN,
     "The starter pack, Quantum Reforge strikes, pack", "The starter pack, reforge costs, pack", {"soz", "cuzdan"}),
    ("M10", "ⓘ TR nasil[0] «reforge bedelleri»ne döner", TR,
     "Başlangıç paketi, Quantum Reforge vuruşları, paket", "Başlangıç paketi, reforge bedelleri, paket",
     {"soz", "cuzdan", "defter"}),
    ("M11", "TERS KURAL: onay 72'nin onayladığı satır ⓘ defterine geri yazılır", DEFTER,
     '"onaysiz": {\n  "tr": []\n }', '"onaysiz": {\n  "tr": [\n   "wallet:wallet.activity.nasil[0]"\n  ]\n }',
     {"soz", "defter"}),
    ("M12", "TR ⓘ etiket sözünden sapar («Quantum Reforge bedelleri»)", TR,
     "Başlangıç paketi, Quantum Reforge vuruşları, paket", "Başlangıç paketi, Quantum Reforge bedelleri, paket",
     {"soz", "cuzdan", "defter"}),
    ("M13", "EN ⓘ etiket sözünden sapar (\"Quantum Reforge costs\")", EN,
     "The starter pack, Quantum Reforge strikes, pack", "The starter pack, Quantum Reforge costs, pack",
     {"soz", "cuzdan"}),
    ("K1", "KARAR 117: canlı hat karosu EN \"ALL FIVE\"a döner (motorun söylemediği koşul)", KAT,
     "en: 'GILD ONE BUSHIDO RELIC.',", "en: 'GILD ALL FIVE BUSHIDO RELICS.',", {"soz"}),
    ("K2", "KARAR 117: canlı sayaç paydası 15'e döner", KAT,
     "  hedef: 3,\n  hedefGerekce:\n    'Hat başına bir karo", "  hedef: 15,\n  hedefGerekce:\n    'Hat başına bir karo",
     {"soz", "kanit"}),
    ("K3", "KARAR 117 c: kapılı tasarım oyuncu metnine sızar", KAT,
     "    for (const karo of raf.karolar) {\n      parcalar.push(",
     "    for (const karo of [...raf.karolar, ...(raf.kapiliTasarim?.karolar ?? [])]) {\n      parcalar.push(", {"soz"}),
    ("K4", "eksiltme: kapılı worn floor karosu silinir", KAT, WORN, "", {"soz"}),
    ("K5", "KARAR 117 a: canlı TEMPEST karosu TR motordan sapar («BEŞ RELIC»)", KAT,
     "tr: 'BİR TEMPEST RELIC YALDIZLA.',", "tr: 'TEMPEST HATTINDAN BEŞ RELIC YALDIZLA.',", {"soz"}),
    ("L1", "KARAR 116 f: ⓘ ch TR «Doktrin relikleri»ne döner", CH_TR,
     '"Doktrin hattından relic düşmez; kazanılır."', '"Doktrin relikleri düşmez; kazanılır."', {"soz", "defter"}),
    ("L2", "KARAR 116 f: köken mührü loreTR «Relik»e döner", KOKEN,
     "loreTR: 'Relic yalnız rütbeye", "loreTR: 'Relik yalnız rütbeye", {"soz"}),
    ("L3", "KARAR 116 f: i18n TR'de büyük harf «RELİK» doğar (İ → i katlaması)", PAKET_TR,
     '"oran.cosmetic.relic": "Kalıntı kozmetik"', '"oran.cosmetic.relic": "RELİK kozmetik"', {"soz"}),
    ("L4", "KARAR 116 f/g: eşya türü için «kalıntı» doğar (nadirlik dışı yüzey)", AV,
     "adTR: 'Kilitli relic',", "adTR: 'Kilitli kalıntı',", {"soz"}),
    ("L5", "TERS KURAL: onay 73'ün onayladığı ch satırı ⓘ defterine geri yazılır", DEFTER,
     '"onaysiz": {\n  "tr": []\n }', '"onaysiz": {\n  "tr": [\n   "ch:ch.activity.lfa.nasil[4]"\n  ]\n }',
     {"soz", "defter"}),
    ("C2", "KONTROL: söz başı sınırı — «bir kerelik» relik sayılmaz", AV,
     "adTR: 'Kilitli relic',", "adTR: 'Kilitli relic (bir kerelik)',", set()),
    ("C1", "KONTROL: katalog üst yorumu genişler (davranış-nötr)", KAT,
     " * KANIT RAFLARI — kozmetik koleksiyonun TEK kanonik kaynağı.",
     " * KANIT RAFLARI — kozmetik koleksiyonun TEK kanonik kaynağı (söz: Blok 372).", set()),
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
