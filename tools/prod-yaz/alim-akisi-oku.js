// ALIM AKIŞI — SALT OKUR (2026-09-18). Hiçbir satır YAZMAZ; kişisel veri basmaz.
//
// NEDEN: Reader TestFlight'ta bazı denemelerde "şifreden sonra onay ekranı hiç gelmedi"
// dedi. Sunucudaki Purchase satırları yalnız TAMAMLANAN alımları gösterir; gelmeyen
// onay ekranının izi istemcinin alım OLAYLARINDADIR (purchase_start · purchase_cancel ·
// purchase_fail · purchase_unknown_result · purchase_success). Bu okuyucu son N dakikanın
// alım olaylarını zaman sırasıyla basar: Apple o denemede uygulamaya NE döndürdü?
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && DK=180 node -' < tools/prod-yaz/alim-akisi-oku.js
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const dk = Number(process.env.DK || 180);
  const esik = new Date(Date.now() - dk * 60 * 1000);
  const olaylar = await prisma.analyticsEvent.findMany({
    where: { createdAt: { gte: esik }, name: { startsWith: 'purchase_' } },
    orderBy: { createdAt: 'asc' },
    select: { createdAt: true, name: true, props: true, installId: true, appVersion: true },
    take: 500,
  });
  const sayac = {};
  for (const o of olaylar) sayac[o.name] = (sayac[o.name] || 0) + 1;
  console.log(`PENCERE son ${dk} dk · ${olaylar.length} alım olayı`);
  console.log('SAYIM', JSON.stringify(sayac));
  for (const o of olaylar) {
    const p = o.props || {};
    console.log('OLAY', JSON.stringify({
      an: o.createdAt, ad: o.name, urun: p.product, tur: p.kind, sebep: p.reason,
      yuzey: p.surface, surum: o.appVersion, kurulum: String(o.installId || '').slice(0, 6),
    }));
  }
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
