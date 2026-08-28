/**
 * ASC ÜRÜN İNCELEME NOTU — hizalama (2026-08-28).
 *
 *   ölçüm (HİÇBİR ŞEY YAZMAZ, varsayılan):
 *     npm run kapi:notlar
 *   gerçek yazım:
 *     ALLOW_WRITE=1 npm run kapi:notlar
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Envanter #90: *"her ürün için Review Information → screenshot + review
 * note girilir."* Ölçüldü (2026-08-28):
 *
 *   ekran görüntüsü : 13/13 ✅ COMPLETE   → o yarı KAPALI
 *   reviewNote      : 5/13 dolu           → 8'i BOŞ
 *
 * 🔴 VE DOLU OLAN 5'İ DE BİRBİRİNDEN AYRIŞMIŞ — kural ÜÇ yere yazılmış,
 *    üçü de farklı:
 *      · 3 ürün : "Virtual game content, no real-world value. Simulated
 *                  trading game — no real money."          (82 kar.)
 *      · 2 ürün : "Virtual in-game content. No real-world value."  (45 kar.)
 *      · doküman: "...See app-level Review Notes for demo flow."
 *    ([[feedback_muhur_kapsami_tiptir]]: elle yazılan kural ayrışır.)
 *
 * ═══ NEDEN ÖNEMLİ — ve neden bu uygulamada AYRI ═══════════════════════════
 * `reviewNote` Apple için ZORUNLU değildir. Ama bu uygulamanın en büyük red
 * riski **3.1.5(a)**: canlı fiyat çizen bir "trading" arayüzü. Reviewer her
 * ürün kartında *"sanal içerik, gerçek değeri yok, gerçek para yok"*
 * cümlesini görürse, o risk her temas noktasında bir kez daha düşer.
 * Boş bırakmak bir eksiklik değil, **kullanılmayan bir kalkandır.**
 *
 * ═══ KANONİK METİN — ve neden dördüncüsü İCAT EDİLMEDİ ═══════════════════
 * Var olan iki metinden UZUN olanı kanon seçildi: tek başına ayakta durur ve
 * reviewer'ı başka bir sayfaya göndermez (dokümandaki varyantın kusuru
 * buydu). Yeni cümle YAZILMADI — ayrışmayı üçten dörde çıkarmak olurdu.
 *
 * ⚠ GERİ ALMA: koşum, YAZMADAN ÖNCEKİ değeri satır satır basar. 8 ürün boş,
 * 2 ürün kısa varyantı taşıyor; geri almak o değerleri yeniden yazmaktır.
 * ⚠ GÖNDERİME DOKUNMAZ: ürünler incelemedeki gönderimde DEĞİL (ölçüldü —
 * 0/13 iliştirilmiş), bu yüzden not yazımı kuyruğa dokunmaz.
 */
import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';

/** Kanon — var olan iki metinden UZUN olanı. Yeni cümle icat edilmez. */
const KANON =
  'Virtual game content, no real-world value. Simulated trading game — no real money.';

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ÖLÇÜLEMEDİ: ASC_KEY_ID / ASC_ISSUER_ID yok.');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 ÖLÇÜLEMEDİ: anahtar yok — ${keyPath}`);
    process.exit(1);
  }
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function api(t: string, method: string, url: string, body?: unknown) {
  const res = await fetch(API + url, {
    method,
    headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function main(): Promise<void> {
  const t = token();
  const yaz = process.env.ALLOW_WRITE === '1';
  console.log(`\n═══ ASC İNCELEME NOTU HİZALAMA ${yaz ? '· 🔴 YAZIM AÇIK' : '· ölçüm (DRY RUN)'}\n`);
  console.log(`  kanon: "${KANON}"\n`);

  type Hedef = { tur: 'iap' | 'sub'; id: string; pid: string; mevcut: string | null };
  const hedefler: Hedef[] = [];

  const iaps = await api(t, 'GET', `/v1/apps/${APP_ID}/inAppPurchasesV2?limit=200&fields[inAppPurchases]=productId,reviewNote`);
  if (iaps.status !== 200) {
    console.error(`🔴 ÖLÇÜLEMEDİ: inAppPurchasesV2 → ${iaps.status}`);
    process.exit(1);
  }
  for (const p of iaps.json.data ?? []) {
    hedefler.push({ tur: 'iap', id: p.id, pid: p.attributes.productId, mevcut: p.attributes.reviewNote ?? null });
  }

  const gruplar = await api(t, 'GET', `/v1/apps/${APP_ID}/subscriptionGroups?limit=50`);
  if (gruplar.status !== 200) {
    console.error(`🔴 ÖLÇÜLEMEDİ: subscriptionGroups → ${gruplar.status}`);
    process.exit(1);
  }
  for (const g of gruplar.json.data ?? []) {
    const s = await api(t, 'GET', `/v1/subscriptionGroups/${g.id}/subscriptions?limit=100&fields[subscriptions]=productId,reviewNote`);
    if (s.status !== 200) {
      console.error(`🔴 ÖLÇÜLEMEDİ: subscriptions → ${s.status}`);
      process.exit(1);
    }
    for (const p of s.json.data ?? []) {
      hedefler.push({ tur: 'sub', id: p.id, pid: p.attributes.productId, mevcut: p.attributes.reviewNote ?? null });
    }
  }

  const sapan = hedefler.filter(h => h.mevcut !== KANON);
  console.log(`  ürün ${hedefler.length} · kanona uyan ${hedefler.length - sapan.length} · SAPAN ${sapan.length}\n`);
  if (sapan.length === 0) {
    console.log('✅ HEPSİ KANONDA.\n');
    process.exit(0);
  }

  console.log('  ── GERİ ALMA DEĞERLERİ (yazımdan ÖNCEKİ hâl) ──');
  for (const h of sapan) {
    console.log(`     ${h.pid.padEnd(34)} ${h.mevcut === null ? '(BOŞ)' : `"${h.mevcut}"`}`);
  }
  console.log('');

  if (!yaz) {
    console.log(`  ⓘ Yazım KAPALI. Gerçekten yazmak için: ALLOW_WRITE=1 npm run kapi:notlar\n`);
    process.exit(2);
  }

  let hata = 0;
  for (const h of sapan) {
    const url = h.tur === 'iap' ? `/v2/inAppPurchases/${h.id}` : `/v1/subscriptions/${h.id}`;
    const tip = h.tur === 'iap' ? 'inAppPurchases' : 'subscriptions';
    const r = await api(t, 'PATCH', url, {
      data: { type: tip, id: h.id, attributes: { reviewNote: KANON } },
    });
    if (r.status === 200) {
      console.log(`     ✅ ${h.pid}`);
    } else {
      console.log(`     🔴 ${h.pid} → HTTP ${r.status}  ${JSON.stringify(r.json)?.slice(0, 200)}`);
      hata++;
    }
  }
  console.log(`\n${hata === 0 ? '✅ HİZALANDI' : `🔴 ${hata} ürün yazılamadı`}\n`);
  process.exit(hata === 0 ? 0 : 1);
}

main().catch(e => {
  console.error('🔴 ÖLÇÜLEMEDİ:', e?.message ?? e);
  process.exit(1);
});
