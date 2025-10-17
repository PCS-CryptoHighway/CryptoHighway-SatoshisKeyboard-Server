-- CreateEnum
CREATE TYPE "PreRegistrationRequestStatus" AS ENUM ('PENDING', 'COMPLETED', 'EXPIRED');

-- CreateTable
CREATE TABLE "PreRegistrationRequest" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "status" "PreRegistrationRequestStatus" NOT NULL DEFAULT 'PENDING',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PreRegistrationRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreRegistration" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PreRegistration_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistrationRequest_email_key" ON "PreRegistrationRequest"("email");

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistrationRequest_tokenHash_key" ON "PreRegistrationRequest"("tokenHash");

-- CreateIndex
CREATE INDEX "PreRegistrationRequest_email_idx" ON "PreRegistrationRequest"("email");

-- CreateIndex
CREATE INDEX "PreRegistrationRequest_tokenHash_idx" ON "PreRegistrationRequest"("tokenHash");

-- CreateIndex
CREATE UNIQUE INDEX "PreRegistration_email_key" ON "PreRegistration"("email");
