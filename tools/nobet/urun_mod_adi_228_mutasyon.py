"""ⓘ ÜRÜN SATIRI MOD ADI · MUTASYON SINAVI (Blok 228, 2026-10-15 · plan §0.3 Canlı dil)
ⓘ `urun` satırı ya da TR ⓘ prototipin mod adını (Play/Craft) taşırsa, katman sökülürse
ya da `once` bayatlarsa nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).
  M1 craft.mode urun'a Craft döner (EN katalog)            → M1
  M2 terminal.markets urun'a Craft döner                   → M2
  M3 terminal.battery urun'a Play döner                    → M1
  M4 TR ⓘ cümlesine Craft mod adı girer                    → M3
  M5 katmandan terminal.battery satırı sökülür             → sk_icerik_guard İ1
  M6 craft.mode `once`u tutmaz (bayat)                     → sk_icerik_guard İ1
  M7 bayat `once` ile çıkarıcı katalog YAZMAZ              → cikar.mjs "YAZILMADI" + katalog bayt bayt aynı
KONTROL: K1 katman yorumu değişir · K2 `urun`da küçük harf fiil "play" (mod adı değil) — yeşil KALMALI.
Koşum:  DATABASE_URL=<…_test> python3 tools/nobet/urun_mod_adi_228_mutasyon.py  (DB'siz; test DB kilidi `_test` adı ister)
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
TEST = "tests/sk/urun-mod-adi-228.test.ts"
ICERIK = ["guard", "tools/nobet/sk_icerik_guard.py"]
YAZ = ["yaz", "tools/sk-icerik/cikar.mjs"]
EN_CRAFT = F("src/content/sk/info/craft.icerik.json")
EN_TERM = F("src/content/sk/info/terminal.icerik.json")
EN_ARENA = F("src/content/sk/info/arena.icerik.json")
TR_TERM = F("src/content/sk/info-tr/terminal.icerik.tr.json")
KATMAN = F("tools/sk-icerik/urun-canli-dil.mjs")
KATALOG = sorted((KOK / "src/content/sk/info").glob("*.json"))

# (ad, dosya, eski, yeni, hedef, kırılması beklenen satır deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 craft.mode Craft döner", EN_CRAFT,
     "Game server; Ranked batteries are an on-chain H2O transaction.",
     "Game server; Craft batteries are an on-chain H2O transaction.", TEST, r"M1"),
    ("M2 terminal.markets Craft döner", EN_TERM,
     "The weekly Ranked set follows", "The weekly Craft set follows", TEST, r"M2"),
    ("M3 terminal.battery Play döner", EN_TERM,
     "Fun batteries are gold and stay off-chain.", "Play batteries are gold and stay off-chain.", TEST, r"M1"),
    ("M4 TR ⓘ Craft mod adı", TR_TERM,
     "yedek kaynak yoktur", "yedek kaynak yoktur (Craft)", TEST, r"M3"),
    ("M5 katman satırı sökülür", KATMAN,
     "  'terminal.battery': {\n", "  'terminal.battery-YOK': {\n", ICERIK, r"İ1"),
    ("M6 craft.mode once bayat", KATMAN,
     "    once: 'Game server; Craft batteries are an on-chain H2O transaction.',",
     "    once: 'Game server; Craft battery is an on-chain H2O transaction.',", ICERIK, r"İ1"),
    ("M7 bayat once yazmayı reddeder", KATMAN,
     "    once: 'Game server; Craft batteries are an on-chain H2O transaction.',",
     "    once: 'Game server; Craft battery is an on-chain H2O transaction.',", YAZ, r"YAZILMADI"),
    ("K1 KONTROL katman yorumu", KATMAN,
     "/** Katalogdaki `urun` satırlarına canlı dil",
     "/** (yorum) Katalogdaki `urun` satırlarına canlı dil", ICERIK, None),
    ("K2 KONTROL küçük harf fiil play", EN_ARENA,
     '"urun": "Game server with real players."', '"urun": "Game server with real players who play."', TEST, None),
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
