"""ARCADE KAPSAMI · MUTASYON SINAVI (2026-10-01 · MAGAZA-2.0 §14.10 R3 · DERSLER KARAR 22)

Arcade havuzu ilan edilen coin kümesinin dışına çıkarsa ya da ⓘ'ye şirket adı
sızarsa nöbet bunu SÖYLEMELİ. Her mutasyon kararı bir yerden bozar ve KENDİ
testini kırmalıdır (kırılan testin adı denetlenir; "bir şey kırıldı" yetmez).

  M1  yayın listesi yalnız SIM'i eler (eski kural)      → K1 (arcade-kapsam)
  M1b aynı mutasyon, servis düzeyi                       → A13a/A14 (sk-arcade)
  M2  kapsam yüklemi hisse tokenını (…BUSDT) kabul eder  → K1
  M3  `havuzBul` kapsamı sormaz, yalnız SIM'e bakar      → K3
  M4  yayın kapısı (`arcade-yayini`) servisten ayrışır   → K2
  M5  ⓘ Arcade `urun`una şirket adı döner (EN)          → K4a info
  M6  ⓘ Arcade TR'ye şirket adı döner                   → K4a info-tr
  M7  başka bir ⓘ grubunda hisse adı (landing)          → K4b info
  M8  "Apple" giriş bağlamı dışında (terminal)          → K4b info
  M9  ⓘ havuz sayısı koddan ayrışır (12 → 16)           → K5
  M10 kapsam katmanı çıkarıcıdan sökülür                → sk_icerik_guard İ1
  M11 kapsam satırının `once`ı tutmaz (bayat)           → sk_icerik_guard İ1
  M12 eski tur satırı listeden çözülmeye kalkar          → A17 (sk-arcade, göç yok)
  M13 kapsamı ⓘ'de söyleyen sayfa metni bayatlar (TR)   → K5
  M14 hisse seans kuralı sökülür                         → A14 (kural yerinde)

KONTROL: yalnız yorum değişir — yeşil KALMALI.

Koşum:  SK_TEST_DB=<dilim_test_db> REDIS_DB=<n> python3 tools/nobet/arcade_kapsam_mutasyon.py [önek]
Karne:  tools/nobet/arcade-kapsam-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test`; değer OKUNMAZ,
        `dotenv -e` ile sürece verilir; `SK_TEST_DB` / `REDIS_DB` yalnız adı ve
        db numarasını değiştirir (`e_s_mutasyon.py` ile aynı yol).
"""
import os
import re
import signal
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "arcade-kapsam-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"

F = lambda yol: KOK / yol  # noqa: E731
KAPSAM = "tests/sk/arcade-kapsam.test.ts"
ARCADE = "tests/sk/sk-arcade.test.ts"
ICERIK = ["guard", "tools/nobet/sk_icerik_guard.py"]
CONFIG = F("src/features/sk-cekirdek/sk.config.ts")
KURAL = F("src/features/sk-arcade/arcade-tur.rules.ts")
SERVIS = F("src/features/sk-arcade/arcade.service.ts")
YAYIN = F("src/features/market/arcade-yayini.ts")
EN_ARCADE = F("src/content/sk/info/arcade.icerik.json")
TR_ARCADE = F("src/content/sk/info-tr/arcade.icerik.tr.json")

ESKI_LISTE = "ARCADE_POOLS.filter((p) => arcadeCoverageMarket(ARCADE_MARKET_BY_ID[p.market]))"
SIM_LISTE = "ARCADE_POOLS.filter((p) => !arcadeSimMarket(ARCADE_MARKET_BY_ID[p.market]))"

# (ad, dosya, eski, yeni, hedef [jest dosyaları | ["guard", yol]], kırılması beklenen test adı deseni)
MUTASYONLAR = [
    ("M1 yayın listesi yalnız SIM'i eler", CONFIG, ESKI_LISTE, SIM_LISTE, [KAPSAM], r"K1"),
    ("M1b aynı mutasyon · servis düzeyi", CONFIG, ESKI_LISTE, SIM_LISTE, [ARCADE], r"A13a|A14"),
    ("M2 kapsam yüklemi hisse tokenını kabul eder", CONFIG,
     "ILAN_EDILEN_COINLER.some((coin) => m.symbol === `${coin}USDT`)",
     "ILAN_EDILEN_COINLER.some((coin) => m.symbol === `${coin}USDT`) || m.symbol.endsWith('BUSDT')",
     [KAPSAM], r"K1"),
    ("M3 havuzBul kapsamı sormaz", KURAL,
     "  return p && pazarKapsamdaMi(p.market) ? p : null", "  return p && !pazarSimMi(p.market) ? p : null",
     [KAPSAM], r"K3"),
    ("M4 yayın kapısı ayrışır", YAYIN,
     "boolean => arcadeCoverageMarket(m);", "boolean => !m.symbol.startsWith('SIM:');", [KAPSAM], r"K2"),
    ("M5 ⓘ Arcade urun'a şirket adı döner (EN)", EN_ARCADE,
     "Binance for BTC, ETH, SOL, JUP and gold (PAXG); on-chain prices for KEYS and H2O.",
     "Binance for BTC, ETH, SOL, JUP, gold (PAXG), Apple and NVIDIA (bStocks); on-chain prices for KEYS and H2O.",
     [KAPSAM], r"K4a info "),
    ("M6 ⓘ Arcade TR'ye şirket adı döner", TR_ARCADE,
     "Tasarım, henüz oyunda değil: KEYS ve H2O sığ havuzlarda işlem görür.",
     "Tasarım, henüz oyunda değil: KEYS, H2O ve SpaceX sığ havuzlarda işlem görür.",
     [KAPSAM], r"K4a info-tr"),
    ("M7 başka ⓘ grubunda hisse adı (landing)", F("src/content/sk/info/landing.icerik.json"),
     "(BTC, ETH, SOL, JUP, PAXG for gold).", "(BTC, ETH, SOL, JUP, PAXG for gold, NVIDIA).",
     [KAPSAM], r"K4b info "),
    ("M8 Apple giriş bağlamı dışında (terminal)", F("src/content/sk/info/terminal.icerik.json"),
     "Binance stream for BTC, ETH, SOL, JUP and PAXG;", "Binance stream for BTC, ETH, SOL, JUP, PAXG and Apple;",
     [KAPSAM], r"K4b info "),
    ("M9 ⓘ havuz sayısı koddan ayrışır", EN_ARCADE,
     "On the game server: 12 pools on Binance markets", "On the game server: 16 pools on Binance markets",
     [KAPSAM], r"K5"),
    ("M10 kapsam katmanı çıkarıcıdan sökülür", F("tools/sk-icerik/cikar.mjs"),
     "  const kapsam = kapsamUygula(katalog);", "  const kapsam = { uygulanan: 0, bayat: [] };",
     ICERIK, r"İ1 TAZELİK"),
    ("M11 kapsam satırı bayat", F("tools/sk-icerik/kapsam.mjs"),
     "    once: 'Binance stream for BTC, ETH, SOL, JUP, PAXG and bStocks;",
     "    once: 'Binance stream for BTC, ETH, SOL, JUP, PAXG, bStocks;",
     ICERIK, r"kapsam satırı bayat"),
    ("M12 eski tur satırı listeden çözülmeye kalkar", SERVIS,
     "  const f = await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime());",
     "  if (!havuzBul(on.poolId)) return;\n  const f = await kaynak.olc(on.market as ArcadeMarketId, on.lockAt.getTime());",
     [ARCADE], r"A17"),
    ("M13 TR havuz sayısı bayatlar", TR_ARCADE,
     "Bugün 12 havuz:", "Bugün 16 havuz:", [KAPSAM], r"K5"),
    ("M14 hisse seans kuralı sökülür", KURAL,
     "  if (!arcadeDesignMarket(pool.market).stock) return true\n", "  return true\n", [ARCADE], r"A14"),
]
KONTROL = ("K0 kontrol: yalnız yorum", CONFIG,
           "// COVERAGE (2026-10-01", "// COVERAGE · kontrol (2026-10-01", [KAPSAM], None)


def kabuk_onu() -> str:
    parca = []
    if os.environ.get("SK_TEST_DB"):
        parca.append('export DATABASE_URL=$(printf %s "$DATABASE_URL" | sed -E "s#/[^/?]+(\\?|$)#/$SK_TEST_DB\\1#");')
    if os.environ.get("REDIS_DB"):
        # `\\$#`: çıplak `$#` kabukta "argüman sayısı"na genişler, ifade bozulur ve REDIS_URL BOŞ
        # kalır → istemci varsayılan 6379'a gider (2026-10-01 ilk koşuda ölçüldü; e_s_mutasyon'da da var).
        parca.append('export REDIS_URL=$(printf %s "$REDIS_URL" | sed -E "s#(redis://[^/]+)(/[0-9]+)?\\$#\\1/$REDIS_DB#");')
        parca.append('case "$REDIS_URL" in redis://*/"$REDIS_DB") ;; *) echo "REDIS_URL kurulamadı" >&2; exit 3 ;; esac;')
    return " ".join(parca)


def kos(hedef: list[str]) -> tuple[str, str]:
    if hedef[0] == "guard":
        p = subprocess.run([sys.executable, hedef[1]], cwd=KOK, capture_output=True, text=True, timeout=SURE_SINIRI_SN)
        return ("YESIL" if p.returncode == 0 else "KIRMIZI"), p.stdout + p.stderr
    komut = f'{kabuk_onu()} node ./node_modules/jest/bin/jest.js {" ".join(hedef)} --forceExit --runInBand'
    p = subprocess.Popen(["npx", "dotenv", "-e", str(ENV), "--", "sh", "-c", komut], cwd=KOK,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True)
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        return "ZAMAN_ASIMI (muhtemelen DERLENMİYOR)", ""
    c = re.sub(r"\x1b\[[0-9;]*m", "", cikti or "")
    # Derlenmeyen mutasyon kanıt değildir ("Tests: 0 total" bir körlüktür).
    if "Tests:" not in c or "Test suite failed to run" in c:
        return "DERLENMEDI", c[-300:].replace("\n", " ")
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), c


def uygula(m) -> tuple[str, str]:
    ad, dosya, eski, yeni, hedef, desen = m
    asil = dosya.read_text(encoding="utf-8")
    if asil.count(eski) != 1:
        return "ÇAPA TUTMADI", f"{asil.count(eski)} eşleşme"
    dosya.write_text(asil.replace(eski, yeni, 1), encoding="utf-8")
    try:
        durum, cikti = kos(hedef)
    finally:
        dosya.write_text(asil, encoding="utf-8")
    if desen is None:
        return ("GEÇTİ" if durum == "YESIL" else f"KONTROL {durum}"), ""
    if durum != "KIRMIZI":
        return f"KAÇTI ({durum})", cikti[-200:] if durum.startswith("DERLEN") else ""
    kirilan = [l.strip() for l in cikti.splitlines()
               if l.strip().startswith("✕") or l.strip().startswith("●") or "İ1 TAZELİK" in l]
    tuttu = any(re.search(desen, l) for l in kirilan)
    return ("YAKALANDI" if tuttu else "YANLIŞ TEST KIRILDI"), " | ".join(kirilan[:3])


def main() -> int:
    onek = sys.argv[1] if len(sys.argv) > 1 else ""
    secim = [m for m in MUTASYONLAR if m[0].startswith(onek)] + [KONTROL]
    satirlar, kotu = [], 0
    # M0 — dokunulmamış ağaçta her hedef YEŞİL olmalı; değilse mutasyonlar anlamsız (körlük ≠ kırmızı).
    for hedef in sorted({tuple(m[4]) for m in secim}):
        durum, cikti = kos(list(hedef))
        satir = f"{'✅' if durum == 'YESIL' else '🔴'} M0 dokunulmamış ağaç · {' '.join(hedef)} → {durum}"
        print(satir, flush=True)
        satirlar.append(satir)
        if durum != "YESIL":
            KARNE.write_text("ARCADE KAPSAMI · MUTASYON KARNESİ (2026-10-01)\n\n" + "\n".join(satirlar)
                             + "\n\n🔴 M0 YEŞİL DEĞİL — sınav durduruldu\n" + cikti[-600:] + "\n", encoding="utf-8")
            return 1
    m0 = len(satirlar)
    for m in secim:
        sonuc, ayrinti = uygula(m)
        iyi = sonuc in ("YAKALANDI", "GEÇTİ")
        kotu += 0 if iyi else 1
        satir = f"{'✅' if iyi else '🔴'} {m[0]} → {sonuc}" + (f"  [{ayrinti[:300]}]" if ayrinti else "")
        print(satir, flush=True)
        satirlar.append(satir)
    yakalanan = sum(1 for s in satirlar[m0:-1] if s.startswith("✅"))
    ozet = (f"{yakalanan}/{len(secim) - 1} mutasyon kendi testini kırdı · kontrol "
            f"{'yeşil' if satirlar[-1].startswith('✅') else 'KIRMIZI'}")
    KARNE.write_text(
        "ARCADE KAPSAMI · MUTASYON KARNESİ (2026-10-01)\n\n" + "\n".join(satirlar + ["", ozet, ""]),
        encoding="utf-8",
    )
    print(ozet)
    return 1 if kotu else 0


if __name__ == "__main__":
    raise SystemExit(main())
