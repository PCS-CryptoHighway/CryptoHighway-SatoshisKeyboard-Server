// GERÇEK CİHAZDAKİ APPLE GİRİŞ HATASI — salt-okur (2026-09-19). Yazmaz; kimlik kısaltılır.
//
// giris-surum-dokumu.js: 14 günde cihaz·yayın `oauth/apple fail:apple.1000` ×1. Bu olay
// hangi build'de, ne zaman, hangi iOS'ta, aynı kurulum başka bir yolla girebildi mi?
// apple.1000 = ASAuthorizationError.unknown (1001 = kullanıcı iptal ETTİ; 1000 DEĞİL).
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && GUN=30 node -' < tools/prod-yaz/apple-giris-olay-oku.js
const { PrismaClient } = require('@prisma/client');
const meta = o => { try { const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {}); return m || {}; } catch (_) { return {}; } };
const k = s => (s ? String(s).slice(0, 8) : null);
(async () => {
  const p = new PrismaClient();
  try {
    const sinir = new Date(Date.now() - Number(process.env.GUN || 30) * 864e5);
    const hepsi = await p.uiErrorLog.findMany({ where: { createdAt: { gte: sinir } }, orderBy: { createdAt: 'asc' }, take: 40000 });
    const auth = hepsi.filter(o => ['auth_step', 'auth_fail'].includes(String(meta(o).event || '')));
    const olaylar = auth.filter(o => { const m = meta(o); return !m.sim && !m.dbg && m.step === 'oauth' && String(m.provider || '') === 'apple'; });
    console.log('İNCELENEN auth satırı', auth.length, '· cihaz·yayın apple oauth satırı', olaylar.length);
    // Başarı da sayılır — yalnız hatayı saymak "hiç başarı yok" ile "başarı kaydı yok"u ayıramaz.
    const say = new Map();
    for (const o of auth) {
      const m = meta(o);
      if (m.step !== 'oauth') continue;
      const kk = `${m.sim ? 'sim' : 'cihaz'}${m.dbg ? '·debug' : '·yayın'} ${m.provider || '?'} ${m.event} ${m.out || m.phase || m.result || m.status || ''} ${m.code || ''}`;
      say.set(kk, (say.get(kk) || 0) + 1);
    }
    for (const [kk, n] of [...say].sort()) console.log('   ', kk.padEnd(52), n);
    if (process.env.OZET) return;
    for (const o of olaylar) {
      const m = meta(o);
      console.log('  OLAY', JSON.stringify({ zaman: o.createdAt, olay: m.event, kod: m.code ?? null, build: m.build ?? o.appVersion, os: m.os ?? null, kurulum: k(m.install_id), oturum: k(m.sid), cevrimici: m.online ?? null }));
      // Aynı kurulum sonra hangi girişleri denedi / başardı?
      const sonra = auth.filter(x => meta(x).install_id && meta(x).install_id === m.install_id && x.createdAt >= o.createdAt)
        .map(x => `${meta(x).step}:${meta(x).event === 'auth_fail' ? 'fail ' + (meta(x).code || '') : (meta(x).phase || meta(x).result || meta(x).status || 'ok/enter')}`);
      console.log('    aynı kurulum sonrası:', sonra.slice(0, 12).join(' → ') || '(iz yok)');
    }
  } finally { await p.$disconnect(); }
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
