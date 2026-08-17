/**
 * 🔴 ABONELİK AÇIKLAMALARI — "P1X" İDDİASI SÖKÜLÜR (ön kontrol + tek komut).
 *
 *   ön kontrol (HİÇBİR ŞEY YAZMAZ):
 *     set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/asc-fix-subscription-copy.ts
 *   gerçek koşum:
 *     ALLOW_WRITE=1 set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/asc-fix-subscription-copy.ts
 *
 * ═══ NEDEN VAR — COMPLIANCE ÇELİŞKİSİ, İNCELEME AÇIKKEN ═══════════════════
 * 2026-08-17'de ASC'ye soruldu ve DÖRT aboneliğin dördünün de açıklaması
 * "P1X" satıyor:
 *   basic     "Monthly in-game P1X bonus and starter perks."
 *   premium   "Monthly in-game P1X boost and premium perks."
 *   pro       "Monthly in-game P1X boost and pro-tier perks."
 *   ultimate  "Top-tier monthly in-game P1X and all perks."
 *
 * Oysa aynı ürünün ÜÇ ayrı yerinde bunun TERSİ taahhüt edilmiş:
 *  1. Apple inceleme notu (`review-notes.md`): *"The primary reward currency
 *     P1X is NEVER SOLD and is NOT included in any IAP or subscription."*
 *  2. Oyuncuya gösterilen disclaimer (prod'dan canlı okundu): *"P1X is NEVER
 *     sold and is NOT included in any subscription or in-app purchase."*
 *  3. Sunucu kodu: `tier-grant.config.ts` sekiz satırda `p1x: '0'` (LİTERAL
 *     tip — `'1000'` yazan satır tsc'den geçmez) + `refuseP1xGrant` çalışma
 *     zamanı reddi + test. ÜÇ savunma katmanı.
 *
 * Yani sunucu P1X vermiyor, oyun "asla satılmaz" diyor, reviewer'a da öyle
 * yazılmış — ama **App Store ürün sayfası P1X satıyor**. Bu bir metin hatası
 * değil, uygulamanın kendi compliance iddiasını çürüten bir beyan; ve
 * build 246 ile inceleme AÇIKKEN yayında.
 *
 * ⚠ Bu script SÜRÜME DOKUNMAZ. Abonelik yerelleştirmesi sürüm durumundan
 * bağımsızdır (aynı gerekçe `asc-fix-subscriptions.ts` başlığında da yazılı);
 * incelemedeki 1.2 etkilenmez, kuyruk sırası SIFIRLANMAZ.
 *
 * ⚠ YENİ METİN NE SÖYLÜYOR: Gold + ekipman + scroll — yani sunucunun
 * GERÇEKTEN verdiği şeyler (`tier-grant.config.ts`). Sayı YAZILMIYOR: ASC
 * metni uygulama içi merdivenden bağımsız güncellenir ve bir daha ayrışırsa
 * aynı sınıf kusur doğar. "Ne verildiği" kalıcı, "kaç verildiği" uygulamada.
 *
 * ⚠ VE APPLE'IN SINIRI ÖLÇÜLDÜ, TAHMİN EDİLMEDİ: `description` EN FAZLA
 * **55 KARAKTER**. İlk yazımda daha uzun metinler denedim ve dört PATCH de
 * HTTP 409 `TOO_LONG` döndü — **hiçbiri yazılmadı**, yani kısmi bir durum
 * oluşmadı. Sınır Apple'a sorularak öğrenildi ("Max number of characters is
 * (55)") ve metinler o bütçeye çekildi. 55 karakterde "P1X asla dahil
 * değildir" cümlesi SIĞMIYOR; bu yüzden strateji "iddiayı çürüt" değil
 * **"iddiayı hiç yapma"** oldu — taahhüdün kendisi zaten üç yerde duruyor.
 */

import fs from 'fs';
import path from 'path';
import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = '6758083635';

/** Yeni açıklamalar — P1X YOK, sunucunun gerçekten verdiği şeyler. */
const YENI: Record<string, { name: string; description: string }> = {
  // ⚠ APPLE SINIRI: description EN FAZLA 55 KARAKTER (ölçüldü — ilk yazımda
  // dört PATCH de HTTP 409 TOO_LONG döndü ve HİÇBİRİ yazılmadı; sınır tahmin
  // edilmedi, Apple'a sorularak öğrenildi: "Max number of characters is (55)").
  //
  // 55 karakterde "P1X asla dahil değildir" cümlesi SIĞMIYOR. O yüzden strateji
  // değişti: iddiayı ÇÜRÜTMEK yerine YAPMAMAK — metin yalnız gerçekten verilen
  // şeyi sayar (Gold + ekipman + scroll). "P1X satılmaz" taahhüdü zaten ÜÇ
  // yerde duruyor: inceleme notu · oyun içi disclaimer · sunucu kodu.
  // Buradaki iş o taahhüdü TEKRARLAMAK değil, ÇELİŞMEMEK.
  //
  // Sayı YAZILMIYOR: ASC metni uygulama içi merdivenden bağımsız güncellenir;
  // sayı yazmak yeni bir ayrışma kaynağı olur ("ne verildiği" kalıcı,
  // "kaç verildiği" uygulamada).
  'com.cryptohighway.sub.basic': {
    name: 'Basic',
    description: 'Monthly in-game Gold, forge scrolls and a starter item.',
  },
  'com.cryptohighway.sub.premium': {
    name: 'Premium',
    description: 'Monthly Gold plus the full base equipment set.',
  },
  'com.cryptohighway.sub.pro': {
    name: 'Pro',
    description: 'Monthly Gold, Paragon equipment and two masters.',
  },
  'com.cryptohighway.sub.ultimate': {
    name: 'Ultimate',
    description: 'Endgame: monthly Gold, every item, every master.',
  },
};

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ASC_KEY_ID / ASC_ISSUER_ID yok — auth env dosyasını source et.');
    process.exit(1);
  }
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`)),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function api(
  t: string,
  method: string,
  url: string,
  body?: unknown,
): Promise<{ status: number; json: any }> {
  const res = await fetch(API + url, {
    method,
    headers: {
      Authorization: `Bearer ${t}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function main(): Promise<void> {
  const write = process.env.ALLOW_WRITE === '1';
  console.log(
    write
      ? '== GERÇEK KOŞUM =='
      : '== ÖN KONTROL — hiçbir şey yazılmaz (yazmak için ALLOW_WRITE=1) ==\n',
  );
  const t = token();

  const gruplar = await api(t, 'GET', `/v1/apps/${APP_ID}/subscriptionGroups?limit=10`);
  let degisecek = 0;
  let yazildi = 0;

  for (const g of gruplar.json?.data ?? []) {
    const subs = await api(
      t,
      'GET',
      `/v1/subscriptionGroups/${g.id}/subscriptions?limit=50&fields[subscriptions]=productId,name`,
    );
    for (const s of subs.json?.data ?? []) {
      const pid: string = s.attributes?.productId;
      const hedef = YENI[pid];
      if (!hedef) continue;

      const locs = await api(t, 'GET', `/v1/subscriptions/${s.id}/subscriptionLocalizations?limit=10`);
      for (const l of locs.json?.data ?? []) {
        const a = l.attributes;
        const p1xVar = /P1X/i.test(a.description ?? '');
        if (!p1xVar && a.description === hedef.description) {
          console.log(`  ✅ ${pid} [${a.locale}] — zaten temiz`);
          continue;
        }
        degisecek++;
        console.log(`  🔴 ${pid} [${a.locale}]`);
        console.log(`     ESKİ: ${a.description}`);
        console.log(`     YENİ: ${hedef.description}`);

        if (!write) continue;
        const r = await api(t, 'PATCH', `/v1/subscriptionLocalizations/${l.id}`, {
          data: {
            type: 'subscriptionLocalizations',
            id: l.id,
            attributes: { name: hedef.name, description: hedef.description },
          },
        });
        if (r.status >= 200 && r.status < 300) {
          console.log('     → YAZILDI ✅');
          yazildi++;
        } else {
          console.log(`     → 🔴 HTTP ${r.status}: ${JSON.stringify(r.json?.errors?.[0] ?? {}).slice(0, 200)}`);
        }
      }
    }
  }

  if (degisecek === 0) {
    console.log('\n== TEMİZ — hiçbir açıklamada P1X iddiası yok.\n');
    return;
  }
  console.log(
    write
      ? `\n== ${yazildi}/${degisecek} yazıldı.\n`
      : `\n== ÖN KONTROL: ${degisecek} açıklama DEĞİŞECEK. Uygulamak için:\n` +
          '   ALLOW_WRITE=1 npx tsx scripts/asc-fix-subscription-copy.ts\n',
  );
}

main().catch(e => {
  console.error('HATA:', e);
  process.exit(1);
});
