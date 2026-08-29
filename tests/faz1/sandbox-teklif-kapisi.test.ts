/**
 * §1.6.1 · SANDBOX ALIMI TEKLİF KAPISINI YAKMAZ (KUŞAK 0.6, 2026-08-29)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * TestFlight'ta uygulama içi satın alma Apple'ın SANDBOX ortamındadır:
 * gerçek para geçmez, ödeme yöntemi devreye girmez, "bu $0.99'a değer mi"
 * anı hiç yaşanmaz. Ama sunucu o satırı sıradan bir `COMPLETED` satın alma
 * gibi kaydediyordu ve teklif motorunun `requiresNoPurchase` kapısı
 * `status: 'COMPLETED'` dışında hiçbir şeye bakmıyordu.
 *
 * Sonuç (rapor 10 §1.6.1): TF kohortu — ürünü en çok kullanmış, lansman
 * gününde en yüksek niyetli grup — canlıya geçtiğinde `starter_099`
 * teklifini **hiç görmezdi**. 168 saatlik pencere en sıcak kohortta ölü
 * doğardı ve kimse fark etmezdi: hiçbir test kırılmaz, hiçbir log kırmızı
 * yanmaz. KATMAN 0.5.A · ağırlık-1 (sessiz kayıp).
 *
 * ═══ RAPORUN 1. MADDESİ BAYAT ÇIKTI ══════════════════════════════════════
 * *"Backend'de satın alma kayıtları environment ayrımı taşıyor mu?
 * Taşımıyorsa bu alan eklenir."* → **TAŞIYOR.** `Purchase.isTest` 2026-08-23
 * migration'ıyla doğmuş ve `apple.adapter.ts` onu
 * `transactionInfo.environment === Environment.SANDBOX` ile yazıyor.
 * Açık olan yalnız 2. maddeydi: kapı o alanı OKUMUYORDU
 * ([[feedback_var_olmak_anlamli_degil]]).
 *
 * ═══ ÜÇ KOVA, ÜÇÜ DE ÖLÇÜLÜR ═════════════════════════════════════════════
 * `isTest: false` → CANLI     ⇒ kapıyı YAKAR
 * `isTest: true`  → SANDBOX   ⇒ YAKMAZ (bu kalemin kendisi)
 * `isTest: null`  → BİLİNMİYOR⇒ YAKMAZ (kolon öncesi tarih artığı; bilinmeyeni
 *                               "ödedi" saymak, gelir yolunda açıkça
 *                               reddedilmiş iddianın aynısı)
 */
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { getOfferRail } from '../../src/features/offer-engine/offer-engine.service';
import { CANLI_ODEME_FILTRESI } from '../../src/features/analytics/funnel.service';
import { resetDatabase } from '../utils/resetDatabase';

const CANLI = 'sbxUserCanli00000001';
const SANDBOX = 'sbxUserSandbox000001';
const BILINMIYOR = 'sbxUserBilinmez00001';
const TEMIZ = 'sbxUserTemiz00000001';

async function kullaniciKur(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
}

async function satinAlmaYaz(userId: string, isTest: boolean | null) {
  await prisma.purchase.create({
    data: {
      userId,
      provider: 'APPLE',
      transactionId: `tx-sbx-${userId}`,
      status: 'COMPLETED',
      type: 'TOPUP',
      isTest,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await prisma.featureFlag.upsert({
    where: { key: 'OFFERS_ENABLED' },
    update: { enabled: true, rolloutPercent: 100 },
    create: { key: 'OFFERS_ENABLED', enabled: true, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);

  for (const id of [CANLI, SANDBOX, BILINMIYOR, TEMIZ]) await kullaniciKur(id);
  await satinAlmaYaz(CANLI, false);
  await satinAlmaYaz(SANDBOX, true);
  await satinAlmaYaz(BILINMIYOR, null);

  await prisma.offerTemplate.create({
    data: {
      code: 't_ilk_alim_sbx',
      kind: 'GOLD',
      title: 'First Step',
      active: true,
      priority: 1,
      windowHours: 168,
      segmentJson: { requiresNoPurchase: true },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

const kodlar = async (userId: string) =>
  (await getOfferRail(userId)).offers.map(o => o.code);

describe('§1.6.1 · requiresNoPurchase — yalnız CANLI ödeme kapıyı yakar', () => {
  it('🔴 VAKUM KORUMASI: teklif hiç satın alması olmayana GERÇEKTEN görünüyor', async () => {
    // Bu satır olmadan aşağıdaki "sandbox da görüyor" iddiası hiçbir şey
    // kanıtlamaz — ray zaten boş olabilirdi ([[feedback_vakum_basari]]).
    expect(await kodlar(TEMIZ)).toContain('t_ilk_alim_sbx');
  }, 60000);

  it('CANLI satın alma kapıyı YAKAR — kural gevşemedi', async () => {
    expect(await kodlar(CANLI)).not.toContain('t_ilk_alim_sbx');
  }, 60000);

  it('🔴 BRIEF KRİTERİ: SANDBOX alımı kapıyı YAKMAZ', async () => {
    expect({
      goruyor: (await kodlar(SANDBOX)).includes('t_ilk_alim_sbx'),
      neden:
        'TestFlight alımında gerçek para geçmez; oyuncu ödeme kararı ' +
        'vermemiştir. Bayrağı yakmak, en sıcak kohortu 168 saatlik ' +
        'pencereden sessizce dışarıda bırakırdı (rapor 10 §1.6.1).',
    }).toMatchObject({ goruyor: true });
  }, 60000);

  it('BİLİNMİYOR (kolon öncesi null) kapıyı YAKMAZ', async () => {
    expect({
      goruyor: (await kodlar(BILINMIYOR)).includes('t_ilk_alim_sbx'),
      neden:
        'Bilinmeyeni "ödedi" saymak, gelir yolunda açıkça reddedilmiş ' +
        'iddianın aynısıdır ("bilinmiyor kümesi GELİR sayılmaz").',
    }).toMatchObject({ goruyor: true });
  }, 60000);
});

describe('§1.6.1 · kural TEK KAYNAKTA', () => {
  it('filtre `isTest: false` taşır ve kapı onu KULLANIR', () => {
    expect(CANLI_ODEME_FILTRESI).toMatchObject({ status: 'COMPLETED', isTest: false });

    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('path');
    const kod = fs
      .readFileSync(
        path.join(process.cwd(), 'src/features/offer-engine/offer-engine.service.ts'),
        'utf-8',
      )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l: string) => (l.trimStart().startsWith('//') ? '' : l))
      .join('\n');

    expect({
      filtreyiKullaniyor: /CANLI_ODEME_FILTRESI/.test(kod),
      // Kural İKİNCİ kez yazılmamış: kapı kendi `isTest` literalini
      // taşımamalı, filtreden almalı ([[feedback_muhur_kapsami_tiptir]]).
      kendiKopyasi: /isTest:\s*false/.test(kod),
    }).toEqual({ filtreyiKullaniyor: true, kendiKopyasi: false });
  });
});
