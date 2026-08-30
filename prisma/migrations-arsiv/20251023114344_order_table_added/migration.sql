/*
  Warnings:

  - A unique constraint covering the columns `[orderId]` on the table `Position` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PositionMode" AS ENUM ('MARKET', 'CRYPTO_MARKET');

-- CreateEnum
CREATE TYPE "OrderType" AS ENUM ('MARKET', 'LIMIT');

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'FILLED', 'CANCELED');

-- AlterTable
ALTER TABLE "Position" ADD COLUMN     "mode" "PositionMode" NOT NULL DEFAULT 'MARKET',
ADD COLUMN     "orderId" TEXT;

-- CreateTable
CREATE TABLE "Order" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "side" "PositionSide" NOT NULL,
    "type" "OrderType" NOT NULL,
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "price" DECIMAL(20,2),
    "sizeUsd" DECIMAL(20,2) NOT NULL,
    "fee" INTEGER NOT NULL DEFAULT 0,
    "leverage" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "triggeredAt" TIMESTAMP(3),
    "canceledAt" TIMESTAMP(3),
    "filledPrice" DECIMAL(20,2),
    "stopLossPrice" DECIMAL(20,2),
    "takeProfitPrice" DECIMAL(20,2),
    "mode" "PositionMode" NOT NULL DEFAULT 'MARKET',

    CONSTRAINT "Order_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Order_userId_status_idx" ON "Order"("userId", "status");

-- CreateIndex
CREATE INDEX "Order_symbol_status_idx" ON "Order"("symbol", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Position_orderId_key" ON "Position"("orderId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Position" ADD CONSTRAINT "Position_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;
