-- DENEME DEFTERİ — Quantum Reforge'un her zar atışı, ATILDIĞI AN.
--
-- 🔴 NİYE: bugüne kadar `effectiveChance` hesaplanıyor, zar atılıyor,
--   istemciye dönüyor ve ATILIYORDU. Oyuncuya "%25 şansın var" deniyordu ama
--   "%25 dendi, 40 denemede 7 tuttu" cümlesini kuracak veri hiçbir yerde
--   YOKTU. Bu tablo o cümlenin zeminidir.
--
-- 🔴 GERİYE DÖNÜK YAZIM YASAK — sebebi teknik değil DÜRÜSTLÜK. Bugünkü tek
--   kalıcı iz `MemoryCoreTransaction type=REFINEMENT_COST`; `boostItemsUsed`
--   ve `equalLevelBonus` hiçbir yere yazılmıyor. Seviyeden `calcBaseChance`
--   ile geri hesaplanan oran, scroll ya da eşit-seviye kurban kullanılmış her
--   denemede GERÇEKTEN GÖSTERİLENDEN DÜŞÜK çıkar. Geriye dönük satır "o an
--   sana şu oran gösterildi" cümlesini YALAN yapardı — tam da bu defterin var
--   oluş sebebini. Defter ilk satırını bu göç indiği gün yazar.
--
-- ⚠ ORAN `DECIMAL(7,4)`, `INTEGER` DEĞİL: `calcBaseChance` 99'dan 0,0748'lik
--   adımlarla iner. Tamsayıya yuvarlamak sessiz bir sayı değişimidir ve bu
--   defterin tek işi sayıyı DEĞİŞTİRMEDEN saklamaktır.
--
-- ⚠ IDEMPOTENT: taze klon `0_baseline`'dan doğuyor ve bu göç ondan SONRA
--   koşuyor; `IF NOT EXISTS` olmadan 'relation already exists' ile düşer.
CREATE TABLE IF NOT EXISTS "UserReforgeAttempt" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "itemCode" TEXT NOT NULL,
    "level" INTEGER NOT NULL,
    "effectiveChance" DECIMAL(7,4) NOT NULL,
    "boostItemsUsed" INTEGER NOT NULL DEFAULT 0,
    "equalLevelBonus" BOOLEAN NOT NULL DEFAULT false,
    "success" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserReforgeAttempt_pkey" PRIMARY KEY ("id")
);

-- Defter DAİMA "bu oyuncunun denemeleri, en yenisi üstte" diye okunur.
CREATE INDEX IF NOT EXISTS "UserReforgeAttempt_userId_createdAt_idx"
    ON "UserReforgeAttempt"("userId", "createdAt");

DO $$ BEGIN
    ALTER TABLE "UserReforgeAttempt" ADD CONSTRAINT "UserReforgeAttempt_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
