"""GAME AÇIKLAMASI TR · Blok 326 · MUTASYON SINAVI
(2026-10-15) `Game.description` TR çevirisi seed'le `ContentTranslation`a yazılıyordu ama hiçbir uç
giydirmiyordu (`hydrateRows('GAME')` çağıranı 0). Onarım: `game.service.ts` `giydirOyunlar` liste + detayda,
`game.controller.ts` `req.locale` geçirir. Bağ herhangi bir yerde koparsa nöbet bunu SÖYLEMELİ; her mutasyon
KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  detay: hydrate çağrısı kaldırılır                → G2
  M2  liste: hydrate çağrısı kaldırılır                → G1
  M3  detay handler locale geçirmez                    → G2
  M4  liste handler locale geçirmez                    → G1
  M5  varlık türü 'GAME' → 'ITEM'                      → G1
  M6  [K] ihlali: çeviri name'e yazılır                → G1
  M7  detay locale yerine hep 'tr' (EN yolu bozulur)   → G4
  M8  liste locale yerine hep 'tr' (EN yolu bozulur)   → G4
KONTROL: K1 servis yorumu değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/game_aciklama_326_mutasyon.py
Ortam:  her koşu `scripts/test-izole.sh` (kendi `chw-test-izole-<pid>_test` DB'si, koşu sonunda düşer);
        `.env.test` OKUNMAZ. 6379 ASLA.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
SOZ = "tests/game/game-tr-aciklama-326.test.ts"
SRV = F("src/features/game/game.service.ts")
CTL = F("src/features/game/game.controller.ts")

# (ad, dosya, eski, yeni, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 detay hydrate kaldırılır", SRV,
     "    await giydirOyunlar([result], locale);\n", "", r"G2 —"),
    ("M2 liste hydrate kaldırılır", SRV,
     "    await giydirOyunlar(result.data, locale);\n", "", r"G1 —"),
    ("M3 detay handler locale geçirmez", CTL,
     "await getGame(id, req.locale);", "await getGame(id);", r"G2 —"),
    ("M4 liste handler locale geçirmez", CTL,
     "await listGame(query, req.locale);", "await listGame(query);", r"G1 —"),
    ("M5 varlık türü GAME → ITEM", SRV,
     "hydrateRows('GAME', locale, rows,", "hydrateRows('ITEM', locale, rows,", r"G1 —"),
    ("M6 [K] çeviri name'e yazılır", SRV,
     "if (tr.description) g.description = tr.description;",
     "if (tr.description) (g as unknown as { name: string }).name = tr.description;", r"G1 —"),
    ("M7 detay hep tr", SRV,
     "await giydirOyunlar([result], locale);", "await giydirOyunlar([result], 'tr');", r"G4 —"),
    ("M8 liste hep tr", SRV,
     "await giydirOyunlar(result.data, locale);", "await giydirOyunlar(result.data, 'tr');", r"G4 —"),
    ("K1 KONTROL servis yorumu", SRV,
     " * [K] yasası: `name` çevrilmez, yalnız `description`.",
     " * [K] yasası: name çevrilmez, yalnız description.", None),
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
