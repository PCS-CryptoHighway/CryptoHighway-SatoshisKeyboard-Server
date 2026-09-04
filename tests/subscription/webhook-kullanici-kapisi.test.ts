/**
 * F20.8 — AYLIK GRANT'IN WEBHOOK YARISI DA KULLANICI BAŞINA (2026-09-04).
 *
 * ═══ ÖLÇÜM (koda karşı) ══════════════════════════════════════════════════
 * Cron yolu (`subscription-monthly-grant.job.ts`) 2026-08-22'den beri
 * kullanıcı başına TEK satır seçiyor (`secGrantSatirlari`: en yüksek tier,
 * eşitlikte küçük id) ve gölgede kalan satıra grant vermiyor. Testleri var
 * (`cift-satir-tek-grant.test.ts`). Yani indeksin *"idempotency anahtarı
 * KULLANICI başına"* ve *"cron'a ilk test"* iddiaları BAYAT.
 *
 * Ama aynı kural WEBHOOK yolunda (`applyMonthlyGrantForOriginalTx`) YOKTU:
 * Apple `DID_RENEW` hangi satırın `originalTransactionId`sini bildirirse ONA
 * grant veriyordu — o satır kullanıcının gölgedeki satırı olsa bile. Bugün
 * güvenli görünmesinin tek sebebi hediye satırlarının `originalTransactionId`
 * taşımaması. Kural iki yolda farklıysa bir gün ayrışır
 * ([[feedback_ikiz_ekran]]: tek yerde kapatılan kusur ikizinde yaşar).
 *
 * ═══ NE ÇİVİLER ═══════════════════════════════════════════════════════════
 * ① Tek satırlı ödemeli kullanıcı webhook'tan grant ALIR (vakum koruması).
 * ② Hediye Basic + ödemeli Ultimate: Ultimate'ın yenilemesi → 1 grant, Ultimate'a.
 * ③ Aynı kullanıcıda iki ödemeli satır (farklı originalTx): gölgedeki satırın
 *    yenilemesi grant VERMEZ; seçili satırın yenilemesi VERİR.
 * ④ Seçim kuralı TEK YERDE: webhook, cron'un ihraç ettiği `grantSatiriSec`i
 *    çağırır — kopya yok (yapısal çivi).
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { applyMonthlyGrantForOriginalTx } from '../../src/features/subscription/subscription.service';
import { grantSatiriSec } from '../../src/jobs/subscription-monthly-grant.job';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `wh${Date.now()}`;
let roleId = '';
let planT1 = '';
let planT4 = '';
let spId = '';

/** Grant çapası `startsAt`; monthIndex >= 1 için satır geçmişte doğmalı. */
const GECMIS = new Date(Date.now() - 45 * 24 * 3600 * 1000);
const SIMDI = new Date();

async function kullaniciYap(ek: string): Promise<string> {
  const u = await prisma.user.create({
    data: {
      id: `${EK}${ek}`,
      email: `${EK}${ek}@t.local`,
      username: `${EK}${ek}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

async function satirYap(
  userId: string,
  planId: string,
  opts: { originalTx?: string | null; expiresAt?: Date | null } = {},
): Promise<string> {
  const s = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planId,
      storeProductId: spId,
      platform: 'APPLE',
      status: 'ACTIVE',
      startsAt: GECMIS,
      expiresAt: opts.expiresAt ?? null,
      ...(opts.originalTx ? { originalTransactionId: opts.originalTx } : {}),
    } as any,
  });
  return s.id;
}

async function ayGrantSayisi(userId: string): Promise<number> {
  return prisma.subscriptionGrantLog.count({ where: { userId, reason: 'MONTHLY_RENEWAL' } });
}

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();

  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });
  roleId = role.id;
  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    } as any,
  });
  spId = sp.id;
  const p1 = await prisma.subscriptionPlan.create({
    data: { name: `Basic ${EK}`, duration: 'MONTHLY', roleToAssignId: roleId, tierLevel: 1 } as any,
  });
  const p4 = await prisma.subscriptionPlan.create({
    data: { name: `Ultimate ${EK}`, duration: 'MONTHLY', roleToAssignId: roleId, tierLevel: 4 } as any,
  });
  planT1 = p1.id;
  planT4 = p4.id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('F20.8 · webhook yolu kullanıcı başına', () => {
  it('🔴 VAKUM: tek satırlı ödemeli kullanıcı webhook yenilemesinden grant ALIR', async () => {
    const u = await kullaniciYap('tek');
    const tx = `tx.${u}.tek`;
    const id = await satirYap(u, planT4, { originalTx: tx });

    expect(await grantSatiriSec(u)).toBe(id); // seçim bu satır
    await applyMonthlyGrantForOriginalTx(tx, SIMDI);
    expect(await ayGrantSayisi(u)).toBe(1);
  }, 120000);

  it('🔴 HEDİYE Basic + ÖDEMELİ Ultimate: Ultimate yenilemesi → 1 grant, Ultimate satırına', async () => {
    const u = await kullaniciYap('hediye');
    const hediyeId = await satirYap(u, planT1, { originalTx: null });
    const tx = `tx.${u}.ult`;
    const ultId = await satirYap(u, planT4, { originalTx: tx });

    await applyMonthlyGrantForOriginalTx(tx, SIMDI);

    expect(await ayGrantSayisi(u)).toBe(1);
    const log = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });
    expect(log.subscriptionId).toBe(ultId);
    expect(log.subscriptionId).not.toBe(hediyeId);
  }, 120000);

  it('🔴 İKİ ÖDEMELİ SATIR: gölgedeki (Basic) yenilemesi grant VERMEZ; seçili (Ultimate) VERİR', async () => {
    const u = await kullaniciYap('cift');
    const txB = `tx.${u}.basic`;
    const txU = `tx.${u}.ult`;
    await satirYap(u, planT1, { originalTx: txB });
    const ultId = await satirYap(u, planT4, { originalTx: txU });

    // Eski hâl: Basic'in yenilemesi de öderdi → aynı ay iki grant.
    await applyMonthlyGrantForOriginalTx(txB, SIMDI);
    expect(await ayGrantSayisi(u)).toBe(0);

    await applyMonthlyGrantForOriginalTx(txU, SIMDI);
    expect(await ayGrantSayisi(u)).toBe(1);
    const log = await prisma.subscriptionGrantLog.findFirstOrThrow({
      where: { userId: u, reason: 'MONTHLY_RENEWAL' },
    });
    expect(log.subscriptionId).toBe(ultId);
  }, 120000);

  it('🔴 SÜRESİ GEÇMİŞ üst tier gölgeleyemez: canlı Basic yenilemesi grant ALIR', async () => {
    const u = await kullaniciYap('olu');
    const txB = `tx.${u}.basic`;
    const basicId = await satirYap(u, planT1, { originalTx: txB });
    await satirYap(u, planT4, { originalTx: `tx.${u}.oluult`, expiresAt: new Date(Date.now() - 3600_000) });

    expect(await grantSatiriSec(u)).toBe(basicId);
    await applyMonthlyGrantForOriginalTx(txB, SIMDI);
    expect(await ayGrantSayisi(u)).toBe(1);
  }, 120000);
});

describe('F20.8 · YAPISAL: kural TEK yerde', () => {
  const SRC = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/features/subscription/subscription.service.ts'),
    'utf-8',
  );
  const JOB = fs.readFileSync(
    path.resolve(__dirname, '..', '..', 'src/jobs/subscription-monthly-grant.job.ts'),
    'utf-8',
  );

  it('🔴 webhook `grantSatiriSec` çağırır (job\'dan ihraç); kendi seçim kopyası YOK', () => {
    const bas = SRC.indexOf('async function applyMonthlyGrantForOriginalTx');
    expect(bas).toBeGreaterThan(-1); // vakum
    const govde = SRC.slice(bas, bas + 2500);
    expect(govde).toMatch(/await grantSatiriSec\(sub\.userId\)/);
    // Kural kopyalanmadı: webhook dosyasında tierLevel karşılaştırmalı seçim döngüsü yok.
    expect(govde).not.toMatch(/tier > mevcut\.tier/);
  });

  it('🔴 job `grantSatiriSec` ve `secGrantSatirlari` AYNI saf kuralı kullanır', () => {
    expect(JOB).toMatch(/export async function grantSatiriSec\(/);
    expect(JOB).toMatch(/function secimKurali\(/);
    // İki çağıran da aynı fonksiyona gider.
    expect((JOB.match(/secimKurali\(/g) ?? []).length).toBeGreaterThanOrEqual(3);
  });
});
