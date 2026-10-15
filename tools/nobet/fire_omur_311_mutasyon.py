"""FIRE YIĞINI ÖMRÜ · KARAR 108 · MUTASYON SINAVI
(Blok 311, 2026-10-15 · DERSLER KARAR 108)
Ömür her pencerenin İLK yığınından 100 sn; süre dolunca damga SIFIRLANIR; pencere içindeki yığın
damgayı YENİLEMEZ. Dört yer tek kural (`lfa.redis.ts` · decay Lua · fire worker · wssOnline). Kural
dört yerin herhangi birinde bozulursa sözleşme bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır
(kırılan testin adı denetlenir).
  M1  lfa.redis: süre dolunca damga sıfırlanmaz (eski kusur)      → S3–S6
  M2  lfa.redis: her yığın damgayı yeniler (hareketsizlik)         → S2
  M3  lfa.redis: süre denetimi yine yığın sayısına bağlı            → S11
  M4  lfa.redis: Ultimate damgayı sıfırlamaz                        → S10
  M5  decay Lua: damga HSET'ten düşer                               → S7
  M6  decay Lua: eşik 100 sn → 1000 sn                              → S7
  M7  fire worker: süresi dolunca damga sıfırlanmaz                 → S9
  M8  fire worker: süre denetimi düşer (eski damgalı yığın yanar)   → S9
  M9  wssOnline: damga yazımdan düşer                               → S12
  M10 wssOnline: eşik 100 sn → 1000 sn                              → S12
KONTROL: K1 lfa.redis yorumu değişir · K2 decay worker yorumu değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/fire_omur_311_mutasyon.py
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
SOZ = "tests/lfa/fire-omur-olcum-310.test.ts"
REDIS = F("src/features/lfa/lfa.redis.ts")
DECAY = F("src/workers/lfa-decay.worker.ts")
FIRE_W = F("src/workers/lfa-fire.worker.ts")
WSS = F("src/sockets/wssOnline.ts")

# (ad, dosya, eski, yeni, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 süre dolunca damga sıfırlanmaz", REDIS,
     "              fireApsAccumulator = 0;\n              fireLastStackTs = 0;\n          }\n\n          // Her action'da APS",
     "              fireApsAccumulator = 0;\n          }\n\n          // Her action'da APS", r"S[3-6] —"),
    ("M2 her yığın damgayı yeniler", REDIS,
     "              if (fireLastStackTs === 0) {\n                  fireLastStackTs = nowMs;\n              }",
     "              fireLastStackTs = nowMs;", r"S2 —"),
    ("M3 süre denetimi yığın sayısına bağlı", REDIS,
     "          if (fireLastStackTs > 0 && (nowMs - fireLastStackTs) >= 100000) {",
     "          if (fireStacks > 0 && fireLastStackTs > 0 && (nowMs - fireLastStackTs) >= 100000) {", r"S11 —"),
    ("M4 Ultimate damgayı sıfırlamaz", REDIS,
     "          fireApsAccumulator = 0;\n          fireLastStackTs = 0;\n          redisClient.sRem(",
     "          fireApsAccumulator = 0;\n          redisClient.sRem(", r"S10 —"),
    ("M5 Lua damga HSET'ten düşer", DECAY,
     "'fire_aps_accumulator', '0', 'fire_last_stack_ts', '0')",
     "'fire_aps_accumulator', '0')", r"S7 —"),
    ("M6 Lua eşik 1000 sn", DECAY,
     "(now - lastTs) >= 100000 then", "(now - lastTs) >= 1000000 then", r"S7 —"),
    ("M7 worker damga sıfırlanmaz", FIRE_W,
     '? { fire_stacks: "0", fire_aps_accumulator: "0", fire_last_stack_ts: "0" }',
     '? { fire_stacks: "0", fire_aps_accumulator: "0" }', r"S9 —"),
    ("M8 worker süre denetimi düşer", FIRE_W,
     "const suresiDoldu = snapshotLastTs > 0 && (nowMs - snapshotLastTs) >= FIRE_EXPIRY_MS;",
     "const suresiDoldu = snapshotLastTs < 0 && (nowMs - snapshotLastTs) >= FIRE_EXPIRY_MS;", r"S9 —"),
    ("M9 wssOnline damga yazımdan düşer", WSS,
     '{ fire_stacks: "0", fire_aps_accumulator: "0", fire_last_stack_ts: "0" })',
     '{ fire_stacks: "0", fire_aps_accumulator: "0" })', r"S12 —"),
    ("M10 wssOnline eşik 1000 sn", WSS,
     "if (fireStacks > 0 && fireLastStackTs > 0 && (now - fireLastStackTs) >= 100_000) {",
     "if (fireStacks > 0 && fireLastStackTs > 0 && (now - fireLastStackTs) >= 1_000_000) {", r"S12 —"),
    ("K1 KONTROL lfa.redis yorumu", REDIS,
     "// 100s expiry check — DERSLER KARAR 108 (Blok 311): ömür döngünün İLK",
     "// 100 s expiry check — DERSLER KARAR 108 (Blok 311): ömür döngünün İLK", None),
    ("K2 KONTROL decay yorumu", DECAY,
     " * Ateş yükü ömür taraması — N anahtar, tek çağrı.",
     " * Ateş yükü ömür taraması: N anahtar, tek çağrı.", None),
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
