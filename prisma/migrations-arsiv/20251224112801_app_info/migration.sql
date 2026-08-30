-- CreateTable
CREATE TABLE "AppInfo" (
    "id" TEXT NOT NULL,
    "platform" "Platform" NOT NULL,
    "minVersion" TEXT NOT NULL,
    "maxVersion" TEXT NOT NULL,

    CONSTRAINT "AppInfo_pkey" PRIMARY KEY ("id")
);
