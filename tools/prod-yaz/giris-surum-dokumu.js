// GİRİŞ SONUCU — SÜRÜM KIRILIMI (salt-okur · 2026-09-19). Hiçbir satır YAZMAZ, sır basmaz.
//
// giris-ham-sayim.js 14 günde: oauth 55 enter → 5 ok (gid.-1 ×26 · apple.1000 ×23) ve
// firebase_signin 72 → 1 ok (firebase.17004 ×71). Gönderimden önce tek soru: bu arıza
// App Store'daki 272'de mi, yoksa İNCELEMEYE GİDECEK yeni build'lerde (39x) de mi var?
// Yeni build'de de varsa inceleme "Apple ile Giriş çalışmıyor" diye reddeder.
//
// Ayrıca 17004'ün kaç FARKLI oturumdan geldiği: aynı kişinin tekrar tekrar yanlış şifre
// denemesi ile sistematik bir kırılma aynı toplamı üretir.
//
// Koşum: ssh … 'cd /home/ubuntu/CryptoHighwayServer && GUN=14 node -' < tools/prod-yaz/giris-surum-dokumu.js
const { PrismaClient } = require('@prisma/client');
const meta = o => {
  try { const m = typeof o.meta === 'string' ? JSON.parse(o.meta) : (o.meta || {}); return m && typeof m === 'object' ? m : {}; }
  catch (_) { return {}; }
};
(async () => {
  const p = new PrismaClient();
  try {
    const gun = Number(process.env.GUN || 14);
    const sinir = new Date(Date.now() - gun * 864e5);
    const olaylar = await p.uiErrorLog.findMany({ where: { createdAt: { gte: sinir } }, take: 30000 });
    const auth = olaylar.filter(o => ['auth_step', 'auth_fail'].includes(String(meta(o).event || '')));
    console.log('PENCERE', gun, 'gün · auth satırı', auth.length);
    if (!auth.length) { console.log('SESSİZ (vakum).'); return; }
    const t = new Map();
    for (const o of auth) {
      const m = meta(o);
      const adim = String(m.step || '?');
      if (!['oauth', 'firebase_signin'].includes(adim)) continue;
      const surum = String(m.build || m.appBuild || o.appVersion || '?');
      const saglayici = String(m.provider || m.method || '');
      const sonuc = m.event === 'auth_fail' ? `fail:${m.code || '?'}` : String(m.phase || m.result || m.status || 'enter');
      const ortam = `${m.sim ? 'SİMÜLATÖR' : 'cihaz'}${m.dbg ? '·debug' : '·yayın'}`;
      const k = `${ortam} · ${adim}${saglayici ? '/' + saglayici : ''} · ${sonuc}`;
      if (!t.has(k)) t.set(k, { n: 0, sid: new Set(), kul: new Set() });
      const r = t.get(k); r.n++; if (m.sid) r.sid.add(String(m.sid)); if (o.userId) r.kul.add(o.userId);
    }
    for (const [k, r] of [...t.entries()].sort()) {
      console.log(' ', k.padEnd(62), String(r.n).padStart(4), '· oturum', String(r.sid.size).padStart(3), '· kullanıcı', r.kul.size);
    }
    const ornek = auth.find(o => meta(o).step === 'oauth');
    if (ornek) console.log('ÖRNEK META ANAHTARLARI (değer basılmaz):', Object.keys(meta(ornek)).join(','), '· appVersion alanı dolu mu:', Boolean(ornek.appVersion));
  } finally { await p.$disconnect(); }
})().catch(e => { console.error('HATA', String(e).slice(0, 300)); process.exit(1); });
