-- Ö-2 (2026-08-12) — Purchase gelir kolonları.
--
-- NEDEN: `Purchase` tablosunda tutar/para birimi kolonu YOKTU. Sonuç: "N satın
-- alma ne kadar gelir getirdi" sorusu koddan cevaplanamıyordu. Tek yol
-- `StoreProduct.defaultPrice` / `PackDefinition.priceUsd` JOIN'iyle TAHMİN
-- etmekti (segment.service.ts) ve o tahminin dört bilinen kusuru vardı:
--   (a) prod'da `defaultPrice = 0` olan aktif bir SKU var → satır eksik sayılır
--   (b) katalog fiyatı, oyuncunun ödediği yerelleştirilmiş fiyat değil
--   (c) Apple komisyonu düşülmüyor
--   (d) iade (Refund) çıkarılmıyor
--
-- priceUsd      : satın alma ANINDAKİ katalog USD fiyatı, DONDURULMUŞ.
--                 Katalog fiyatı sonradan değişirse geçmiş bozulmaz.
--                 Decimal(10,2) BİLEREK — kaynak kolonlar Float (şema borcu)
--                 ama gelirin otoritesi olacak kolon kayan nokta taşıyamaz.
-- localPrice    : StoreKit'in fiilen tahsil ettiği tutar (istemci kaynaklı →
--                 otorite DEĞİL, çapraz kontrol).
-- localCurrency : yukarıdakinin para birimi (TRY, EUR, ...).
--
-- Hepsi NULLABLE: mevcut satırlar geriye dönük doldurulamaz ve doldurulmuş
-- gibi gösterilmez. Bilinmeyen fiyat, uydurulmuş fiyattan iyidir.

ALTER TABLE "Purchase" ADD COLUMN "priceUsd" DECIMAL(10,2);
ALTER TABLE "Purchase" ADD COLUMN "localPrice" DECIMAL(12,2);
ALTER TABLE "Purchase" ADD COLUMN "localCurrency" TEXT;

-- Gelir raporu her zaman tarih aralığı + tamamlanmışlık üzerinden okunur.
CREATE INDEX "Purchase_status_createdAt_idx" ON "Purchase"("status", "createdAt");
