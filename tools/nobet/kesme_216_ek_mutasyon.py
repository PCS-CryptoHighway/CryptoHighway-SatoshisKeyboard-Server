"""KARAR 91 · Blok 216 eki · MUTASYON SINAVI (2026-10-15, orkestra öneri 1)
K4 artık HER kıvrık ’ (yorum dışı) sayar; K5 eki beş düz cümleyi çiviler. Her mutasyon KENDİ testini
kırmalıdır (kırılan testin adı denetlenir).
  M1  ilerleme forge gövdesi +1’i geri                    → K5
  M2  ilerleme pack gövdesi %85’ten geri                  → K5
  M3  kanıt rafı 25’i geri                                → K5
  M4  künye Ultimate TR $’ının geri                       → K5
  M5  kavşak season_2’nin geri                            → K5
  M6  defter dışı dosyada harf arası OLMAYAN yeni ’        → K4 (genişleme kanıtı)
  M7  241 borç satırı değişir (adlı istisna eşleşmez)      → K4
KONTROL: K1 yorum satırına kıvrık — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/kesme_216_ek_mutasyon.py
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
SOZ = "tests/sk/kesme-icerik-216.test.ts"
ILR = F("src/features/sk-ilerleme/ilerleme.metin.tr.ts")
KNT = F("src/features/user/item/kanit-raflari.katalog.ts")
KUN = F("src/features/items/kunye/kunye.katalog.ts")
KAV = F("src/features/season/kavsak.katalog.ts")
GAME = F("src/features/game/game.service.ts")
K = "\u2019"

MUTASYONLAR = [
    ("M1 +1'i geri", ILR, "+0 → +1'i kesinleştirir.", "+0 → +1" + K + "i kesinleştirir.", r"K5 "),
    ("M2 %85'ten geri", ILR, "%85'ten geri sat.", "%85" + K + "ten geri sat.", r"K5 "),
    ("M3 25'i geri", KNT, "oyuncu 25'i EN HAFİF", "oyuncu 25" + K + "i EN HAFİF", r"K5 "),
    ("M4 $'ının geri", KUN, "Sanal $'ının üstüne", "Sanal $" + K + "ının üstüne", r"K5 "),
    ("M5 season_2'nin geri", KAV, "season_2'nin ödemeli", "season_2" + K + "nin ödemeli", r"K5 "),
    ("M6 harf arası olmayan yeni kıvrık", GAME,
     "`Game with id: ${id} is not found`", "`Game with id: ${id}" + K + " is not found`", r"K4 "),
    ("M7 241 borç satırı değişir", KUN,
     "uyuyanTR: 'Yalnız +0" + K + "da duranı döver", "uyuyanTR: 'Yalnız +0" + K + "da duranı  döver", r"K4 "),
    ("K1 KONTROL yorum satırına kıvrık", GAME, "  // 1) Page-based sort → cursor-friendly spec", "  // 1) Page-based sort → cursor-friendly spec (" + K + ")", None),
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
