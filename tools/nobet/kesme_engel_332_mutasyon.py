"""KARAR 91 · FORGE ENGEL CÜMLELERİ · Blok 332 · MUTASYON SINAVI
(2026-10-15) Kesme EN ve TR'de tek karakter: düz '. Nöbet `tests/sk/kesme-engel-332.test.ts`
engel cümlelerini (E1) ve `src/**/*.ts` sayımını borç defterine karşı (E2) çiviler. Her mutasyon
KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  engel MATERIAL_NOT_IDENTICAL EN kıvrığa döner         → E1
  M2  engel MASTER_LEVEL TR kıvrığa döner                    → E1
  M3  engel keysKaynakSatiri (kapalı) EN kıvrığa döner        → E1
  M4  paket reddi kıvrığa döner                               → E1
  M5  borç defterindeki dosyada sayı defteri aşar (growth)    → E2
  M6  defter dışı dosyada (game.service) yeni kıvrık          → E2
  M7  Blok 337: künye Ultimate TR kıvrığa döner              → E2 + E4
  M8  Blok 337: kavşak gerekçesi kıvrığa döner              → E2 + E4
  M9  algılayıcı satırı değişir (ölü istisna + sayım)        → E2b
KONTROL: K1 yorum satırına kıvrık (game.service) — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/kesme_engel_332_mutasyon.py
Ortam:  her koşu `scripts/test-izole.sh` (kendi `chw-test-izole-<pid>_test` DB'si). 6379 ASLA.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
SOZ = "tests/sk/kesme-engel-332.test.ts"
ENGEL = F("src/features/sk-forge/engel.rules.ts")
PAKET = F("src/features/sk-paket/paket.service.ts")
GROWTH = F("src/features/sk-ilerleme/growth.rules.ts")
GAME = F("src/features/game/game.service.ts")
KUNYE = F("src/features/items/kunye/kunye.katalog.ts")
KAVSAK = F("src/features/season/kavsak.katalog.ts")
GUN = F("src/content/gun-defteri/gun-defteri.icerik.ts")
K = "\u2019"

# (ad, dosya, eski, yeni, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 MATERIAL_NOT_IDENTICAL EN kıvrık", ENGEL,
     "That item isn't an identical copy.", "That item isn" + K + "t an identical copy.", r"E1 "),
    ("M2 MASTER_LEVEL TR kıvrık", ENGEL,
     "Önce Master'ı reforge et", "Önce Master" + K + "ı reforge et", r"E1 "),
    ("M3 keysKaynakSatiri kapalı EN kıvrık", ENGEL,
     "\"Ranked ranking doesn't pay KEYS yet", "\"Ranked ranking doesn" + K + "t pay KEYS yet", r"E1 "),
    ("M4 paket reddi kıvrık", PAKET,
     "en: `KEYS can't open packs yet.", "en: `KEYS can" + K + "t open packs yet.", r"E1 "),
    ("M5 borç dosyası defteri aşar", GROWTH,
     "Play once a day, any mode counts.", "Play once a day, any mode" + K + "s counted.", r"E2 "),
    ("M6 defter dışı dosyada yeni kıvrık", GAME,
     "`Game with id: ${id} is not found`", "`Game with id: ${id} isn" + K + "t found`", r"E2 "),
    ("M7 künye Ultimate TR kıvrık", KUNYE,
     "\"Ultimate, Sanal $'ının", "\"Ultimate, Sanal $" + K + "ının", r"E4 "),
    ("M8 kavşak gerekçesi kıvrık", KAVSAK,
     "season_2'nin ödemeli", "season_2" + K + "nin ödemeli", r"E4 "),
    ("M9 algılayıcı satırı değişir", GUN,
     "\n  'don" + K + "t worry',\n", "\n  'don" + K + "t  worry',\n", r"E2b "),
    ("K1 KONTROL yorum satırına kıvrık", GAME,
     "// İmleç satırdan ÖNCE kodlandı", "// İmleç satırdan ÖNCE kodlandı (" + K + ")", None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef: str) -> tuple[int, str]:
    r = subprocess.run(
        ["bash", "scripts/test-izole.sh", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(), stdin=subprocess.DEVNULL,
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith(("✕", "●"))]


def calis() -> int:
    url = os.environ.get("REDIS_URL", "")
    if not url or url.rstrip("/").endswith(":6379"):
        print("⚪ REDIS_URL yok ya da 6379 — kendi kalıcılıksız Redis'inle koş (6379 ASLA)")
        return 2
    rc, c = kos(SOZ)
    if rc != 0:
        print(f"🔴 taban kırmızı ({SOZ}) — mutasyon anlamsız\n{c[-800:]}")
        return 1
    kotu = 0
    for ad, yol, eski, yeni, desen in MUTASYONLAR:
        ham = yol.read_text(encoding="utf-8")
        once = sha(yol)
        if ham.count(eski) != 1:
            print(f"⚪ {ad}: çapa {ham.count(eski)} kez — mutasyon kurulamadı")
            kotu += 1
            continue
        try:
            yol.write_text(ham.replace(eski, yeni), encoding="utf-8")
            rc, cikti = kos(SOZ)
        finally:
            yol.write_text(ham, encoding="utf-8")
        assert sha(yol) == once, f"geri konmadı: {yol}"
        if desen is None:
            ok = rc == 0
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}", flush=True)
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}", flush=True)
        kotu += 0 if ok else 1
    rc1, _ = kos(SOZ)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == 0 else '🔴'}")
    return 1 if kotu or rc1 else 0


if __name__ == "__main__":
    sys.exit(calis())
