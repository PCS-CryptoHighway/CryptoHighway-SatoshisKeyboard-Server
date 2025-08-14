/*
  Warnings:

  - Changed the type of `type` on the `CaravanRotation` table. No cast exists, the column would be dropped and recreated, which cannot be done if there is data, since the column is required.

*/
-- CreateEnum
CREATE TYPE "RotationType" AS ENUM ('DAILY', 'WEEKLY');

-- AlterTable
ALTER TABLE "CaravanRotation" DROP COLUMN "type",
ADD COLUMN     "type" "RotationType" NOT NULL;
