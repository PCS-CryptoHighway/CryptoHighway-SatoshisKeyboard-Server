import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  scanExpiredGracePeriodsAndSuspend,
  reverseRefund,
} from '../../src/features/refund/refund.service';

/**
 * 🔴 İADE ALT SİSTEMİ — İKİ SESSİZ KAYIP (2026-08-19, denetim 3/3 × 2)
 *
 * ── 1 · ASKI MAKİNESİ CANLI KATALOĞUN TAMAMI İÇİN ÖLÜYDÜ
 * `processRefund` GOLD topup'ı **UserItem{GOLD}**'dan düşüyor ve bunu kendi
 * yorumunda gerekçelendiriyor. Ama `isUserStillNegative` TOPUP dalında
 * `refund.itemId`i HİÇ kullanmıyor, **memoryCore P1X** toplamına bakıyordu.
 * İki farklı defter: düşülen yer ile sorulan yer.
 *
 * Prod gerçeği kodda yazılı: *"Canlı katalog bugün temiz (3 TOPUP, üçü de
 * GOLD)"*. Yani satılan HER topup GOLD dalından geçiyor ve HİÇBİRİ taramada
 * negatif görünmüyordu → satır "recovered" sayılıyor, 7 günlük borç/askı
 * makinesi hiç ateşlenmiyordu. PACK ise hiçbir dala girmiyor (`return false`).
 *
 * ── 2 · İADE GERİ ALININCA MAL GERİ VERİLMİYORDU
 * Apple `REFUND_REVERSED` = iade İPTAL edildi; para oyuncunun kartından YİNE
 * tahsil edildi. Eski kod yalnız abonelik satırını ACTIVE yapıyordu; consumable
 * /PACK içeriğine dokunmuyordu. `Purchase.status` REFUNDED kalıyor, düşülen
 * `UserItem.quantity` geri yüklenmiyor, `Refund` satırı durduğu için sonraki
 * gerçek iade de 409'a çarpıyordu. **Oyuncu ödemiş, hiçbir şeyi yok.**
 */

const GOLD_TOPUP_USER = 'refund-gold-topup-user';
const REVERSAL_USER = 'refund-reversal-user';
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

async function goldItem() {
  const mevcut = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (mevcut) return mevcut;
  return prisma.item.create({
    data: {
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: 'https://example.test/gold.png',
      description: 'Gold currency',
      status: 'ACTIVE',
      consumable: true,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await makeUser(GOLD_TOPUP_USER);
  await makeUser(REVERSAL_USER);
}, 90000);

describe('iade borcu — DÜŞÜLEN defter ile SORULAN defter aynı olmalı', () => {
  it('🔴 GOLD topup iadesi UserItem eksideyse askı ADAYIDIR (eski hâl kaçırıyordu)', async () => {
    const gold = await goldItem();

    const purchase = await prisma.purchase.create({
      data: {
        userId: GOLD_TOPUP_USER,
        type: 'TOPUP',
        status: 'REFUNDED',
        provider: 'APPLE',
        transactionId: `tx-gold-${Date.now()}`,
      },
      select: { id: true },
    });
    const refund = await prisma.refund.create({
      data: {
        purchaseId: purchase.id,
        userId: GOLD_TOPUP_USER,
        type: 'TOPUP',
        reason: 'APPLE_REFUND',
        resultedInSuspension: true,
        // 🔴 KİLİT: GOLD topup iadesi `Refund.itemId`yi DOLDURUR — düşülen
        // defter budur. Eski kontrol bunu hiç okumuyordu.
        itemId: gold.id,
      },
      select: { id: true },
    });
    await prisma.$executeRawUnsafe(
      `UPDATE "Refund" SET "createdAt" = $1::timestamp WHERE "id" = $2`,
      EIGHT_DAYS_AGO,
      refund.id,
    );

    // Oyuncunun GOLD defteri EKSİDE — borç ödenmemiş.
    await prisma.userItem.create({
      data: { userId: GOLD_TOPUP_USER, itemId: gold.id, level: 0, quantity: -20000 },
    });
    // …ama memoryCore P1X TEMİZ. Eski kontrol buraya bakıp "recovered" derdi.

    const res = await scanExpiredGracePeriodsAndSuspend();

    expect(res.suspended).toBeGreaterThanOrEqual(1);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: GOLD_TOPUP_USER } });
    expect(user.isSuspended).toBe(true);
  }, 60000);
});

describe('iade GERİ ALINDI — mal da geri verilir', () => {
  it('🔴 REFUND_REVERSED sonrası içerik İADE EDİLİR ve Purchase COMPLETED olur', async () => {
    const gold = await goldItem();

    // Zorunlu alanlar ŞEMADAN okundu (`model TopUp` + `model StoreProduct`
    // sınırlarına kadar): TopUp bir StoreProduct'a ZORUNLU bağlı, `price`
    // diye bir alanı YOK. İlk yazımım ikisini de kaçırmıştı.
    const sp = await prisma.storeProduct.create({
      data: {
        googleProductId: `g.rev.${Date.now()}`,
        appleProductId: `a.rev.${Date.now()}`,
        productType: 'CONSUMABLE',
        priceTier: 'T2',
        defaultPrice: 4.99,
      },
    });
    const topup = await prisma.topUp.create({
      data: { storeProductId: sp.id, amount: 5000, currency: 'GOLD' },
    });
    const purchase = await prisma.purchase.create({
      data: {
        userId: REVERSAL_USER,
        type: 'TOPUP',
        status: 'REFUNDED', // iade işlenmiş hâl
        provider: 'APPLE',
        transactionId: `tx-rev-${Date.now()}`,
        topupId: topup.id,
      },
      select: { id: true },
    });
    await prisma.refund.create({
      data: {
        purchaseId: purchase.id,
        userId: REVERSAL_USER,
        type: 'TOPUP',
        reason: 'APPLE_REFUND',
        resultedInSuspension: true,
        itemId: gold.id,
      },
    });
    // İade oyuncunun defterini eksiye düşürmüş.
    await prisma.userItem.create({
      data: { userId: REVERSAL_USER, itemId: gold.id, level: 0, quantity: -5000 },
    });

    const r = await reverseRefund(purchase.id);
    expect(r.reversed).toBe(true);

    // Mal geri verildi: −5000 + 5000 = 0
    const ui = await prisma.userItem.findUniqueOrThrow({
      where: {
        user_item_unique_user_item: { userId: REVERSAL_USER, itemId: gold.id, level: 0 },
      },
    });
    expect(ui.quantity).toBe(0);

    // Satın alma yeniden geçerli.
    const p = await prisma.purchase.findUniqueOrThrow({ where: { id: purchase.id } });
    expect(p.status).toBe('COMPLETED');

    // Kanıt SİLİNMEDİ, damgalandı — ve askı bayrağı düştü.
    const ref = await prisma.refund.findFirstOrThrow({ where: { purchaseId: purchase.id } });
    expect(ref.reversedAt).not.toBeNull();
    expect(ref.resultedInSuspension).toBe(false);
  }, 60000);

  it('İDEMPOTENT: ikinci çağrı no-op — çift kredi YOK', async () => {
    const gold = await goldItem();
    const p = await prisma.purchase.findFirstOrThrow({
      where: { userId: REVERSAL_USER },
      select: { id: true },
    });

    const r2 = await reverseRefund(p.id);
    expect(r2.reversed).toBe(false);

    const ui = await prisma.userItem.findUniqueOrThrow({
      where: {
        user_item_unique_user_item: { userId: REVERSAL_USER, itemId: gold.id, level: 0 },
      },
    });
    // ESKİ HÂLDE ikinci koşu +5000 daha eklerdi.
    expect(ui.quantity).toBe(0);
  }, 60000);
});
