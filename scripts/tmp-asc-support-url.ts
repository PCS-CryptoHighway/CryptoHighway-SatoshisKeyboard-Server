import fs from 'fs';
import jwt from 'jsonwebtoken';
const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';
function token(): string {
  const keyId = process.env.ASC_KEY_ID!, issuerId = process.env.ASC_ISSUER_ID!;
  const keyPath = process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`;
  return jwt.sign({ iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now()/1000)+900 },
    fs.readFileSync(keyPath), { algorithm: 'ES256', header: { alg: 'ES256', kid: keyId, typ: 'JWT' } });
}
async function call(t: string, p: string) {
  const r = await fetch(`${API}${p}`, { headers: { Authorization: `Bearer ${t}` } });
  if (!r.ok) throw new Error(`${p} → ${r.status} ${await r.text()}`);
  return r.json() as any;
}
(async () => {
  const t = token();
  const vers = await call(t, `/v1/apps/${APP_ID}/appStoreVersions?limit=5`);
  for (const v of vers.data) {
    console.log(`VERSION ${v.attributes.versionString} state=${v.attributes.appStoreState ?? v.attributes.appVersionState} created=${v.attributes.createdDate}`);
    const locs = await call(t, `/v1/appStoreVersions/${v.id}/appStoreVersionLocalizations?limit=10`);
    for (const l of locs.data) {
      console.log(`   [${l.attributes.locale}] supportUrl=${JSON.stringify(l.attributes.supportUrl)} marketingUrl=${JSON.stringify(l.attributes.marketingUrl)}`);
    }
  }
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
