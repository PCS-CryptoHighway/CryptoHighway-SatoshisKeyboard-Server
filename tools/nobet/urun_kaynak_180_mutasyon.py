"""SOR-J · MUTASYON SINAVI (Blok 180, 2026-10-10 · DERSLER KARAR 22 c · 90)
ⓘ ürün satırı okunmayan kaynağı adlandırırsa, terminal.feed yedek kaynağa düşüş
iddia ederse ya da kod ile metin ayrışırsa nöbet bunu SÖYLEMELİ. Her mutasyon
KENDİ testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).
  M1  terminal.feed urun'a Jupiter döner (EN)              → U2
  M2  landing.price urun'a yedek kaynak iddiası döner      → U2
  M3  sözlüğe okunmayan kaynağı koruyan dataSource döner   → U3
  M4  TR denge Jupiter'e döner                             → U4
  M5  EN denge OFFLINE davranışını söylemez                → U4
  M6  TAZE_MS 5 s → 8 s (metin 5 s kalır)                  → U4
  M7  terminal.service PRICE_OFFLINE atmaz                 → U5
  M8  terminal.fiyat yedek fiyat kaynağını içe alır        → U5
  M9  Binance websocket adresi koddan kalkar               → U1
  M10 sunucu koduna Jupiter adresi girer                   → U1
  M11 SOR-J katmanı çıkarıcıdan sökülür                    → sk_icerik_guard İ1
  M12 SOR-J satırının `once`ı tutmaz (bayat)               → sk_icerik_guard İ1
KONTROL: yalnız yorum değişir — yeşil KALMALI (K1 kod yorumu · K2 katman yorumu).
Koşum:  DATABASE_URL=<…_test> REDIS_URL=<kendi Redis'in> python3 tools/nobet/urun_kaynak_180_mutasyon.py
Ortam:  `.env.test` OKUNMAZ; jest süreç ortamını kullanır (test DB kilidi `_test` adı ister).
"""
import hashlib
import os
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
F = lambda yol: KOK / yol  # noqa: E731
TEST = "tests/sk/urun-kaynak-180.test.ts"
ICERIK = ["guard", "tools/nobet/sk_icerik_guard.py"]
EN_TERM = F("src/content/sk/info/terminal.icerik.json")
EN_LAND = F("src/content/sk/info/landing.icerik.json")
TR_TERM = F("src/content/sk/info-tr/terminal.icerik.tr.json")
SOZLUK = F("src/content/sk/marka/sozluk.json")
TAZE = F("src/features/sk-onboarding/strike.fiyat.ts")
SERVIS = F("src/features/sk-terminal/terminal.service.ts")
FIYAT = F("src/features/sk-terminal/terminal.fiyat.ts")
BINANCE = F("src/features/market/binance.service.ts")
PIYASA = F("src/features/market/market.service.ts")
CIKAR = F("tools/sk-icerik/cikar.mjs")
KATMAN = F("tools/sk-icerik/urun-kaynak.mjs")

# (ad, dosya, eski, yeni, hedef [jest dosyası | ["guard", yol]], kırılması beklenen test adı deseni | None = kontrol)
MUTASYONLAR = [
    ("M1 terminal.feed urun'a Jupiter döner", EN_TERM,
     "KEYS, H2O and long-tail tokens are planned from a swap router. If no Binance trade",
     "KEYS, H2O and long-tail tokens from Jupiter. If no Binance trade", TEST, r"U2"),
    ("M2 landing.price yedek kaynak iddiası", EN_LAND,
     "When Binance drops, the price shows OFFLINE: there is no fallback source.",
     "When Binance drops, prices fall back to a swap router.", TEST, r"U2"),
    ("M3 sözlükte okunmayanı koruyan dataSource", SOZLUK,
     '"koru": {\n  "en": {\n',
     '"koru": {\n  "en": {\n   "token.card.urun": {\n    "neden": "dataSource",\n    "izin": [\n     "Jupiter Tokens API"\n    ]\n   },\n',
     TEST, r"U3"),
    ("M4 TR denge Jupiter'e döner", TR_TERM,
     "Binance 5 saniye sessiz kalırsa fiyat ÇEVRİMDIŞI görünür ve işlem bekler: yedek kaynak yoktur.",
     "Jupiter fiyatları birkaç saniyede bir güncellenir ve trafik büyüdükçe ücretsiz plan yetişemeyebilir.",
     TEST, r"U4"),
    ("M5 EN denge OFFLINE'ı söylemez", EN_TERM,
     "If Binance goes quiet for 5 seconds, the price shows OFFLINE and trading waits: there is no backup source.",
     "If Binance goes quiet for 5 seconds, prices may lag.", TEST, r"U4"),
    ("M6 TAZE_MS 5 s → 8 s", TAZE, "export const TAZE_MS = 5_000;", "export const TAZE_MS = 8_000;", TEST, r"U4"),
    ("M7 PRICE_OFFLINE atılmaz", SERVIS,
     "istemciHatasi(409, `Live ${m} price is not available`, { marketId: m }, 'PRICE_OFFLINE');",
     "istemciHatasi(409, `Live ${m} price is not available`, { marketId: m }, 'PRICE_STALE');", TEST, r"U5"),
    ("M8 yedek fiyat kaynağı içe alınır", FIYAT,
     "import redisClient from '../../core/config/redis';",
     "import redisClient from '../../core/config/redis';\nexport const YEDEK_KAYNAK = 'grid-feed';", TEST, r"U5"),
    ("M9 Binance websocket adresi kalkar", BINANCE,
     "const BINANCE_WS_URL = 'wss://stream.binance.com:9443", "const BINANCE_WS_URL = 'wss://stream.example.com:9443",
     TEST, r"U1"),
    ("M10 koda Jupiter adresi girer", PIYASA,
     "const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';",
     "const COINGECKO_BASE = 'https://api.coingecko.com/api/v3';\nexport const YEDEK_FIYAT = 'https://lite-api.jup.ag/price/v3';",
     TEST, r"U1"),
    ("M11 SOR-J katmanı sökülür", CIKAR,
     "  const kaynak = kaynakUygula(katalog);", "  const kaynak = { uygulanan: 0, bayat: [] };", ICERIK, r"İ1"),
    ("M12 SOR-J once tutmaz", KATMAN,
     "    once: 'Jupiter Tokens API and on-chain pools.',", "    once: 'Jupiter Tokens API and on-chain pool.',",
     ICERIK, r"İ1"),
    ("K1 KONTROL kod yorumunda Jupiter", FIYAT,
     "import redisClient from '../../core/config/redis';",
     "// Jupiter okunmaz (SOR-J); yedek kaynak yok.\nimport redisClient from '../../core/config/redis';", TEST, None),
    ("K2 KONTROL katman yorumu değişir", KATMAN,
     "/** Katalogdaki `urun` satırlarına SOR-J kararını uygular.",
     "/** (yorum) Katalogdaki `urun` satırlarına SOR-J kararını uygular.", ICERIK, None),
]


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def kos(hedef) -> tuple[int, str]:
    if isinstance(hedef, list) and hedef[0] == "guard":
        r = subprocess.run([sys.executable, str(KOK / hedef[1])], cwd=KOK, capture_output=True, text=True)
        return r.returncode, r.stdout + r.stderr
    r = subprocess.run(
        ["node", "--max-old-space-size=4096", "./node_modules/jest/bin/jest.js", hedef, "--verbose"],
        cwd=KOK, capture_output=True, text=True, env=os.environ.copy(),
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
            import re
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
