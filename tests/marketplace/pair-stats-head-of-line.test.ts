/**
 * BOZUK TEK ÇİFT, ARKASINDAKİ BÜTÜN ÇİFTLERİ BAYAT BIRAKIYORDU.
 *
 * `update24hStats` döngüsünün TAMAMI tek dış `try` içindeydi. Bir çiftte
 * herhangi bir hata (silinmiş satır, Decimal problemi, yarış) çıkarsa
 * `throw prismaProblems(...)` ile tur DÜŞÜYOR ve o çiftten SONRAKİ bütün
 * çiftler eski 24 saat istatistikleriyle kalıyordu: hacim, % değişim,
 * high/low ekranda donuyor ve kimse fark etmiyor (tur "hata" diye loglanıp
 * geçiliyor).
 *
 * N-26'nın (`reconcileEvents`) birebir aynı sınıfı. Çivilenen invaryant:
 * **bir çiftin hatası diğer çiftlerin güncellenmesini engellemez.**
 */

jest.mock('bullmq', () => ({
  Queue: class {
    add = jest.fn().mockResolvedValue(undefined);
    addBulk = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
  },
  Worker: class {
    on() {
      return this;
    }
    close = jest.fn().mockResolvedValue(undefined);
  },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  publisher: { publish: jest.fn() },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn() },
  redisOptions: { url: 'redis://localhost:6379' },
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { update24hStats } from '../../src/features/marketplace/pair/trade.pair.service';

let goodId = '';
let poisonId = '';
let laterId = '';

beforeAll(async () => {
  await resetDatabase();

  const mk = async (name: string) => {
    const item = await prisma.item.create({
      data: {
        name: `pair-${name}`,
        itemCode: `PAIR_${name.toUpperCase()}`,
        imageUrl: '',
        description: '',
        status: 'ACTIVE',
      },
    });
    const quote = await prisma.item.create({
      data: {
        name: `quote-${name}`,
        itemCode: `QUOTE_${name.toUpperCase()}`,
        imageUrl: '',
        description: '',
        status: 'ACTIVE',
      },
    });
    const pair = await prisma.techNetwork.create({
      data: { baseItemId: item.id, quoteAsset: 'ITEM', quoteItemId: quote.id, status: 'ACTIVE' },
    });
    return pair.id;
  };

  // Sıra ÖNEMLİ: zehirli çift ORTADA — arkasındakinin güncellendiğini görmek
  // için (baş-hattı tıkanması tam da onu engelliyordu).
  goodId = await mk('good');
  poisonId = await mk('poison');
  laterId = await mk('later');
}, 90000);

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

describe('update24hStats — bir çiftin hatası turu düşürmez', () => {
  it('ORTADAKİ çift patlasa bile SONRAKİ çift güncellenir', async () => {
    // Zehir: yalnız poison çiftinin güncellemesi patlar.
    const realUpdate = prisma.techNetwork.update.bind(prisma.techNetwork);
    const spy = jest
      .spyOn(prisma.techNetwork, 'update')
      .mockImplementation(((args: any) => {
        if (args?.where?.id === poisonId) {
          return Promise.reject(new Error('zehirli çift'));
        }
        return realUpdate(args);
      }) as never);

    // Eski hâlde bu çağrı FIRLATIRDI ve `laterId` hiç güncellenmezdi.
    await expect(update24hStats()).resolves.toBeUndefined();

    spy.mockRestore();

    // Zehirli çiftten SONRAKİ çift işlendi mi? Trade'i olmayan çiftte
    // beklenen yazım: volume24h = 0 (kod o dalı da `update` ile yazıyor).
    const later = await prisma.techNetwork.findUniqueOrThrow({ where: { id: laterId } });
    expect(Number(later.volume24h)).toBe(0);

    const good = await prisma.techNetwork.findUniqueOrThrow({ where: { id: goodId } });
    expect(Number(good.volume24h)).toBe(0);
  }, 60000);
});
