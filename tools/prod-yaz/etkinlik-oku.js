// ETKİNLİK DEVRİ — SALT OKUR DOĞRULAMA (2026-09-11, 0g). Bayrak açıldıktan sonraki ilk :50'de
// üç tanımın yeni kopyası doğmalı: SCHEDULED satır sayısı, en yeni üç satırın kodu/penceresi,
// bitmiş tanım sayısı. Ortam değişkeninin canlı süreçte açık olup olmadığı DEĞER basılmadan
// ("açık"/"kapalı") söylenir. Hiçbir satır YAZMAZ.
const prisma = require('/home/ubuntu/CryptoHighwayServer/dist/core/config/db').default;
(async () => {
  const simdi = new Date();
  const scheduled = await prisma.liveEvent.findMany({
    where: { startsAt: { gt: simdi } },
    select: { code: true, status: true, startsAt: true, endsAt: true },
    orderBy: { startsAt: 'asc' },
    take: 6,
  });
  const toplam = await prisma.liveEvent.count();
  const bitmis = await prisma.liveEvent.count({ where: { endsAt: { lt: simdi } } });
  console.log('ETKINLIK', JSON.stringify({
    toplam, bitmis, gelecek: scheduled.length,
    gelecekSatirlar: scheduled.map(s => ({ code: s.code, status: s.status, basla: s.startsAt, bit: s.endsAt })),
    devirAnahtari: process.env.EVENT_ROTATION_ENABLED === 'true' ? 'bu süreçte açık' : 'bu süreçte kapalı/yok (pm2 süreci ayrı okur)',
  }));
  await prisma.$disconnect();
  process.exit(0);
})().catch(e => { console.error('HATA', String(e && e.message ? e.message : e).slice(0, 300)); process.exit(1); });
