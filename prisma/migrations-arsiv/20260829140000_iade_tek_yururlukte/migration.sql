-- K-4 · BİR SATIN ALMADA "TEK İADE" DEĞİL, "TEK YÜRÜRLÜKTEKİ İADE"
--
-- KUSUR: `Refund.purchaseId` UNIQUE idi ama `processRefund`ın 409 kapısı
-- satırın VARLIĞINA değil YÜRÜRLÜKTE olmasına bakıyor:
--   `if (purchase.refund && !purchase.refund.reversedAt) throw 409`
-- Şemanın kendi yorumu da bunu vaat ediyordu — "geri alınmış bir iadeden
-- sonra yeni bir iade işlenebilir ve TARİH de kaybolmaz".
--
-- 🔴 AMA UNIQUE KISIT O VAADİ İMKÂNSIZ KILIYORDU: Apple `REFUND_REVERSED`
-- gönderip sonra GERÇEK bir iade gönderdiğinde `tx.refund.create` P2002 alır,
-- TÜM `$transaction` geri sarılır ⇒ item düşümü de iptal olur. Sonuç: para
-- iade edilmiş, item oyuncuda KALMIŞ, Apple sonsuz retry'da.
--
-- ⇒ Gerçek değişmez "tek iade" değil **"aynı anda EN FAZLA BİR yürürlükteki
--   iade"**. Geri alınmış iadeler tarih olarak KALIR (vaat korunur), yenisi
--   doğabilir. İlişki de 1-1'den 1-N'e çevrildi (`Purchase.refunds`).
--
-- ⚠ VERİ GÜVENLİĞİ: eski UNIQUE zaten satın alma başına EN FAZLA BİR satır
-- garanti ediyordu ⇒ kısmi index hiçbir mevcut satırla çakışamaz; bu
-- migration bugün DÜŞMEZ.
ALTER TABLE "Refund" DROP CONSTRAINT IF EXISTS "Refund_purchaseId_key";
DROP INDEX IF EXISTS "Refund_purchaseId_key";

CREATE UNIQUE INDEX "Refund_purchase_tek_yururlukte"
  ON "Refund" ("purchaseId")
  WHERE "reversedAt" IS NULL;
