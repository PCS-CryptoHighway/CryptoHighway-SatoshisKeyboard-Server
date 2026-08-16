import prisma from '../../src/core/config/db';
import { purchaseStoreItem, bidStoreItem } from '../../src/features/store/item/store.item.service';
import { setSecureContext } from '../../src/core/config/context';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * ÖLÜ İLANA SATIŞ — "para alındı, ürün yok" sınıfı.
 *
 * `tests/store/store.buy.test.ts` başlığında bu bir **ÜRETİM BULGUSU** olarak
 * kayda geçmiş ama düzeltilmemişti:
 *
 *   > "purchaseStoreItem yalnız `side !== 'SELL'` kontrolü yapıyor; ilan
 *   >  CANCELED/FILLED olsa bile 204 dönüp alıcının GOLD'unu rezerve ediyor."
 *
 * Üstelik `Math.max(1, floor(remainingQty))` yüzünden `remainingQty = 0` olan
 * bir ilanda bile 1 adetlik MARKET BUY yerleşiyordu: satılacak hiçbir şey
 * yokken oyuncunun parası kilitleniyordu.
 *
 * Çivilenen invaryant: **yalnız gerçekten alınabilir ilan (OPEN/PARTIAL ve
 * kalan miktar > 0) emir yerleştirir; ölü ilan 404 döner ve HİÇBİR emir
 * yaratılmaz.** Kaybolmuş ilanla iptal edilmiş ilan alıcı için aynı şeydir.
 */

const SELLER = 'deadlisting-seller';
const BUYER = 'deadlisting-buyer';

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
}

/** purchaseStoreItem `ensurePermission` çağırıyor — USER rolüyle bağlam kurulur. */
function asBuyer<T>(fn: () => Promise<T>): Promise<T> {
  return setSecureContext({ userId: BUYER, roles: ['USER'], permissions: [] } as never, fn);
}

let techNetworkId: string;
let itemId: string;

async function makeListing(status: 'OPEN' | 'PARTIAL' | 'FILLED' | 'CANCELLED', remainingQty: number) {
  return prisma.marketDeployment.create({
    data: {
      userId: SELLER,
      techNetworkId,
      side: 'SELL',
      type: 'LIMIT',
      price: 100,
      quantity: 1,
      remainingQty,
      status,
    },
    select: { id: true },
  });
}

async function buyOrderCount() {
  return prisma.marketDeployment.count({ where: { userId: BUYER, side: 'BUY' } });
}

beforeAll(async () => {
  await resetDatabase();
  await makeUser(SELLER);
  await makeUser(BUYER);
  // Alıcının cüzdanı olmalı: mutlu yol `reserveFunds`e kadar gidiyor.
  // Yeni hesap 3.000 P1X ile doğar; ilan fiyatı 100 → yeterli.
  await createMemoryCore(BUYER);

  const game = await prisma.game.create({
    data: {
      name: 'DeadListing Game',
      slug: 'deadlisting-game',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'DEADLST',
    },
  });
  const category = await prisma.category.create({
    data: { name: 'DeadListing Cat', gameId: game.id },
  });
  const item = await prisma.item.create({
    data: {
      name: 'DeadListing Item',
      itemCode: 'DEADLISTING_ITEM',
      imageUrl: '',
      description: 'test',
      status: 'ACTIVE',
      consumable: false,
      gameId: game.id,
      categoryId: category.id,
    },
  });
  itemId = item.id;

  const net = await prisma.techNetwork.create({
    data: { baseItemId: itemId, quoteAsset: 'P1X', status: 'ACTIVE' },
    select: { id: true },
  });
  techNetworkId = net.id;
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('ölü ilana satış', () => {
  it('CANCELLED ilan → 404 ve HİÇBİR emir yaratılmaz (Gold rezerve edilmez)', async () => {
    const listing = await makeListing('CANCELLED', 1);
    const before = await buyOrderCount();
    await expect(asBuyer(() => purchaseStoreItem(listing.id, BUYER))).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('FILLED ilan → 404, emir yok', async () => {
    const listing = await makeListing('FILLED', 0);
    const before = await buyOrderCount();
    await expect(asBuyer(() => purchaseStoreItem(listing.id, BUYER))).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('OPEN ama kalan miktar 0 → 404 (eski hâl Math.max(1,0) ile 1 adet alıyordu)', async () => {
    const listing = await makeListing('OPEN', 0);
    const before = await buyOrderCount();
    await expect(asBuyer(() => purchaseStoreItem(listing.id, BUYER))).rejects.toMatchObject({
      statusCode: 404,
    });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('OPEN ve kalan miktar > 0 → emir GERÇEKTEN yerleşir (regresyon yok)', async () => {
    const listing = await makeListing('OPEN', 1);
    const before = await buyOrderCount();
    await asBuyer(() => purchaseStoreItem(listing.id, BUYER));
    expect(await buyOrderCount()).toBe(before + 1);
  }, 30000);
});

/**
 * ÖLÜ İLANA TEKLİF — YUKARIDAKİ HATANIN İKİZİ (2026-08-17)
 *
 * Satın alma yolu 2026-08-11'de kapatıldı; TEKLİF yolu dokunulmadan kaldı ve
 * `tests/store/store.item.bid.test.ts` başlığı bunu *"ÜRETİM BULGUSU
 * (düzeltilmedi)"* diye kayda geçirmişti. Ölçüldü — hâlâ açıktı ve İKİ YARISI
 * DA duruyordu: `select`te `status` yok + `Math.max(1, remainingQty)`.
 *
 * Bedeli aynı sınıf: `bidStoreItem` → `createMarketDeployment` teklifi
 * yerleştirirken oyuncunun P1X'ini REZERVE eder. Yani oyuncu artık var olmayan
 * bir ilana teklif verip parasını kilitliyordu.
 *
 * Bu blok kasten AYNI dosyada duruyor: iki yol tek kapının iki yarısıdır ve
 * biri düzeltilip diğeri unutulduğu için bu hata aylarca yaşadı.
 */
describe('ölü ilana TEKLİF (bid ikizi)', () => {
  const teklif = (listingId: string) =>
    asBuyer(() => bidStoreItem({ storeItemId: listingId, bidderId: BUYER, bid: '100' }));

  it('CANCELLED ilana teklif → 404, HİÇBİR emir yok (P1X rezerve edilmez)', async () => {
    const listing = await makeListing('CANCELLED', 1);
    const before = await buyOrderCount();
    await expect(teklif(listing.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('FILLED ilana teklif → 404, emir yok', async () => {
    const listing = await makeListing('FILLED', 0);
    const before = await buyOrderCount();
    await expect(teklif(listing.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('OPEN ama kalan miktar 0 → 404 (eski hâl Math.max(1,0) ile 1 adetlik teklif yerleştiriyordu)', async () => {
    const listing = await makeListing('OPEN', 0);
    const before = await buyOrderCount();
    await expect(teklif(listing.id)).rejects.toMatchObject({ statusCode: 404 });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);

  it('OPEN ve kalan miktar > 0 → teklif GERÇEKTEN yerleşir (regresyon yok)', async () => {
    const listing = await makeListing('OPEN', 1);
    const before = await buyOrderCount();
    await teklif(listing.id);
    expect(await buyOrderCount()).toBe(before + 1);
  }, 30000);

  it('satıcı kendi ilanına teklif veremez (400) — kırmızı pakette ÇİVİSİZ kalan koruma', async () => {
    const listing = await makeListing('OPEN', 1);
    const before = await buyOrderCount();
    await expect(
      asBuyer(() => bidStoreItem({ storeItemId: listing.id, bidderId: SELLER, bid: '100' })),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await buyOrderCount()).toBe(before);
  }, 30000);
});
