// ALIM OKUYUCU — SALT OKUR (2026-09-18). Hiçbir satır YAZMAZ; makbuz/secret BASMAZ.
//
// NEDEN: Reader TestFlight'ta satın almaları deneyecek. Her denemenin sunucuya ulaşıp
// ulaşmadığını, TESLİM edilip edilmediğini ve yolda düşenleri (PurchaseIncident) tek
// bakışta görmek için. TestFlight alımı Apple SANDBOX'ıdır — para çekilmez; sunucuda
// `isTest=true` olarak düşmesi beklenir (düşmezse o da bir bulgudur).
//
// Koşum (Mac'ten; SAAT = son kaç saat, varsayılan 3):
//   ssh -i ~/.ssh/cryptohighway-server.pem ubuntu@api.cryptohighway.app \
//     'cd /home/ubuntu/CryptoHighwayServer && SAAT=3 node -' < tools/prod-yaz/alim-oku.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const saat = Number(process.env.SAAT || 3);
  const esik = new Date(Date.now() - saat * 3600 * 1000);
  const alimlar = await prisma.purchase.findMany({
    where: { createdAt: { gte: esik } },
    orderBy: { createdAt: 'asc' },
    select: {
      createdAt: true, type: true, status: true, isTest: true, provider: true,
      priceUsd: true, localPrice: true, localCurrency: true,
      validatedAt: true, processedAt: true, userId: true,
      pack: { select: { key: true } }, topupId: true,
    },
  });
  const olaylar = await prisma.purchaseIncident.findMany({
    where: { createdAt: { gte: esik } },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, stage: true, errorCode: true, productRef: true, resolvedAt: true },
  });
  console.log(`PENCERE son ${saat} saat · ${esik.toISOString()} →`);
  console.log(`ALIM ${alimlar.length} · OLAY (düşen) ${olaylar.length}`);
  for (const a of alimlar) {
    console.log('ALIM', JSON.stringify({
      ne: a.pack?.key || (a.topupId ? 'topup' : a.type), durum: a.status,
      sandbox: a.isTest, dogrulandi: !!a.validatedAt, islendi: !!a.processedAt,
      fiyat: a.localPrice ? `${a.localPrice} ${a.localCurrency}` : a.priceUsd,
      kullanici: String(a.userId).slice(0, 8), an: a.createdAt,
    }));
  }
  for (const o of olaylar) console.log('OLAY', JSON.stringify(o));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
