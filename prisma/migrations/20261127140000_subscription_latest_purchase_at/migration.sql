-- #535 · eski işlem satır durumunu geri çekmez (2026-11-27) · son işlemin imzalı alım anı
-- Defterin (#533) tanımadığı eski bir mağaza işlemi (StoreKit geçmişinden imzalı) satırı eski plana
-- geri çekiyordu; "eski" kanıtı imzalı alım anıdır: sunulan işlemin alım anı satırın son işleminin
-- alım anından önceyse işlem geçmiş bir dönemin ödemesidir (`subscription-purchase.service.ts`).
--
-- 🔒 YALNIZ EKLEME: tek boş geçilebilir sütun; veri yazılmaz (eski satırlarda NULL = bilinmiyor,
--   kod o hâlde aylık planın ödenmiş bitişinden geri sayar).
-- ⚠ IDEMPOTENT (`IF NOT EXISTS`); `0_baseline` aynası aynı dilimde.

ALTER TABLE "UserSubscription" ADD COLUMN IF NOT EXISTS "latestPurchaseAt" TIMESTAMP(3);
