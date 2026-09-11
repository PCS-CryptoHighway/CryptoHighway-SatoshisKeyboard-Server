// TELEMETRİ NABZI (salt-okur) — "uygulama canlı mı ve konuşuyor mu".
//
// Neden: perf ölçümü gelmediğinde iki farklı sebep AYNI şekle sahiptir —
// (a) uygulama giriş duvarında takılı, ana sekmeye hiç varmadı (HUD orada
// senkronlanır), (b) sayaç hiç açılmadı. Birincisinde uygulama BAŞKA olay
// yazmaya devam eder; ikincisinde perf dışında her şey normaldir. Bu okuyucu
// son N dakikadaki TÜM olayları mesaja göre sayar, böylece iki sebep ayrışır.
//
// Sır basmaz: yalnız mesaj adı, sayı ve zaman.
const { PrismaClient } = require('@prisma/client');

(async () => {
  const p = new PrismaClient();
  try {
    const dakika = Number(process.env.DK || 30);
    const sinir = new Date(Date.now() - dakika * 60 * 1000);
    const olaylar = await p.uiErrorLog.findMany({
      where: { createdAt: { gte: sinir } },
      orderBy: { createdAt: 'desc' },
      take: 400,
    });
    const sayac = new Map();
    let enYeni = null;
    for (const o of olaylar) {
      const ad = (o.message || '(mesajsız)').slice(0, 60);
      sayac.set(ad, (sayac.get(ad) || 0) + 1);
      if (!enYeni || o.createdAt > enYeni) enYeni = o.createdAt;
    }
    const satirlar = [...sayac.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
    console.log('PENCERE son %d dk · olay %d · en yeni %s',
      dakika, olaylar.length, enYeni ? enYeni.toISOString() : 'YOK');
    if (olaylar.length === 0) {
      console.log('  ⇒ SESSİZ: bu pencerede hiç olay yok. Uygulama ya kapalı,');
      console.log('    ya ağsız, ya da hiç ekran açılmadı. "perf yok" tek başına');
      console.log('    sayacın kapalı olduğunu KANITLAMAZ.');
    }
    for (const [ad, n] of satirlar) console.log('  ' + ad.padEnd(52) + ' ' + n);
    const perf = olaylar.filter((o) => o.message === 'funnel perf_sample');
    if (perf.length) {
      const b = new Map();
      for (const o of perf) {
        let d = {};
        try { d = typeof o.context === 'string' ? JSON.parse(o.context) : (o.context || {}); } catch (_) {}
        const k = `${d.build || '?'} / ${d.ekran || '?'}`;
        b.set(k, (b.get(k) || 0) + 1);
      }
      console.log('PERF ÖRNEKLERİ (bu pencerede) n=%d', perf.length);
      for (const [k, n] of [...b.entries()].sort((a, b2) => b2[1] - a[1])) {
        console.log('  ' + k.padEnd(28) + ' ' + n);
      }
    } else {
      console.log('PERF ÖRNEĞİ YOK (bu pencerede)');
    }
  } catch (e) {
    console.log('HATA', String(e && e.message ? e.message : e).slice(0, 200));
  } finally {
    await p.$disconnect();
  }
})();
