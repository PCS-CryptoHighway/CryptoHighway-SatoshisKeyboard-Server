/*
  Warnings:

  - Added the required column `marginUsd` to the `Order` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "marginUsd" DECIMAL(20,2) NOT NULL;
