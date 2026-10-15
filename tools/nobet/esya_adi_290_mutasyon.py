"""EŞYA ADI · MUTASYON SINAVI (Blok 290, 2026-10-15 · KARAR 105 — DERSLER satır 290)
Pack DTO satırı katalog adını taşımazsa, ad uydurulursa, eski alan düşerse, rozet adı koddan
kurulursa ya da seed'e eski ad dönerse nöbet bunu SÖYLEMELİ. Her mutasyon KENDİ testini kırmalıdır
(kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).
  M1  katalog satırına ad eklenmez                         → P1
  M2  katalogda olmayan koda ad uydurulur (kod döner)        → P2
  M3  satır yeniden kurulur, eski alan (quantity) düşer      → P1
  M4  founder teklifi ad taşımaz                            → P4
  M5  rozet adı yine koddan                                 → P5
  M6  rozet kaynağına ham kalıp döner                       → S4
  M7  start.ts'e "Refinement Boost Scroll" döner             → S1
  M8  item.seed.json "RefineMaster" döner                    → S2
  M9  migrate-items "FireMaster" döner                       → S2
  M10 master-items "Copy Scroll" başka biçim                 → S3
  M11 katalog select'ine alan eklenir (RN aynası kırılır)    → S5
KONTROL: K1 yardımcı yorumu değişir · K2 seed tarihçe yorumuna bitişik ad eklenir — yeşil KALMALI.
Koşum:  DATABASE_URL=<…_test> REDIS_URL=<kendi Redis> python3 tools/nobet/esya_adi_290_mutasyon.py
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır (DB testi P1–P5 gerçek DB + Redis ister).
"""
import hashlib
import os
import re
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
STATIK = "tests/sk/esya-adi-290.test.ts"
DB = "tests/purchase/paket-esya-adi-290.test.ts"
KONTROLCU = F("src/features/purchase/purchase.controller.ts")
YARDIMCI = F("src/features/items/esya-adi.ts")
TEKLIF = F("src/features/store-offer/store-offer.service.ts")
ROZET = F("src/features/lfa/badge/badge.service.ts")
START = F("src/seed/start.ts")
JSON_SEED = F("src/seed/item.seed.json")
MIGRATE = F("src/scripts/migrate-items.ts")
MASTER = F("src/seed/master-items.seed.ts")

# (ad, dosya, eski, yeni, hedef test, kırılması beklenen test deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 katalog satırına ad eklenmez", KONTROLCU,
     "itemsJson: paketSatirlarinaAd(p.itemsJson, adlar) }))",
     "itemsJson: paketSatirlarinaAd(p.itemsJson, adlar) && p.itemsJson }))", DB, r"P1"),
    ("M2 olmayan koda ad uydurulur", YARDIMCI,
     "name: adlar.get(kod) ?? null };", "name: adlar.get(kod) ?? kod };", DB, r"P2"),
    ("M3 eski alan düşer", YARDIMCI,
     "return { ...(satir as Record<string, unknown>), name: adlar.get(kod) ?? null };",
     "return { itemCode: kod, level: 0, name: adlar.get(kod) ?? null };", DB, r"P1"),
    ("M4 founder ad taşımaz", TEKLIF,
     "items: paketSatirlarinaAd(pack.itemsJson ?? [], await esyaAdlari(paketKodlari(pack.itemsJson))),",
     "items: (await esyaAdlari(paketKodlari(pack.itemsJson))).size >= 0 ? (pack.itemsJson ?? []) : paketSatirlarinaAd(null, new Map()),",
     DB, r"P4"),
    ("M5 rozet adı koddan", ROZET,
     "displayName: `${pasifAdi} Badge`,", "displayName: `${pasif} Badge`,", DB, r"P5"),
    ("M6 rozet ham kalıbı", ROZET,
     "displayName: `${pasifAdi} Badge`,", "displayName: `${slot.selectedPassive} Badge`,", STATIK, r"S4"),
    ("M7 start.ts Refinement Boost Scroll", START,
     "      name: 'Boost Scroll',\n", "      name: 'Refinement Boost Scroll',\n", STATIK, r"S1"),
    ("M8 item.seed.json RefineMaster", JSON_SEED,
     '"name": "Refine Master",', '"name": "RefineMaster",', STATIK, r"S2"),
    ("M9 migrate-items FireMaster", MIGRATE,
     "name: 'Fire Master'", "name: 'FireMaster'", STATIK, r"S2"),
    ("M10 master-items Copy Scroll biçimi", MASTER,
     "      name: 'Copy Scroll',\n", "      name: 'Copy Scrolls',\n", STATIK, r"S3"),
    ("M11 katalog select'e alan", KONTROLCU,
     "gold: true, itemsJson: true, founderWindowHours: true,",
     "gold: true, itemsJson: true, founderWindowHours: true, priceUsd: true,", STATIK, r"S5"),
    ("K1 KONTROL yardımcı yorumu", YARDIMCI,
     "/** Kod → katalog adı (DB `Item.name`). Boş girdide sorgu atılmaz. */",
     "/** (yorum) Kod → katalog adı (DB `Item.name`). Boş girdide sorgu atılmaz. */", STATIK, None),
    ("K2 KONTROL tarihçe yorumu", MASTER,
     "// 2026-08-12 — GÖRÜNEN AD DÜZELTİLDİ: 'AtackMaster' → 'Attack Master'.",
     "// 2026-08-12 — GÖRÜNEN AD DÜZELTİLDİ: 'AtackMaster' (FireMaster) → 'Attack Master'.", STATIK, None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef: str) -> tuple[int, str]:
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(), stdin=subprocess.DEVNULL,
    )
    return r.returncode, r.stdout + r.stderr


def kirilan(cikti: str) -> list[str]:
    return [s.strip() for s in cikti.splitlines() if s.strip().startswith(("✕", "●"))]


def calis() -> int:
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
            print(f"{'✅ yeşil kaldı' if ok else '🔴 YANLIŞ KIRMIZI'} · {ad}")
        else:
            satirlar = kirilan(cikti)
            ok = rc != 0 and any(re.search(desen, s) for s in satirlar)
            print(f"{'🔴 yakalandı' if ok else '🟢 KAÇTI'} · {ad} ({desen}) {'' if ok else satirlar[:3]}")
        kotu += 0 if ok else 1
    rc1, _ = kos(STATIK)
    rc2, _ = kos(DB)
    print(f"{len(MUTASYONLAR) - kotu}/{len(MUTASYONLAR)} · geri alma sonrası {'✅' if rc1 == rc2 == 0 else '🔴'}")
    return 1 if kotu or rc1 or rc2 else 0


if __name__ == "__main__":
    sys.exit(calis())
