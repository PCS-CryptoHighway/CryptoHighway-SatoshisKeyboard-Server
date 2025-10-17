/*
  Warnings:

  - You are about to drop the column `solanaWalletAddress` on the `Wallet` table. All the data in the column will be lost.
  - A unique constraint covering the columns `[solanaPublicKey]` on the table `Wallet` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "SolanaLinkStatus" AS ENUM ('NONE', 'PENDING', 'VERIFIED', 'REVOKED');

-- CreateEnum
CREATE TYPE "SolanaWalletProvider" AS ENUM ('PHANTOM', 'SOLFLARE', 'SLOPE', 'OTHER');

-- DropIndex
DROP INDEX "Wallet_solanaWalletAddress_key";

-- AlterTable
ALTER TABLE "Wallet" DROP COLUMN "solanaWalletAddress",
ADD COLUMN     "solanaLinkStatus" "SolanaLinkStatus" NOT NULL DEFAULT 'NONE',
ADD COLUMN     "solanaLinkedAt" TIMESTAMP(3),
ADD COLUMN     "solanaProvider" "SolanaWalletProvider",
ADD COLUMN     "solanaPublicKey" VARCHAR(64),
ADD COLUMN     "solanaRevokeReason" VARCHAR(160),
ADD COLUMN     "solanaRevokedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "WalletLinkChallenge" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "publicKey" VARCHAR(64) NOT NULL,
    "message" TEXT NOT NULL,
    "nonce" VARCHAR(64) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "walletId" TEXT,

    CONSTRAINT "WalletLinkChallenge_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WalletLinkChallenge_userId_publicKey_idx" ON "WalletLinkChallenge"("userId", "publicKey");

-- CreateIndex
CREATE INDEX "WalletLinkChallenge_expiresAt_idx" ON "WalletLinkChallenge"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "Wallet_solanaPublicKey_key" ON "Wallet"("solanaPublicKey");

-- AddForeignKey
ALTER TABLE "WalletLinkChallenge" ADD CONSTRAINT "WalletLinkChallenge_walletId_fkey" FOREIGN KEY ("walletId") REFERENCES "Wallet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WalletLinkChallenge" ADD CONSTRAINT "WalletLinkChallenge_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
