-- BUGÜNÜN ZİNCİR SAYACI (2026-08-22)
--
-- `currentChainCount` ÖMÜR BOYU birikiyor (yalnız seri kırılınca 1'e döner),
-- ama Daily Challenge onu "bugünkü ilerleme" diye okuyordu. Sonuç: eşiği bir
-- kez geçen oyuncu, HİÇ OYNAMADAN her gün ödül alabiliyordu.
--
-- Yeni alanlar mevcut satırları BOZMAZ: varsayılan 0 / NULL, ilk EXECUTE'ta
-- bugüne kurulur. Geriye dönük veri YOK — dünün zincirini uyduramayız.
ALTER TABLE "UserMissionProgress" ADD COLUMN "dailyChainCount" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "UserMissionProgress" ADD COLUMN "dailyChainDate" TIMESTAMP(3);
