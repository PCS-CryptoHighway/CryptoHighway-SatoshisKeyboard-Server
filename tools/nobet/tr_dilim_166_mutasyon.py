"""TR DİLİMİ · Blok 166 — mutasyon koşumu (2026-10-09; KARAR 57, 81, 52 · iOS Blok 156 çoğul işi).

Dilimin dört parçası (`tests/sk/tr-dilim-166.test.ts`):
  Y  TR "slot" → yuva (Sefer yuva adları …)
  Q  ⓘ terminal "forge" → Quantum Reforge (EN + TR)
  K  Classic KEYBOARD cins adı TR "Klavye" (`CINS_AD` · `cinsAd`)
  O  `GET /sk/onboarding` › firstStrikeRewarded/firstStrikeGold ← ekonomi defteri
  C  çoğul: 8 i18n anahtarı i18next v4 `_one/_other` (manifest › `i18n.cogul`),
     TR `_one` onaysız defterinde, Sefer `…Bir…` alanları (`SEFER_COGUL`);
     C6 `ors:secici.trial` TR onay okuması 3 §C3 ile defterden çıktı
  D  KARAR 89: ⓘ strike "yatay dahil" → "düz dahil"; G-1 "Gold'u" (düz kesme)
  J  KARAR 90: ⓘ gövdesinde (baslik · nedir · nasil · prototip) üçüncü taraf adı
     yok; J1–J9 rol adına döndü (EN `dogruluk.mjs` DUZELTMELER → `cikar.mjs`,
     TR elle); `marka/sozluk.json` dokuz koru yeri silindi, `predictionMarket` rolü
  G  G-6: EN "can't be reforged" rolü düz kesme (ors EN kıvrık 0)

Nöbetler: jest süitleri (aşağıda) + `tools/nobet/sk_i18n_parite_guard.py` (I8 çoğul)
+ `sk_marka_guard.py` (K1 sızıntı · K2 bayat istisna · K4 roller) + `sk_icerik_guard.py`
(İ1 EN üretim tazeliği: `cikar.mjs --denetle`).
`tests/sk/i18n-tohum-ayna.test.ts` iOS aynasını okur → `CHW_IOS_KOK` ortamda olmalı.

Her mutasyon kararın bir maddesini bozar; BEKLENEN nöbet(ler)in HEPSİ kırmızı
olmalı (yalnız "bir şey kırmızı" yetmez). Kontroller YEŞİL kalmalı. Eşleşmeyen
değiştirme "UYGULANMADI" yazar ve karne kırmızıdır. Ağaç git ile DEĞİL yedekle
geri alınır (commit'siz iş kaybolmasın): yedek önce diske (`*.MUTYEDEK`), her
adımda `finally` ile geri; yarım kalan koşudan artık yedek açılışta geri yüklenir.

Koşum (kendi test DB'si + kendi Redis'i + aynalanmış iOS kökü ortamda):
  DATABASE_URL=…_test REDIS_URL=redis://127.0.0.1:<port> CHW_IOS_KOK=<iOS kökü> \\
    python3 tools/nobet/tr_dilim_166_mutasyon.py
  MUT_SADECE=M1,M2 yalnız seçilenleri koşar. Karne: tools/nobet/tr-dilim-166-mutasyon-karnesi.txt
"""
from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "tr-dilim-166-mutasyon-karnesi.txt"
NOBETLER = [
    "tests/sk/tr-dilim-166.test.ts",
    "tests/sk/i18n-tohum-ayna.test.ts",
    "tests/sefer/sefer-hatti.test.ts",
    "tests/i18n/content-hydrate.test.ts",
    "tests/sk/i18n-boards-onaysiz.test.ts",
    "tests/sk/i18n-tr-onay-124.test.ts",
    "tests/sk/sk-onboarding.test.ts",
    "tests/sk/i18n-tr-onay-140.test.ts",
]
GUARD = "tools/nobet/sk_i18n_parite_guard.py"
# Blok 166 D/J: marka + içerik nöbetleri (ad → betik); kırmızıysa adıyla sayılır.
EK_GUARD = {"marka": "tools/nobet/sk_marka_guard.py", "icerik": "tools/nobet/sk_icerik_guard.py"}
SK = "src/content/sk"
MAN = f"{SK}/index.json"
SEFER = "src/features/sefer/sefer.icerik.ts"
TOHUM = "tools/sk-icerik/i18n-tohum.mjs"
HYDRATE = "src/core/i18n/content-hydrate.ts"

# (ad, bekle, kural, dosya, eski, yeni, kırmızı olması beklenen nöbetler)
MUTASYONLAR = [
    ("M1", "KIRMIZI", "C · EN _one = _other (tekil yok)", f"{SK}/i18n/en/arcade.json",
     '"tahta.oyuncu_one": "{{p1}} player today"', '"tahta.oyuncu_one": "{{p1}} players today"',
     {"tr-dilim-166", "i18n-tohum-ayna", "guard"}),
    ("M2", "KIRMIZI", "C · çıplak K geri döner", f"{SK}/i18n/en/boards.json",
     ' "puan_one": "{{p1}} pt",\n', ' "puan": "{{p1}} pts",\n "puan_one": "{{p1}} pt",\n',
     {"guard", "i18n-tohum-ayna"}),
    ("M3", "KIRMIZI", "C · cogul girdisi manifestten düşer", MAN,
     '   "ors:merdiven.seviye": "p1",\n', '',
     {"tr-dilim-166", "i18n-tohum-ayna", "guard"}),
    ("M4", "KIRMIZI", "C · TR one ≠ other", f"{SK}/i18n/tr/ors.json",
     '"merdiven.seviye_one": "{{p1}} seviye"', '"merdiven.seviye_one": "{{p1}} seviyeler"',
     {"i18n-tohum-ayna", "guard"}),
    ("M5", "KIRMIZI", "C · tohum iOS K'yi _one'a yazar", TOHUM,
     "(katalog[dil][grup] ??= {})[`${anahtar}_one`] = bir;\n        katalog[dil][grup][`${anahtar}_other`] = yeni;",
     "(katalog[dil][grup] ??= {})[`${anahtar}_one`] = yeni;\n        katalog[dil][grup][`${anahtar}_other`] = bir;",
     {"i18n-tohum-ayna"}),
    ("M6", "KIRMIZI", "C · Sefer donusAltBirEn silinir", SEFER,
     "  donusAltBirEn: '{saat} hour without it. This is what the absence paid.',\n", "",
     {"tr-dilim-166"}),
    ("M7", "KIRMIZI", "C · okunan TR _one deftere döner (Blok 206)", MAN,
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "arcade:tahta.oyuncu_one",\n    "ajan:oyunMuGercekMi"\n   ]',
     {"tr-dilim-166"}),
    ("M8", "KIRMIZI", "C · okunan boards puan_one deftere döner (Blok 206)", MAN,
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "boards:puan_one",\n    "ajan:oyunMuGercekMi"\n   ]',
     {"tr-dilim-166", "i18n-boards-onaysiz"}),
    ("M9", "KIRMIZI", "Y · Sefer SLOT_1 TR 'BİRİNCİ SLOT'", SEFER,
     "tr: 'BİRİNCİ YUVA',", "tr: 'BİRİNCİ SLOT',",
     {"tr-dilim-166"}),
    ("M10", "KIRMIZI", "Q · terminal TR forge'a döner", f"{SK}/info-tr/terminal.icerik.tr.json",
     "Quantum Reforge'a döner", "forge'a döner",
     {"tr-dilim-166"}),
    ("M11", "KIRMIZI", "K · CINS_AD boşalır", HYDRATE,
     "  KEYBOARD: { tr: 'Klavye' },\n};", "};",
     {"tr-dilim-166", "content-hydrate"}),
    ("M12", "KIRMIZI", "K · cinsAd kaynak adı döner", HYDRATE,
     "  return CINS_AD[itemCode]?.[dil] ?? name;", "  return name;",
     {"tr-dilim-166", "content-hydrate"}),
    ("M13", "KIRMIZI", "O · ödendi bilgisi hep false", "src/features/sk-onboarding/onboarding.service.ts",
     "return { firstStrikeRewarded: m != null, firstStrikeGold: m?.deltaGold ?? null };",
     "return { firstStrikeRewarded: false, firstStrikeGold: null };",
     {"sk-onboarding"}),
    ("M14", "KIRMIZI", "O · okuyan başka anahtara bakar", "src/features/sk-onboarding/onboarding.service.ts",
     "where: { idempotencyKey: ilkStrikeAltinAnahtari(uid) },",
     "where: { idempotencyKey: `sk-first-strike-x:${uid}` },",
     {"sk-onboarding"}),
    ("M15", "KIRMIZI", "O · beat (geri) yanıtı alanı taşımaz", "src/features/sk-onboarding/onboarding.service.ts",
     "return { ...durum(once, await ilkStrike(uid)), advanced: false };",
     "return { ...durum(once, { firstStrikeRewarded: false, firstStrikeGold: null }), advanced: false };",
     {"sk-onboarding"}),
    ("M16", "KIRMIZI", "O · başka ödül ilk strike sayılır", "src/features/sk-onboarding/onboarding.service.ts",
     "where: { idempotencyKey: ilkStrikeAltinAnahtari(uid) },",
     "where: { idempotencyKey: `sk-arcade-x:${uid}` },",
     {"sk-onboarding"}),
    # ── Blok 166 ek dilim: (6) C6 · (7) D · (8) J · (9) G ──────────────────
    ("M17", "KIRMIZI", "C6 · okunan secici.trial deftere döner", MAN,
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "ors:secici.trial",\n    "ajan:oyunMuGercekMi"\n   ]',
     {"tr-dilim-166", "i18n-tr-onay-140"}),
    ("M18", "KIRMIZI", "D · K89 'düz dahil' → 'yatay dahil'", f"{SK}/info-tr/strike.icerik.tr.json",
     "öder, düz dahil;", "öder, yatay dahil;",
     {"tr-dilim-166"}),
    ("M19", "KIRMIZI", "D · G-1 Gold'u → kıvrık gold’u", f"{SK}/info-tr/strike.icerik.tr.json",
     "\"Gold'u her cihazda", "\"gold’u her cihazda",
     {"tr-dilim-166"}),
    ("M20", "KIRMIZI", "J · TR J4 Jupiter'a döner", f"{SK}/info-tr/vote.icerik.tr.json",
     "Büyük bir zincir üstü borsada takım", "Jupiter'da takım",
     {"tr-dilim-166", "marka"}),
    ("M21", "KIRMIZI", "J · EN J8 (üretilen) Jupiter Perps'e döner", f"{SK}/info/terminal.icerik.json",
     "250x (an on-chain perps exchange's cap)", "250x (Jupiter Perps' cap)",
     {"tr-dilim-166", "marka", "icerik"}),
    ("M22", "KIRMIZI", "J · EN J1 DUZELTMELER sonra geri", "tools/sk-icerik/dogruluk.mjs",
     "'The game’s referral fee is between 50 and 255 basis points; the swap router keeps 20% of it.',",
     "'The game’s referral fee is between 50 and 255 basis points; Jupiter keeps 20% of it.',",
     {"icerik"}),
    ("M23", "KIRMIZI", "J · koru girdisi geri eklenir", f"{SK}/marka/sozluk.json",
     '  "en": {\n   "arcade.page.dengeler.2": {',
     '  "en": {\n   "vote.company.nasil.0": {\n    "neden": "sourceTrail",\n    "izin": [\n     "On Jupiter"\n    ]\n   },\n   "arcade.page.dengeler.2": {',
     {"tr-dilim-166", "marka"}),
    ("M24", "KIRMIZI", "J · predictionMarket rolü (EN) düşer", f"{SK}/marka/sozluk.json",
     '   "predictionArcade": "prediction arcade",\n   "predictionMarket": "prediction market",\n',
     '   "predictionArcade": "prediction arcade",\n',
     {"tr-dilim-166", "marka"}),
    ("M25", "KIRMIZI", "G · ors EN secici.trial kıvrık kesme", f"{SK}/i18n/en/ors.json",
     '"secici.trial": "Trial · can\'t be reforged"', '"secici.trial": "Trial · can’t be reforged"',
     {"tr-dilim-166", "i18n-tohum-ayna"}),
    ("C3", "YESIL", "kontrol · eğilim rolünde 'yatay' kalır", f"{SK}/info-tr/agent.icerik.tr.json",
     "yukarı, aşağı ya da yatay.", "yukarı, aşağı ya da yatay olarak.",
     set()),
    ("C1", "YESIL", "kontrol · deftere çoğul dışı yeni satır", MAN,
     '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', '"onaysiz": {\n   "tr": [\n    "bar:menu",\n    "ajan:oyunMuGercekMi"\n   ]',
     set()),
    ("C2", "YESIL", "kontrol · Sefer çoğul dışı EN metin", SEFER,
     "kalibrasyonGoldRetEn: 'Gold does not move this counter. Chains do.'",
     "kalibrasyonGoldRetEn: 'Gold does not move this counter. Only chains do.'",
     set()),
]


def yedek_yolu(p: Path) -> Path:
    return p.with_name(p.name + ".MUTYEDEK")


def artik_geri_yukle() -> None:
    for p in KOK.rglob("*.MUTYEDEK"):
        if "node_modules" in p.parts:
            continue
        hedef = p.with_name(p.name[: -len(".MUTYEDEK")])
        shutil.move(str(p), str(hedef))
        print(f"  ↺ yarım kalan mutasyon geri yüklendi: {hedef.relative_to(KOK)}")


def kos() -> tuple[set[str], str]:
    """Kırmızı nöbet adları + jest `Tests:` satırı."""
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", "--verbose=false", *NOBETLER],
        cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL,
    )
    cikti = r.stdout + r.stderr
    kirmizi = {Path(m).name.removesuffix(".test.ts") for m in re.findall(r"^FAIL\s+(\S+)", cikti, re.M)}
    if r.returncode != 0 and not kirmizi:
        kirmizi.add("jest?")
    sayim = next((l.strip() for l in cikti.splitlines() if l.strip().startswith("Tests:")), "Tests: ?")
    g = subprocess.run([sys.executable, str(KOK / GUARD)], cwd=KOK, capture_output=True, text=True)
    if g.returncode != 0:
        kirmizi.add("guard")
    for ad, betik in EK_GUARD.items():
        if subprocess.run([sys.executable, str(KOK / betik)], cwd=KOK, capture_output=True, text=True).returncode != 0:
            kirmizi.add(ad)
    return kirmizi, sayim


def main() -> int:
    if not os.environ.get("DATABASE_URL", "").split("?")[0].endswith("_test"):
        print("ÖLÇÜLEMEDİ: DATABASE_URL bir *_test veritabanı değil")
        return 2
    if not os.environ.get("CHW_IOS_KOK"):
        print("ÖLÇÜLEMEDİ: CHW_IOS_KOK yok (ayna nöbeti bu dalın aynasıyla koşmalı)")
        return 2
    artik_geri_yukle()
    karne: list[str] = ["TR DİLİMİ · Blok 166 · MUTASYON KARNESİ", f"nöbetler: {', '.join(NOBETLER)} + {GUARD} + {', '.join(EK_GUARD.values())}", ""]
    kirmizi, sayim = kos()
    karne.append(f"M0    taban                                         bekle=YESIL   sonuc={'YESIL' if not kirmizi else 'KIRMIZI ' + str(sorted(kirmizi))}  {sayim}")
    if kirmizi:
        karne.append("TABAN KIRMIZI — mutasyon karnesi anlamsız")
        KARNE.write_text("\n".join(karne) + "\n", encoding="utf-8")
        print("\n".join(karne))
        return 1
    tuttu = kacirdi = uygulanmadi = 0
    sadece = {a for a in os.environ.get("MUT_SADECE", "").split(",") if a}
    secili = [m for m in MUTASYONLAR if not sadece or m[0] in sadece]
    for ad, bekle, kural, dosya, eski, yeni, beklenen in secili:
        p = KOK / dosya
        metin = p.read_text(encoding="utf-8")
        if metin.count(eski) != 1:
            uygulanmadi += 1
            karne.append(f"{ad:5} {kural:44} bekle={bekle:7} sonuc=UYGULANMADI  !!! ESLESMEDI — KANIT DEGIL !!!")
            continue
        shutil.copy2(p, yedek_yolu(p))
        try:
            p.write_text(metin.replace(eski, yeni), encoding="utf-8")
            kirmizi, sayim = kos()
        finally:
            shutil.move(str(yedek_yolu(p)), str(p))
        if bekle == "YESIL":
            ok = not kirmizi
        else:
            ok = bool(kirmizi) and beklenen <= kirmizi
        sonuc = "YESIL" if not kirmizi else "KIRMIZI"
        tuttu += ok
        kacirdi += not ok
        eksik = sorted(beklenen - kirmizi) if bekle == "KIRMIZI" else []
        karne.append(
            f"{ad:5} {kural:44} bekle={bekle:7} sonuc={sonuc:7}  {'TUTTU' if ok else '!!! KACIRDI !!!'}  "
            f"kırmızı {sorted(kirmizi)}{f' · beklenen eksik {eksik}' if eksik else ''}  {sayim}"
        )
    kirmizi, sayim = kos()
    karne.append(f"M0'   geri alındı, taban                             bekle=YESIL   sonuc={'YESIL' if not kirmizi else 'KIRMIZI ' + str(sorted(kirmizi))}  {sayim}")
    if kirmizi:
        kacirdi += 1
    karne += ["", f"TUTTU {tuttu}/{len(secili)} · KACIRDI {kacirdi} · UYGULANMADI {uygulanmadi}"]
    KARNE.write_text("\n".join(karne) + "\n", encoding="utf-8")
    print("\n".join(karne))
    return 0 if kacirdi == 0 and uygulanmadi == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
