// GİRİŞ ADIMI EŞLEŞMESİ (salt-okur) — "başlayan adım BİTİYOR mu?"
//
// 🔴 İLK ÖLÇÜMÜM YANLIŞTI ve sebebi klasik: sorgu `message` alanını
// `'funnel '` ile filtreliyordu, oysa başarısızlıklar AYRI bir kanaldan
// (`event: auth_fail`, `AuthTelemetry.report`) gidiyor. "14 günde tek bir hata
// yok" diye bir cümle kurmuştum — o cümle SORGUMUN körlüğüydü, uygulamanın
// gerçeği değil. Kapsamı ölçmeden yokluk iddia etmek pahalıdır.
//
// Bu sürüm auth ile ilgili TÜM satırları çeker (mesaj adına değil, meta'daki
// `event`e bakar) ve bir adımın terminal olayını üç yerde birden arar:
//   · auth_step out=ok / blocked / (enter dışındaki her şey)
//   · auth_fail  (aynı adım, aynı oturum)
// Eşleşmeyen `enter` = ASILI ADIM: ne başarı ne hata yazıldı, oturum sustu.
//
// Sır basmaz: yalnız adım adı, hata KODU (sabit sözlükten), sayı, süre.
const { PrismaClient } = require('@prisma/client');

function meta(o) {
  try {
    const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {});
    return m && typeof m === 'object' ? m : {};
  } catch (_) {
    return {};
  }
}

function medyan(a) {
  if (!a.length) return null;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
}

(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 14);
    const sinir = new Date(Date.now() - gun * 24 * 60 * 60 * 1000);
    // Mesaj adına GÜVENME — auth olayları iki ayrı yazıcıdan geliyor.
    const olaylar = await p.uiErrorLog.findMany({
      where: { createdAt: { gte: sinir } },
      orderBy: { createdAt: 'asc' },
      take: 30000,
    });
    if (!olaylar.length) { console.log('SESSİZ (vakum).'); return; }

    // Hangi mesaj adı hangi event'i taşıyor — kapsamı BASIYORUM.
    const mesajEvent = new Map();
    for (const o of olaylar) {
      const e = String(meta(o).event || '(meta yok)');
      const k = o.message + '  →  ' + e;
      mesajEvent.set(k, (mesajEvent.get(k) || 0) + 1);
    }
    console.log('PENCERE ' + gun + ' gün · satır ' + olaylar.length);
    console.log('AUTH İLGİLİ KANALLAR:');
    for (const e of [...mesajEvent.entries()].sort((a, b) => b[1] - a[1])) {
      if (!/auth/i.test(e[0])) continue;
      console.log('    ' + e[0].padEnd(52) + String(e[1]).padStart(6));
    }

    const authOlay = olaylar.filter((o) => {
      const ev = String(meta(o).event || '');
      return ev === 'auth_step' || ev === 'auth_fail';
    });
    console.log('auth satırı ' + authOlay.length);
    if (!authOlay.length) { console.log('🔴 REDDEDİLDİ — auth satırı yok.'); return; }

    const outlar = new Map(), kodlar = new Map();
    for (const o of authOlay) {
      const m = meta(o);
      if (m.event === 'auth_step') {
        const v = String(m.out || '(yok)');
        outlar.set(v, (outlar.get(v) || 0) + 1);
      } else {
        const k = String(m.step || '?') + ' / ' + String(m.code || '?');
        kodlar.set(k, (kodlar.get(k) || 0) + 1);
      }
    }
    console.log('auth_step out: ' + [...outlar.entries()].sort((a, b) => b[1] - a[1])
      .map((e) => e[0] + '=' + e[1]).join(' · '));
    console.log('auth_fail KODLARI (en sık 12):');
    for (const e of [...kodlar.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12)) {
      console.log('    ' + e[0].padEnd(44) + String(e[1]).padStart(5));
    }

    const oturumlar = new Map();
    for (const o of authOlay) {
      const m = meta(o);
      const k = m.sid || m.install_id;
      if (!k) continue;
      if (!oturumlar.has(k)) oturumlar.set(k, []);
      oturumlar.get(k).push(o);
    }
    console.log('oturum ' + oturumlar.size);
    if (oturumlar.size < 2) { console.log('🔴 REDDEDİLDİ — oturum ayrımı yok.'); return; }

    const istat = new Map();
    const al = (s) => {
      if (!istat.has(s)) istat.set(s, { enter: 0, ok: 0, hata: 0, asili: 0, sureler: [] });
      return istat.get(s);
    };
    for (const dizi of oturumlar.values()) {
      const acik = new Map();
      for (const o of dizi) {
        const m = meta(o);
        const step = String(m.step || '(adsız)');
        if (m.event === 'auth_step' && String(m.out) === 'enter') {
          if (acik.has(step)) al(step).asili++;
          acik.set(step, o);
          al(step).enter++;
        } else {
          const a = acik.get(step);
          if (!a) continue;
          const k = al(step);
          if (m.event === 'auth_fail') k.hata++; else k.ok++;
          k.sureler.push((o.createdAt - a.createdAt) / 1000);
          acik.delete(step);
        }
      }
      for (const [step] of acik) al(step).asili++;
    }

    console.log('\n── ADIM ADIM: başlayan bitiyor mu (ok + hata + ASILI) ──');
    const satirlar = [...istat.entries()].sort((a, b) => b[1].enter - a[1].enter);
    for (const [step, k] of satirlar) {
      const oran = k.enter ? ((k.asili / k.enter) * 100).toFixed(1) : '0.0';
      const md = medyan(k.sureler);
      console.log('  ' + step.padEnd(24)
        + ' enter ' + String(k.enter).padStart(5)
        + ' · ok ' + String(k.ok).padStart(5)
        + ' · hata ' + String(k.hata).padStart(4)
        + ' · ASILI ' + String(k.asili).padStart(4) + ' (' + oran + '%)'
        + (md !== null ? ' · medyan ' + md.toFixed(2) + 's' : ''));
    }
    const t = satirlar.reduce((a, e) => {
      a.enter += e[1].enter; a.asili += e[1].asili; a.hata += e[1].hata; return a;
    }, { enter: 0, asili: 0, hata: 0 });
    console.log('  TOPLAM enter ' + t.enter + ' · hata ' + t.hata + ' · ASILI ' + t.asili
      + ' (' + (t.enter ? ((t.asili / t.enter) * 100).toFixed(1) : '0') + '%)');
  } catch (e) {
    console.log('HATA ' + String(e && e.message ? e.message : e).slice(0, 300));
  } finally {
    await p.$disconnect();
  }
})();
