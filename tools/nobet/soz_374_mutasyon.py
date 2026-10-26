"""SÖZ DİLİMİ · Blok 374 — mutasyon koşumu (2026-10-22; orkestra; DERSLER KARAR 118 a · d + onay 73 §D-1 · 57 · 58 b · 81 c).

Nöbetler: `tests/sk/soz-374.test.ts` (E1–E3 teçhizat · D1–D2 düşüş oranı · H1–H4 doktrin hattı · L1–L2 defter) ve
çapalar: `tests/sk/info-tr-onay-defteri.test.ts` (ⓘ TR mühür + defter) · `tests/sk/ch-bilgi-dogrulugu.test.ts` (caravan
sayıları TR cümlede) · `tests/sk/rol-366.test.ts` (ⓘ + i18n defter çapası).

Her mutasyon bir sözü geri alır ya da taramanın bir kolunu sınar; BEKLENEN nöbetlerin HEPSİ (ve yalnız onlar) kırmızı
olmalı. Kontrol (C1) davranış-nötr: hepsi YEŞİL. Eşleşmeyen değiştirme "UYGULANMADI" yazar, karne kırmızı.
Ağaç yedekle geri alınır (`*.MUTYEDEK`, `finally`); yarım kalan koşunun artık yedeği açılışta geri yüklenir.

Koşum (jest kendi test DB'sinde; `.env.test` OKUNMAZ, dotenv ile yalnız DB adı/Redis/iOS kökü değişir):
  MUT_DB=<ad>_test MUT_REDIS=redis://127.0.0.1:<port> MUT_ENV=../Server/.env.test MUT_IOS=<iOS kökü mutlak> \\
    python3 tools/nobet/soz_374_mutasyon.py
  MUT_SADECE=M1,C1 yalnız seçilenleri koşar. Karne: tools/nobet/soz-374-mutasyon-karnesi.txt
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
KARNE = Path(__file__).resolve().parent / "soz-374-mutasyon-karnesi.txt"
JEST = {
    "soz": "tests/sk/soz-374.test.ts",
    "defter": "tests/sk/info-tr-onay-defteri.test.ts",
    "chbilgi": "tests/sk/ch-bilgi-dogrulugu.test.ts",
    "rol366": "tests/sk/rol-366.test.ts",
}
I = "src/content/sk/info/"
T = "src/content/sk/info-tr/"
CH = T + "ch.icerik.tr.json"
OV = T + "overlay.icerik.tr.json"
AJAN = "src/content/sk/i18n/tr/ajan.json"
DEFTER = "src/content/sk/info-tr-onay.json"
MANIFEST = "src/content/sk/index.json"

# (ad, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("M1", "ⓘ caravan «24 ekipman ve»ye döner", CH,
     "24 teçhizat eşyası ve", "24 ekipman ve", {"soz", "defter", "chbilgi"}),
    ("M2", "ⓘ başlık «Crypto Ekipmanı · Klavye»ye döner", CH,
     '"Crypto Teçhizatı · Klavye"', '"Crypto Ekipmanı · Klavye"', {"soz", "defter"}),
    ("M3", "ⓘ «Ekipman yuvaları»na döner", T + "inventory.icerik.tr.json",
     '"Teçhizat yuvaları"', '"Ekipman yuvaları"', {"soz", "defter"}),
    ("M4", "ⓘ «Kaldıraç ekipmandır»a döner", T + "terminal.icerik.tr.json",
     '"Kaldıraç teçhizattır"', '"Kaldıraç ekipmandır"', {"soz", "defter"}),
    ("M5", "ajan sözlüğü «ekipmandır»a döner (i18n; ⓘ mührü yok)", AJAN,
     "Kaldıraç kaydırıcı değil teçhizattır:", "Kaldıraç kaydırıcı değil ekipmandır:", {"soz"}),
    ("M6", "«KRİPTO» bu rolde doğar (ⓘ başlık «Kripto Teçhizatı»)", CH,
     '"Crypto Teçhizatı · Klavye"', '"KRİPTO TEÇHİZATI · Klavye"', {"soz", "defter"}),
    ("M7", "ⓘ lfa.page «düşüş şansı»na döner", T + "lfa.icerik.tr.json",
     "düşüş oranı artar", "düşüş şansı artar", {"soz", "defter"}),
    ("M8", "i18n TR'de başka bir anahtarda «Düşüş şansı» doğar", AJAN,
     '"Şu an {{p1}} ile açıyorum."', '"Düşüş şansı: şu an {{p1}} ile açıyorum."', {"soz"}),
    ("M9", "ⓘ identityreveal «satırın amiral parçası»na döner (düğme HATTI KEŞFET ile yan yana)", OV,
     "Item Terminal'i hattın amiral", "Item Terminal'i satırın amiral", {"soz", "defter"}),
    ("M10", "ⓘ doctrine.prototip «satır kuşandıklarından»a döner", OV,
     "Kuşanınca oynar; hat kuşandıklarından", "Kuşanınca oynar; satır kuşandıklarından", {"soz", "defter"}),
    ("M11", "ⓘ setcompletion «Satırın imza sesi»ne döner", OV,
     '"Hattın imza sesi, ardından', '"Satırın imza sesi, ardından', {"soz", "defter"}),
    ("M12", "ⓘ loadout «doktrin satırı»na döner", CH,
     "Beşer parçalık üç doktrin hattı:", "Beşer parçalık üç doktrin satırı:", {"soz", "defter"}),
    ("M13", "H2 listeden bağımsız: başka bir sayfanın EN'i \"doctrine line\" der, TR «satır» kalır", I + "legend.icerik.json",
     '"A new keeper adds a line; no line', '"A new keeper adds a doctrine line; no line', {"soz"}),
    ("M14", "H3: i18n TR'de «doktrin satırı» doğar", AJAN,
     '"Şu an {{p1}} ile açıyorum."', '"Şu an {{p1}} ile açıyorum; doktrin satırın hazır."', {"soz"}),
    ("M15", "mantra ayrı rol: «satırı» → «hattı» (yanlış süpürme) kırmızı", OV,
     "Kazanılmış bir mantra: satırı ve", "Kazanılmış bir mantra: hattı ve", {"soz", "defter"}),
    ("M16", "TERS KURAL: onay 76'nın onayladığı ⓘ satırı deftere geri yazılır", DEFTER,
     '"onaysiz": {\n  "tr": []\n }', '"onaysiz": {\n  "tr": [\n   "lfa:lfa.page.nasil[2]"\n  ]\n }',
     {"soz", "defter", "rol366"}),
    ("M17", "TERS KURAL: onaylı i18n satırı (ajan:sozluk.leverage) deftere geri yazılır", MANIFEST,
     '"onaysiz": {\n   "tr": []\n  },', '"onaysiz": {\n   "tr": [\n    "ajan:sozluk.leverage"\n   ]\n  },',
     {"soz", "rol366"}),
    ("M18", "Founder tohumu «Founder ekipmanı»na döner (E3 istisnası artık yok + F1)", "src/seed/notification-templates.data.ts",
     "Gold + Founder teçhizatı teslim edildi", "Gold + Founder ekipmanı teslim edildi", {"soz"}),
    ("M19", "src'de yeni bir oyuncu dizesinde «ekipman» doğar (ham tarama)", "src/content/koken-muhru/koken-muhru.icerik.ts",
     "loreTR: 'Relic yalnız rütbeye cevap verir.", "loreTR: 'Ekipman yalnız rütbeye cevap verir.", {"soz"}),
    ("M20", "EN değişir (\"Leverage is gear\"): EN değişmez kuralı", I + "terminal.icerik.json",
     '"Leverage is equipment"', '"Leverage is gear"', {"soz"}),
    ("M21", "ⓘ ch.activity.lfa «Taban ihtimaller»e döner (KARAR 118 d kalanı)", CH,
     '"Taban düşüş oranları: Basic', '"Taban ihtimaller: Basic', {"soz", "defter"}),
    ("M22", "ⓘ lfa.drops.nasil[1] «Şans:»a döner (onay 76 §D-1'in kaçmış yeri)", T + "lfa.icerik.tr.json",
     '"Düşüş oranı: %10 + kombo', '"Şans: %10 + kombo', {"soz", "defter"}),
    ("M23", "ⓘ mf.pal «düşürme şansı»na döner (D5 deseni)", T + "mf.icerik.tr.json",
     "%60 kozmetik düşüş oranı taşır.", "%60 kozmetik düşürme şansı taşır.", {"soz", "defter"}),
    ("M24", "ⓘ lfa.powers «şansı» döner (D4 rol taraması; tam söz «düşüş şansı» değil)", T + "lfa.icerik.tr.json",
     "sonraki düşüş atışında düşüş oranı iki katıdır.", "sonraki düşüş atışının şansı iki katıdır.", {"soz", "defter"}),
    ("M25", "ölü D4 istisnası: lfa.plus EN artık \"chance\" demez, DUSUS_ISTISNA satırı kalır", I + "lfa.icerik.json",
     '"Up to +10. The chance falls from', '"Up to +10. Success falls from', {"soz"}),
    ("M26", "D4 listeden bağımsız: başka bir LFA alanının EN'i \"chance\" der, TR «oran» demez", I + "lfa.icerik.json",
     '"LASER: a roll the first time your combo', '"LASER: a chance roll the first time your combo', {"soz"}),
    ("M27", "TERS KURAL: onay 77'nin onayladığı DÜZELT satırı (lfa.drops.nasil[1]) deftere geri yazılır", DEFTER,
     '"onaysiz": {\n  "tr": []\n }', '"onaysiz": {\n  "tr": [\n   "lfa:lfa.drops.nasil[1]"\n  ]\n }',
     {"soz", "defter", "rol366"}),
    ("M28", "KARAR 59 e + 58 b: ⓘ başlık «Açık ihtimaller»e döner", T + "packs.icerik.tr.json",
     '"Açık oranlar"', '"Açık ihtimaller"', {"soz", "defter"}),
    ("M29", "i18n ors:defter.bos «Her vuruş buraya şansı»na döner (EN odds)", "src/content/sk/i18n/tr/ors.json",
     '"Her vuruş buraya oranı, atışı', '"Her vuruş buraya şansı, atışı', {"soz"}),
    ("M30", "i18n ajan:sozluk.packs «olasılıklarını»na döner", AJAN,
     "Paketler açmadan önce oranlarını gösterir;", "Paketler açmadan önce olasılıklarını gösterir;", {"soz"}),
    ("M31", "ⓘ forge.recipe «İhtimaller»e döner", T + "forge.icerik.tr.json",
     "düşer. Oranlar her vuruştan", "düşer. İhtimaller her vuruştan", {"soz", "defter"}),
    ("M32", "O3: odds dışı bir alanda «ihtimal» doğar (arcade «Şans» → «İhtimal»)", T + "arcade.icerik.tr.json",
     '"Şans eğlencenin parçası."', '"İhtimal eğlencenin parçası."', {"soz", "defter"}),
    ("M33", "O2 listeden bağımsız: i18n EN odds alanı TR «oran» demez (paket:oranEksik)", "src/content/sk/i18n/tr/paket.json",
     "Sunucudan gelen oranların toplamı", "Sunucudan gelen değerlerin toplamı", {"soz"}),
    ("M34", "ⓘ mf.next «(oyun içi ihtimaller)»e döner (D4 istisnası artık yok)", T + "mf.icerik.tr.json",
     "(oyun içi oranlar)", "(oyun içi ihtimaller)", {"soz", "defter"}),
    ("M35", "O4: ekrandaki söz değişir, ⓘ başlığı ondan kopar (paket:alt «Herkese açık oranlar»)", "src/content/sk/i18n/tr/paket.json",
     '"Açık oranlar, doğrulanabilir atışlar', '"Herkese açık oranlar, doğrulanabilir atışlar', {"soz"}),
    ("M36", "TERS KURAL: onay 79'un onayladığı packs.odds.baslik deftere geri yazılır", DEFTER,
     '"onaysiz": {\n  "tr": []\n }', '"onaysiz": {\n  "tr": [\n   "packs:packs.odds.baslik"\n  ]\n }',
     {"soz", "defter", "rol366"}),
    ("M37", "TERS KURAL: onay 79'un onayladığı DÜZELT'li i18n ors:defter.bos deftere geri yazılır", MANIFEST,
     '"onaysiz": {\n   "tr": []\n  },', '"onaysiz": {\n   "tr": [\n    "ors:defter.bos"\n   ]\n  },',
     {"soz", "rol366"}),
    ("M38", "onay 79 §B-1 DÜZELT geri: packs.odds.prototip «ta kendisidir»e döner", T + "packs.icerik.tr.json",
     "Oyun sunucusu zarı tam olarak gördüğün oranlara göre atar.", "Gördüğün oranlar oyun sunucusunun attığı oranların ta kendisidir.",
     {"soz", "defter"}),
    ("M39", "onay 79 §B-2 DÜZELT geri: ors:defter.bos «Her vuruş oranı, … buraya düşer»e döner", "src/content/sk/i18n/tr/ors.json",
     '"Her vuruş buraya oranı, atışı ve bedeliyle düşer."', '"Her vuruş oranı, atışı ve bedeliyle buraya düşer."', {"soz"}),
    ("M40", "tohum CRITICAL_OVERDRIVE «%5 ihtimalle»ye döner (O5 + O6; `sk`de satır KARAR 111 lore)", "src/seed/content-translation.seed.ts",
     "CRITICAL_OVERDRIVE: 'Kırmızı çizginin ötesinde daha sakin bir akıl yaşar.',", "CRITICAL_OVERDRIVE: '%5 ihtimalle 10x kritik vuruş!',", {"soz"}),
    ("M41", "O6 ölü istisna: av-defteri şartnamesi «düşüş oranı»na geçer, IHTIMAL_ISTISNA satırı kalır", "src/content/av-defteri/av-defteri.icerik.ts",
     "Hiçbir şeyin düşme ihtimali artmaz.", "Hiçbir şeyin düşüş oranı artmaz.", {"soz"}),
    ("M42", "E3: hukuki metne «ekipman» geri döner (Söz 377 sonrası istisna yok → kırmızı)", "src/features/app/legal.route.ts",
     "oyun-içi Gold, teçhizat ve eşya gibi", "oyun-içi Gold, ekipman ve eşya gibi", {"soz"}),
    ("C1", "KONTROL: yorum satırında «EKİPMAN» (oyuncu metni değil) → hepsi yeşil", "src/features/refinement/refinement.service.ts",
     "// yalnız decrement yapar, satır yaşar, ekipman bozulmaz", "// yalnız decrement yapar, satır yaşar, EKİPMAN bozulmaz", set()),
    ("C2", "KONTROL: başka bir EN satırı \"line\" der ama doktrin değil (H2 yalnız rolü tarar) → hepsi yeşil", I + "legend.icerik.json",
     '"A new keeper adds a line; no line', '"A new keeper adds one line; no line', set()),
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
