import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { scanExpiredGracePeriodsAndSuspend } from '../../src/features/refund/refund.service';

/**
 * GECİKMELİ ASKI TUZAĞI — "telafi ettim, aylar sonra yine de yasaklandım".
 *
 * `scanExpiredGracePeriodsAndSuspend` her gün koşar ve `resultedInSuspension`
 * bayrağı açık + 7 günü geçmiş her iadeyi tarar. Oyuncu grace içinde açığını
 * KAPATMIŞSA eski hâl yalnız `refund.grace.expired.recovered` logu yazıyor,
 * **bayrağı açık bırakıyordu** — ve repoda o bayrağı `false` yapan tek satır
 * yoktu.
 *
 * Zincir:
 *   gün 0  iade → bakiye negatif → bayrak açılır
 *   gün 8  oyuncu açığı kapatmış → "recovered" yazılır, BAYRAK AÇIK
 *   gün 30 oyuncu oyun içinde normal harcamayla tekrar eksiye düşer
 *   gün 31 tur, gün-0'ın ÇOKTAN TELAFİ EDİLMİŞ iadesini yeniden bulur →
 *          `isUserStillNegative` (alakasız sebeple) true → **ASKI**
 *
 * Ve askı geri alınamaz: `auth.ts:66` askılı hesabın HER isteğini kesiyor,
 * kodda `isSuspended: false` yazan hiçbir satır yok.
 *
 * Çivilenen invaryant: **telafi edilen iade bir daha askı adayı olamaz.**
 * "recovered" bir olay değil, bir DURUM DEĞİŞİMİdir; bayrak kapanır.
 */

const RECOVERED = 'grace-recovered-user';
const STILL_NEG = 'grace-stillneg-user';

const EIGHT_DAYS_AGO = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);

async function makeUser(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
}

/** Grace süresi dolmuş, askı adayı olarak işaretli bir iade kaydı üretir. */
async function makeExpiredFlaggedRefund(userId: string) {
  const purchase = await prisma.purchase.create({
    data: {
      userId,
      type: 'TOPUP',
      status: 'REFUNDED',
      provider: 'APPLE',
      transactionId: `tx-${userId}-${Math.abs(userId.length * 7919)}-${Date.now()}`,
    },
    select: { id: true },
  });
  const refund = await prisma.refund.create({
    data: {
      purchaseId: purchase.id,
      userId,
      type: 'TOPUP',
      reason: 'APPLE_REFUND',
      resultedInSuspension: true,
    },
    select: { id: true },
  });
  // createdAt @default(now()) — geriye çekmek için ham SQL şart.
  await prisma.$executeRawUnsafe(
    `UPDATE "Refund" SET "createdAt" = $1::timestamp WHERE "id" = $2`,
    EIGHT_DAYS_AGO,
    refund.id,
  );
  return refund.id;
}

/** Havuz bakiyesini doğrudan kurar (negatif dahil). */
async function setPoolBalance(userId: string, value: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  await prisma.$executeRawUnsafe(
    `UPDATE "MemoryCorePoolBalance" SET "p1xBalance" = $1::numeric WHERE "memoryCoreId" = $2`,
    value,
    core.id,
  );
}

beforeAll(async () => {
  await resetDatabase();
  await makeUser(RECOVERED);
  await makeUser(STILL_NEG);
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('grace süresi — telafi eden oyuncu', () => {
  it('TELAFİ EDEN: askıya alınmaz VE bayrak KAPANIR (gecikmeli tuzak biter)', async () => {
    const refundId = await makeExpiredFlaggedRefund(RECOVERED);
    await setPoolBalance(RECOVERED, '5000'); // açık kapatılmış

    const res = await scanExpiredGracePeriodsAndSuspend();
    expect(res.recovered).toBeGreaterThanOrEqual(1);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: RECOVERED } });
    expect(user.isSuspended).toBe(false);

    // ASIL İDDİA: bayrak kapandı → bu iade bir daha askı adayı değil.
    const refund = await prisma.refund.findUniqueOrThrow({ where: { id: refundId } });
    expect(refund.resultedInSuspension).toBe(false);
  }, 30000);

  it('TELAFİ SONRASI YENİDEN EKSİYE DÜŞMEK ESKİ İADEYİ DİRİLTMEZ', async () => {
    // Yukarıdaki tur bayrağı kapattı. Oyuncu şimdi oyun içinde normal
    // harcamayla tekrar eksiye düşüyor — bu, AYLAR ÖNCEKİ iadeyle ilgisiz.
    await setPoolBalance(RECOVERED, '-250');

    const res = await scanExpiredGracePeriodsAndSuspend();

    const user = await prisma.user.findUniqueOrThrow({ where: { id: RECOVERED } });
    // Eski hâlde burası TRUE olurdu: telafi edilmiş bir iade yüzünden,
    // haftalar sonra, sıradan bir oyun hamlesiyle kalıcı kilit.
    expect(user.isSuspended).toBe(false);
    expect(res.scanned).toBe(0); // taranacak açık bayrak kalmadı
  }, 30000);

  it('HÂLÂ NEGATİF: askı GERÇEKTEN uygulanır (regresyon yok)', async () => {
    await makeExpiredFlaggedRefund(STILL_NEG);
    await setPoolBalance(STILL_NEG, '-1000');

    const res = await scanExpiredGracePeriodsAndSuspend();
    expect(res.suspended).toBeGreaterThanOrEqual(1);

    const user = await prisma.user.findUniqueOrThrow({ where: { id: STILL_NEG } });
    expect(user.isSuspended).toBe(true);
  }, 30000);

  it('İDEMPOTENT: ikinci tur yeni askı üretmez, taranacak satır bırakmaz', async () => {
    const before = await prisma.refund.count({ where: { resultedInSuspension: true } });
    const res = await scanExpiredGracePeriodsAndSuspend();
    const after = await prisma.refund.count({ where: { resultedInSuspension: true } });

    // Askıya alınan kullanıcının bayrağı açık kalır (kayıt/denetim için) ama
    // `user.isSuspended` zaten true olduğu için tur onu ATLAR — yeni askı yok.
    expect(res.suspended).toBe(0);
    expect(after).toBe(before);
  }, 30000);
});
