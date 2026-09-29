-- M3 S3-B · SkProposal.winnerOptionId → SkProposalOption (2026-09-29, dal sk-tam-suit).
-- Sütun S3-B'de FK'sız doğmuştu (tests/user/fksiz-tablo-kapsami "GENİŞ KAPSAM"
-- kırmızısı): kazanan seçenek kimliği hiçbir şeye bağlı değildi. Yalnız EKLER;
-- idempotent (taban aynası aynı kısıtı taşır).
DO $$ BEGIN
    ALTER TABLE "SkProposal" ADD CONSTRAINT "SkProposal_winnerOptionId_fkey"
        FOREIGN KEY ("winnerOptionId") REFERENCES "SkProposalOption"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
