/**
 * GRANT YARIŞI — "önce OKU sonra YAZ" satın almayı düşürüyordu (2026-08-21).
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * `grantTierRewards` idempotency'yi read-then-write ile uyguluyordu:
 *   findUnique(grant_idempotency) → yoksa applyGrantContent → create
 * Eşzamanlı iki akış (03:00 cron + Apple DID_RENEW webhook, ya da lapse
 * dönüşü + cron) ikisi de `existing`i BOŞ görür, ikisi de içeriği uygular,
 * yazan ikinci taraf P2002 alır.
 *
 * Cron'da bu yutulur, webhook'ta Apple retry eder — ikisi de kabul edilebilir.
 * 🔴 AMA `purchaseSubscription` grant'ı SATIN ALMA TRANSACTION'ININ İÇİNDE
 * çağırıyor (üç ayrı dal: UPGRADE ×2 · MONTHLY_RENEWAL ×2 · FIRST_PURCHASE).
 * Orada bir P2002 abonelik satırının yazılmasını da GERİ ALIR:
 * **para alınmış, abonelik yok.**
 *
 * ═══ NEDEN "create + P2002 yakala" DEĞİL ════════════════════════════════
 * Postgres'te transaction içinde constraint ihlali transaction'ı ABORT eder;
 * hata yakalansa bile sonraki sorgular "current transaction is aborted" ile
 * düşer. O desen burada satın almayı yine öldürürdü.
 * (`daily-return`ün "yarışta kaybeden P2002 ile düşer" deseni ORADA doğrudur —
 * kaybeden hiçbir şey yapmamıştır; burada kaybeden ÖDEMEDİR.)
 *
 * Çözüm bu deponun İKİNCİ deseni: `pg_advisory_xact_lock` — emsal
 * `daily-return.service.ts` ve `fightarena.service.ts`. Kilit transaction
 * sonunda kendiliğinden düşer; serileşen ikinci akış `existing`i GÖRÜR ve
 * temizce `null` döner.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { grantTierRewards } from '../../src/features/subscription/grant/subscription-grant.service';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `race${Date.now()}`;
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
  const user = await prisma.user.create({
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
  userId = user.id;
  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 8.99,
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

const ctx = (monthIndex: number) => ({
  reason: 'MONTHLY_RENEWAL' as const,
  subscriptionId: subId,
  monthIndex,
});

const grantEt = (monthIndex: number) =>
  prisma.$transaction(tx => grantTierRewards(userId, 3, ctx(monthIndex), tx));

describe('grant yarışı — eşzamanlı iki akış satın almayı düşüremez', () => {
  it('🔴 VAKUM KORUMASI: zemin kuruldu ve TEK grant gerçekten uygulanıyor', async () => {
    const r = await grantEt(1);
    expect(r).not.toBeNull();
    const n = await prisma.subscriptionGrantLog.count({
      where: { subscriptionId: subId, monthIndex: 1 },
    });
    expect(n).toBe(1);
  }, 60000);

  it('🔴 AYNI ANDA İKİ AKIŞ — biri grant eder, diğeri TEMİZCE null döner (P2002 YOK)', async () => {
    // Eski hâlde: ikisi de `existing`i boş görür, ikisi de uygular, ikincisi
    // P2002 ile DÜŞER — ve gerçek hatta o "ikinci" satın alma olabilir.
    const [a, b] = await Promise.all([grantEt(2), grantEt(2)]);

    // Tam olarak BİRİ grant etti.
    expect([a, b].filter(x => x !== null)).toHaveLength(1);
    // Ve defterde tek satır var.
    const n = await prisma.subscriptionGrantLog.count({
      where: { subscriptionId: subId, monthIndex: 2 },
    });
    expect(n).toBe(1);
  }, 60000);

  it('🔴 ÜÇ EŞZAMANLI AKIŞ — hiçbiri FIRLATMAZ, tek teslim', async () => {
    const sonuclar = await Promise.allSettled([grantEt(3), grantEt(3), grantEt(3)]);
    // Hiçbiri reddedilmemeli: bir reddedilme = satın alma transaction'ının ölümü.
    const reddedilen = sonuclar.filter(r => r.status === 'rejected');
    expect({ reddedilen: reddedilen.map(r => String((r as PromiseRejectedResult).reason)) })
      .toMatchObject({ reddedilen: [] });

    const basarili = sonuclar.filter(
      r => r.status === 'fulfilled' && r.value !== null,
    );
    expect(basarili).toHaveLength(1);
  }, 60000);

  it('KİLİT ÜÇLÜYE ÖZEL — farklı index\'ler birbirini BEKLETMEZ', async () => {
    // Global kilit olsaydı bu da geçerdi ama sistem serileşirdi. Kilit
    // anahtarı (subscriptionId, reason, monthIndex) üçlüsünden türer.
    const [x, y] = await Promise.all([grantEt(10), grantEt(11)]);
    expect(x).not.toBeNull();
    expect(y).not.toBeNull();
  }, 60000);

  it('🔴 KİLİT GERÇEKTEN KODDA — yapısal çapa (davranış testi kilidi kanıtlamaz)', () => {
    // Yukarıdaki testler kilit OLMADAN da yeşil kalabilir: Postgres'te iki
    // kısa transaction sıraya girebilir ve yarış hiç doğmayabilir. Bu yüzden
    // kilidin VARLIĞI ayrıca ölçülür — ve okundun ki bu bir bağlanma nöbeti,
    // zamanlama garantisi değil.
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/subscription/grant/subscription-grant.service.ts'),
      'utf-8',
    );
    // ⚠ YORUMLAR SÖKÜLÜR — bu testin İLK yazımı KISMEN KÖRDÜ: kilidin
    // gerekçesini anlatan yorum bloğu da `pg_advisory_xact_lock` yazıyor,
    // yani `indexOf` KODU değil YORUMU buluyordu ve "kilit okumadan önce mi"
    // iddiası her koşulda doğru çıkıyordu. Mutasyon (kilidi okumadan SONRAYA
    // al) bu testi KIRAMADI. Aynı tuzak bugün §7b.6 grep'inde de yaşandı.
    const src = ham
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        if (i < 0) return l;
        const once = l.slice(0, i);
        return (once.match(/"/g) ?? []).length % 2 === 1 ? l : once;
      })
      .join('\n');

    // Sökücünün kör olmadığını da ölç: gerekçe yorumu gitmiş olmalı.
    expect(ham).toMatch(/daily-return\.service\.ts/); // yorumda VAR
    expect(src).not.toMatch(/daily-return\.service\.ts/); // kodda YOK

    expect(src).toMatch(/pg_advisory_xact_lock/);
    // Kilit, idempotency okumasından ÖNCE olmalı — sonra olsa işe yaramaz.
    expect(src.indexOf('pg_advisory_xact_lock')).toBeLessThan(
      src.indexOf('subscriptionGrantLog.findUnique'),
    );
  });
});
