"""LFA KÜNYE UCU · MUTASYON SINAVI (Blok 313, 2026-10-15 · KARAR 106 S3 + orkestra OMEGATSU kararı)
`GET /users/:id/items/kunye/lfa` cümleyi künye şablonu + motor değeriyle vermezse, değer motor
okuması değilse, sahip olunmayana sayı/ad uydurursa, seviye motorun okuyacağı satırdan gelmezse,
LFA kümesi Server'dan türemezse, OMEGATSU gösterimi motordan ayrışırsa ya da motor değişirse nöbet
bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır.
  M1  LFA kümesi süzgeci düşer (8 blueprint)                 → S1
  M2  ikinci doldurucu (şablon + ham seviye)                 → S2
  M3  deger = ham seviye (motor okuması değil)               → S2
  M4  sahip olunmayana deger uydurulur                       → S4
  M5  sahip olunmayanın cümlesi boş                          → S4
  M6  hal hep DOLU                                           → S2
  M7  seviye: kuşanılı yerine en yüksek sahip kopya          → D2
  M8  adet 0 satır sahip sayılır                             → D3
  M9  kuşanım süzgecinden gameSlug 'lfa' düşer               → D7
  M10 katalogda yoksa ad koddan üretilir                     → D5
  M11 TR açıklama çevirisi düşer                             → D6
  M12 kontrolcü sarmalayıcıya meta ekler                     → D8
  M13 OMEGATSU taban 1.0'a döner (L+1)                       → S5
  M14 calculateItemStats minStats tabanını yok sayar         → S5
  M15 başka blueprint'e minStats eklenir                     → S6
  M16 motor değişir (OMEGATSU level + 1)                     → S5
  M17 rota yolu değişir                                      → S7
  M18 openapi level nullable değil                           → S8
  M19 openapi cumle.tr zorunlu değil                         → S8
KONTROL: K1 servis yorumu değişir · K2 openapi özeti değişir — yeşil KALMALI.
Koşum:  REDIS_URL=<kendi Redis> python3 tools/nobet/kunye_ucu_313_mutasyon.py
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
STATIK = "tests/sk/kunye-ucu-313.test.ts"
DB = "tests/kunye/kunye-lfa-ucu-313.test.ts"
LFA = F("src/features/items/kunye/kunye.lfa.ts")
BP = F("src/features/items/item.blueprint.ts")
MOTOR = F("src/features/lfa/lfa.service.ts")
KONTROLCU = F("src/features/user/item/kunye-lfa.controller.ts")
ROUTE = F("src/features/user/item/user.item.route.ts")

DEGER = "    deger: level === null ? null : b.deger,\n"
CUMLE = "    cumle: { en: b.cumleEN ?? '', tr: b.cumleTR ?? '' },\n"

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 LFA kümesi süzgeci düşer", LFA, "DAL_KAYDI[kod]?.dosya.startsWith(LFA_MOTOR_KLASORU),",
     "DAL_KAYDI[kod] !== undefined && LFA_MOTOR_KLASORU.length > 0,", STATIK, r"S1"),
    ("M2 ikinci doldurucu", LFA, CUMLE,
     "    cumle: { en: DAL_KAYDI[g.itemCode].sablonEN.replace('{n}', String(level ?? 0)), tr: b.cumleTR ?? '' },\n",
     STATIK, r"S2"),
    ("M3 deger = ham seviye", LFA, DEGER, "    deger: level,\n", STATIK, r"S2"),
    ("M4 sahipsize deger uydurulur", LFA, DEGER, "    deger: b.deger,\n", STATIK, r"S4"),
    ("M5 sahipsizin cümlesi boş", LFA, CUMLE,
     "    cumle: g.sahip ? { en: b.cumleEN ?? '', tr: b.cumleTR ?? '' } : { en: '', tr: '' },\n", STATIK, r"S4"),
    ("M6 hal hep DOLU", LFA, "    hal: b.hal === 'DOLU' ? 'DOLU' : 'UYUYAN',\n", "    hal: 'DOLU',\n", STATIK, r"S2"),
    ("M7 seviye kuşanılı yerine en yüksek", LFA, "level: kusaniliSeviye ?? sahipOlunan ?? null,",
     "level: sahipOlunan ?? kusaniliSeviye ?? null,", DB, r"D2"),
    ("M8 adet 0 sahip sayılır", LFA, "where: { userId, quantity: { gt: 0 }, item: { itemCode: { in: kodlar } } },",
     "where: { userId, quantity: { gte: 0 }, item: { itemCode: { in: kodlar } } },", DB, r"D3"),
    ("M9 kuşanım gameSlug düşer", LFA, "where: { userId, gameSlug: LFA_OYUN, userItem:",
     "where: { userId, userItem:", DB, r"D7"),
    ("M10 ad koddan üretilir", LFA, "katalog: katalogHaritasi.get(kod) ?? null,",
     "katalog: katalogHaritasi.get(kod) ?? { name: kod, description: '', imageUrl: '' },", DB, r"D5"),
    ("M11 TR açıklama düşer", LFA, "      if (tr.description) k.description = tr.description;",
     "      if (tr.description.length < 0) k.description = tr.description;", DB, r"D6"),
    ("M12 kontrolcü meta ekler", KONTROLCU, "res.status(200).json({ data });",
     "res.status(200).json({ data, meta: { toplam: data.length } });", DB, r"D8"),
    ("M13 OMEGATSU taban 1.0", BP, "    baseStats: { omegatsuMultiplier: 0 },",
     "    baseStats: { omegatsuMultiplier: 1.0 },", STATIK, r"S5"),
    ("M14 minStats yok sayılır", BP,
     "    finalStats[stat] = taban === undefined ? deger : Math.max(taban, deger);",
     "    finalStats[stat] = taban === undefined ? deger : deger;", STATIK, r"S5"),
    ("M15 başka blueprint'e minStats", BP,
     "    baseStats: { fireStackLimit: 0 },\n",
     "    baseStats: { fireStackLimit: 0 },\n    minStats: { fireStackLimit: 1 },\n", STATIK, r"S6"),
    ("M16 motor değişir", MOTOR, "effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level);",
     "effects.mugetsuMultiplier = Math.max(effects.mugetsuMultiplier, level + 1);", STATIK, r"S5"),
    ("M17 rota yolu değişir", ROUTE, "router.get('/kunye/lfa', getLfaKunyeHandler);",
     "router.get('/kunye-lfa', getLfaKunyeHandler);", STATIK, r"S7"),
    ("M18 openapi level nullable değil", ROUTE,
     "level: { type: integer, nullable: true, description: 'Motorun",
     "level: { type: integer, description: 'Motorun", STATIK, r"S8"),
    ("M19 openapi cumle.tr zorunlu değil", ROUTE,
     " *                         required: [en, tr]\n", " *                         required: [en]\n", STATIK, r"S8"),
    ("K1 KONTROL servis yorumu", LFA,
     "/** SAF — tek satır. Cümle `blok1Derle`den (ikinci doldurucu yok). */",
     "/** SAF — tek satır. Cümle `blok1Derle`'den gelir (ikinci doldurucu yok). */", DB, None),
    ("K2 KONTROL openapi özeti", ROUTE,
     "summary: LFA künyesi — her LFA eşyasının cümlesi, motorun okuduğu sayıyla",
     "summary: LFA künyesi — her LFA eşyasının cümlesi ve motorun okuduğu sayı", STATIK, None),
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
