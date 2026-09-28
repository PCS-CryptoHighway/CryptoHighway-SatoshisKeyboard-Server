-- M1-E · D6 · COINS depolama (2026-09-29) · YALNIZ EKLER (KARAR 25, `M1E-D6-COINS-DEPOLAMA.md` §4.1).
--
-- Coin adedi eski `Int` sütunların YANINA eklenen `BIGINT` kardeşlerde (`…E8`,
-- 1 coin = 10^8 taban birim) durur. Eski sütunlar DEĞİŞMEZ. Coin satırında eski
-- sütun 0'a, coin olmayan satırda yeni sütun NULL'a KİLİTLİDİR; kilidi
-- veritabanı zorlar (CHECK + trigger). Çift yazım yok: taşınacak coin verisi
-- yok (dev DB 0, kod 0) ve int4 gerçek değeri tutamaz.
--
-- Yasak (nöbet `tests/sk/sk-terminal-adapter.test.ts` T1c): DROP · RENAME ·
-- ALTER COLUMN · SET NOT NULL · TRUNCATE · DELETE · UPDATE · veri INSERT'i.
-- Coin `Item` satırları göçle değil SEED'le gelir (yalnız dev/test; canlı Reader'da).

-- 1) Uzun bir işlemin arkasında kuyrukta kalıp yazmaları durdurmasın:
--    5 s'de kilit alınamazsa göç düşer, yeniden denenir.
SET lock_timeout = '5s';

-- 2) Kardeş sütunlar: hepsi BIGINT NULL, varsayılansız (PG 16: yalnız katalog,
--    satır yeniden yazılmaz).
ALTER TABLE "UserItem"              ADD COLUMN IF NOT EXISTS "quantityE8"         BIGINT;
ALTER TABLE "MarketDeployment"      ADD COLUMN IF NOT EXISTS "quantityE8"         BIGINT;
ALTER TABLE "MarketDeployment"      ADD COLUMN IF NOT EXISTS "filledQuantityE8"   BIGINT;
ALTER TABLE "MarketDeployment"      ADD COLUMN IF NOT EXISTS "remainingQtyE8"     BIGINT;
ALTER TABLE "MarketExchange"        ADD COLUMN IF NOT EXISTS "quantityE8"         BIGINT;
ALTER TABLE "MarketItemReservation" ADD COLUMN IF NOT EXISTS "quantityE8"         BIGINT;
ALTER TABLE "MarketItemReservation" ADD COLUMN IF NOT EXISTS "consumedQuantityE8" BIGINT;
ALTER TABLE "TechNetwork"           ADD COLUMN IF NOT EXISTS "minQuantityE8"      BIGINT;
-- Coin eşyasının TEK kimliği; küme `coin-kapsami.ts` ILAN_EDILEN_COINLER ile birebir.
ALTER TABLE "Item"                  ADD COLUMN IF NOT EXISTS "coinSymbol"         TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "Item_coinSymbol_key" ON "Item"("coinSymbol");

-- 3) Satır kuralları: coin satırında eski sütun 0; E8 aileleri birlikte NULL ya da
--    birlikte dolu. NOT VALID + VALIDATE: doğrulama tabloyu tarar ama yazmayı
--    durdurmaz (SHARE UPDATE EXCLUSIVE).
ALTER TABLE "UserItem" ADD CONSTRAINT "UserItem_coin_e8_kilidi" CHECK (
  "quantityE8" IS NULL OR ("quantity" = 0 AND "quantityE8" >= 0)
) NOT VALID;
ALTER TABLE "UserItem" VALIDATE CONSTRAINT "UserItem_coin_e8_kilidi";

ALTER TABLE "MarketDeployment" ADD CONSTRAINT "MarketDeployment_coin_e8_kilidi" CHECK (
  ("quantityE8" IS NULL AND "filledQuantityE8" IS NULL AND "remainingQtyE8" IS NULL)
  OR (
    "quantityE8" IS NOT NULL AND "filledQuantityE8" IS NOT NULL AND "remainingQtyE8" IS NOT NULL
    AND "quantity" = 0 AND "filledQuantity" = 0 AND "remainingQty" = 0
    AND "quantityE8" > 0 AND "filledQuantityE8" >= 0 AND "remainingQtyE8" >= 0
    AND "filledQuantityE8" + "remainingQtyE8" = "quantityE8"
  )
) NOT VALID;
ALTER TABLE "MarketDeployment" VALIDATE CONSTRAINT "MarketDeployment_coin_e8_kilidi";

ALTER TABLE "MarketExchange" ADD CONSTRAINT "MarketExchange_coin_e8_kilidi" CHECK (
  "quantityE8" IS NULL OR ("quantity" = 0 AND "quantityE8" > 0)
) NOT VALID;
ALTER TABLE "MarketExchange" VALIDATE CONSTRAINT "MarketExchange_coin_e8_kilidi";

ALTER TABLE "MarketItemReservation" ADD CONSTRAINT "MarketItemReservation_coin_e8_kilidi" CHECK (
  ("quantityE8" IS NULL AND "consumedQuantityE8" IS NULL)
  OR (
    "quantityE8" IS NOT NULL AND "consumedQuantityE8" IS NOT NULL
    AND "quantity" = 0 AND "consumedQuantity" = 0
    AND "consumedQuantityE8" >= 0 AND "consumedQuantityE8" <= "quantityE8"
  )
) NOT VALID;
ALTER TABLE "MarketItemReservation" VALIDATE CONSTRAINT "MarketItemReservation_coin_e8_kilidi";

ALTER TABLE "TechNetwork" ADD CONSTRAINT "TechNetwork_coin_e8_kilidi" CHECK (
  "minQuantityE8" IS NULL OR "minQuantityE8" > 0
) NOT VALID;
ALTER TABLE "TechNetwork" VALIDATE CONSTRAINT "TechNetwork_coin_e8_kilidi";

-- 4) COİN KİLİDİ (sert sınır — talimatla değil kodla): eşya `coinSymbol`
--    taşıyorsa E8 sütunu DOLU olmak zorunda; taşımıyorsa NULL olmak zorunda.
--    Coin ağı yalnız sanal $ (P1X) ile işlem görür: `quoteAsset = ITEM` ve coin'in
--    karşı eşya (quoteItem) olması reddedilir. İhlalde P0001 `COIN_RAIL_NOT_OPEN`
--    → API 409 (`utils/problems.ts`).
CREATE OR REPLACE FUNCTION coin_satiri_denetle() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  esya_id TEXT;
  coin BOOLEAN;
  e8_dolu BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'UserItem' THEN
    esya_id := NEW."itemId";
    e8_dolu := NEW."quantityE8" IS NOT NULL;
  ELSIF TG_TABLE_NAME = 'MarketItemReservation' THEN
    esya_id := NEW."itemId";
    e8_dolu := NEW."quantityE8" IS NOT NULL;
  ELSIF TG_TABLE_NAME = 'MarketDeployment' THEN
    SELECT "baseItemId" INTO esya_id FROM "TechNetwork" WHERE id = NEW."techNetworkId";
    e8_dolu := NEW."quantityE8" IS NOT NULL;
  ELSIF TG_TABLE_NAME = 'MarketExchange' THEN
    SELECT "baseItemId" INTO esya_id FROM "TechNetwork" WHERE id = NEW."techNetworkId";
    e8_dolu := NEW."quantityE8" IS NOT NULL;
  ELSIF TG_TABLE_NAME = 'TechNetwork' THEN
    esya_id := NEW."baseItemId";
    e8_dolu := NEW."minQuantityE8" IS NOT NULL;
    IF NEW."quoteItemId" IS NOT NULL AND EXISTS (
      SELECT 1 FROM "Item" WHERE id = NEW."quoteItemId" AND "coinSymbol" IS NOT NULL
    ) THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_RAIL_NOT_OPEN',
        DETAIL = format('%s: coin cannot be the quote item', TG_TABLE_NAME);
    END IF;
  ELSE
    RETURN NEW;
  END IF;

  SELECT ("coinSymbol" IS NOT NULL) INTO coin FROM "Item" WHERE id = esya_id;
  coin := COALESCE(coin, FALSE);

  IF coin AND NOT e8_dolu THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_RAIL_NOT_OPEN',
      DETAIL = format('%s: coin item requires the E8 column', TG_TABLE_NAME);
  END IF;
  IF NOT coin AND e8_dolu THEN
    RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_RAIL_NOT_OPEN',
      DETAIL = format('%s: E8 column is only for coin items', TG_TABLE_NAME);
  END IF;
  -- plpgsql `IF` kısa devre yapmaz: NEW."quoteAsset" yalnız bu tabloda var,
  -- o yüzden tablo dalı ayrı bir IF'tir.
  IF coin AND TG_TABLE_NAME = 'TechNetwork' THEN
    IF NEW."quoteAsset" <> 'P1X' THEN
      RAISE EXCEPTION USING ERRCODE = 'P0001', MESSAGE = 'COIN_RAIL_NOT_OPEN',
        DETAIL = 'TechNetwork: coin pairs trade only against virtual $ (P1X)';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER "UserItem_coin_kilidi"
  BEFORE INSERT OR UPDATE OF "itemId", "quantity", "quantityE8" ON "UserItem"
  FOR EACH ROW EXECUTE FUNCTION coin_satiri_denetle();

CREATE OR REPLACE TRIGGER "MarketDeployment_coin_kilidi"
  BEFORE INSERT OR UPDATE OF "techNetworkId", "quantityE8" ON "MarketDeployment"
  FOR EACH ROW EXECUTE FUNCTION coin_satiri_denetle();

CREATE OR REPLACE TRIGGER "MarketExchange_coin_kilidi"
  BEFORE INSERT OR UPDATE OF "techNetworkId", "quantityE8" ON "MarketExchange"
  FOR EACH ROW EXECUTE FUNCTION coin_satiri_denetle();

CREATE OR REPLACE TRIGGER "MarketItemReservation_coin_kilidi"
  BEFORE INSERT OR UPDATE OF "itemId", "quantityE8" ON "MarketItemReservation"
  FOR EACH ROW EXECUTE FUNCTION coin_satiri_denetle();

CREATE OR REPLACE TRIGGER "TechNetwork_coin_kilidi"
  BEFORE INSERT OR UPDATE OF "baseItemId", "quoteAsset", "quoteItemId", "minQuantityE8" ON "TechNetwork"
  FOR EACH ROW EXECUTE FUNCTION coin_satiri_denetle();
