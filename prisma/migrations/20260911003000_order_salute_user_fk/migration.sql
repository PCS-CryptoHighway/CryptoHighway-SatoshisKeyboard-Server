-- OrderSalute → User FK'ları (2026-09-11). fksiz-tablo-kapsami nöbeti GENİŞ KAPSAM:
-- `fromUserId`/`toUserId` kimlik sütunlarıdır; hesap silinince tanıklık satırı da
-- silinir — geride kimlik KALMAZ (Gizlilik Politikası: "kalıcı olarak silinir").
-- Canlıda tablo bu dağıtımla birlikte doğuyor (20260910090000) → yetim satır yok.
-- Idempotent: taze zincirde 0_baseline FK'ları zaten kurar; burada no-op.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderSalute_fromUserId_fkey') THEN
    ALTER TABLE "OrderSalute" ADD CONSTRAINT "OrderSalute_fromUserId_fkey"
      FOREIGN KEY ("fromUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'OrderSalute_toUserId_fkey') THEN
    ALTER TABLE "OrderSalute" ADD CONSTRAINT "OrderSalute_toUserId_fkey"
      FOREIGN KEY ("toUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
