import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { bidStoreItem } from '../../src/features/store/item/store.item.service';
import {
  cancelStoreItemBid,
  listUserStoreBids,
} from '../../src/features/user/store/user.store.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * "TEKLİFLERİM" EKRANI BOŞTU — VE TEKLİF İPTAL EDİLEMİYORDU (2026-08-17)
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * 🔴 CANLI KIRIK — PROD'DA ÖLÇÜLDÜ
 *
 * `listUserStoreBids` ve `cancelStoreItemBid` `StoreItemBid` tablosunu
 * okuyordu. O tablo split-brain fix'inden beri HİÇ YAZILMIYOR — teklif artık
 * `bidStoreItem` → `createMarketDeployment` ile order-book'a BUY LIMIT emri
 * olarak gidiyor:
 *
 *     StoreItemBid satır sayısı ......... 0    (hiç yazılmamış)
 *     MarketDeployment BUY emri ......... 91   (1'i hâlâ açık)
 *     expiresAt'i olan BUY emri ......... 0/91
 *
 * ÜÇ SONUÇ BİRLİKTE BİR PARA TUZAĞI KURUYORDU:
 *   1. Teklif verilirken oyuncunun P1X'i REZERVE edilir.
 *   2. "Tekliflerim" listesi ölü tabloyu okuduğu için teklif GÖRÜNMEZ.
 *   3. İptal de aynı ölü tabloyu yazdığı için HER ZAMAN 409 döner →
 *      oyuncu parasını geri ALAMAZ. Emirde `expiresAt` olmadığı için
 *      süresi de dolmaz.
 *
 * Ölçülen gerçek kayıp bugün küçük (1 açık emir · 10 P1X · 4 gündür kilitli)
 * ama mekanizma trafikle büyür. `tests/store/store.item.bid.test.ts` başlığı
 * bunu *"ÜRETİM BULGUSU"* diye kayda geçirmiş, kapatmamıştı.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * ÇİVİLENEN İNVARYANT
 *   (a) Verilen teklif "tekliflerim"de GÖRÜNÜR.
 *   (b) İptal edilebilir VE rezerve edilen P1X GERÇEKTEN geri döner.
 *   (c) Başkasının teklifi iptal edilemez.
 *
 * KAPSAM SINIRI: GELEN teklif ucu (`listUserStoreItemBids` + accept/reject)
 * BİLİNÇLİ OLARAK dışarıda — order-book'ta "gelen teklifi kabul et" kavramı
 * yok (eşleşme otomatik) ve teklif akışının modeli bir ÜRÜN KARARIDIR.
 */

const SATICI = 'obbid-seller';
const ALICI = 'obbid-buyer';
const YABANCI = 'obbid-stranger';

let techNetworkId: string;

function asUser<T>(userId: string, fn: () => Promise<T>): Promise<T> {
  return setSecureContext({ userId, roles: ['USER'], permissions: [] } as never, fn);
}

async function kullanici(id: string) {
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

/** MAIN havuzundaki serbest / rezerve P1X — paranın izi. */
async function havuz(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({
    where: { userId },
    include: { poolBalances: true },
  });
  const main = core.poolBalances.find(p => p.pool === 'MAIN')!;
  return { serbest: Number(main.p1xBalance), rezerve: Number(main.p1xReserved) };
}

async function ilanAc(remainingQty = 1) {
  return prisma.marketDeployment.create({
    data: {
      userId: SATICI,
      techNetworkId,
      side: 'SELL',
      type: 'LIMIT',
      price: 100,
      quantity: remainingQty,
      remainingQty,
      status: 'OPEN',
    },
    select: { id: true },
  });
}

const teklifVer = (ilanId: string, bidderId = ALICI) =>
  asUser(bidderId, () => bidStoreItem({ storeItemId: ilanId, bidderId, bid: '100' }));

const tekliflerim = (userId = ALICI) =>
  asUser(userId, () => listUserStoreBids(userId, { query: {} } as never));

beforeAll(async () => {
  await resetDatabase();
  for (const u of [SATICI, ALICI, YABANCI]) await kullanici(u);

  const game = await prisma.game.create({
    data: {
      name: 'OBBid Game',
      slug: 'obbid-game',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'OBBID',
    },
  });
  const category = await prisma.category.create({ data: { name: 'OBBid Cat', gameId: game.id } });
  const item = await prisma.item.create({
    data: {
      name: 'OBBid Item',
      itemCode: 'OBBID_ITEM',
      imageUrl: '',
      description: 'test',
      status: 'ACTIVE',
      consumable: false,
      gameId: game.id,
      categoryId: category.id,
    },
  });
  const net = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE' },
    select: { id: true },
  });
  techNetworkId = net.id;
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('tekliflerim — defterden okunur', () => {
  it('verilen teklif LİSTEDE GÖRÜNÜR (eski hâlde liste HER ZAMAN boştu)', async () => {
    const ilan = await ilanAc();
    await teklifVer(ilan.id);

    const liste = await tekliflerim();
    expect(liste.data.length).toBe(1);
    expect(liste.data[0].status).toBe('PLACED');
    expect(liste.data[0].bid).toBe('100');
    // Ekranın çizebilmesi için item bilgisi DOLU olmalı (iOS alanları non-optional).
    expect(liste.data[0].storeItemName).toBe('OBBid Item');
  }, 30000);

  it('başka kullanıcının teklifi listeye SIZMAZ', async () => {
    const ilan = await ilanAc();
    await teklifVer(ilan.id, YABANCI);

    const benim = await tekliflerim(ALICI);
    expect(benim.data.every(b => b.status === 'PLACED')).toBe(true);
    const yabancininki = await tekliflerim(YABANCI);
    expect(yabancininki.data.length).toBe(1);
  }, 30000);
});

describe('teklif iptali — para GERÇEKTEN geri döner', () => {
  it('iptal: emir CANCELLED olur VE rezerve edilen P1X serbest kalır', async () => {
    const ilan = await ilanAc();
    const once = await havuz(ALICI);

    await teklifVer(ilan.id);
    const teklifSonrasi = await havuz(ALICI);
    // Teklif P1X REZERVE eder — tuzağın kaynağı budur.
    expect(teklifSonrasi.rezerve).toBeGreaterThan(once.rezerve);

    const liste = await tekliflerim();
    const acikTeklif = liste.data.find(b => b.status === 'PLACED')!;
    expect(acikTeklif).toBeDefined();

    await asUser(ALICI, () => cancelStoreItemBid(acikTeklif.id, ALICI));

    const sonra = await havuz(ALICI);
    expect(sonra.rezerve).toBe(once.rezerve);
    expect(sonra.serbest).toBe(once.serbest);

    const emir = await prisma.marketDeployment.findUniqueOrThrow({
      where: { id: acikTeklif.id },
      select: { status: true },
    });
    expect(emir.status).toBe('CANCELLED');
  }, 30000);

  it('BAŞKASININ teklifi iptal edilemez (403) ve emir AÇIK kalır', async () => {
    const ilan = await ilanAc();
    await teklifVer(ilan.id, YABANCI);
    const liste = await tekliflerim(YABANCI);
    const teklif = liste.data.find(b => b.status === 'PLACED')!;

    await expect(asUser(ALICI, () => cancelStoreItemBid(teklif.id, ALICI))).rejects.toMatchObject({
      statusCode: 403,
    });

    const emir = await prisma.marketDeployment.findUniqueOrThrow({
      where: { id: teklif.id },
      select: { status: true },
    });
    expect(emir.status).toBe('OPEN');
  }, 30000);

  it('var olmayan teklif → 404 (SELL emri de teklif sayılmaz)', async () => {
    const ilan = await ilanAc();
    await expect(
      asUser(ALICI, () => cancelStoreItemBid(ilan.id, ALICI)),
    ).rejects.toMatchObject({ statusCode: 404 });
  }, 30000);
});
