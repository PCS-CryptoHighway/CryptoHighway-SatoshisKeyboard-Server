/**
 * ÖDEMENİN GERÇEK TUTARI — defter artık ÖLÇÜYOR, tahmin etmiyor (2026-08-21).
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * Apple, işlem başına GERÇEK tutarı gönderiyor:
 *   `JWSTransactionDecodedPayload.price` (milliunit) + `.currency`
 * (`@apple/app-store-server-library@3.0.0` — tipte ölçüldü, varsayılmadı.)
 *
 * Bu zincir onu HİÇBİR yere taşımıyordu: `IValidationResult`ta alan yoktu,
 * adapter döndürmüyordu, `SubscriptionGrantLog`ta sütun yoktu. Sonuç: MRR ve
 * LTV **katalog fiyatından TAHMİN** ediliyordu. İki yerde yanlış:
 *   · storefront/para birimi farkı görünmüyordu (TR/EU fiyatı ≠ katalog USD),
 *   · yükseltmede Apple ORANTILI (prorated) ücret alır — o tutar hiç yoktu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. Tutar biliniyorsa defter satırına YAZILIR (ölçüm).
 * 2. Bilinmiyorsa NULL kalır — **katalog fiyatıyla DOLDURULMAZ.** Tahmini
 *    ölçüm gibi sunmak, bu deponun en pahalı hata sınıfıdır.
 * 3. Tutar ve para birimi BİRLİKTE yazılır; biri eksikse İKİSİ de NULL —
 *    para birimsiz tutar toplanamaz (farklı kurlar sessizce toplanırdı).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { grantTierRewards } from '../../src/features/subscription/grant/subscription-grant.service';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `px${Date.now()}`;
let userId = '';
let subId = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();

  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });
  const u = await prisma.user.create({
    data: {
      id: EK,
      email: `${EK}@t.local`,
      username: EK,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  userId = u.id;
  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 44.99,
      defaultPriceCurrency: 'USD',
    } as any,
  });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: sp.id,
      name: `Plan ${EK}`,
      duration: 'MONTHLY',
      roleToAssignId: role.id,
      tierLevel: 3,
    } as any,
  });
  const sub = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: plan.id,
      storeProductId: sp.id,
      platform: 'APPLE',
      status: 'ACTIVE',
    } as any,
  });
  subId = sub.id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

const grant = (monthIndex: number, odeme?: { priceMilliunits?: number; priceCurrency?: string }) =>
  prisma.$transaction(tx =>
    grantTierRewards(
      userId,
      3,
      { reason: 'MONTHLY_RENEWAL' as const, subscriptionId: subId, monthIndex, ...odeme },
      tx,
    ),
  );

const satir = (monthIndex: number) =>
  prisma.subscriptionGrantLog.findFirstOrThrow({
    where: { subscriptionId: subId, monthIndex },
    select: { priceMilliunits: true, priceCurrency: true },
  });

describe('Defter ÖDENEN tutarı saklıyor — tahmin değil ölçüm', () => {
  it('🔴 VAKUM KORUMASI: sütunlar GERÇEKTEN var ve grant yazılıyor', async () => {
    // Sütun olmasaydı Prisma tipi kırılırdı; ama satırın yazıldığını da ölç.
    const r = await grant(1, { priceMilliunits: 8990, priceCurrency: 'TRY' });
    expect(r).not.toBeNull();
    const s = await satir(1);
    expect(s).toHaveProperty('priceMilliunits');
    expect(s).toHaveProperty('priceCurrency');
  }, 60000);

  it('TUTAR BİLİNİYORSA yazılır — storefront fiyatı katalogdan FARKLI olabilir', async () => {
    // 8990 milliunit TRY = ₺8,99 — katalog $44,99 diyor. İkisi aynı değil ve
    // olmamalı: oyuncu kendi para biriminde öder.
    const s = await satir(1);
    expect(s.priceMilliunits).toBe(8990);
    expect(s.priceCurrency).toBe('TRY');
  });

  it('🔴 TUTAR BİLİNMİYORSA NULL — katalog fiyatıyla DOLDURULMAZ', async () => {
    await grant(2); // cron telafisi: Apple işlemi yok
    const s = await satir(2);
    expect(s.priceMilliunits).toBeNull();
    expect(s.priceCurrency).toBeNull();
  }, 60000);

  it('🔴 PARA BİRİMİ YOKSA TUTAR DA YAZILMAZ — kursuz sayı toplanamaz', async () => {
    await grant(3, { priceMilliunits: 4499 }); // currency eksik
    const s = await satir(3);
    expect(s.priceMilliunits).toBeNull();
    expect(s.priceCurrency).toBeNull();
  }, 60000);

  it('TUTAR YOKSA PARA BİRİMİ DE YAZILMAZ — ters yön de kapalı', async () => {
    await grant(4, { priceCurrency: 'USD' }); // tutar eksik
    const s = await satir(4);
    expect(s.priceMilliunits).toBeNull();
    expect(s.priceCurrency).toBeNull();
  }, 60000);

  it('SIFIR TUTAR meşrudur (promosyon/ücretsiz deneme) — NULL ile karıştırılmaz', async () => {
    await grant(5, { priceMilliunits: 0, priceCurrency: 'USD' });
    const s = await satir(5);
    // 0 "bilinmiyor" DEĞİLDİR: Apple gerçekten sıfır ücret bildirmiş olabilir.
    expect(s.priceMilliunits).toBe(0);
    expect(s.priceCurrency).toBe('USD');
  }, 60000);
});

/**
 * ═══ ZİNCİR BAĞLANMASI — davranış testi bunu ÖLÇMEZ ═════════════════════
 *
 * ⚠ Yukarıdaki testler `grantTierRewards`ı DOĞRUDAN çağırıyor, yani Apple
 * adapter'ı hiç koşmuyor. Ölçüldü: adapter tutarı taşımayı bıraksa (mutasyon)
 * o testlerin HEPSİ yeşil kalıyor — defter sözleşmesi sağlam ama ZİNCİR kopuk
 * olabilir ve kimse görmez. Tutar Apple'dan deftere DÖRT halkadan geçiyor:
 *   Apple JWS → apple.adapter → IValidationResult → grant çağrısı → defter
 * Bu blok o halkaların VARLIĞINI ölçer (bağlanma nöbeti), zamanlamayı değil.
 */
describe('🔴 ZİNCİR: Apple → adapter → çağrı yeri → defter', () => {
  const kodu = (rel: string) =>
    fs
      .readFileSync(path.join(process.cwd(), rel), 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        if (i < 0) return l;
        const once = l.slice(0, i);
        return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
      })
      .join('\n');

  it('🔴 VAKUM KORUMASI: yorum sökücü çalışıyor (kendi tuzağımıza düşmeyelim)', () => {
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/store-provider/apple.adapter.ts'),
      'utf-8',
    );
    const temiz = kodu('src/features/store-provider/apple.adapter.ts');
    expect(ham.length).toBeGreaterThan(temiz.length); // yorum GERÇEKTEN söküldü
    expect(temiz.length).toBeGreaterThan(500); // ama gövde de silinmedi
  });

  it('ADAPTER Apple\'ın tutarını İLERİ taşıyor', () => {
    const s = kodu('src/features/store-provider/apple.adapter.ts');
    expect(s).toMatch(/priceMilliunits:\s*transactionInfo\.price/);
    expect(s).toMatch(/priceCurrency:\s*transactionInfo\.currency/);
  });

  it('SATIN ALMA yolunun ÜÇ grant çağrısı da tutarı geçiriyor', () => {
    const s = kodu('src/features/subscription/subscription-purchase.service.ts');
    const n = [...s.matchAll(/priceMilliunits:\s*validationResult\.priceMilliunits/g)].length;
    // UPGRADE · lapse MONTHLY_RENEWAL · FIRST_PURCHASE
    expect({ tutarTasiyanCagri: n }).toMatchObject({ tutarTasiyanCagri: 3 });
  });

  it('WEBHOOK yenileme tutarını geçiriyor (Apple DID_RENEW\'de gönderir)', () => {
    const s = kodu('src/features/subscription/subscription.service.ts');
    expect(s).toMatch(/priceMilliunits:\s*transactionInfo\.price/);
    expect(s).toMatch(/priceMilliunits:\s*odeme\?\.priceMilliunits/);
  });
});
