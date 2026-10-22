"""ZİNCİR / SWAP METİNLERİ · MUTASYON SINAVI (Blok 251, 2026-10-15 · KARAR 56 c · 95 ek)
`urun` bir oyun işlemini tasarım öneki olmadan "on-chain" anlatırsa, Ranked bataryası
zincir işlemine dönerse, TR "takas" swap anlamına dönerse ya da katman bayatlarsa
nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  craft.mode zincir işlemine döner                       → Z2
  M2  hall.page tasarım önekini kaybeder                      → Z1
  M3  terminal.markets oy kilidi öneksiz                      → Z1
  M4  istisna satırı "on-chain"ı kaybeder (liste bayat)       → Z1
  M5  TR ajan "Gerçek takas"a döner                           → Z4
  M6  kaynak izi balonu "Takas kayma"ya döner                 → Z3
  M7  barter satırı kalkar (liste bayat)                      → Z3
  M8  onaysız defter boşalır (yazan onayladı)                 → tr-onay-206 O1
  M9  EN ajan cümlesi değişir                                 → Z4
  M10 katman `once` bayat                                     → sk_icerik_guard İ1
  M11 bayat `once` ile çıkarıcı katalog YAZMAZ                → cikar.mjs "YAZILMADI" + katalog bayt bayt aynı
  M12 (ek) invite.page TR nedir emir kipine döner             → Z5
  M13 (ek) invite prototip "ikiniz" cümlesi emir kipine döner  → Z5
KONTROL: K1 katman yorumu · K2 `urun`a "off-chain" cümlesi (zincir iddiası değil) — yeşil KALMALI.
Koşum:  DATABASE_URL=<…_test> python3 tools/nobet/zincir_swap_251_mutasyon.py  (DB'siz; test DB kilidi `_test` adı ister)
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
TEST = "tests/sk/zincir-swap-251.test.ts"
ONAY = "tests/sk/tr-onay-206.test.ts"
ICERIK = ["guard", "tools/nobet/sk_icerik_guard.py"]
YAZ = ["yaz", "tools/sk-icerik/cikar.mjs"]
D = "Design, not in the game yet: "
EN_CRAFT = F("src/content/sk/info/craft.icerik.json")
EN_HALL = F("src/content/sk/info/hall.icerik.json")
EN_TERM = F("src/content/sk/info/terminal.icerik.json")
EN_WALLET = F("src/content/sk/info/wallet.icerik.json")
TR_AJAN = F("src/content/sk/i18n/tr/ajan.json")
EN_AJAN = F("src/content/sk/i18n/en/ajan.json")
IZ = F("src/content/sk/kaynak-izi/kayit.json")
TR_CH = F("src/content/sk/info-tr/ch.icerik.tr.json")
INDEX = F("src/content/sk/index.json")
TR_INVITE = F("src/content/sk/info-tr/invite.icerik.tr.json")
KATMAN = F("tools/sk-icerik/urun-canli-dil.mjs")
KATALOG = sorted((KOK / "src/content/sk/info").glob("*.json"))

# (ad, dosya, eski, yeni, hedef, kırılması beklenen satır deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 craft.mode zincir işlemi", EN_CRAFT,
     "Game server: when Ranked opens, its battery's H2O comes off the H2O balance the game server keeps; there is no on-chain step.",
     "Game server; Ranked batteries are an on-chain H2O transaction.", TEST, r"Z2"),
    ("M2 hall.page öneksiz", EN_HALL, '"urun": "' + D + 'an on-chain record."', '"urun": "On-chain record."', TEST, r"Z1"),
    ("M3 terminal.markets öneksiz", EN_TERM, D + "the weekly Ranked set follows", "The weekly Ranked set follows", TEST, r"Z1"),
    ("M4 istisna satırı bayat", EN_WALLET, "On-chain SPL token with mint and freeze authority removed. The KEYS",
     "SPL token with mint and freeze authority removed. The KEYS", TEST, r"Z1"),
    ("M5 TR ajan takas", TR_AJAN, "Gerçek swap bu uygulamanın", "Gerçek takas bu uygulamanın", TEST, r"Z4"),
    ("M6 kaynak izi takas", IZ, '"Swap kayma sınırı 50 bps', '"Takas kayma sınırı 50 bps', TEST, r"Z3"),
    ("M7 barter satırı kalkar", TR_CH, '"Takas: arkadaşlar arasında', '"Değiş tokuş: arkadaşlar arasında', TEST, r"Z3"),
    ("M8 onaylı ajan satırı deftere geri girer (onay 20)", INDEX, '"onaysiz": {\n   "tr": []', '"onaysiz": {\n   "tr": [\n    "ajan:oyunMuGercekMi"\n   ]', ONAY, r"O1"),
    ("M9 EN ajan değişir", EN_AJAN, "Real swaps are not part of this app.", "Real trades are not part of this app.", TEST, r"Z4"),
    ("M10 katman once bayat", KATMAN, "    once: 'On-chain record.',", "    once: 'On-chain records.',", ICERIK, r"İ1"),
    ("M11 bayat once yazmayı reddeder", KATMAN, "    once: 'On-chain record.',", "    once: 'On-chain records.',", YAZ, r"YAZILMADI"),
    ("M12 invite nedir emir kipi", TR_INVITE, "ikiniz de gold alırsınız.", "ikiniz de gold kazanın.", TEST, r"Z5"),
    ("M13 invite prototip emir kipi", TR_INVITE, "ikiniz de bir kez 100 gold alırsınız.", "ikiniz de bir kez 100 gold alın.", TEST, r"Z5"),
    ("K1 KONTROL katman yorumu", KATMAN, "/** Katalogdaki `urun` satırlarına canlı dil",
     "/** (yorum) Katalogdaki `urun` satırlarına canlı dil", ICERIK, None),
    ("K2 KONTROL off-chain cümlesi", EN_HALL, '"urun": "' + D + 'an on-chain note and approval."',
     '"urun": "' + D + 'an on-chain note and approval. Seasons stay off-chain."', TEST, None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef) -> tuple[int, str]:
    if isinstance(hedef, list) and hedef[0] == "guard":
        r = subprocess.run([sys.executable, str(KOK / hedef[1])], cwd=KOK, capture_output=True, text=True,
                           stdin=subprocess.DEVNULL)
        return r.returncode, r.stdout + r.stderr
    if isinstance(hedef, list) and hedef[0] == "yaz":
        onceki = {p: sha(p) for p in KATALOG}
        r = subprocess.run(["node", hedef[1]], cwd=KOK, capture_output=True, text=True, stdin=subprocess.DEVNULL)
        degisen = [p.name for p in KATALOG if sha(p) != onceki[p]]
        ek = f"\n✕ katalog değişti: {degisen}" if degisen else "\n✕ YAZILMADI (katalog bayt bayt aynı)"
        # Yazma reddi yalnız katalog dokunulmadıysa sayılır.
        return r.returncode, r.stdout + r.stderr + (ek if r.returncode != 0 and not degisen else "\n✕ yazdı")
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(), stdin=subprocess.DEVNULL,
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith(("✕", "🔴", "❌")) or "İ1" in s and "✕" in s]


def calis() -> int:
    for h in (TEST, ICERIK):
        rc, c = kos(h)
        if rc != 0:
            print(f"🔴 taban kırmızı ({h}) — mutasyon anlamsız\n{c[-800:]}")
            return 1
    kotu = 0
    for ad, yol, eski, yeni, hedef, desen in MUTASYONLAR:
        ham = yol.read_text(encoding="utf-8")
        once = sha(yol)
        if ham.count(eski) != 1:
            print(f"⚪ {ad}: çapa {ham.count(eski)} kez — mutasyon kurulamadı")
            kotu += 1
            continue
        try:
            yol.write_text(ham.replace(eski, yeni), encoding="utf-8")
            rc, cikti = kos(hedef)
        finally:
            yol.write_text(ham, encoding="utf-8")
        assert sha(yol) == once, f"geri konmadı: {yol}"
        if desen is None:
            ok = rc == 0
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}")
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}")
        kotu += 0 if ok else 1
    rc1, _ = kos(TEST)
    rc2, _ = kos(ICERIK)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 else 0


if __name__ == "__main__":
    sys.exit(calis())
