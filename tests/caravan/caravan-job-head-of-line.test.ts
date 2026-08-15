/**
 * ZEHİRLİ TEK CARAVAN ITEM, ARKASINDAKİ BÜTÜN STATÜ GEÇİŞLERİNİ DÜŞÜRÜYORDU.
 *
 * `processCaravanStatusUpdates` döngüsünün tamamı tek dış `try` içindeydi:
 * bir item'ın update'i patlarsa (eşzamanlı silinme, FK yarışı) o item'dan
 * SONRAKİ hiçbir item'ın statüsü ilerlemiyordu — vitrinde süresi dolmuş
 * kart ACTIVE, başlamış kart SCHEDULED kalıyordu ve tur "hata" diye
 * loglanıp geçiliyordu. N-26 (`reconcileEvents`) ve `update24hStats` ile
 * birebir aynı sınıf.
 *
 * Çivilenen invaryant: **bir item'ın hatası diğer item'ların statü
 * geçişini engellemez** (per-item kapsül + failed sayacı).
 *
 * Mutasyon kanıtı: caravan.job.ts'teki iç try/catch kaldırılıp döngü tek
 * dış try'a döndürülürse bu testin "SONRAKİ item ENDED oldu" iddiası
 * kırılır (later SCHEDULED kalır, çağrı reject olur).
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
import { processCaravanStatusUpdates } from '../../src/jobs/caravan.job';

let goodId = '';
let poisonId = '';
let laterId = '';

beforeAll(async () => {
  await resetDatabase();

  const product = await prisma.storeProduct.create({
    data: {
      googleProductId: 'caravan.job.test.g',
      appleProductId: 'caravan.job.test.a',
      priceTier: 'T1',
    },
  });

  const past = (min: number) => new Date(Date.now() - min * 60_000);

  const mk = async (name: string) => {
    const item = await prisma.item.create({
      data: {
        name: `caravan-${name}`,
        itemCode: `CARAVAN_${name.toUpperCase()}`,
        imageUrl: '',
        description: '',
        status: 'ACTIVE',
      },
    });
    // Penceresi çoktan kapanmış ama statüsü hâlâ SCHEDULED — job'ın
    // ENDED'e çevirmesi gereken sınıf.
    const ci = await prisma.caravanItem.create({
      data: {
        storeProductId: product.id,
        itemId: item.id,
        startsAt: past(120),
        endsAt: past(60),
        status: 'SCHEDULED',
      },
    });
    return ci.id;
  };

  // Sıra ÖNEMLİ: zehirli item ORTADA — arkasındakinin ilerlediğini görmek
  // için (baş-hattı tıkanması tam da onu engelliyordu). findMany insertion
  // sırasını korur (orderBy yok, tek sayfa).
  goodId = await mk('good');
  poisonId = await mk('poison');
  laterId = await mk('later');
}, 90000);

afterAll(async () => {
  jest.restoreAllMocks();
  await prisma.$disconnect();
});

describe('processCaravanStatusUpdates — bir item hatası turu düşürmez', () => {
  it('ORTADAKİ item patlasa bile SONRAKİ item ENDED olur; failed sayılır', async () => {
    const realUpdate = prisma.caravanItem.update.bind(prisma.caravanItem);
    const spy = jest
      .spyOn(prisma.caravanItem, 'update')
      .mockImplementation(((args: any) => {
        if (args?.where?.id === poisonId) {
          return Promise.reject(new Error('zehirli caravan item'));
        }
        return realUpdate(args);
      }) as never);

    // Eski hâlde bu çağrı REJECT olurdu ve `laterId` SCHEDULED kalırdı.
    const summary = await processCaravanStatusUpdates();

    spy.mockRestore();

    expect(summary.failed).toBe(1);
    expect(summary.expired).toBe(2); // good + later ENDED'e geçti

    const later = await prisma.caravanItem.findUniqueOrThrow({ where: { id: laterId } });
    expect(later.status).toBe('ENDED');

    const good = await prisma.caravanItem.findUniqueOrThrow({ where: { id: goodId } });
    expect(good.status).toBe('ENDED');

    // Zehirli item'a dokunulamadı — bir sonraki idempotent turun işi.
    const poison = await prisma.caravanItem.findUniqueOrThrow({ where: { id: poisonId } });
    expect(poison.status).toBe('SCHEDULED');
  }, 60000);
});
