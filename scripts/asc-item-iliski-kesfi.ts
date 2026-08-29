/**
 * `reviewSubmissionItems` HANGİ İLİŞKİ ADLARINI KABUL EDİYOR — ASC'ye sor.
 *
 *   npx tsx scripts/asc-item-iliski-kesfi.ts
 *
 * NEDEN: `asc-urunleri-ilistir.ts` ilk koşumda 14/14 kalemi ekleyemedi:
 *   409 · "'inAppPurchaseV2' is not a relationship on the resource
 *          'reviewSubmissionItems'"
 * İlişki adları BELGEDEN değil, ASC'nin KENDİ döndürdüğü kalemlerden
 * okunmalı — tahmin etmek tam da bu hatayı üretti.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const BUNDLE = 'com.pcs.cryptohighway';

function token(): string {
  const keyId = process.env.ASC_KEY_ID!;
  const issuerId = process.env.ASC_ISSUER_ID!;
  return jwt.sign(
    { iss: issuerId, exp: Math.floor(Date.now() / 1000) + 900, aud: 'appstoreconnect-v1' },
    fs.readFileSync(path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`), 'utf8'),
    { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } },
  );
}
const t = token();
async function get(u: string) {
  const r = await fetch(API + u, { headers: { Authorization: `Bearer ${t}` } });
  const txt = await r.text();
  let j: Record<string, any> = {};
  try {
    j = txt ? JSON.parse(txt) : {};
  } catch {
    /* boş */
  }
  return { status: r.status, json: j, txt };
}

(async () => {
  const apps = await get('/v1/apps?limit=20');
  const app = (apps.json.data ?? []).find(
    (a: Record<string, any>) => a.attributes?.bundleId === BUNDLE,
  );
  console.log(`APP ${app.id}\n`);

  const subs = await get(`/v1/reviewSubmissions?filter[app]=${app.id}&limit=50`);
  for (const s of subs.json.data ?? []) {
    const items = await get(`/v1/reviewSubmissions/${s.id}/items?limit=200`);
    const n = (items.json.data ?? []).length;
    console.log(`SUB ${s.id} state=${s.attributes.state} submitted=${s.attributes.submitted} · kalem ${n}`);
    for (const it of items.json.data ?? []) {
      const rels = Object.entries(it.relationships ?? {})
        .filter(([, v]: [string, any]) => v?.data)
        .map(([k, v]: [string, any]) => `${k}→${v.data.type}:${v.data.id}`);
      console.log(`   ITEM ${it.id}`);
      console.log(`        TÜM ilişki anahtarları: ${Object.keys(it.relationships ?? {}).join(', ')}`);
      console.log(`        DOLU olanlar          : ${rels.join(' | ') || '(yok)'}`);
    }
  }
})();
