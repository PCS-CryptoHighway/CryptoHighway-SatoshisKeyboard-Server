// meta alanının GERÇEK şekli — iddia değil ÖRNEK. Sır basmaz: yalnız alan adları
// ve kısaltılmış değerler; kullanıcı kimliği maskelenir.
const { PrismaClient } = require('@prisma/client');

(async () => {
  const p = new PrismaClient();
  try {
    const r = await p.uiErrorLog.findMany({
      where: { message: { in: ['funnel app_launch', 'funnel reached_game', 'funnel perf_sample'] } },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    for (const o of r) {
      const m = typeof o.meta === 'string' ? o.meta : JSON.stringify(o.meta);
      console.log(o.message
        + ' | appVersion=' + o.appVersion
        + ' | userId=' + (o.userId ? 'VAR(' + String(o.userId).slice(0, 6) + '…)' : 'null')
        + ' | ua=' + String(o.userAgent || '').slice(0, 50));
      console.log('   meta: ' + String(m).slice(0, 300));
    }
    const toplam = await p.uiErrorLog.count({ where: { message: 'funnel app_launch' } });
    const kimlikli = await p.uiErrorLog.count({
      where: { message: 'funnel app_launch', NOT: { userId: null } },
    });
    console.log('\napp_launch toplam ' + toplam + ' · userId DOLU olan ' + kimlikli);
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 200));
  } finally {
    await p.$disconnect();
  }
})();
