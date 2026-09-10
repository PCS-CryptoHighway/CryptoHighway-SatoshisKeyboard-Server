// RELİK DROP HAVUZU — SALT OKUR SAYIM (2026-09-11, 0j "çıkar" doğrulaması). Canlı dist'teki
// `kademeliDropHavuzu` (TEK KAYNAK) ile havuzu sayar: toplam · içindeki doktrin reliği (0 olmalı).
// Karşılaştırma için süzgeçsiz eski koşulun sayısı da basılır. Hiçbir satır YAZMAZ.
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
const drop = require('/home/ubuntu/CryptoHighwayServer/dist/features/lfa/lfa.drop');
(async () => {
  const onekler = drop.DOKTRIN_RELIK_ONEKLERI;
  const havuz = await drop.kademeliDropHavuzu();
  const relik = havuz.filter(i => onekler.some(o => i.itemCode.startsWith(o)));
  const eski = await prisma.item.count({
    where: { status: 'ACTIVE', consumable: false, itemCode: { notIn: ['GOLD', 'REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL'] } },
  });
  const sahipRelik = await prisma.userItem.count({
    where: { quantity: { gt: 0 }, item: { OR: onekler.map(o => ({ itemCode: { startsWith: o } })) } },
  });
  console.log('HAVUZ', JSON.stringify({ onekler, yeniHavuz: havuz.length, havuzdaRelik: relik.length, eskiKosul: eski, sahipOlunanRelikSatiri: sahipRelik }));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e && e.message ? e.message : e).slice(0, 300)); process.exit(1); });
