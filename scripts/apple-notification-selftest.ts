/**
 * APPLE BİLDİRİM ZİNCİRİ — UÇTAN UCA KENDİ KENDİNİ SINAMA.
 *
 *   set -a && . secrets/asc-auth.env && set +a && npx tsx scripts/apple-notification-selftest.ts
 *   GECMIS=1 ... npx tsx scripts/apple-notification-selftest.ts   # + son 24 saatin geçmişi
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * 2026-08-17: ASC'de App Store Server Notifications URL'inin HİÇ ayarlanmamış
 * olduğu bulundu (dört alan da `null`). Yani Apple'ın bize göndereceği bir
 * adres yoktu: `DID_RENEW` gelmiyor → yenileme kaydedilmiyor → **Apple parayı
 * alıyor, bizde abone süresi dolmuş görünüyor**. Deponun kendi testi bu
 * senaryoyu adıyla anıyor (`apple-webhook-retry.test.ts` başlığı).
 *
 * URL yazıldıktan sonra "artık çalışıyor" demek YETMEZ — o bir iddiadır.
 * Bu script iddiayı KANITA çevirir: Apple'dan **gerçek bir TEST bildirimi
 * göndermesini** ister, sonra Apple'a **bizim sunucunun ne cevap verdiğini**
 * sorar. Yani zincirin ÜÇ halkası da ölçülür:
 *   Apple → internet → bizim uç → dönen HTTP kodu.
 *
 * ⚠ NİYE "SALT OKUR" DEĞİL: tek yazma eylemi Apple'a *"bana bir test
 * bildirimi gönder"* demektir. Katalog, ürün, abonelik, fiyat — hiçbirine
 * DOKUNMAZ; oyuncu tarafında hiçbir etkisi yoktur. Bu yüzden ALLOW_WRITE
 * kapısı KONMADI: kapı, geri alınamaz şeyler içindir; bu bir teşhis.
 *
 * ⚠ VE BU SCRIPT'İN CEVAPLADIĞI İKİNCİ SORU: `GECMIS=1` ile
 * `getNotificationHistory` çağrılır — *"bugüne dek Apple bize kaç bildirim
 * göndermeye çalıştı ve kaçı başarısız oldu"*. URL yokken bu sorunun cevabı
 * ölçülemiyordu.
 */

import fs from 'fs';
import path from 'path';
import {
  AppStoreServerAPIClient,
  Environment,
  APIException,
} from '@apple/app-store-server-library';

const BUNDLE_ID = process.env.APPLE_BUNDLE_ID ?? 'com.pcs.cryptohighway';

/**
 * 🔴 HANGİ ANAHTAR — 2026-08-17'de ÖLÇÜLDÜ, TAHMİN DEĞİL.
 *
 * İki AYRI Apple API'si ve İKİ AYRI kimlik var; karıştırmak 401 verir:
 *   · **App Store Connect API** (katalog/ürün/durum) → `ASC_KEY_ID` +
 *     `ASC_ISSUER_ID` · `asc-app-status`, `asc-catalog-reconcile` bunu kullanır.
 *   · **App Store SERVER API** (bildirim testi, geçmiş, tüketim) →
 *     `APPLE_KEY_ID` + `APPLE_ISSUER_ID` · `apple.adapter.ts` bunu kullanır.
 *
 * İlk koşumda ASC anahtarıyla denedim ve **HTTP 401** aldım. O 401 zincirin
 * kırık olduğunu DEĞİL, YANLIŞ ANAHTARI kullandığımı gösteriyordu — ve öyle
 * raporlanmadı. `APPLE_*` çifti bu makinedeki `.env`de YOK (prod'da var,
 * çünkü satın alma doğrulaması çalışıyor), o yüzden bu script **prod
 * ortamında** ya da o kimlik yerelde tanımlıyken koşar.
 */
function istemci(env: Environment): AppStoreServerAPIClient {
  const keyId = process.env.APPLE_KEY_ID ?? process.env.ASC_KEY_ID;
  const issuerId = process.env.APPLE_ISSUER_ID ?? process.env.ASC_ISSUER_ID;
  if (!keyId || !issuerId) {
    console.error(
      '🔴 APPLE_KEY_ID / APPLE_ISSUER_ID yok (ASC_* de yok).\n' +
        '   Bu script SERVER API kimliği ister — ASC anahtarı 401 verir.',
    );
    process.exit(1);
  }
  if (!process.env.APPLE_KEY_ID) {
    console.warn(
      '⚠ APPLE_KEY_ID yok; ASC anahtarına düşülüyor. Server API bunu KABUL\n' +
        '  ETMEYEBİLİR (401). 401 gelirse bu bir KİMLİK sorunudur, zincir\n' +
        '  hakkında bir şey SÖYLEMEZ.',
    );
  }
  const keyPath = path.resolve(process.cwd(), `secrets/AuthKey_${keyId}.p8`);
  if (!fs.existsSync(keyPath)) {
    console.error(`🔴 Anahtar dosyası yok: ${keyPath}`);
    process.exit(1);
  }
  return new AppStoreServerAPIClient(
    fs.readFileSync(keyPath).toString(),
    keyId,
    issuerId,
    BUNDLE_ID,
    env,
  );
}

const bekle = (ms: number) => new Promise(r => setTimeout(r, ms));

async function selftest(env: Environment, ad: string): Promise<boolean> {
  console.log(`\n═══ ${ad} ═══`);
  const c = istemci(env);

  let token: string | undefined;
  try {
    const r = await c.requestTestNotification();
    token = r.testNotificationToken;
    console.log(`  ✅ Apple test bildirimi göndermeyi KABUL ETTİ`);
  } catch (e) {
    const msg = e instanceof APIException ? `HTTP ${e.httpStatusCode} · ${e.apiError}` : String(e);
    console.log(`  🔴 Apple isteği REDDETTİ: ${msg}`);
    return false;
  }
  if (!token) {
    console.log('  🔴 token dönmedi');
    return false;
  }

  // Apple gönderimi asenkron yapar; sonuç birkaç saniyede oluşur.
  for (let deneme = 1; deneme <= 6; deneme++) {
    await bekle(3000);
    try {
      const s = await c.getTestNotificationStatus(token);
      const ilk = s.sendAttempts?.[0];
      if (!ilk) {
        console.log(`  … deneme ${deneme}: Apple henüz göndermedi`);
        continue;
      }
      const ok = ilk.sendAttemptResult === 'SUCCESS';
      console.log(
        `  ${ok ? '✅' : '🔴'} SUNUCUMUZUN CEVABI: ${ilk.sendAttemptResult}` +
          (ilk.attemptDate ? ` · ${new Date(Number(ilk.attemptDate)).toISOString()}` : ''),
      );
      if (!ok) {
        console.log(
          '     (Apple bu sonucu bizim uçtan aldı — yani zincir Apple tarafında\n' +
            '      kurulu ama BİZİM uç kabul etmedi. HTTP kodu/erişilebilirlik bakılır.)',
        );
      }
      return ok;
    } catch (e) {
      const msg = e instanceof APIException ? `HTTP ${e.httpStatusCode}` : String(e);
      console.log(`  … deneme ${deneme}: durum okunamadı (${msg})`);
    }
  }
  console.log('  ⚠ 18 saniyede sonuç oluşmadı — Apple gecikmeli olabilir, tekrar koş.');
  return false;
}

async function gecmis(env: Environment, ad: string): Promise<void> {
  console.log(`\n═══ ${ad} — SON 24 SAATİN BİLDİRİM GEÇMİŞİ ═══`);
  const c = istemci(env);
  try {
    const r = await c.getNotificationHistory(undefined as never, {
      startDate: Date.now() - 24 * 3600 * 1000,
      endDate: Date.now(),
    } as never);
    const n = r.notificationHistory?.length ?? 0;
    console.log(`  kayıt: ${n}`);
    for (const h of (r.notificationHistory ?? []).slice(0, 10)) {
      const ilk = h.sendAttempts?.[0];
      console.log(`   ${ilk?.sendAttemptResult ?? '?'}  ${h.signedPayload ? 'payload var' : ''}`);
    }
    if (n === 0) {
      console.log(
        '  ⚠ SIFIR ≠ "hiç gelmedi": bu pencere 24 saat ve URL YENİ yazıldıysa\n' +
          '    geçmiş zaten boştur. Ölçüm penceresini genişletmek gerekir.',
      );
    }
  } catch (e) {
    const msg = e instanceof APIException ? `HTTP ${e.httpStatusCode} · ${e.apiError}` : String(e);
    console.log(`  ⚠ geçmiş okunamadı: ${msg}`);
  }
}

async function main(): Promise<void> {
  const prodOK = await selftest(Environment.PRODUCTION, 'PRODUCTION');
  const sandboxOK = await selftest(Environment.SANDBOX, 'SANDBOX');

  if (process.env.GECMIS === '1') {
    await gecmis(Environment.PRODUCTION, 'PRODUCTION');
  }

  console.log(
    `\n═══ SONUÇ: production ${prodOK ? 'ZİNCİR TAM ✅' : '🔴 KIRIK'} · ` +
      `sandbox ${sandboxOK ? 'ZİNCİR TAM ✅' : '🔴 KIRIK'}\n`,
  );
  process.exit(prodOK ? 0 : 1);
}

main().catch(e => {
  console.error('HATA:', e);
  process.exit(1);
});
