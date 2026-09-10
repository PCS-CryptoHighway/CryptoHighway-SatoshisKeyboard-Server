// VİTRİN DENETİMİ — SALT OKUR (2026-09-11). Deploy sonrası /health "storefront: violations 1"
// dedi; gövde yalnız sayıyı basıyor. Bu betik canlı dist'teki denetimi koşturup ihlalleri
// ADIYLA basar (secret yok; ürün/eşya kimlikleri basılır). Hiçbir satır YAZMAZ.
const g = require('/home/ubuntu/CryptoHighwayServer/dist/features/purchase/storefront-guard');
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const r = await g.runStorefrontAudit(new Date());
  const { violations, ...ozet } = r;
  console.log('ÖZET', JSON.stringify(ozet).slice(0, 1200));
  console.log('İHLAL SAYISI', (violations || []).length);
  for (const v of violations || []) console.log('İHLAL', JSON.stringify(v).slice(0, 700));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
