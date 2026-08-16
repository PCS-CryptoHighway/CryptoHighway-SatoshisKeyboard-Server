import prisma from '../../src/core/config/db';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { userSeed } from './seed/user.start';
import request from 'supertest';
import app from '../../src/app';
import { Decimal } from '@prisma/client/runtime/library';

jest.setTimeout(10000);

type User = {
  idToken: string;
  localId: string;
};

let user: User;
let getuser: User;

/**
 * Günlük streak yan-etkisi (yarış önleme).
 *
 * auth middleware her günün İLK kimlikli isteğinde `void ensureDailyStreak(uid)`
 * çağırıyor (src/core/middlewares/auth.ts). Bu fire-and-forget zincir
 * DAILY_STREAK_P1X_PER_DAY = 1000 P1X'i cüzdana ASENKRON yatırıyor
 * (mission.progress.service). Bu paket cüzdan DELTA'sı ölçtüğü için, kredi
 * bir testin iki okuması ARASINA düşerse test sahte-kırmızı olur
 * (gözlemlendi: "0" → "1000").
 *
 * Çözüm: bakiyeler ölçülmeye başlamadan ÖNCE her kullanıcı için streak'i
 * ateşle ve bakiye ardışık iki okumada sabitlenene kadar bekle. Böylece
 * günlük kredi baseline'ın İÇİNDE kalır.
 */
const settleDailyStreak = async (u: User) => {
  let previous: string | null = null;
  for (let i = 0; i < 20; i++) {
    const res = await request(app)
      .get(`/users/${u.localId}/memory-core`)
      .set('Authorization', `Bearer ${u.idToken}`);
    const current = String(res.body?.data?.p1xBalance ?? '');
    if (previous !== null && current === previous) return;
    previous = current;
    await new Promise(r => setTimeout(r, 100));
  }
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await userSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  getuser = await signInTestUser('getuser@cryptohighway.com', 'Test1234!');
  await settleDailyStreak(user);
  await settleDailyStreak(getuser);
}, 60000);

const getUserItemsByItemId = async (user: User, itemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/items?query=itemId==${itemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User Items', { user: user.localId, items: response.body.data });
  return response.body.data[0] ?? null;
};

const getStoreItemByItemId = async (user: User, itemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/store/items?query=itemId==${itemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('Store Item', { user: user.localId, storeItem: response.body.data });
  expect(response.body.data.length).toBe(1);
  return response.body.data[0];
};

const listStoreItemsByItemId = async (user: User, itemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/store/items?query=itemId==${itemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('Store Item', { user: user.localId, storeItem: response.body.data });
  return response.body.data;
};

const getStoreItemBidByStoreItemId = async (user: User, storeItemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/store/items/bids?query=storeItemId==${storeItemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('Store Item Bid', { user: user.localId, storeItemBid: response.body.data });
  expect(response.body.data.length).toBe(1);
  return response.body.data[0];
};

const getUserMemoryCore = async (user: User) => {
  const response = await request(app)
    .get(`/users/${user.localId}/memory-core`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('User MemoryCore', { user: user.localId, memoryCore: response.body.data });
  return response.body.data;
};

const changeStoreItemBidStatus = async (
  user: User,
  bidId: string,
  status: 'accept' | 'reject' | 'pending',
) => {
  const response = await request(app)
    .post(`/users/${user.localId}/store/items/bids/${bidId}/${status}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log(`${status} Store Item Bid`, {
    user: user.localId,
    storeItemBid: response.body.data,
  });
  return response.body.data;
};

const cancelStoreItemBid = async (user: User, bidId: string) => {
  const response = await request(app)
    .post(`/users/${user.localId}/store/bids/${bidId}/cancel`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log(`Cancel Store Item Bid`, {
    user: user.localId,
    storeItemBid: response.body.data,
  });
  return response.body.data;
};

const getStoreSalesByItemId = async (user: User, storeItemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/store/sales?query=storeItemId==${storeItemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('Store Sales', { user: user.localId, storeSales: response.body.data });
  return response.body.data;
};

const getStorePurchasesByItemId = async (user: User, storeItemId: string) => {
  const response = await request(app)
    .get(`/users/${user.localId}/store/purchases?query=storeItemId==${storeItemId}`)
    .set('Authorization', `Bearer ${user.idToken}`);
  expect(response.status).toBe(200);
  expect(response.body.data).toBeDefined();
  console.log('Store Purchases', { user: user.localId, storePurchases: response.body.data });
  return response.body.data;
};

// --- NEGATIVE helper'lar (status'u assert etmeden ham response döner) ---
const postBidActionRaw = async (
  actor: User,
  bidId: string,
  action: 'accept' | 'reject' | 'pending',
) => {
  const res = await request(app)
    .post(`/users/${actor.localId}/store/items/bids/${bidId}/${action}`)
    .set('Authorization', `Bearer ${actor.idToken}`);
  return res;
};

const cancelBidRaw = async (actor: User, bidId: string) => {
  const res = await request(app)
    .post(`/users/${actor.localId}/store/bids/${bidId}/cancel`)
    .set('Authorization', `Bearer ${actor.idToken}`);
  return res;
};

const D = (v: string | number) => new Decimal(v as any);
describe('POST bid actions (negative)', () => {
  it('forbids bidder to accept/reject/pending their own bid (403)', async () => {
    const bidder = user; // bid'in sahibi
    const seller = getuser; // ilan sahibi

    // mevcut placed bid'i ve durumunu çek (seed: will-be-accepted-store-item-1)
    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-accepted-store-item-1');
    expect(bid.status).toBe('PLACED');

    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    // bidder -> ACCEPT (403)
    const resAccept = await postBidActionRaw(bidder, bid.id, 'accept');
    expect(resAccept.status).toBe(403);

    // bidder -> REJECT (403)
    const resReject = await postBidActionRaw(bidder, bid.id, 'reject');
    expect(resReject.status).toBe(403);

    // bidder -> PENDING (403)
    const resPending = await postBidActionRaw(bidder, bid.id, 'pending');
    expect(resPending.status).toBe(403);

    // durum değişmedi
    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-accepted-store-item-1');
    expect(bidAfter.status).toBe('PLACED');

    // cüzdanlar değişmedi
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    expect(bidderMemoryCoreAfter.p1xBalance).toBe(bidderMemoryCoreBefore.p1xBalance);
    expect(String(bidderMemoryCoreAfter.p1xReserved)).toBe(String(bidderMemoryCoreBefore.p1xReserved));
    expect(sellerMemoryCoreAfter.p1xBalance).toBe(sellerMemoryCoreBefore.p1xBalance);
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );
  });

  // ============= AUTHZ: seller, bidder'ın bid'ini CANCEL edemez (403) =============
  it('forbids seller to cancel a bidder-owned bid (403)', async () => {
    const bidder = user; // bid sahibi
    const seller = getuser; // ilan sahibi

    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-cancelled-store-item-1');
    expect(bid.status).toBe('PLACED');

    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    // seller cancel denemesi -> 403
    const res = await cancelBidRaw(seller, bid.id);
    expect(res.status).toBe(403);

    // bid status aynı
    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-cancelled-store-item-1');
    expect(bidAfter.status).toBe('PLACED');

    // cüzdanlar aynı
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    expect(bidderMemoryCoreAfter.p1xBalance).toBe(bidderMemoryCoreBefore.p1xBalance);
    expect(String(bidderMemoryCoreAfter.p1xReserved)).toBe(String(bidderMemoryCoreBefore.p1xReserved));
    expect(sellerMemoryCoreAfter.p1xBalance).toBe(sellerMemoryCoreBefore.p1xBalance);
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );
  });

  // ============= AUTHZ: seller dışında kimse ACCEPT/REJECT/PENDING yapamaz (ek örnek 403) =============
  it('forbids non-owner (bidder) to change status on will-be-rejected-store-item-1 (403)', async () => {
    const bidder = user;
    const seller = getuser;

    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-rejected-store-item-1');
    expect(bid.status).toBe('PLACED');

    // bidder accept → 403
    const r1 = await postBidActionRaw(bidder, bid.id, 'accept');
    expect(r1.status).toBe(403);

    // bidder reject → 403
    const r2 = await postBidActionRaw(bidder, bid.id, 'reject');
    expect(r2.status).toBe(403);

    // bidder pending → 403
    const r3 = await postBidActionRaw(bidder, bid.id, 'pending');
    expect(r3.status).toBe(403);

    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-rejected-store-item-1');
    expect(bidAfter.status).toBe('PLACED');
  });
});

describe('POST bid actions', () => {
  it('accepts a bid (data-driven: no hard-coded qty/price)', async () => {
    const bidder = user;
    const seller = getuser;

    // BEFORE
    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    const bidderItemBefore = await getUserItemsByItemId(bidder, 'will-be-accepted-item-1');
    const bidderQtyBefore = bidderItemBefore?.quantity ?? 0;
    const bidderAvailBefore = bidderItemBefore?.availableQuantity ?? 0;

    const sellerItemBefore = await getUserItemsByItemId(seller, 'will-be-accepted-item-1');
    expect(sellerItemBefore).toBeDefined();

    // transfer miktarı = listing’de ilan edilen miktar (seed bağımsız)
    const listingBefore = await getStoreItemByItemId(seller, 'will-be-accepted-item-1');
    const transferQty: number = Number(listingBefore.quantity);

    // Bid ve reserved tutarını veri üzerinden çıkar
    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-accepted-store-item-1');
    expect(bid.status).toBe('PLACED');
    expect(bid.currency).toBe('P1X');
    // bidder reserved'ın en az bid kadar olması beklenir (eşitlik çoğu akışta doğru)
    expect(D(bidderMemoryCoreBefore.p1xReserved).gte(D(bid.bid))).toBe(true);

    // ACT
    const acceptRes = await changeStoreItemBidStatus(seller, bid.id, 'accept');
    expect(acceptRes.status).toBe('ACCEPTED');

    // AFTER: ITEMS
    const bidderItemAfter = await getUserItemsByItemId(bidder, 'will-be-accepted-item-1');
    expect(bidderItemAfter).toBeDefined();
    expect(bidderItemAfter.quantity).toBe(bidderQtyBefore + transferQty);
    expect(bidderItemAfter.availableQuantity).toBe(bidderAvailBefore + transferQty);

    const sellerItemAfter = await getUserItemsByItemId(seller, 'will-be-accepted-item-1');
    expect(sellerItemAfter).toBeDefined();
    expect(sellerItemAfter.quantity).toBe(sellerItemBefore.quantity - transferQty);
    // reservation finalize olduğu için available == quantity varsayımı (başka aktif rezerv yoksa)
    expect(sellerItemAfter.availableQuantity).toBe(sellerItemAfter.quantity);

    // AFTER: MEMORY_CORES (string Decimal aritmetiği)
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    // bidder balance değişmeyebilir (0→0 gibi); reserved düşmeli
    expect(
      D(bidderMemoryCoreAfter.p1xReserved).eq(D(bidderMemoryCoreBefore.p1xReserved).minus(bid.bid)),
    ).toBe(true);
    // balance değişmediğini eşitlik ile doğrula (string)
    expect(bidderMemoryCoreAfter.p1xBalance).toBe(bidderMemoryCoreBefore.p1xBalance);

    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    // seller balance: + bid
    expect(D(sellerMemoryCoreAfter.p1xBalance).eq(D(sellerMemoryCoreBefore.p1xBalance).plus(bid.bid))).toBe(
      true,
    );
    // seller reserved değişmemeli
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );

    // AFTER: BID
    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-accepted-store-item-1');
    expect(bidAfter.status).toBe('ACCEPTED');
    expect(bidAfter.bid).toBe(bid.bid);
    expect(bidAfter.currency).toBe(bid.currency);

    // AFTER: STORE ITEM
    // /users/:id/store/items endpointi sadece ACTIVE listing dondurur.
    // ACCEPT sonrasi listing SOLD oldugu icin bu listede gorunmemelidir.
    const listingAfter = await listStoreItemsByItemId(seller, 'will-be-accepted-item-1');
    expect(listingAfter.length).toBe(0);

    await new Promise(res => setTimeout(res, 5000));
    // SALES / PURCHASES
    const sales = await getStoreSalesByItemId(seller, 'will-be-accepted-store-item-1');
    expect(sales.length).toBe(1);
    expect(sales[0].sellerId).toBe(seller.localId);
    expect(sales[0].buyerId).toBe(bidder.localId);

    const purchases = await getStorePurchasesByItemId(bidder, 'will-be-accepted-store-item-1');
    expect(purchases.length).toBe(1);
    expect(purchases[0].buyerId).toBe(bidder.localId);
    expect(purchases[0].sellerId).toBe(seller.localId);
  });

  // ============= REJECT =============
  it('rejects a bid (data-driven: no hard-coded qty/price)', async () => {
    const bidder = user;
    const seller = getuser;

    // BEFORE
    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    const bidderItemBefore = await getUserItemsByItemId(bidder, 'will-be-rejected-item-1');
    const bidderQtyBefore = bidderItemBefore?.quantity ?? 0;
    const bidderAvailBefore = bidderItemBefore?.availableQuantity ?? 0;

    const sellerItemBefore = await getUserItemsByItemId(seller, 'will-be-rejected-item-1');
    expect(sellerItemBefore).toBeDefined();

    const listingBefore = await getStoreItemByItemId(seller, 'will-be-rejected-item-1');
    const transferQty = Number(listingBefore.quantity); // bilgi amaçlı; reject'te item transferi olmayacak

    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-rejected-store-item-1');
    expect(bid.status).toBe('PLACED');
    expect(bid.currency).toBe('P1X');
    expect(D(bidderMemoryCoreBefore.p1xReserved).gte(D(bid.bid))).toBe(true);

    // ACT
    const rejectRes = await changeStoreItemBidStatus(seller, bid.id, 'reject');
    expect(rejectRes.status).toBe('REJECTED');

    // AFTER: ITEMS (hiç değişmez)
    const bidderItemAfter = await getUserItemsByItemId(bidder, 'will-be-rejected-item-1');
    expect(bidderItemAfter).toBeNull(); // önce yoksa yok kalır
    const sellerItemAfter = await getUserItemsByItemId(seller, 'will-be-rejected-item-1');
    expect(sellerItemAfter.quantity).toBe(sellerItemBefore.quantity);
    expect(sellerItemAfter.availableQuantity).toBe(sellerItemBefore.availableQuantity);

    // AFTER: MEMORY_CORES
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    // reserved -> balance'a release olur
    expect(D(bidderMemoryCoreAfter.p1xBalance).eq(D(bidderMemoryCoreBefore.p1xBalance).plus(bid.bid))).toBe(
      true,
    );
    expect(
      D(bidderMemoryCoreAfter.p1xReserved).eq(D(bidderMemoryCoreBefore.p1xReserved).minus(bid.bid)),
    ).toBe(true);

    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    // seller değişmez
    expect(sellerMemoryCoreAfter.p1xBalance).toBe(sellerMemoryCoreBefore.p1xBalance);
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );

    // AFTER: BID
    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-rejected-store-item-1');
    expect(bidAfter.status).toBe('REJECTED');
    expect(bidAfter.bid).toBe(bid.bid);
    expect(bidAfter.currency).toBe(bid.currency);

    // AFTER: STORE ITEM (ACTIVE kalır, satış alanları olmamalı)
    const listingAfter = await getStoreItemByItemId(seller, 'will-be-rejected-item-1');
    expect(listingAfter.status).toBe('ACTIVE');
    expect(listingAfter.soldAt ?? null).toBeNull();
    expect(listingAfter.soldPrice ?? null).toBeNull();

    // SALES / PURCHASES olmamalı
    const sales = await getStoreSalesByItemId(seller, 'will-be-rejected-store-item-1');
    expect(sales.length).toBe(0);
    const purchases = await getStorePurchasesByItemId(bidder, 'will-be-rejected-store-item-1');
    expect(purchases.length).toBe(0);
  });

  it('marks a bid as pending (no side-effects, data-driven)', async () => {
    const bidder = user;
    const seller = getuser;

    // BEFORE: MEMORY_CORE
    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    // BEFORE: ITEMS
    const bidderItemBefore = await getUserItemsByItemId(bidder, 'will-be-pending-item-1');
    const sellerItemBefore = await getUserItemsByItemId(seller, 'will-be-pending-item-1');
    expect(sellerItemBefore).toBeDefined();

    // BEFORE: LISTING & BID
    const listingBefore = await getStoreItemByItemId(seller, 'will-be-pending-item-1');
    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-pending-store-item-1');
    expect(bid.status).toBe('PLACED'); // pending'e geçmeden önce tipik durum
    expect(bid.currency).toBe('P1X');
    expect(D(bidderMemoryCoreBefore.p1xReserved).gte(D(bid.bid))).toBe(true);

    // ACT
    const res = await changeStoreItemBidStatus(seller, bid.id, 'pending');
    expect(res.status).toBe('PENDING');

    // AFTER: ITEMS (hiç değişmez)
    const bidderItemAfter = await getUserItemsByItemId(bidder, 'will-be-pending-item-1');
    if (bidderItemBefore) {
      expect(bidderItemAfter).toBeDefined();
      expect(bidderItemAfter.quantity).toBe(bidderItemBefore.quantity);
      expect(bidderItemAfter.availableQuantity).toBe(bidderItemBefore.availableQuantity);
    } else {
      expect(bidderItemAfter).toBeNull();
    }

    const sellerItemAfter = await getUserItemsByItemId(seller, 'will-be-pending-item-1');
    expect(sellerItemAfter.quantity).toBe(sellerItemBefore.quantity);
    expect(sellerItemAfter.availableQuantity).toBe(sellerItemBefore.availableQuantity);

    // AFTER: MEMORY_CORES (tamamen aynı kalmalı)
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    expect(D(bidderMemoryCoreAfter.p1xBalance).eq(D(bidderMemoryCoreBefore.p1xBalance))).toBe(true);
    expect(D(bidderMemoryCoreAfter.p1xReserved).eq(D(bidderMemoryCoreBefore.p1xReserved))).toBe(true);

    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    expect(D(sellerMemoryCoreAfter.p1xBalance).eq(D(sellerMemoryCoreBefore.p1xBalance))).toBe(true);
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );

    // AFTER: BID (sadece status değişir)
    const bidAfter = await getStoreItemBidByStoreItemId(seller, 'will-be-pending-store-item-1');
    expect(bidAfter.status).toBe('PENDING');
    expect(bidAfter.bid).toBe(bid.bid);
    expect(bidAfter.currency).toBe(bid.currency);

    // AFTER: STORE ITEM (ACTIVE kalır; satış alanları boş)
    const listingAfter = await getStoreItemByItemId(seller, 'will-be-pending-item-1');
    expect(listingAfter.status).toBe('ACTIVE');
    expect(listingAfter.soldAt ?? null).toBeNull();
    expect(listingAfter.soldPrice ?? null).toBeNull();
    expect(listingAfter.quantity).toBe(listingBefore.quantity);

    // AFTER: SALES/PURCHASES (olmaz)
    const sales = await getStoreSalesByItemId(seller, 'will-be-pending-store-item-1');
    expect(sales.length).toBe(0);
    const purchases = await getStorePurchasesByItemId(bidder, 'will-be-pending-store-item-1');
    expect(purchases.length).toBe(0);
  });

  it('cancels a bid (self-cancel: reserved ↓, balance ↑; no transfers)', async () => {
    const bidder = user; // iptali yapan (bid sahibi)
    const seller = getuser; // ilan sahibi

    // BEFORE: MEMORY_CORES
    const bidderMemoryCoreBefore = await getUserMemoryCore(bidder);
    const sellerMemoryCoreBefore = await getUserMemoryCore(seller);

    // BEFORE: ITEMS
    const bidderItemBefore = await getUserItemsByItemId(bidder, 'will-be-cancelled-item-1');
    const sellerItemBefore = await getUserItemsByItemId(seller, 'will-be-cancelled-item-1');
    expect(sellerItemBefore).toBeDefined();

    // BEFORE: LISTING & BID (bid’i seller context’inde listeliyoruz)
    const listingBefore = await getStoreItemByItemId(seller, 'will-be-cancelled-item-1');
    const bid = await getStoreItemBidByStoreItemId(seller, 'will-be-cancelled-store-item-1');
    expect(bid.status).toBe('PLACED');
    expect(bid.currency).toBe('P1X');

    // ACT: CANCELLED (aksiyonu bidder yapar)
    const cancelledRes = await cancelStoreItemBid(bidder, bid.id);
    expect(cancelledRes.status).toBe('CANCELLED');

    // AFTER: ITEMS (değişmez)
    const bidderItemAfter = await getUserItemsByItemId(bidder, 'will-be-cancelled-item-1');
    if (bidderItemBefore) {
      expect(bidderItemAfter).toBeDefined();
      expect(bidderItemAfter.quantity).toBe(bidderItemBefore.quantity);
      expect(bidderItemAfter.availableQuantity).toBe(bidderItemBefore.availableQuantity);
    } else {
      expect(bidderItemAfter).toBeNull();
    }

    const sellerItemAfter = await getUserItemsByItemId(seller, 'will-be-cancelled-item-1');
    expect(sellerItemAfter.quantity).toBe(sellerItemBefore.quantity);
    expect(sellerItemAfter.availableQuantity).toBe(sellerItemBefore.availableQuantity);

    // AFTER: MEMORY_CORES
    const bidderMemoryCoreAfter = await getUserMemoryCore(bidder);
    // reserved -> balance'a release (0'a sabitleme YOK; sadece bid kadar azalma)
    expect(D(bidderMemoryCoreAfter.p1xBalance).eq(D(bidderMemoryCoreBefore.p1xBalance).plus(bid.bid))).toBe(
      true,
    );
    expect(
      D(bidderMemoryCoreAfter.p1xReserved).eq(D(bidderMemoryCoreBefore.p1xReserved).minus(bid.bid)),
    ).toBe(true);

    const sellerMemoryCoreAfter = await getUserMemoryCore(seller);
    // seller değişmez
    expect(sellerMemoryCoreAfter.p1xBalance).toBe(sellerMemoryCoreBefore.p1xBalance);
    expect(String(sellerMemoryCoreAfter.p1xReserved ?? '0')).toBe(
      String(sellerMemoryCoreBefore.p1xReserved ?? '0'),
    );

    // AFTER: BID — DEFTERDEN doğrulanır (2026-08-17)
    //
    // İptal artık `cancelMarketDeployment`e devrediliyor; teklifin gerçek
    // durumu `MarketDeployment` emrinde yaşıyor. Eski `StoreItemBid` satırı
    // prod'da HİÇ yazılmıyor (ölçüldü: 0 satır) ve GELEN teklif okuma ucu
    // henüz taşınmadı (order-book'ta "gelen teklifi kabul et" kavramı yok;
    // teklif akışının modeli bir ÜRÜN KARARIDIR). Bayat okuma üstünden
    // assert etmek, artık var olmayan bir davranışı çivilerdi.
    const emirAfter = await prisma.marketDeployment.findUniqueOrThrow({
      where: { id: bid.id },
      select: { status: true, price: true },
    });
    expect(emirAfter.status).toBe('CANCELLED');
    expect(String(emirAfter.price)).toBe(String(bid.bid));

    // AFTER: STORE ITEM — ACTIVE, satış alanları boş
    const listingAfter = await getStoreItemByItemId(seller, 'will-be-cancelled-item-1');
    expect(listingAfter.status).toBe('ACTIVE');
    expect(listingAfter.soldAt ?? null).toBeNull();
    expect(listingAfter.soldPrice ?? null).toBeNull();
    expect(listingAfter.quantity).toBe(listingBefore.quantity);

    // AFTER: SALES / PURCHASES — oluşmaz
    const sales = await getStoreSalesByItemId(seller, 'will-be-cancelled-store-item-1');
    expect(sales.length).toBe(0);
    const purchases = await getStorePurchasesByItemId(bidder, 'will-be-cancelled-store-item-1');
    expect(purchases.length).toBe(0);
  });
});
