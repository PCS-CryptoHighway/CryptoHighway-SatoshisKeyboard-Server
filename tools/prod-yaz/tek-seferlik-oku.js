// TEK SEFERLİK ÇİFT TESLİM — SALT OKUR (2026-09-18). Hiçbir satır YAZMAZ; makbuz basmaz.
//
// NEDEN: Reader TestFlight'ta "Starter Pack"i (starter_499 · Apple NON_CONSUMABLE) iki kez
// aldı; sunucuda İKİ COMPLETED satır doğdu (ikisi de teslim edildi). Tek seferlik bir ürünü
// tekrar "alınca" Apple para ALMAZ, eski hakkı yeniden verir. Soru: iki satır AYNI
// originalTransactionId'ye mi bağlı (⇒ bedava tekrar indirme, sunucu ÇİFT TESLİM etti)?
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && node -' < tools/prod-yaz/tek-seferlik-oku.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const esik = new Date(Date.now() - 6 * 3600 * 1000);
  const satirlar = await prisma.purchase.findMany({
    where: { createdAt: { gte: esik }, pack: { key: { in: ['starter_499', 'starter_099'] } } },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, status: true, transactionId: true, originalTransactionId: true,
              pack: { select: { key: true } } },
  });
  for (const s of satirlar) {
    console.log('SATIR', JSON.stringify({
      paket: s.pack?.key, durum: s.status, an: s.createdAt,
      islem: s.transactionId, ilkIslem: s.originalTransactionId,
      tekrarIndirme: !!s.originalTransactionId && s.originalTransactionId !== s.transactionId,
    }));
  }
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
