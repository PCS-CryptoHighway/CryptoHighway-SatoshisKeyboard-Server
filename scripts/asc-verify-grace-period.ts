/**
 * BILLING GRACE PERIOD — Apple'ın KENDİ kaydından doğrulama (2026-08-24)
 *
 * ═══ NİYE VAR ═════════════════════════════════════════════════════════════
 * Runbook §4b bu kalemi READER-EL olarak taşıyordu ve doğrulaması *"bana
 * söyle"* idi. Reader *"grace period açıldı"* dedi — ama bu deponun kayıtlı
 * dersi net: **söylenen bir şey ölçülmüş bir şey değildir.** Aynı sınıfta
 * daha önce `.storekit` ↔ ASC ayrışması yaşandı: iki taraf da kendi içinde
 * "yeşil"di, aralarındaki fark kimseye görünmüyordu.
 *
 * ═══ NİYE PARA KALEMİ ═════════════════════════════════════════════════════
 * Grace period, kartı geçmeyen abonenin erişimini 16 güne kadar KORUR.
 * Kapalıyken ödemeye niyeti olan ama kartı yenilenen oyuncu ANINDA düşer —
 * Apple bunu "involuntary churn" diye sayar ve grace period tek panzehiridir.
 *
 * 🔴 VE SUNUCU BU SİNYALİ ZATEN BEKLİYOR: `subscription.service.ts` Apple'ın
 * `GRACE_PERIOD_EXPIRED` bildirimini işliyor, `refund.schema.ts`
 * `SUBSCRIPTION_IN_GRACE_PERIOD` durumunu tanıyor. Yani ayar kapalıyken
 * sunucu, Apple'ın HİÇ GÖNDERMEYECEĞİ bir sinyali bekliyordu.
 *
 * ═══ VAKUM KORUMASI ═══════════════════════════════════════════════════════
 * Boş liste "grace period yok" DEĞİL, "bakılamadı" olabilir. Emsal aynı
 * dizinde yazılı (`asc-verify-free-trial.ts`): yarım liste tam listeyle aynı
 * şekle sahiptir. Bu yüzden:
 *   · HTTP 200 dışında her şey ÖLÇÜLEMEDİ (exit 1) — sessiz 0 YOK
 *   · abonelik grubu bulunamazsa ÖLÇÜLEMEDİ — "kapalı" DENMEZ
 *
 * 🪞 VE BU SCRIPT İLK YAZIMINDA KENDİ DERSİNİ ÇİĞNEDİ (2026-08-24):
 * grace period'ı ABONELİK GRUBU düzeyinde sordum, Apple 404 döndü, ben de
 * "KURULMAMIŞ" diye rapor ettim. Reader *"açtım"* demişti ve HAKLIYDI —
 * ayar APP düzeyindedir (`/v1/apps/{id}/subscriptionGracePeriod`, TEKİL).
 * Yani 404 "yok" demek değil, "BU ADRESTE yok" demekti
 * ([[feedback-yokluk-iddiasi]]: bir yokluk iddiası, yönteminin KAPSAMI
 * kadar geçerlidir). Doğru adres sorulunca kayıt oradaydı:
 *     optIn true · sandboxOptIn true · SIXTEEN_DAYS · ALL_RENEWALS
 *
 * Çıkış: 0 = AÇIK · 1 = kapalı ya da ölçülemedi.
 */
import fs from 'fs';
import path from 'path';

import jwt from 'jsonwebtoken';

const API = 'https://api.appstoreconnect.apple.com';
const APP_ID = process.env.ASC_APP_ID ?? '6758083635';

function token(): string {
  const keyId = process.env.ASC_KEY_ID;
  const issuerId = process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error('🔴 ÖLÇÜLEMEDİ: ASC_KEY_ID / ASC_ISSUER_ID yok — auth env source edilmedi.');
    process.exit(1);
  }
  const keyPath = path.resolve(
    process.cwd(),
    process.env.ASC_KEY_PATH ?? `secrets/AuthKey_${keyId}.p8`,
  );
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 ÖLÇÜLEMEDİ: anahtar dosyası yok (${keyPath})`);
    process.exit(1);
  }
  return jwt.sign(
    { iss: issuerId, aud: 'appstoreconnect-v1', exp: Math.floor(Date.now() / 1000) + 900 },
    fs.readFileSync(keyPath),
    { algorithm: 'ES256', keyid: keyId },
  );
}

async function get(t: string, url: string): Promise<{ status: number; json: unknown }> {
  const res = await fetch(API + url, { headers: { Authorization: `Bearer ${t}` } });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

async function main(): Promise<number> {
  const t = token();

  // 🔴 APP DÜZEYİ — grup düzeyi DEĞİL. Grup düzeyine sorulunca Apple 404
  // döner ve bu "kurulmamış" diye OKUNUR; ilk yazımda tam bu oldu.
  const r = await get(t, `/v1/apps/${APP_ID}/subscriptionGracePeriod`);

  if (r.status === 404) {
    console.error('🔴 GRACE PERIOD KURULMAMIŞ (Apple app kaydında yok).');
    console.error('   Kartı geçmeyen abone ANINDA erişimini kaybediyor.');
    return 1;
  }
  if (r.status !== 200) {
    // 🔴 VAKUM: 200 dışında hiçbir şey hüküm üretmez.
    console.error(`🔴 ÖLÇÜLEMEDİ: HTTP ${r.status} — Apple'a bakılamadı.`);
    console.error('   Bu "grace period kapalı" DEĞİLDİR.');
    return 1;
  }

  const a = (r.json as { data?: { attributes?: Record<string, unknown> } })?.data?.attributes;
  if (!a) {
    console.error('🔴 ÖLÇÜLEMEDİ: 200 döndü ama gövde boş — şema değişmiş olabilir.');
    return 1;
  }

  console.log("\n═══ BILLING GRACE PERIOD (Apple'ın kendi kaydı) ═══\n");
  console.log(`   optIn         : ${String(a.optIn)}`);
  console.log(`   sandboxOptIn  : ${String(a.sandboxOptIn)}`);
  console.log(`   duration      : ${String(a.duration)}`);
  console.log(`   renewalType   : ${String(a.renewalType)}`);
  console.log('');

  if (a.optIn !== true) {
    console.error(`🔴 GRACE PERIOD KAPALI (optIn=${String(a.optIn)}).`);
    console.error('   ⚠ Sunucu `GRACE_PERIOD_EXPIRED` bildirimini işliyor — kapalıyken');
    console.error('     Apple o sinyali HİÇ GÖNDERMİYOR, yani kod boşuna bekliyor.');
    return 1;
  }

  console.log('✅ GRACE PERIOD AÇIK.');
  console.log('   Sunucunun beklediği `GRACE_PERIOD_EXPIRED` sinyali artık gerçekten gelebilir');
  console.log('   (`subscription.service.ts` → EXPIRED · `refund.schema.ts` → SUBSCRIPTION_IN_GRACE_PERIOD).');
  if (a.sandboxOptIn !== true) {
    console.log('   ⓘ sandboxOptIn kapalı — TestFlight/sandbox akışında grace period YAŞANMAZ.');
  }
  return 0;
}

main()
  .then((c) => process.exit(c))
  .catch((e) => {
    console.error(`🔴 ÖLÇÜLEMEDİ: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(1);
  });
