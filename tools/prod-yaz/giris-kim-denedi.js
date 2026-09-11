// GİRİŞ — KİM DENEDİ (salt-okur). "OAuth 129 denemede 0 başarı" cümlesi bir
// FELAKET de olabilir bir GELİŞTİRME GÜRÜLTÜSÜ de; ikisi aynı şekle sahip.
//
// Ham sayı yanıltır: 129 deneme kaç CİHAZDAN geldi? Kaçı simülatör (`sim=1`),
// kaçı debug yapısı (`dbg=1`)? Hepsi tek bir geliştirme cihazından geliyorsa
// "oyuncu giremiyor" demek yanlış olur. Bu okuyucu tam o ayrımı yapar ve
// SÜRÜM ÇİZGİSİNİ de basar: kusur hep var mıydı, yoksa bir build'de mi doğdu?
//
// Sır basmaz: cihaz kimliği KISALTILIR (ilk 8), yalnız sayı ve build.
const { PrismaClient } = require('@prisma/client');

function meta(o) {
  try {
    const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {});
    return m && typeof m === 'object' ? m : {};
  } catch (_) {
    return {};
  }
}

(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 30);
    const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
    const olaylar = await p.uiErrorLog.findMany({
      where: { createdAt: { gte: sinir } },
      orderBy: { createdAt: 'asc' },
      take: 40000,
    });
    const ilgi = olaylar.filter((o) => {
      const m = meta(o);
      const ev = String(m.event || '');
      return (ev === 'auth_step' || ev === 'auth_fail') && String(m.step || '') === 'oauth';
    });
    if (!ilgi.length) { console.log('SESSİZ — oauth satırı yok (vakum).'); return; }

    let sim = 0, dbg = 0, gercek = 0;
    const cihaz = new Map();   // install_id → {deneme, basari, hata, sim, dbg}
    const buildTab = new Map();
    for (const o of ilgi) {
      const m = meta(o);
      const id = String(m.install_id || '?').slice(0, 8);
      if (!cihaz.has(id)) cihaz.set(id, { deneme: 0, basari: 0, hata: 0, sim: 0, dbg: 0 });
      const c = cihaz.get(id);
      const simMi = String(m.sim || '0') === '1';
      const dbgMi = String(m.dbg || '0') === '1';
      if (simMi) { sim++; c.sim++; } else if (dbgMi) { dbg++; c.dbg++; } else gercek++;
      const b = String(m.build || '?');
      if (!buildTab.has(b)) buildTab.set(b, { enter: 0, ok: 0, fail: 0 });
      const bt = buildTab.get(b);
      if (m.event === 'auth_fail') { c.hata++; bt.fail++; }
      else if (String(m.out) === 'enter') { c.deneme++; bt.enter++; }
      else if (String(m.out) === 'ok') { c.basari++; bt.ok++; }
    }

    console.log('PENCERE ' + gun + ' gün · oauth satırı ' + ilgi.length);
    console.log('ORTAM: simülatör ' + sim + ' · debug yapısı ' + dbg + ' · GERÇEK ' + gercek);
    console.log('\n── CİHAZ BAŞINA (install_id ilk 8) ──');
    for (const e of [...cihaz.entries()].sort((a, b) => b[1].deneme - a[1].deneme)) {
      const [id, c] = e;
      console.log('  ' + id.padEnd(10)
        + ' deneme ' + String(c.deneme).padStart(4)
        + ' · başarı ' + String(c.basari).padStart(3)
        + ' · hata ' + String(c.hata).padStart(4)
        + (c.sim ? ' · SİM' : '') + (c.dbg ? ' · DEBUG' : ''));
    }
    console.log('\n── SÜRÜM ÇİZGİSİ (kusur hep var mıydı?) ──');
    for (const e of [...buildTab.entries()].sort((a, b) => Number(a[0]) - Number(b[0]))) {
      const [b, t] = e;
      console.log('  build ' + b.padEnd(6)
        + ' enter ' + String(t.enter).padStart(4)
        + ' · ok ' + String(t.ok).padStart(3)
        + ' · fail ' + String(t.fail).padStart(4));
    }
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 300));
  } finally {
    await p.$disconnect();
  }
})();
