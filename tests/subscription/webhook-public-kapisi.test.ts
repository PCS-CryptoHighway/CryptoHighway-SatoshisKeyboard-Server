/**
 * S2S WEBHOOK PUBLIC KALMALI — GEREK-0927 (2026-08-25)
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Anayasa: *"Kapı Apple S2S / webhook public router'larına konulamaz."*
 *
 * Apple App Store Server Notifications V2, Google Play RTDN ve StoreKit2 S2S
 * çağrıları **Firebase Bearer token TAŞIMAZ**. `authenticator`ın arkasına
 * düşerlerse 401 alıp ölürler — ve ölüm SESSİZDİR: uç 401 döner, Apple birkaç
 * kez dener ve bırakır, sunucu logunda "hata" yoktur, `/health` yeşildir.
 * Kaybolan şey **yenileme · iptal · iade · expire** olaylarının tamamıdır.
 *
 * ⚠ BU BİR TARİHÇE DEĞİL, YAŞANMIŞ BİR KUSUR: kod yorumunun kendisi yazıyor —
 * *"auth arkasında 401 alıp ölü kalıyorlardı (audit CRITICAL fix)"*. Yani
 * bu kural bir kez ihlal edildi, düzeltildi, ve BUGÜNE KADAR onu koruyan
 * hiçbir kapı yoktu. Düzeltmenin kendisi bir sonraki refactor'a karşı çıplaktı.
 *
 * ═══ NEDEN KAYNAK OKUNUYOR, İSTEK ATILMIYOR ══════════════════════════════
 * Kuralın konusu bir DAVRANIŞ değil bir SIRA: `app.use(authenticator)`
 * satırının hangi mount'lardan sonra geldiği. Çalışan bir sunucuya istek
 * atmak bunu ancak dolaylı ölçer (401 mi 400 mü ayrımı şema doğrulayıcısına
 * karışır); sıranın kendisi kaynakta okunur ve orada kesindir.
 *
 * ⚠ VE SINIR YAZILI: bu nöbet mount SIRASINI çiviler, webhook'un içindeki
 * imza doğrulamasını DEĞİL. "Public" demek "korumasız" demek değildir —
 * Apple JWS imzası + Google Pub/Sub kendi katmanlarında doğrular. Bu ayrım
 * yazılmazsa bir sonraki tur bu nöbeti "auth'u söktük" diye okur.
 */
import fs from 'fs';
import path from 'path';

const KOK = path.resolve(__dirname, '..', '..');

/** Yorumları düşür — kusuru ANLATAN yorum onu ÇÖZMÜŞ sayılmasın. */
function koduAyikla(src: string): string {
  const bloksuz = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  return bloksuz
    .split('\n')
    .map(satir => {
      const i = satir.indexOf('//');
      if (i < 0) return satir;
      const once = satir.slice(0, i);
      return (once.match(/'/g) || []).length % 2 === 1 ? satir : once;
    })
    .join('\n');
}

const APP = koduAyikla(fs.readFileSync(path.join(KOK, 'src/app.ts'), 'utf-8'));
const SATIRLAR = APP.split('\n');

/** `app.use(...)` satırının indexi — bulunamazsa -1. */
function mountSatiri(desen: RegExp): number {
  return SATIRLAR.findIndex(s => desen.test(s));
}

/** S2S trafiği taşıyan ve token TAŞIMAYAN mount'lar. */
const S2S_MOUNTLAR: Array<{ ad: string; desen: RegExp }> = [
  { ad: 'Apple S2S (StoreKit2 /v3/apple)', desen: /app\.use\(\s*['"]\/v3\/apple['"]/ },
  { ad: 'Abonelik webhook (Apple V2 + Google RTDN)', desen: /app\.use\(\s*['"]\/subscriptions['"]\s*,\s*subscriptionWebhookRouter/ },
  { ad: 'Refund webhook (Google Pub/Sub)', desen: /app\.use\(\s*['"]\/refund['"]/ },
  { ad: 'AdMob SSV callback', desen: /app\.use\(\s*['"]\/caravan['"]\s*,\s*caravanPublicRouter/ },
];

describe('S2S WEBHOOK PUBLIC KALMALI — GEREK-0927', () => {
  it('🔴 VAKUM: app.ts okunabildi ve `authenticator` mount edilmiş', () => {
    // "Bakamadım" ile "temiz" aynı değildir: authenticator satırı hiç
    // bulunamazsa aşağıdaki karşılaştırmaların HEPSİ boşluğa bakar ve
    // sessizce yeşil kalır.
    expect(SATIRLAR.length).toBeGreaterThan(100);
    expect(mountSatiri(/app\.use\(\s*authenticator\s*\)/)).toBeGreaterThan(-1);
  });

  it('🔴 VAKUM: dört S2S mount\'unun DÖRDÜ de app.ts\'te bulunuyor', () => {
    // Bir mount adı değişirse (router yeniden adlandırılırsa) o satır
    // aranmaz olur ve kural o uç için sessizce ölçülmez hâle gelir.
    const bulunamayan = S2S_MOUNTLAR.filter(m => mountSatiri(m.desen) < 0).map(m => m.ad);
    expect(bulunamayan).toEqual([]);
  });

  it('🔴 HER S2S MOUNT\'U `authenticator`DAN ÖNCE GELİR', () => {
    const auth = mountSatiri(/app\.use\(\s*authenticator\s*\)/);
    const sonra = S2S_MOUNTLAR
      .map(m => ({ ad: m.ad, satir: mountSatiri(m.desen) }))
      .filter(x => x.satir > auth)
      .map(x => `${x.ad} (satır ${x.satir + 1} > authenticator ${auth + 1})`);
    // Auth'un arkasına düşen bir S2S ucu 401 döner ve Apple sessizce vazgeçer:
    // yenileme/iptal/iade/expire olaylarının TAMAMI kaybolur.
    expect(sonra).toEqual([]);
  });

  it('🔴 WEBHOOK ROUTER\'INA `authenticator` DOĞRUDAN TAKILAMAZ', () => {
    // İkinci kaçış yolu: mount sırası doğru kalır ama koruma router'ın
    // KENDİ içine konur. Sonuç aynı — 401.
    for (const rel of [
      'src/features/subscription/subscription.webhook.route.ts',
      'src/features/v3-apple/v3-apple.route.ts',
    ]) {
      const tam = path.join(KOK, rel);
      if (!fs.existsSync(tam)) continue; // yol değiştiyse VAKUM testi yakalar
      const kod = koduAyikla(fs.readFileSync(tam, 'utf-8'));
      expect(kod).not.toMatch(/\bauthenticator\b/);
    }
  });
});
