"""KÜNYE/SEED FIRE SÖZÜ + APS CÜMLESİ + FIRE ÖMRÜ ÖLÇÜMÜ · MUTASYON SINAVI
(Blok 310, 2026-10-15 · DERSLER KARAR 107 · onay 35 §D-1–D-4)
Yasak söz geri gelirse, seed cümlesi koddan ayrılırsa, APS cümlesi kodun çarpanından ayrılırsa ya da
fire ömrü davranışı değişirse nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır (kırılan
testin adı denetlenir).
  M1  künye sablonEN embers geri                         → F1
  M2  künye uyuyanTR «Köz» (büyük harf, TR katlama)      → F1
  M3  start.ts "fire charge" geri (tek kaynak)           → F1
  M4  migrate-items "+1 damage"                          → F3
  M5  kod FIRE_TICK_MS 100 → 200                         → F3
  M6  kod FIRE_EXPIRY_MS 100_000 → 120_000               → F3
  M7  kod birikim eşiği 10 → 20                          → F3
  M8  APS sablonEN +100% → +50%                          → A1
  M9  APS sablonTR eski «kadar … hasar» cümlesi          → A1
  M10 kod APS çarpanı ×2                                 → A1
  M11 kod APS penceresi 1000 → 2000 ms                   → A1
  M12 kod APS tavanı seviye × 2                          → A1
  M13 APS sablonTR «combosuna»                           → A1
  M14 APS sablonEN birimsiz tavan                        → A1
  M15 kod: süre dolunca damga sıfırlanMAZ (KARAR 108 öncesi kusur) → S4 (Blok 311: ölçüm sözleşmeye döndü)
  M16 kod: her yığın damgayı yeniler (hareketsizlik)     → S2
KONTROL: K1 künye yorumu değişir · K2 başka eşyanın seed açıklaması değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/kunye_fire_310_mutasyon.py
Ortam:  her koşu `scripts/test-izole.sh` (kendi `chw-test-izole-<pid>_test` DB'si, koşu sonunda düşer);
        `.env.test` OKUNMAZ, DB adresi betiğin süreç ortamında kalır. 6379 ASLA.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
STATIK = "tests/kunye/kunye-fire-yigini-310.test.ts"
OLCUM = "tests/lfa/fire-omur-olcum-310.test.ts"
KUNYE = F("src/features/items/kunye/kunye.katalog.ts")
SEED = F("src/seed/start.ts")
MIGRATE = F("src/scripts/migrate-items.ts")
FIRE_W = F("src/workers/lfa-fire.worker.ts")
REDIS = F("src/features/lfa/lfa.redis.ts")
SERVIS = F("src/features/lfa/lfa.service.ts")

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 künye embers geri", KUNYE, "Holds up to {n} fire stacks.", "Holds up to {n} embers.", STATIK, r"F1"),
    ("M2 künye «Köz» büyük harf", KUNYE, "'Bu basamakta fire yığını tutmuyor", "'Bu basamakta Köz tutmuyor", STATIK, r"F1"),
    ("M3 start.ts fire charge", SEED, "'Every 10 APS adds a fire stack. Each fire stack",
     "'Every 10 APS adds a fire charge. Each fire stack", STATIK, r"F1"),
    ("M4 migrate-items damage", MIGRATE, "adds +1 combo every 0.1s", "adds +1 damage every 0.1s", STATIK, r"F3"),
    ("M5 FIRE_TICK_MS 200", FIRE_W, "const FIRE_TICK_MS = 100;", "const FIRE_TICK_MS = 200;", STATIK, r"F3"),
    ("M6 FIRE_EXPIRY_MS 120 sn", FIRE_W, "const FIRE_EXPIRY_MS = 100_000;", "const FIRE_EXPIRY_MS = 120_000;", STATIK, r"F3"),
    ("M7 birikim eşiği 20", REDIS,
     "while (fireApsAccumulator >= 10 && fireStacks < fireStackLimit) {\n              fireStacks += 1;\n              fireApsAccumulator -= 10;",
     "while (fireApsAccumulator >= 20 && fireStacks < fireStackLimit) {\n              fireStacks += 1;\n              fireApsAccumulator -= 20;",
     STATIK, r"F3"),
    ("M8 APS EN +50%", KUNYE, "Each APS adds +100% to", "Each APS adds +50% to", STATIK, r"A1"),
    ("M9 APS TR eski cümle", KUNYE, "'Her APS vuruşun kombosuna +%100 ekler — tavan {n} APS.'",
     "\"APS'in kadar bonus hasar — tavan {n} APS.\"", STATIK, r"A1"),
    ("M10 kod APS çarpanı ×2", SERVIS, "appliedCombo += (appliedCombo * cpsMasterBonus);",
     "appliedCombo += (appliedCombo * cpsMasterBonus * 2);", STATIK, r"A1"),
    ("M11 kod APS penceresi 2 sn", SERVIS, "const recentAps = apsHistory.filter(ts => ts > now - 1000).length;",
     "const recentAps = apsHistory.filter(ts => ts > now - 2000).length;", STATIK, r"A1"),
    ("M12 kod APS tavanı ×2", SERVIS, "Math.min(recentAps, effects.cpsMasterLimit)",
     "Math.min(recentAps, effects.cpsMasterLimit * 2)", STATIK, r"A1"),
    ("M13 APS TR combosuna", KUNYE, "Her APS vuruşun kombosuna", "Her APS vuruşun combosuna", STATIK, r"A1"),
    ("M14 APS EN birimsiz tavan", KUNYE, 'combo, ceiling {n} APS."', 'combo, ceiling {n}."', STATIK, r"A1"),  # Blok 311: dize çift tırnakta (düz kesme)
    ("M15 süre dolunca damga sıfırlanmaz (eski kusur)", REDIS,
     "              fireApsAccumulator = 0;\n              fireLastStackTs = 0;\n          }\n\n          // Her action'da APS",
     "              fireApsAccumulator = 0;\n          }\n\n          // Her action'da APS",
     OLCUM, r"S4 —"),
    ("M16 her yığın damgayı yeniler", REDIS,
     "              if (fireLastStackTs === 0) {\n                  fireLastStackTs = nowMs;\n              }",
     "              fireLastStackTs = nowMs;", OLCUM, r"S2 —"),
    ("K1 KONTROL künye yorumu", KUNYE,
     "   * Söz: EN \"fire stack(s)\" · TR «fire yığını» (DERSLER KARAR 107 — ekranda görünen söz).",
     "   * Söz: EN \"fire stack(s)\" · TR «fire yığını» (DERSLER KARAR 107; ekranda görünen söz).", STATIK, None),
    ("K2 KONTROL başka eşyanın seed açıklaması", SEED,
     "by item level, minimum 1x.'", "by item level, at least 1x.'", STATIK, None),  # Blok 318: OMEGATSU cümlesi değişti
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
    for h in (STATIK, OLCUM):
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
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}", flush=True)
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}", flush=True)
        kotu += 0 if ok else 1
    rc1, _ = kos(STATIK)
    rc2, _ = kos(OLCUM)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 else 0


if __name__ == "__main__":
    sys.exit(calis())
