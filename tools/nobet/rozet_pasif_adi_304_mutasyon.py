"""ROZET PASİF EŞYA ADI · MUTASYON SINAVI (Blok 304, 2026-10-15 · KARAR 105 — DERSLER satır 290)
`GET /lfa/badge` `activeBadge.passiveName` katalog adını taşımazsa, ad koddan ya da rozet adından
uydurulursa, uyuyan pasif adsız kalırsa, eski alan düşerse, kontrolcü/vitrin alanı ayıklarsa ya da
openapi sözleşmesi gevşerse nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır.
  M1  passiveName düşer (undefined)                          → R1
  M2  katalogda yoksa koddan geri düşüş (?? pasif)            → R3
  M3  uyuyan (DORMANT) pasif adsız                           → R2
  M4  passiveName = rozet adı ("<ad> Badge")                 → R1
  M5  eski alan setId düşer                                  → R4
  M6  eski displayName geri düşüşünü kaybeder                → R3
  M7  kontrolcü passiveName ayıklar                          → R6
  M8  vitrin passiveName ayıklar                             → R7
  M9  tip beyanı düşer                                       → T1
  M10 openapi passiveName zorunlu değil                      → T3
  M11 openapi passiveName nullable değil                     → T3
KONTROL: K1 servis yorumu değişir · K2 openapi açıklaması değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/rozet_pasif_adi_304_mutasyon.py
Ortam:  her koşu `scripts/test-izole.sh` (kendi `chw-test-izole-<pid>_test` DB'si, koşu sonunda düşer);
        `.env.test` OKUNMAZ, DB adresi betiğin süreç ortamında kalır.
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
STATIK = "tests/sk/rozet-pasif-adi-304.test.ts"
DB = "tests/lfa/rozet-pasif-adi-304.test.ts"
SERVIS = F("src/features/lfa/badge/badge.service.ts")
TIPLER = F("src/features/lfa/badge/badge.types.ts")
KONTROLCU = F("src/features/lfa/lfa.controller.ts")
VITRIN = F("src/features/showcase/showcase.service.ts")
ROUTE = F("src/features/lfa/lfa.route.ts")

ALAN = "      passiveName: katalogAdi,\n"

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 passiveName düşer", SERVIS, ALAN, "      passiveName: undefined as unknown as string | null,\n", DB, r"R1"),
    ("M2 koddan geri düşüş", SERVIS, ".get(pasif) ?? null : null;", ".get(pasif) ?? pasif : null;", DB, r"R3"),
    ("M3 uyuyan pasif adsız", SERVIS, ALAN,
     "      passiveName: slot.passiveState === 'ACTIVE' ? katalogAdi : null,\n", DB, r"R2"),
    ("M4 passiveName = rozet adı", SERVIS, ALAN,
     "      passiveName: pasifAdi ? `${pasifAdi} Badge` : null,\n", DB, r"R1"),
    ("M5 eski alan setId düşer", SERVIS, "      setId: 'LFA_CORE_SET',\n",
     "      setId: undefined as unknown as string,\n", DB, r"R4"),
    ("M6 displayName geri düşüşü kaybolur", SERVIS,
     "      displayName: `${pasifAdi} Badge`,", "      displayName: `${katalogAdi} Badge`,", DB, r"R3"),
    ("M7 kontrolcü passiveName ayıklar", KONTROLCU,
     "        ...status.activeBadge,\n        passives:",
     "        ...status.activeBadge,\n        passiveName: undefined,\n        passives:", DB, r"R6"),
    ("M8 vitrin passiveName ayıklar", VITRIN,
     "            ...badgeStatus.activeBadge,\n          }",
     "            ...badgeStatus.activeBadge,\n            passiveName: undefined,\n          }", DB, r"R7"),
    ("M9 tip beyanı düşer", TIPLER,
     "   * ad üretmez).\n   */\n  passiveName: string | null;\n", "   * ad üretmez).\n   */\n", STATIK, r"T1"),
    ("M10 openapi zorunlu değil", ROUTE,
     "passiveLevel, passiveState, passiveName]", "passiveLevel, passiveState]", STATIK, r"T3"),
    ("M11 openapi nullable değil", ROUTE,
     "passiveName: { type: string, nullable: true, description:",
     "passiveName: { type: string, description:", STATIK, r"T3"),
    ("K1 KONTROL servis yorumu", SERVIS,
     "// KARAR 105 · Blok 304: pasif eşyanın katalog adı (DB `Item.name`).",
     "// KARAR 105 · Blok 304: pasif eşyanın katalog adı (DB Item.name).", DB, None),
    ("K2 KONTROL openapi açıklaması", ROUTE,
     "'Pasif eşyanın katalog adı (Item.name); yoksa null'",
     "'Pasif eşyanın katalogdaki adı (Item.name); yoksa null'", STATIK, None),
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
    if not os.environ.get("REDIS_URL"):
        print("⚪ REDIS_URL yok — kendi kalıcılıksız Redis'inle koş (6379 ASLA)")
        return 2
    for h in (STATIK, DB):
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
    rc2, _ = kos(DB)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 else 0


if __name__ == "__main__":
    sys.exit(calis())
