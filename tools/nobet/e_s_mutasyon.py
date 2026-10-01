"""M1-E · E-S · MUTASYON SINAVI (Server `sk-e`, 2026-09-28)

Her mutasyon bir E-S kararını bozar ve KENDİ testini (ya da tsc'yi) kırmalıdır;
kırılan testin adı denetlenir ("bir şey kırıldı" yetmez). KONTROL: yalnız yorum
değişir — yeşil KALMALI.

Koşum:  SK_TEST_DB=<dilim_test_db> REDIS_DB=<n> python3 tools/nobet/e_s_mutasyon.py [önek]
        (önek verilirse yalnız adı onunla başlayan mutasyonlar koşar: ör. "P")
Karne:  tools/nobet/e-s-mutasyon-karnesi.txt
Ortam:  `.env.test` depoda yoksa (worktree) `../Server/.env.test`; değer OKUNMAZ,
        `dotenv -e` ile sürece verilir. `SK_TEST_DB` verilirse DATABASE_URL'de
        YALNIZ veritabanı adı, `REDIS_DB` verilirse REDIS_URL'de yalnız db no
        değiştirilir (ORKESTRA.md › "Dilim test DB'sinde jest").
"""
import os
import re
import signal
import subprocess
import sys
from pathlib import Path

KOK = Path(__file__).resolve().parents[2]
KARNE = Path(__file__).resolve().parent / "e-s-mutasyon-karnesi.txt"
SURE_SINIRI_SN = 420
ENV = KOK / ".env.test" if (KOK / ".env.test").exists() else KOK.parent / "Server/.env.test"

F = lambda yol: KOK / yol  # noqa: E731

# (ad, dosya, eski, yeni, koşulacak ["tsc"] ya da suite listesi, kırılması beklenen test adı deseni)
MUTASYONLAR = [
    ("P1 akıştan paxgusdt düşer", F("src/features/market/binance.service.ts"),
     "/paxgusdt@trade'", "'", ["tests/market/coin-kapsami.test.ts", "tests/market/paxg-akisi.test.ts"],
     r"CANLI FİYAT AKIŞI|A1"),
    ("P2 PAXG'ye yedek fiyat yazılır", F("src/features/leverage/data-provider/grid-feed.service.ts"),
     "  solana: 140,\n", "  solana: 140,\n  'pax-gold': 2000,\n",
     ["tests/market/coin-kapsami.test.ts", "tests/market/paxg-akisi.test.ts"], r"yedek fiyat|OFFLINE"),
    ("P3 MARKET dolumu yalnız FALLBACK'i reddeder", F("src/features/leverage/deployment/deployment.service.ts"),
     "quoted.source !== 'PROXY'", "quoted.source === 'FALLBACK'",
     ["tests/leverage/fallback-price-guard.test.ts"], r"OFFLINE künyesinde"),
    ("P4 Binance haritasından PAXGUSDT düşer", F("src/features/market/binance.service.ts"),
     "  PAXGUSDT: { coin: 'pax-gold', symbol: 'PAXG' },\n", "",
     ["tests/market/paxg-akisi.test.ts"], r"A1"),
    ("P5 işçi OFFLINE'ı fiyat sanır", F("src/workers/activeMission.worker.ts"),
     "quoted.source !== 'PROXY'", "quoted.source === 'FALLBACK'", ["tsc"], r"activeMission\.worker\.ts"),
    ("P6 feragat PAXG'yi saymaz", F("src/features/app/disclaimer.config.ts"),
     "BTC, ETH, SOL, JUP and PAXG", "BTC, ETH, SOL and JUP",
     ["tests/market/coin-kapsami.test.ts"], r"UYUM METİNLERİ"),
    ("P7 Pro listesi Classic'i düşürür (add-only)", F("src/features/market/coin-kapsami.ts"),
     "[...CLASSIC_COINLER, 'PAXG']", "['BTC', 'ETH', 'PAXG']",
     ["tests/market/paxg-akisi.test.ts"], r"A3|add-only"),
    ("C1 resmi alım Gold düşmez", F("src/features/caravan/official/caravan-official.service.ts"),
     "    await consumeUserItemByCode(tx, userId, 'GOLD', gold);\n", "",
     ["tests/caravan/caravan-official.test.ts"], r"Gold düşer|yetersiz Gold"),
    ("C2 aynı anahtar ikinci kez öder (replay yok)", F("src/features/caravan/official/caravan-official.service.ts"),
     "    if (iz.replayed) {", "    if (iz.replayed && Date.now() < 0) {",
     ["tests/caravan/caravan-official.test.ts"], r"ikinci kez Gold ALMAZ|CLIENT_KEY_REUSED"),
    ("C3 resmi eşya nakit kökenli (satılamaz) doğar", F("src/features/caravan/official/caravan-official.service.ts"),
     "adet, 0, 'EARNED', 'PURCHASED_GOLD'", "adet, 0, 'PURCHASE', 'PURCHASED_GOLD'",
     ["tests/caravan/caravan-official.test.ts"], r"Gold düşer|SELL emri"),
    ("C4 doktrin fiyatı tohumdan kayar", F("src/features/caravan/official/caravan-official.katalog.ts"),
     "  TETSU_ANVIL: 25_000,", "  TETSU_ANVIL: 26_000,",
     ["tests/caravan/caravan-official.test.ts"], r"tohumla BİREBİR|liste"),
    ("C5 çözülmeyen katalog satırı gizlenir", F("src/features/caravan/official/caravan-official.service.ts"),
     "      unavailable.push(s.itemCode);\n", "",
     ["tests/caravan/caravan-official.test.ts"], r"çözülmeyen söylenir"),
    ("C6 tohum yeniden vendor emri kurar", F("scripts/seed-tetsu-line.ts"),
     "    console.log(`  ${RESMI_ROZET} @", "    await prisma.marketDeployment.count({ where: { userId: 'system_caravan_trader' } });\n    console.log(`  ${RESMI_ROZET} @",
     ["tests/caravan/caravan-official.test.ts"], r"caravan_trader"),
    ("D1 $→coin yukarı yuvarlanır", F("src/features/market/coin-birimi.ts"),
     ".div(fiyat).floor();", ".div(fiyat).ceil();",
     ["tests/market/coin-birimi.test.ts"], r"AŞAĞI"),
    ("D2 9. hane sessizce kırpılır", F("src/features/market/coin-birimi.ts"),
     "  if (kesir.length > COIN_ONDALIK) {", "  if (kesir.length > COIN_ONDALIK + 9) {",
     ["tests/market/coin-birimi.test.ts"], r"COIN_PRECISION"),
    ("D3 int4 tavanı denetlenmez", F("src/features/market/coin-birimi.ts"),
     "  if (taban > SATIR_TAVANI) {", "  if (taban > SATIR_TAVANI * 1000n) {",
     ["tests/market/coin-birimi.test.ts"], r"tavan|SIĞMAZ"),
    ("D4 ölçek coin başına değişir (1e6)", F("src/features/market/coin-birimi.ts"),
     "export const COIN_UNIT_SCALE = 100_000_000n;", "export const COIN_UNIT_SCALE = 1_000_000n;",
     ["tests/market/coin-birimi.test.ts"], r"tek sabit|→"),
    # KARAR 25 (sk-coins, T8): depolama BigInt'e geçti; üçü de T3 vektörlerini kırmalı.
    ("E1 tavan int4'e geri çekilir", F("src/features/market/coin-birimi.ts"),
     "export const SATIR_TAVANI = 9_223_372_036_854_775_807n;", "export const SATIR_TAVANI = 2_147_483_647n;",
     ["tests/market/coin-birimi.test.ts"], r"BIGINT tavanı|SIĞAR|birebir"),
    ("E2 satirMiktari Number()'dan geçer (2^53 üstü kayıp)", F("src/features/market/coin-birimi.ts"),
     "  return taban;\n}", "  return BigInt(Number(taban));\n}",
     ["tests/market/coin-birimi.test.ts"], r"birebir|bigint döner"),
    ("E3 dolum tutarı kuruşa AŞAĞI", F("src/features/market/coin-birimi.ts"),
     "toDecimalPlaces(2, Decimal.ROUND_UP)", "toDecimalPlaces(2, Decimal.ROUND_DOWN)",
     ["tests/market/coin-birimi.test.ts"], r"kuruşa YUKARI"),
    ("E4 göç eski sütunu genişletir (ALTER COLUMN)", F("prisma/migrations/20260928224700_coin_qty_e8/migration.sql"),
     "SET lock_timeout = '5s';", "SET lock_timeout = '5s';\nALTER TABLE \"UserItem\" ALTER COLUMN \"quantity\" TYPE BIGINT;",
     ["tests/sk/sk-terminal-adapter.test.ts"], r"T1c"),
    ("S1 yayın kapısı her piyasayı canlı sayar", F("src/features/market/arcade-yayini.ts"),
     "boolean => arcadeCoverageMarket(m);", "boolean => m.symbol.length > 0;",
     ["tests/sk/sim-yayin-disi.test.ts"], r"S1|S2"),
    # KARAR 27 (a) Kasa takası (sk-coins-kasa): her biri `tests/marketplace/coin-kasa.test.ts`i kırmalı.
    ("V1 Kasa ücreti sıfırlanır", F("src/features/marketplace/coin-kasa.ts"),
     "export const KASA_UCRET_BPS = 10;", "export const KASA_UCRET_BPS = 0;",
     ["tests/marketplace/coin-kasa.test.ts"], r"ücret|fee"),
    ("V2 Kasa'ya yedek fiyat eklenir (OFFLINE'da işlem)", F("src/features/marketplace/coin-kasa.ts"),
     "    const tik = await kaynak.olc(sembol, t);\n", "    const tik = (await kaynak.olc(sembol, t)) ?? { price: 100_000, at: t };\n",
     ["tests/marketplace/coin-kasa.test.ts"], r"OFFLINE|yedek|tik"),
    ("V3 Kasa emir defterine yazar", F("src/features/marketplace/coin-kasa.ts"),
     "    logger.info('marketplace.coin.vault.trade', {",
     "    await tx.marketDeployment.create({ data: { userId, techNetworkId: (await coinAgi(tx, sembol)).agId, side: girdi.side, type: 'MARKET', status: 'OPEN', price: kayit.priceP1x, quantity: 0, filledQuantity: 0, remainingQty: 0, quantityE8: taban, filledQuantityE8: 0n, remainingQtyE8: taban } });\n    logger.info('marketplace.coin.vault.trade', {",
     ["tests/marketplace/coin-kasa.test.ts"], r"emir defterine|MarketDeployment"),
    ("V4 SELL yuvarlaması oyuncu lehine (yukarı)", F("src/features/marketplace/coin-kasa.ts"),
     "  const net = exactP1x.mul(new Decimal(1).minus(UCRET_CARPANI)).toDecimalPlaces(0, Decimal.ROUND_DOWN);",
     "  const net = exactP1x.mul(new Decimal(1).minus(UCRET_CARPANI)).toDecimalPlaces(0, Decimal.ROUND_UP);",
     ["tests/marketplace/coin-kasa.test.ts"], r"SELL|aşağı|ALEYHİNE"),
    ("V5 tekrar anahtarı ikinci kez öder", F("src/features/marketplace/coin-kasa.ts"),
     "    if (onceki) {", "    if (onceki && Date.now() < 0) {",
     ["tests/marketplace/coin-kasa.test.ts"], r"tekrar|replay|anahtar"),
    ("V6 asgari 5 $ eşiği kalkar", F("src/features/marketplace/coin-kasa.ts"),
     "export const KASA_ASGARI_P1X = ASGARI_EMIR_P1X;", "export const KASA_ASGARI_P1X = 0;",
     ["tests/marketplace/coin-kasa.test.ts"], r"asgari|5 \$"),
    ("V7 Kasa bayrağı açık doğar", F("src/features/configuration/feature-flag.service.ts"),
     "'SK COINS Kasa (Vault) takası (/marketplace/coins/vault: trade · history) — KAPALI DOĞAR. '",
     "'SK COINS Kasa (Vault) takası (/marketplace/coins/vault: trade · history). '",
     ["tests/marketplace/coin-kasa.test.ts", "tests/sk/sk-bayrak-kapisi.test.ts"], r"KAPALI|kapalı"),
    ("V8 göç donduran trigger'ı ALTER ile geçer", F("prisma/migrations/20260929050000_coin_kasa/migration.sql"),
     "SET lock_timeout = '5s';", "SET lock_timeout = '5s';\nALTER TABLE \"UserItem\" ALTER COLUMN \"quantity\" TYPE BIGINT;",
     ["tests/sk/sk-terminal-adapter.test.ts"], r"T1c"),
    ("S2 bir uç tasarım tablosunu doğrudan okur", F("src/features/sk-onboarding/arcade-tur.rules.ts"),
     "import { DEMO, type ArcadeMarketId } from '../sk-cekirdek/sk.config'",
     "import { DEMO, ARCADE_MARKETS, type ArcadeMarketId } from '../sk-cekirdek/sk.config'\nexport const _TUM_PIYASALAR = ARCADE_MARKETS",
     ["tests/sk/sim-yayin-disi.test.ts"], r"S3"),
    # KARAR 27 (b) — asgari emir (dal `sk-coins-asgari`, 2026-09-29)
    ("A1 asgari eşik 0'a çekilir", F("src/features/marketplace/coin-emri.ts"),
     "export const ASGARI_EMIR_P1X = 500;", "export const ASGARI_EMIR_P1X = 0;",
     ["tests/marketplace/coin-rayi.test.ts"], r"4,99 \$|toz dolum|CANLI fiyatla"),
    ("A2 adım katı denetimi kalkar", F("src/features/marketplace/coin-emri.ts"),
     "  if (taban % adim !== 0n) {", "  if (taban % adim !== 0n && adim < 0n) {",
     ["tests/marketplace/coin-rayi.test.ts"], r"adım dışı"),
    ("A3 tik yoksa eşik atlanır (yedek fiyat)", F("src/features/marketplace/coin-emri.ts"),
     "  const tik = await kaynak.olc(sembol as IlanEdilenCoin, t);",
     "  const tik = (await kaynak.olc(sembol as IlanEdilenCoin, t)) ?? { price: 100_000, at: t };",
     ["tests/marketplace/coin-rayi.test.ts"], r"PRICE_OFFLINE"),
    ("A4 tohum adımı 1 sat'a döner", F("src/seed/coin-esyalari.seed.ts"),
     "        minQuantityE8: COIN_ADIMI_E8[sembol],\n", "        minQuantityE8: 1n,\n",
     ["tests/market/coin-esyalari-seed.test.ts"], r"G3 — coin eşyaları tohumu|beş coin"),
]
KONTROL = ("K0 kontrol: yalnız yorum", F("src/features/market/coin-kapsami.ts"),
           "PRO (ActiveMission) PİYASA LİSTESİ", "PRO (ActiveMission) PİYASA LİSTESİ ·",
           ["tests/market/paxg-akisi.test.ts", "tests/market/coin-kapsami.test.ts"], None)


def ortam() -> dict:
    e = dict(os.environ)
    return e


def kabuk_onu() -> str:
    parca = []
    if os.environ.get("SK_TEST_DB"):
        parca.append('export DATABASE_URL=$(printf %s "$DATABASE_URL" | sed -E "s#/[^/?]+(\\?|$)#/$SK_TEST_DB\\1#");')
    if os.environ.get("REDIS_DB"):
        # `\\$#`: çıplak `$#` kabukta "argüman sayısı"na genişler; ifade bozulur, REDIS_URL BOŞ kalır ve
        # istemci varsayılan 6379'a gider (2026-10-01 `arcade_kapsam_mutasyon` ilk koşusunda ölçüldü).
        parca.append('export REDIS_URL=$(printf %s "$REDIS_URL" | sed -E "s#(redis://[^/]+)(/[0-9]+)?\\$#\\1/$REDIS_DB#");')
        parca.append('case "$REDIS_URL" in redis://*/"$REDIS_DB") ;; *) echo "REDIS_URL kurulamadı" >&2; exit 3 ;; esac;')
    parca.append("export SECRETS_DIR=${SECRETS_DIR:-../Server/secrets};")
    return " ".join(parca)


def kos(hedef: list[str]) -> tuple[str, str]:
    if hedef == ["tsc"]:
        p = subprocess.run(["npx", "tsc", "--noEmit", "-p", "tsconfig.json"], cwd=KOK,
                           capture_output=True, text=True, timeout=SURE_SINIRI_SN)
        return ("YESIL" if p.returncode == 0 else "KIRMIZI"), p.stdout + p.stderr
    komut = f'{kabuk_onu()} node ./node_modules/jest/bin/jest.js {" ".join(hedef)} --forceExit --runInBand'
    p = subprocess.Popen(["npx", "dotenv", "-e", str(ENV), "--", "sh", "-c", komut], cwd=KOK,
                         stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                         start_new_session=True, env=ortam())
    try:
        cikti, _ = p.communicate(timeout=SURE_SINIRI_SN)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGKILL)
        return "ZAMAN_ASIMI", ""
    return ("YESIL" if p.returncode == 0 else "KIRMIZI"), cikti


def uygula(m) -> tuple[str, str]:
    ad, dosya, eski, yeni, hedef, desen = m
    asil = dosya.read_text(encoding="utf-8")
    if eski not in asil:
        return "UYGULANAMADI", f"{ad}: aranan metin yok"
    dosya.write_text(asil.replace(eski, yeni, 1), encoding="utf-8")
    try:
        durum, cikti = kos(hedef)
    finally:
        dosya.write_text(asil, encoding="utf-8")
    if desen is None:
        return ("GEÇTİ" if durum == "YESIL" else "KONTROL KIRMIZI"), ""
    if durum != "KIRMIZI":
        return "KAÇTI", durum
    kirilan = [l.strip() for l in cikti.splitlines() if l.strip().startswith("✕") or "error TS" in l or l.strip().startswith("●")]
    tuttu = any(re.search(desen, l) for l in kirilan)
    return ("YAKALANDI" if tuttu else "YANLIŞ TEST KIRILDI"), " | ".join(kirilan[:4])


def main() -> int:
    onek = sys.argv[1] if len(sys.argv) > 1 else ""
    secim = [m for m in MUTASYONLAR if m[0].startswith(onek)] + [KONTROL]
    satirlar, kotu = [], 0
    for m in secim:
        sonuc, ayrinti = uygula(m)
        iyi = sonuc in ("YAKALANDI", "GEÇTİ")
        kotu += 0 if iyi else 1
        satir = f"{'✅' if iyi else '🔴'} {m[0]} → {sonuc}" + (f"  [{ayrinti[:300]}]" if ayrinti else "")
        print(satir, flush=True)
        satirlar.append(satir)
    ozet = f"{len(secim) - 1 - (kotu if kotu else 0)}/{len(secim) - 1} mutasyon yakalandı · kontrol {'yeşil' if not kotu or satirlar[-1].startswith('✅') else 'KIRMIZI'}"
    KARNE.write_text("\n".join(satirlar + ["", ozet, ""]), encoding="utf-8")
    print(ozet)
    return 1 if kotu else 0


if __name__ == "__main__":
    raise SystemExit(main())
