"""OYUN EŞYA LİSTESİ `level` · MUTASYON SINAVI (Blok 300, 2026-10-15 · KARAR 106 K2 — DERSLER satır 291)
`GET /users/:id/items/game/:gameSlug` satırı kendi seviyesini taşımazsa, seviye uydurulursa
(sabit, null, başka kolon), eski alan düşerse, kontrolcü alanı silerse ya da openapi sözleşmesi
gevşerse nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır (kırılan testin adı denetlenir).
  M1  map'ten level düşer (tip susturulmuş; tsc ayrıca T1)    → L1
  M2  level sabit 0                                          → L1
  M3  kuşanılmamış satırda level null                        → L1
  M4  level başka kolondan (availableQuantity)               → L2
  M5  eski alan (equippedCount) düşer                        → L5
  M6  kontrolcü level'ı ayıklar                              → L6
  M7  tip beyanı düşer                                       → T1
  M8  openapi level zorunlu değil                            → T3
  M9  openapi level nullable                                 → T3
KONTROL: K1 servis yorumu değişir · K2 openapi açıklaması değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/lfa_seviye_300_mutasyon.py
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
STATIK = "tests/sk/lfa-seviye-300.test.ts"
DB = "tests/user/oyun-esya-seviye-300.test.ts"
SERVIS = F("src/features/user/item/user.item.service.ts")
TIPLER = F("src/features/user/item/user.item.types.ts")
KONTROLCU = F("src/features/user/item/user.item.controller.ts")
ROUTE = F("src/features/user/item/user.item.route.ts")

SATIR = "      level: item.level,\n    }));"

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 map'ten level düşer", SERVIS, SATIR, "      level: undefined as unknown as number,\n    }));", DB, r"L1"),
    ("M2 level sabit 0", SERVIS, SATIR, "      level: 0 * item.level,\n    }));", DB, r"L1"),
    ("M3 kuşanılmamışta null", SERVIS, SATIR,
     "      level: item.userItemEquipments.length ? item.level : (null as unknown as number),\n    }));", DB, r"L1"),
    ("M4 level başka kolondan", SERVIS, SATIR, "      level: item.availableQuantity,\n    }));", DB, r"L2"),
    ("M5 eski alan düşer", SERVIS,
     "      equippedCount: item.userItemEquipments.length,\n      // KARAR 106 K2",
     "      // KARAR 106 K2", DB, r"L5"),
    ("M6 kontrolcü level ayıklar", KONTROLCU,
     "    const result = await getUserGameItems(userId, gameSlug, req.locale);\n    res.status(200).json({ data: result });",
     "    const result = await getUserGameItems(userId, gameSlug, req.locale);\n"
     "    res.status(200).json({ data: result.map(({ level: _l, ...r }) => r) });",
     DB, r"L6"),
    ("M7 tip beyanı düşer", TIPLER,
     "   * ama kuşanılmamış kart da gerçek seviyeyi bu alandan okur.\n   */\n  level: number;\n",
     "   * ama kuşanılmamış kart da gerçek seviyeyi bu alandan okur.\n   */\n", STATIK, r"T1"),
    ("M8 openapi level zorunlu değil", ROUTE,
     "required: [id, itemCode, name, availableQuantity, equippedCount, level]",
     "required: [id, itemCode, name, availableQuantity, equippedCount]", STATIK, r"T3"),
    ("M9 openapi level nullable", ROUTE,
     "level: { type: integer, description:",
     "level: { type: integer, nullable: true, description:", STATIK, r"T3"),
    ("K1 KONTROL servis yorumu", SERVIS,
     "// gerçek seviyeyi okur (kolon NOT NULL, default 0 — sunucu seviye uydurmaz).",
     "// gerçek seviyeyi okur (kolon NOT NULL, default 0; sunucu seviye uydurmaz).", DB, None),
    ("K2 KONTROL openapi açıklaması", ROUTE,
     "'Satırın seviyesi (UserItem.level, default 0)'",
     "'Satırın gerçek seviyesi (UserItem.level, default 0)'", STATIK, None),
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
