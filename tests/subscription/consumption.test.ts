import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  buildConsumptionPayload,
  accountTenureBucket,
  respondToConsumptionRequest,
} from '../../src/features/subscription/consumption.service';

/**
 * KALKAN §6-6 — CONSUMPTION_REQUEST cevaplayıcısı sözleşmesi.
 *
 * Kilitlenenler:
 *  1. DÜRÜSTLÜK KAPISI: APPLE_CONSUMPTION_CONSENT=1 değilse HİÇBİR beyan
 *     gönderilmez (rıza uydurulamaz) — sender hiç çağrılmaz.
 *  2. Bilinmeyen işlem hakkında beyan yapılmaz (skipped_no_purchase).
 *  3. Payload dürüstlük ilkesi: bilinen alanlar doğru (tenure bucket,
 *     userStatus, deliveryStatus/refundPreference çifti), bilinmeyenler 0.
 */

const UID = 'consumption_user_000000001';

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID,
      username: 'consumption_user',
      email: 'consumption@cryptohighway.com',
      identities: {},
      provider: 'password',
      platform: 'IOS',
      status: 'ACTIVE',
      createdAt: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000), // 45 gün
    },
  });
  await prisma.purchase.create({
    data: {
      userId: UID,
      provider: 'APPLE',
      receipt: 'tx_consumption_1',
      type: 'TOPUP',
      status: 'COMPLETED',
      transactionId: 'tx_consumption_1',
      originalTransactionId: 'otx_consumption_1',
    },
  });
}, 60000);

afterEach(() => {
  delete process.env.APPLE_CONSUMPTION_CONSENT;
});

describe('buildConsumptionPayload — dürüst alanlar', () => {
  it('tenure bucket sınırları Apple tanımıyla birebir', () => {
    const now = new Date('2026-08-09T00:00:00Z');
    const daysAgo = (d: number) => new Date(now.getTime() - d * 24 * 60 * 60 * 1000);
    expect(accountTenureBucket(null, now)).toBe(0);
    expect(accountTenureBucket(daysAgo(1), now)).toBe(1);
    expect(accountTenureBucket(daysAgo(5), now)).toBe(2);
    expect(accountTenureBucket(daysAgo(20), now)).toBe(3);
    expect(accountTenureBucket(daysAgo(45), now)).toBe(4);
    expect(accountTenureBucket(daysAgo(120), now)).toBe(5);
    expect(accountTenureBucket(daysAgo(300), now)).toBe(6);
    expect(accountTenureBucket(daysAgo(500), now)).toBe(7);
  });

  it('teslim edilmişte deliveryStatus 0 + refundPreference 2; değilse 5 + 0', () => {
    const base = { accountCreatedAt: new Date(), isSuspended: false };
    const delivered = buildConsumptionPayload({ ...base, delivered: true });
    expect(delivered.deliveryStatus).toBe(0);
    expect(delivered.refundPreference).toBe(2);
    const not = buildConsumptionPayload({ ...base, delivered: false });
    expect(not.deliveryStatus).toBe(5);
    expect(not.refundPreference).toBe(0);
    // Bilinmeyenler İDDİA edilmez.
    expect(delivered.consumptionStatus).toBe(0);
    expect(delivered.lifetimeDollarsPurchased).toBe(0);
  });

  it('askıdaki kullanıcı userStatus 2, aktif 1', () => {
    const base = { accountCreatedAt: new Date(), delivered: true };
    expect(buildConsumptionPayload({ ...base, isSuspended: true }).userStatus).toBe(2);
    expect(buildConsumptionPayload({ ...base, isSuspended: false }).userStatus).toBe(1);
  });
});

/**
 * KALKAN §1 çıta 10 + §6 madde 6 (2026-09-10) — "CONSUMPTION_REQUEST cevaplanmalı; loglanıp
 * geçilemez." Cevaplayıcının kapıları aşağıda sınanıyor; ama webhook'un o
 * cevaplayıcıyı ÇAĞIRDIĞI tek satır hiçbir testte çivili değildi. `case`
 * gövdesi bir gün `logger.info(...)` + `break`e dönerse cevaplayıcı yeşil,
 * webhook sessiz olurdu — kuralın tam olarak yasakladığı şekil.
 */
describe('webhook → CONSUMPTION_REQUEST cevaplayıcıya BAĞLI (statik çivi)', () => {
  const kaynak = fs.readFileSync(
    path.join(__dirname, '../../src/features/subscription/subscription.service.ts'),
    'utf8',
  );
  const yorumsuz = kaynak.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('case CONSUMPTION_REQUEST gövdesi respondToConsumptionRequest çağırır (log+break DEĞİL)', () => {
    const i = yorumsuz.indexOf('case NotificationTypeV2.CONSUMPTION_REQUEST:');
    expect(i).toBeGreaterThan(-1);
    const govde = yorumsuz.slice(i, yorumsuz.indexOf('break;', i));
    expect(govde).toContain('respondToConsumptionRequest(');
    expect(govde).toContain('originalTransactionId');
  });

  it('VAKUM: dosya cevaplayıcıyı import ediyor', () => {
    expect(yorumsuz).toMatch(/import \{ respondToConsumptionRequest \} from '\.\/consumption\.service'/);
  });
});

describe('respondToConsumptionRequest — kapılar', () => {
  it('RIZA KAPISI: consent env yoksa sender HİÇ çağrılmaz', async () => {
    let called = 0;
    const spy = async () => { called++; return true; };
    const out = await respondToConsumptionRequest('otx_consumption_1', 'tx_consumption_1', spy);
    expect(out).toBe('skipped_no_consent');
    expect(called).toBe(0);
  });

  it('bilinmeyen işlem: beyan yapılmaz (skipped_no_purchase)', async () => {
    process.env.APPLE_CONSUMPTION_CONSENT = '1';
    let called = 0;
    const spy = async () => { called++; return true; };
    const out = await respondToConsumptionRequest('otx_yok_boyle_islem', undefined, spy);
    expect(out).toBe('skipped_no_purchase');
    expect(called).toBe(0);
  });

  it('rıza + bilinen işlem: dürüst payload GÖNDERİLİR', async () => {
    process.env.APPLE_CONSUMPTION_CONSENT = '1';
    let sentBody: Record<string, unknown> | null = null;
    let sentTx = '';
    const spy = async (tx: string, body: Record<string, unknown>) => {
      sentTx = tx; sentBody = body; return true;
    };
    const out = await respondToConsumptionRequest('otx_consumption_1', 'tx_consumption_1', spy);
    expect(out).toBe('sent');
    expect(sentTx).toBe('tx_consumption_1');
    expect(sentBody).toMatchObject({
      customerConsented: true,
      deliveryStatus: 0,       // COMPLETED → teslim edildi
      refundPreference: 2,     // teslim edilmiş consumable → reddet tercihi
      userStatus: 1,
      accountTenure: 4,        // 45 gün → 30-90 bucket'ı
      platform: 1,
    });
  });
});
