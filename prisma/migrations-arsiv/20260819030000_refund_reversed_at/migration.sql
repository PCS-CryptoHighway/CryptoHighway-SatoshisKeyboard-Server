-- İADE GERİ ALINDIĞINDA (Apple REFUND_REVERSED) kanıt SİLİNMEZ, İŞARETLENİR.
--
-- `Refund.purchaseId` @unique olduğu için satın alma başına tek iade satırı
-- var ve `processRefund`ın 409 kapısı o satırın VARLIĞINA bakıyor. Geri alınan
-- bir iadeden sonra satırı silmek kapıyı açardı ama TARİHİ yok ederdi —
-- bu depoda kanıt yok etmek yasak. Nullable bir damga ikisini birden çözer:
-- kapı "var ve geri alınmamış" diye sorar, tarih yerinde kalır.
ALTER TABLE "Refund" ADD COLUMN "reversedAt" TIMESTAMP(3);
