/*
  Warnings:

  - The values [GOLD] on the enum `Currency` will be removed. If these variants are still used in the database, this will fail.
  - The values [GOLD] on the enum `GameCurrency` will be removed. If these variants are still used in the database, this will fail.
  - The values [GOLD] on the enum `P2PBaseAsset` will be removed. If these variants are still used in the database, this will fail.
  - The values [GOLD] on the enum `P2PQuoteAsset` will be removed. If these variants are still used in the database, this will fail.

*/
-- AlterEnum
BEGIN;
CREATE TYPE "Currency_new" AS ENUM ('USD', 'PCS', 'USDT', 'PIX');
ALTER TYPE "Currency" RENAME TO "Currency_old";
ALTER TYPE "Currency_new" RENAME TO "Currency";
DROP TYPE "public"."Currency_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "GameCurrency_new" AS ENUM ('USD', 'PCS');
ALTER TABLE "StoreItem" ALTER COLUMN "currency" TYPE "GameCurrency_new" USING ("currency"::text::"GameCurrency_new");
ALTER TABLE "StoreItemBid" ALTER COLUMN "currency" TYPE "GameCurrency_new" USING ("currency"::text::"GameCurrency_new");
ALTER TYPE "GameCurrency" RENAME TO "GameCurrency_old";
ALTER TYPE "GameCurrency_new" RENAME TO "GameCurrency";
DROP TYPE "public"."GameCurrency_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "P2PBaseAsset_new" AS ENUM ('PCS', 'USD');
ALTER TABLE "P2POffer" ALTER COLUMN "baseAsset" TYPE "P2PBaseAsset_new" USING ("baseAsset"::text::"P2PBaseAsset_new");
ALTER TABLE "P2PTrade" ALTER COLUMN "baseAsset" TYPE "P2PBaseAsset_new" USING ("baseAsset"::text::"P2PBaseAsset_new");
ALTER TYPE "P2PBaseAsset" RENAME TO "P2PBaseAsset_old";
ALTER TYPE "P2PBaseAsset_new" RENAME TO "P2PBaseAsset";
DROP TYPE "public"."P2PBaseAsset_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "P2PQuoteAsset_new" AS ENUM ('USD', 'PCS', 'USDT');
ALTER TABLE "P2POffer" ALTER COLUMN "quoteAsset" TYPE "P2PQuoteAsset_new" USING ("quoteAsset"::text::"P2PQuoteAsset_new");
ALTER TABLE "P2PTrade" ALTER COLUMN "quoteAsset" TYPE "P2PQuoteAsset_new" USING ("quoteAsset"::text::"P2PQuoteAsset_new");
ALTER TYPE "P2PQuoteAsset" RENAME TO "P2PQuoteAsset_old";
ALTER TYPE "P2PQuoteAsset_new" RENAME TO "P2PQuoteAsset";
DROP TYPE "public"."P2PQuoteAsset_old";
COMMIT;
