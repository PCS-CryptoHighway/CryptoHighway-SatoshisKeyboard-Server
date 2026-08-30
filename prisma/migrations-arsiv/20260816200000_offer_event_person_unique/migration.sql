-- 🔴 OFFER EVENT: OLAY DEĞİL KİŞİ (2026-08-16)
--
-- `offer-engine.service.ts` bu kusuru KENDİ yorumunda taşıyordu ve şartını da
-- yazmıştı: "Bir okuyucu yazılmadan ÖNCE bu kısıt eklenmelidir; aksi hâlde
-- ilk oran raporu YANLIŞ DOĞAR." Okuyucu 2026-08-15'te yazıldı (huni raporu),
-- yani şart tetiklendi.
--
-- PROD ÖLÇÜMÜ: 605 satır · BENZERSİZ (kişi, teklif, tip) 32 → **%95 şişme**.
-- Tek bir kişinin `gold_best_rate` görüntülemesi 244 SATIR olarak duruyordu.
-- Bu tablodan okunacak bir "teklif dönüşümü" 19 KAT yanlış çıkardı — dün
-- huni raporunda kapatılan "olay ≠ kişi" tuzağının ikinci tablodaki hâli.
--
-- SEMANTİK: bir satır = "bu kişi bu teklifi bir kez GÖRDÜ/TIKLADI/ALDI".
-- `createdAt` artık İLK kez anlamına gelir; upsert onu DEĞİŞTİRMEZ.
--
-- ⚠ Mükerrerler ÖNCE temizlenir, yoksa kısıt prod'da eklenemez. EN ESKİ satır
-- korunur: huninin sorusu "ne zaman İLK gördü", "en son ne zaman" değil.
DELETE FROM "OfferEvent" a
USING "OfferEvent" b
WHERE a."userId" = b."userId"
  AND a."templateCode" = b."templateCode"
  AND a."type" = b."type"
  AND (a."createdAt" > b."createdAt"
       OR (a."createdAt" = b."createdAt" AND a."id" > b."id"));

CREATE UNIQUE INDEX "OfferEvent_userId_templateCode_type_key"
  ON "OfferEvent"("userId", "templateCode", "type");
