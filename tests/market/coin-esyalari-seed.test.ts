/**
 * COIN EŞYALARI TOHUMU — KARAR 25 G3 (M1E-D6-COINS-DEPOLAMA.md §4.2).
 * Beş coin `Item` (`coinSymbol` = ilan edilen küme, birebir) + beşi için P1X
 * ağı (`minQuantityE8` = Binance adımı, KARAR 27 (b)); iki kez koşunca satır sayısı değişmez; coin
 * kimliği yalnız `coinSymbol` (ikinci kimlik yok); veritabanı ITEM quote'lu
 * coin ağını ve coin'i karşı eşya yapan ağı reddeder (T5 kesiti).
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';
import { COIN_ADIMI_E8, COIN_ITEM_CODE, COIN_PAIR_ID, seedCoinEsyalari } from '../../src/seed/coin-esyalari.seed';
import { coinKilidiIhlali } from '../../src/utils/problems';

jest.setTimeout(120000);

// Sıfırlayan kanca kendi tavanını İLAN EDER (`tests/utils/kanca-tavani-nobeti`).
beforeAll(async () => {
  await resetDatabase();
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('G3 — coin eşyaları tohumu', () => {
  it('beş coin eşyası + beş P1X ağı doğar; küme ilanla BİREBİR; iki koşu aynı', async () => {
    const ilk = await seedCoinEsyalari(prisma);
    expect(ilk).toEqual({ esya: ILAN_EDILEN_COINLER.length, ag: ILAN_EDILEN_COINLER.length, adim: 0 });

    const coinler = await prisma.item.findMany({ where: { coinSymbol: { not: null } }, orderBy: { coinSymbol: 'asc' } });
    expect(coinler.map(c => c.coinSymbol).sort()).toEqual([...ILAN_EDILEN_COINLER].sort());
    for (const c of coinler) {
      expect(c.itemCode).toBe(COIN_ITEM_CODE(c.coinSymbol as (typeof ILAN_EDILEN_COINLER)[number]));
      expect(c.status).toBe('ACTIVE');
      expect(c.consumable).toBe(false);
      expect(c.circulatingSupply).toBe(0n);
      expect(c.lastSupplyUpdateAt).toBeNull();
    }

    const aglar = await prisma.techNetwork.findMany({
      where: { baseItem: { coinSymbol: { not: null } } },
      include: { baseItem: true },
    });
    expect(aglar).toHaveLength(ILAN_EDILEN_COINLER.length);
    for (const ag of aglar) {
      expect(ag.id).toBe(COIN_PAIR_ID(ag.baseItem.coinSymbol as (typeof ILAN_EDILEN_COINLER)[number]));
      expect(ag.quoteAsset).toBe('P1X');
      expect(ag.quoteItemId).toBeNull();
      expect(ag.minQuantityE8).toBe(COIN_ADIMI_E8[ag.baseItem.coinSymbol as (typeof ILAN_EDILEN_COINLER)[number]]);
      expect(ag.status).toBe('ACTIVE');
    }

    // İdempotent: ikinci koşu ağ AÇMAZ, satır sayısı aynı.
    const ikinci = await seedCoinEsyalari(prisma);
    expect(ikinci.ag).toBe(0);
    expect(ikinci.adim).toBe(0);
    expect(await prisma.item.count({ where: { coinSymbol: { not: null } } })).toBe(ILAN_EDILEN_COINLER.length);
    expect(await prisma.techNetwork.count({ where: { baseItem: { coinSymbol: { not: null } } } })).toBe(
      ILAN_EDILEN_COINLER.length,
    );
  });

  it('KARAR 27 (b) — adım tablosu Binance LOT_SIZE (2026-09-29); G3\'ün `1`i tohumda tabloya çekilir', async () => {
    // Binance spot stepSize: BTC 0,00001 · ETH 0,0001 · SOL 0,001 · JUP 0,1 · PAXG 0,0001
    expect(COIN_ADIMI_E8).toEqual({ BTC: 1_000n, ETH: 10_000n, SOL: 100_000n, JUP: 10_000_000n, PAXG: 10_000n });
    expect(Object.keys(COIN_ADIMI_E8).sort()).toEqual([...ILAN_EDILEN_COINLER].sort());
    await seedCoinEsyalari(prisma);
    await prisma.techNetwork.update({ where: { id: COIN_PAIR_ID('SOL') }, data: { minQuantityE8: 1n } });
    const duzeltme = await seedCoinEsyalari(prisma);
    expect(duzeltme).toMatchObject({ ag: 0, adim: 1 });
    expect((await prisma.techNetwork.findUniqueOrThrow({ where: { id: COIN_PAIR_ID('SOL') } })).minQuantityE8).toBe(100_000n);
  });

  it('coin olmayan eşya coinSymbol taşımaz; sembol tekildir (ikinci BTC eşyası açılamaz)', async () => {
    await seedCoinEsyalari(prisma);
    expect(await prisma.item.count({ where: { coinSymbol: null, itemCode: { startsWith: 'COIN_' } } })).toBe(0);
    await expect(
      prisma.item.create({
        data: { itemCode: 'COIN_BTC_2', coinSymbol: 'BTC', name: 'x', imageUrl: '', description: '', status: 'ACTIVE' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('T5 kesiti — DB: coin ağı ITEM quote alamaz; coin karşı eşya olamaz; her ikisi COIN_RAIL_NOT_OPEN', async () => {
    await seedCoinEsyalari(prisma);
    const btc = await prisma.item.findUniqueOrThrow({ where: { itemCode: COIN_ITEM_CODE('BTC') } });
    const gold = await prisma.item.create({
      data: { itemCode: 'GOLD_T5', name: 'Gold', imageUrl: '', description: '', status: 'ACTIVE' },
    });

    const itemQuote = prisma.techNetwork.create({
      data: { baseItemId: btc.id, quoteAsset: 'ITEM', quoteItemId: gold.id, minQuantityE8: 1n },
    });
    await expect(itemQuote).rejects.toBeTruthy();
    await expect(itemQuote.catch(e => coinKilidiIhlali(e))).resolves.toBe(true);

    const coinKarsi = prisma.techNetwork.create({
      data: { baseItemId: gold.id, quoteAsset: 'ITEM', quoteItemId: btc.id },
    });
    await expect(coinKarsi.catch(e => coinKilidiIhlali(e))).resolves.toBe(true);

    // coin ağında minQuantityE8 boş → trigger
    const e8siz = prisma.techNetwork.create({ data: { baseItemId: btc.id, quoteAsset: 'P1X', id: 'tn-t5-e8siz' } });
    await expect(e8siz.catch(e => coinKilidiIhlali(e))).resolves.toBe(true);
  });
});
