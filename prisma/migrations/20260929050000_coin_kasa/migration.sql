-- KASA TAKASI DEFTERİ (2026-09-29) · YALNIZ EKLER (DERSLER KARAR 27 (a)(3)).
--
-- `CoinKasaIslemi`: sistemin canlı Binance tikiyle oyuncudan aldığı / oyuncuya
-- sattığı her coin işleminin satırı. Her satır Binance tarihçesiyle
-- karşılaştırılabilir: fiyat (P1X/coin) + tik zamanı + miktar (E8) + kesin tutar
-- + yuvarlanmış P1X + ücret. Emir defteri (`MarketDeployment`/`MarketExchange`)
-- bu tablodan HABERSİZDİR: Kasa emir koymaz, derinlik göstermez.
--
-- DONMUŞ DEFTER: satır bir kez yazılır; sonradan değiştirilemez ve silinemez
-- (trigger, P0001 `COIN_KASA_LEDGER_FROZEN`). Tekrar anahtarı (userId, clientKey)
-- tekil: aynı anahtar ikinci kez ödemez (uygulama ON CONFLICT DO NOTHING ile
-- ilk yazıda sahiplenir).
--
-- Yasak (nöbet `tests/sk/sk-terminal-adapter.test.ts` T1c): DROP · RENAME ·
-- ALTER COLUMN · SET NOT NULL · TRUNCATE · veri yazımı. Yeni tablonun kendi
-- NOT NULL sütunları mevcut satır kırmaz (tablo boş doğar).
SET lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "CoinKasaIslemi" (
  "id"          TEXT           NOT NULL,
  "userId"      TEXT           NOT NULL,
  -- `Item.coinSymbol` ile aynı kimlik (ILAN_EDILEN_COINLER).
  "coinSymbol"  TEXT           NOT NULL,
  -- 'BUY' = oyuncu alır (P1X öder), 'SELL' = oyuncu satar (P1X alır).
  "side"        TEXT           NOT NULL,
  -- Coin adedi, taban birim (1 coin = 10^8) — `UserItem.quantityE8` ile aynı birim.
  "quantityE8"  BIGINT         NOT NULL,
  -- Tikin fiyatı, P1X/coin (100 P1X = 1 $); tik $ fiyatı × 100.
  "priceP1x"    DECIMAL(36,6)  NOT NULL,
  -- Tikin Binance zamanı (ms → timestamptz); Binance tarihçesiyle karşılaştırma anahtarı.
  "tickAt"      TIMESTAMPTZ(3) NOT NULL,
  -- miktar × fiyat, KESİN (yuvarlamasız) P1X — yuvarlama farkı bu sütundan okunur.
  "exactP1x"    DECIMAL(36,8)  NOT NULL,
  -- Yuvarlanmış brüt (BUY yukarı / SELL aşağı), ücret (yok edilir, kimseye gitmez),
  -- net (oyuncunun bakiyesinde oynayan tamsayı P1X). BUY: net = gross + fee; SELL: net = gross − fee.
  "grossP1x"    BIGINT         NOT NULL,
  "feeP1x"      BIGINT         NOT NULL,
  "netP1x"      BIGINT         NOT NULL,
  "clientKey"   TEXT           NOT NULL,
  "createdAt"   TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CoinKasaIslemi_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CoinKasaIslemi_side_kilidi" CHECK ("side" IN ('BUY', 'SELL')),
  CONSTRAINT "CoinKasaIslemi_miktar_kilidi" CHECK ("quantityE8" > 0 AND "priceP1x" > 0 AND "exactP1x" > 0),
  CONSTRAINT "CoinKasaIslemi_ucret_kilidi" CHECK (
    "feeP1x" >= 0 AND "grossP1x" >= 0 AND "netP1x" >= 0
    AND (("side" = 'BUY' AND "netP1x" = "grossP1x" + "feeP1x") OR ("side" = 'SELL' AND "netP1x" = "grossP1x" - "feeP1x"))
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS "CoinKasaIslemi_userId_clientKey_key" ON "CoinKasaIslemi"("userId", "clientKey");
CREATE INDEX IF NOT EXISTS "CoinKasaIslemi_userId_createdAt_idx" ON "CoinKasaIslemi"("userId", "createdAt");
CREATE INDEX IF NOT EXISTS "CoinKasaIslemi_coinSymbol_tickAt_idx" ON "CoinKasaIslemi"("coinSymbol", "tickAt");

-- Donmuş defter: satır sonradan değiştirilemez, silinemez.
CREATE OR REPLACE FUNCTION coin_kasa_defteri_dondur() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_KASA_LEDGER_FROZEN',
    DETAIL = 'CoinKasaIslemi rows are append-only';
END;
$$;

CREATE TRIGGER "CoinKasaIslemi_dondur"
  BEFORE UPDATE OR DELETE ON "CoinKasaIslemi"
  FOR EACH ROW EXECUTE FUNCTION coin_kasa_defteri_dondur();
