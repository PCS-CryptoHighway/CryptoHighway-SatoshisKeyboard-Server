// İKİNCİ API DOĞRULAMASI (X19) — `tools/dev/ikinci-api.sh` DOGRULA=1 KIMLIK=mock çağırır.
// Yalnız betiğin açtığı WS'i kapalı API'ye (BASE) konuşur; ana dev API'ye (3000) istek atmaz.
// Ölçtüğü: /health fiyat yazarı 'off' · P01 ders listesinde · P01 seferi açılır · tur 409 MARKET_OFFLINE.
import { randomBytes } from 'node:crypto';

const BASE = process.env.BASE;
if (!BASE || !/^http:\/\/127\.0\.0\.1:\d+$/.test(BASE) || BASE.endsWith(':3000')) {
  console.error('🔴 BASE yalnız ikinci API (127.0.0.1, 3000 değil)');
  process.exit(2);
}
// firebase-auth.mock biçimi: `mock-token.` + base64url(JSON). Misafir (anon) — e-posta yok.
const uid = `x19dogrula${randomBytes(6).toString('hex')}`;
const tok = 'Bearer mock-token.' + Buffer.from(JSON.stringify({ uid, anon: true })).toString('base64url');

let kirmizi = 0;
const ol = (ad, iyi, ayrinti) => { console.log(`   ${iyi ? '✓' : '✗'} ${ad}${ayrinti ? ' · ' + ayrinti : ''}`); if (!iyi) kirmizi++; };
const iste = async (yol, secim = {}) => {
  const r = await fetch(BASE + yol, { ...secim, headers: { Authorization: tok, 'Content-Type': 'application/json', ...(secim.headers ?? {}) } });
  let govde = null; try { govde = await r.json(); } catch { /* gövdesiz */ }
  return { s: r.status, g: govde };
};

const h = await (await fetch(BASE + '/health')).json();
ol('health price=off', h?.metrics?.price?.status === 'off', `status=${h?.status} db=${h?.db} redis=${h?.redis}`);
// /health genel hükmü (bilgi): hangi parça ok değil — kırmızı sayılmaz, rapora girer.
const okDegil = [];
for (const [k, v] of Object.entries(h ?? {})) if (v && typeof v === 'object' && 'status' in v && v.status !== 'ok') okDegil.push(`${k}=${v.status}`);
for (const [k, v] of Object.entries(h?.metrics ?? {})) if (v && typeof v === 'object' && v.status !== 'ok') okDegil.push(`metrics.${k}=${v.status}`);
if (h?.workers) okDegil.push('workers=' + JSON.stringify(h.workers));
console.log(`   · /health ok olmayanlar: ${okDegil.join(' · ') || '-'}`);

// Misafir oturumu: istemci gibi önce kimlik açılışı (kullanıcı satırı, GUEST_ENABLED bayrağı dev'den kopya).
const ac = await iste('/users/guest', { method: 'POST', body: JSON.stringify({ platform: 'IOS', birthDate: '1990-01-01' }) });
console.log(`   · misafir açılışı POST /users/guest → ${ac.s}${ac.s >= 300 ? ' · ' + JSON.stringify(ac.g).slice(0, 120) : ''}`);

const l = await iste('/sk/train/dersler');
const ids = Array.isArray(l.g?.data) ? l.g.data.map((d) => d.id) : [];
ol('GET /sk/train/dersler 200 + P01', l.s === 200 && ids.includes('P01'), `${l.s} · ${ids.join(',') || JSON.stringify(l.g).slice(0, 120)}`);

// P01 seferi açılışta ilk turu kurar → canlı fiyat yoksa açılış KENDİSİ 409 MARKET_OFFLINE (yasMs null).
// Açılırsa (başka kalıp düzeni) ilk tur aynı kodla durmalı. İkisi de «tur bekler» hâlidir.
const s = await iste('/sk/train/dersler/P01/sefer', { method: 'POST' });
const seferId = s.g?.data?.id;
if (s.s === 409) {
  ol('POST P01 sefer → 409 MARKET_OFFLINE', s.g?.code === 'MARKET_OFFLINE', `${s.s} · ${s.g?.code ?? ''} · ${JSON.stringify(s.g?.details ?? null)}`);
} else {
  ol('POST P01 sefer 201/200', (s.s === 201 || s.s === 200) && !!seferId, `${s.s}${seferId ? '' : ' · ' + JSON.stringify(s.g).slice(0, 160)}`);
  if (seferId) {
    const t = await iste(`/sk/train/sefer/${seferId}/tur`, {
      method: 'POST',
      headers: { 'Idempotency-Key': `x19-${randomBytes(8).toString('hex')}` },
      body: JSON.stringify({ kalip: 'tp-sl-tur', karar: { req: 0, tp: 1, sl: 1 } }),
    });
    ol('POST tur → 409 MARKET_OFFLINE', t.s === 409 && t.g?.code === 'MARKET_OFFLINE', `${t.s} · ${t.g?.code ?? ''} · ${JSON.stringify(t.g?.details ?? t.g).slice(0, 160)}`);
  }
}

if (kirmizi) { console.error(`🔴 ${kirmizi} kırmızı`); process.exit(1); }
