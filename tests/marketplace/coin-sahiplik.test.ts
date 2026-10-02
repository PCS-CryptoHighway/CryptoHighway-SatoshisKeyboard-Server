/**
 * COİN SAHİPLİĞİ — "quantity > 0" okuyucuları coin satırını görür (Server COIN dilimi 2. commit, 2026-10-02)
 *
 * Coin satırında adet `quantityE8`dedir, `quantity` DB kilidiyle 0. Aynı rolde
 * (sahiplik okuması) iki yüzey coini "yok" sayıyordu:
 *   H — envanter haritası (`haritaKur` + `envanterHaritasi`): coin kartı "sahip değil".
 *   N — net değer (`calculateCurrentNetWorth`): coin değeri sayılmıyordu ⇒ Kasa
 *       alımı PnL'de TAM ZARAR. Değer = E8 × CANLI fiyat (Kasa okuyucusu);
 *       tik yoksa uydurulmaz → `offlineCoins`, anlık görüntü YAZILMAZ.
 *
 *  H1 saf kurulum: E8 > 0 sahip + `adetE8` metni; E8 = 0 sahip değil; genel kartta alan yok; iki satır toplanır
 *  H2 servis: DB'den coin satırı haritada sahip kartı olur
 *  N1 coin değeri canlı fiyatla toplamda; E8 = 0 coin ne değer ne offline
 *  N2 tik yok → değer 0 değil "ölçülemedi": offlineCoins dolu
 *  N3 anlık görüntü işi: offline coinli hesapta görüntü YOK, öteki hesapta VAR
 *  N4 portföy işçisi (ikinci yazıcı) aynı kural
 */
const mockCanliTik: Record<string, { price: number; at: number } | undefined> = {};
jest.mock('../../src/features/marketplace/coin-fiyati', () => {
  const gercek = jest.requireActual('../../src/features/marketplace/coin-fiyati');
  return {
    ...gercek,
    coinFiyatKaynagi: (...a: unknown[]) =>
      a.length ? gercek.coinFiyatKaynagi(...a) : { olc: async (s: string) => mockCanliTik[s] ?? null },
  };
});

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { COIN_ITEM_CODE, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { coinTabaninaCevir } from '../../src/features/market/coin-birimi';
import { haritaKur, type KatalogItem } from '../../src/features/user/item/envanter-haritasi.kurulum';
import { envanterHaritasi } from '../../src/features/user/item/envanter-haritasi.service';
import { GUN0_BAGLAMI } from '../../src/content/envanter-haritasi/envanter-haritasi.icerik';
import { calculateCurrentNetWorth } from '../../src/features/p1xelScore/p1xelScore.service';
import { processDailyMemoryCoreSnapshots } from '../../src/jobs/memoryCore.job';
import { runPortfolioSnapshot } from '../../src/workers/portfolio.worker';

let seq = 0;
const uid = (tag: string) => `csah${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

async function mkUser(tag: string): Promise<string> {
  const id = uid(tag);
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
  return id;
}
async function mkCore(userId: string, balance: number) {
  const core = await prisma.memoryCore.create({ data: { userId, p1xBalance: balance } });
  await prisma.memoryCorePoolBalance.create({ data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: balance, p1xReserved: 0 } });
  return core.id;
}
const coinVer = (userId: string, itemId: string, e8: bigint) =>
  prisma.userItem.create({ data: { userId, itemId, level: 0, quantity: 0, quantityE8: e8 } });

let sol: string;
let paxg: string;

beforeAll(async () => {
  await resetDatabase();
  await seedCoinEsyalari(prisma);
  sol = (await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('SOL') } })).id;
  paxg = (await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('PAXG') } })).id;
}, 120000);
beforeEach(() => {
  for (const k of Object.keys(mockCanliTik)) delete mockCanliTik[k];
});
afterAll(async () => prisma.$disconnect());

describe('H · envanter haritası — coin sahipliği E8 ile', () => {
  const kat = (id: string, itemCode: string): KatalogItem =>
    ({ id, itemCode, name: itemCode, imageUrl: '', consumable: false, status: 'ACTIVE' }) as KatalogItem;

  it('H1 · E8 > 0 sahip + adetE8 metni; E8 = 0 sahip değil; genel kartta alan yok; iki satır toplanır', () => {
    const katalog = [kat('c1', 'COIN_A'), kat('c2', 'COIN_B'), kat('g1', 'GENEL'), kat('c3', 'COIN_C')];
    const kartlar = haritaKur(
      katalog,
      [
        { itemId: 'c1', quantity: 0, quantityE8: 50_000_000n, acquisition: 'UNKNOWN', sourceLabel: null },
        { itemId: 'c2', quantity: 0, quantityE8: 0n, acquisition: 'UNKNOWN', sourceLabel: null },
        { itemId: 'g1', quantity: 2, acquisition: 'UNKNOWN', sourceLabel: null },
        { itemId: 'c3', quantity: 0, quantityE8: 1n, acquisition: 'UNKNOWN', sourceLabel: null },
        { itemId: 'c3', quantity: 0, quantityE8: 2n, acquisition: 'UNKNOWN', sourceLabel: null },
      ],
      GUN0_BAGLAMI,
    );
    const k = (id: string) => kartlar.find(x => x.itemId === id)!;
    expect(k('c1')).toMatchObject({ sahip: true, adet: 0, adetE8: '50000000' });
    expect(k('c2').sahip).toBe(false);
    expect(k('c2')).not.toHaveProperty('adetE8');
    expect(k('g1')).toMatchObject({ sahip: true, adet: 2 });
    expect(k('g1')).not.toHaveProperty('adetE8');
    expect(k('c3')).toMatchObject({ sahip: true, adetE8: '3' });
  });

  it('H2 · servis: DB coin satırı (quantity 0, E8 > 0) haritada sahip kartıdır', async () => {
    const u = await mkUser('h2');
    await coinVer(u, sol, coinTabaninaCevir('0.25'));
    const kart = (await envanterHaritasi(u)).find(x => x.itemCode === COIN_ITEM_CODE('SOL'))!;
    expect(kart).toBeDefined();
    expect(kart).toMatchObject({ sahip: true, adetE8: '25000000' });
  });
});

describe('N · net değer — coin canlı fiyatla sayılır, fiyat yoksa uydurulmaz', () => {
  it('N1 · 0,5 SOL @ $100 = 5.000 P1X envantere; toplam = bakiye + coin; E8 = 0 coin yok sayılır', async () => {
    const u = await mkUser('n1');
    await mkCore(u, 1_000);
    await coinVer(u, sol, coinTabaninaCevir('0.5'));
    await coinVer(u, paxg, 0n);
    mockCanliTik.SOL = { price: 100, at: Date.now() };
    const nw = await calculateCurrentNetWorth(u);
    expect(nw.inventoryValue).toBe(5_000);
    expect(nw.total).toBe(6_000);
    expect(nw.offlineCoins).toEqual([]);
  });

  it('N2 · tik yok → coin "0 değerli" değil ölçülemedi: offlineCoins dolu, envanter onu içermez', async () => {
    const u = await mkUser('n2');
    await mkCore(u, 1_000);
    await coinVer(u, paxg, coinTabaninaCevir('1'));
    const nw = await calculateCurrentNetWorth(u);
    expect(nw.offlineCoins).toEqual(['PAXG']);
    expect(nw.inventoryValue).toBe(0);
  });

  it('N3 · anlık görüntü işi: offline coinli hesapta görüntü YOK, coin fiyatı canlı hesapta VAR', async () => {
    const kapali = await mkUser('n3a');
    const kapaliCore = await mkCore(kapali, 1_000);
    await coinVer(kapali, paxg, coinTabaninaCevir('1'));
    const acik = await mkUser('n3b');
    const acikCore = await mkCore(acik, 1_000);
    await coinVer(acik, sol, coinTabaninaCevir('0.5'));
    mockCanliTik.SOL = { price: 100, at: Date.now() };

    await processDailyMemoryCoreSnapshots();

    expect(await prisma.memoryCoreSnapshot.count({ where: { memoryCoreId: kapaliCore } })).toBe(0);
    const g = await prisma.memoryCoreSnapshot.findFirstOrThrow({ where: { memoryCoreId: acikCore } });
    expect(Number(g.totalNetWorthP1x)).toBe(6_000);
    expect(Number(g.inventoryP1xValue)).toBe(5_000);
  });

  it('N4 · portföy işçisi (ikinci görüntü yazıcısı) aynı kuralı uygular', async () => {
    const kapali = await mkUser('n4a');
    const kapaliCore = await mkCore(kapali, 1_000);
    await coinVer(kapali, paxg, coinTabaninaCevir('1'));
    const acik = await mkUser('n4b');
    const acikCore = await mkCore(acik, 1_000);
    mockCanliTik.SOL = { price: 100, at: Date.now() };

    await runPortfolioSnapshot();

    expect(await prisma.memoryCoreSnapshot.count({ where: { memoryCoreId: kapaliCore } })).toBe(0);
    expect(await prisma.memoryCoreSnapshot.count({ where: { memoryCoreId: acikCore } })).toBe(1);
  });
});
