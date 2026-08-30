/*
  Warnings:

  - You are about to drop the column `maxVersion` on the `AppInfo` table. All the data in the column will be lost.
  - Added the required column `currentVersion` to the `AppInfo` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "AppInfo" DROP COLUMN "maxVersion",
ADD COLUMN     "currentVersion" TEXT NOT NULL;
