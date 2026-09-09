/**
 * NAKİT RAYI — gerçek parayla alınan mal, EMEK parasına çevrilemez (2026-09-09)
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * Depoda "satın alınmış kopya ilan EDİLEMEZ" kapısı ÜÇ yerde vardı —
 * `store.item.service.ts` · `user.item.service.ts` · `v3-exchange` — ve
 * gerekçesi `store.item.service`in kendi yorumunda yazılı: *"Gold'a
 * çevrilebilseydi, oyun içi para gerçek paraya BAĞLANIRDI: kimse Gold satın
 * almak zorunda kalmaz, herkes paketten alıp pazarda bozdurur."*
 *
 * DÖRDÜNCÜ YOLDA YOKTU. `createMarketDeployment` (POST /marketplace/deployments)
 * vitrinin fiilen kullandığı ilan yoludur ve SELL dalı yalnız
 * `{userId, itemId, level: 0, quantity}` soruyordu.
 *
 * Zincirin tamamı ölçüldü ve KAPALIYDI:
 *   1. IAP TOPUP → `addItemToUserWithQuantity(…, level 0, 'PURCHASE', …)`
 *      GOLD'u bir `UserItem` SATIRI olarak yazıyor.
 *   2. Tohumda `tradepair-gold-usd` var: baseItem GOLD, quoteAsset **P1X**.
 *   3. SELL dalı kökene bakmıyordu.
 *   ⇒ Gerçek parayla alınan GOLD, P1X karşılığı satılığa çıkabiliyordu.
 *      NAKİT → P1X. Anayasanın iki maddesi birden: *"P1X satılmaz"* ve
 *      *"pay-to-win yapısal imkânsız"*.
 *
 * ⚠ VE KUSURU EN İYİ ANLATAN ŞEY KODUN KENDİ YORUMUYDU. `purchase.service.ts`
 * GOLD teslimini yaparken şöyle diyor: *"nakitle gelir AMA store.item.service
 * GOLD'un listelenmesini ZATEN mutlak yasaklıyor, yani ray oradan geçmiyor."*
 * Cümle BİR yolu denetleyip TÜM yollar hakkında hüküm veriyor. Bir kapının bir
 * ekranda durması ikizinde durduğu anlamına gelmez.
 *
 * ═══ ÇİVİLENEN DÖRT YASA ═════════════════════════════════════════════════
 *  N1  `origin: 'PURCHASE'` mal P1X karşılığı İLAN EDİLEMEZ.
 *  N2  AYNI item'in dürüstçe kazanılmış kopyası İLAN EDİLEBİLİR — yasak
 *      SINIFA değil KÖKENE. (Sınıfı yasaklamak, kuralın korumadığı bir hakkı
 *      alırdı: `lfa.drop.ts` havuzu tüm aktif Item tablosundan seçiyor.)
 *  N3  İKİ YOL AYNI CEVABI VERİR — `createStoreItem` ile
 *      `createMarketDeployment` aynı mala aynı hükmü kurar.
 *  N4  RET GERİYE İZ BIRAKMAZ — ne emir satırı ne rezervasyon.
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

jest.mock('../../src/features/marketplace/deployment/market.deployment.queue', () => ({
  MARKET_ORDER_QUEUE_NAME: 'market-order-queue',
  marketOrderQueue: { add: jest.fn().mockResolvedValue(undefined) },
}));

jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: { get: jest.fn(), set: jest.fn(), del: jest.fn(), isOpen: false },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

jest.mock('../../src/features/notification/notification.queue', () => ({
  NOTIFICATION_QUEUE_NAME: 'notification-event-queue',
  notificationQueue: { add: jest.fn().mockResolvedValue(undefined) },
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
  sendNotificationEventBulk: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../../src/features/quest/quest.service', () => ({
  tickQuest: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/season/season.service', () => ({
  tickSeasonXp: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/events/events.service', () => ({
  tickEventScore: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/orders/orders.service', () => ({
  tickOrderContribution: jest.fn().mockResolvedValue(undefined),
  recordOrderFeedEvent: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/tme/tme.service', () => ({
  tickTme: jest.fn().mockResolvedValue(undefined),
  openStandAttempt: jest.fn().mockResolvedValue(undefined),
  rollTmeDays: jest.fn().mockResolvedValue({ processed: 0, skipped: false }),
  isMovementCloseReason: () => false,
}));

import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMarketDeployment } from '../../src/features/marketplace/deployment/market.deployment.service';

let seq = 0;
const uid = (tag: string) => `nr${String(++seq).padStart(3, '0')}${tag}`.slice(0, 40);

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
  const core = await prisma.memoryCore.create({ data: { userId: id, p1xBalance: 10_000 } });
  await prisma.memoryCorePoolBalance.create({
    data: { memoryCoreId: core.id, pool: 'MAIN', p1xBalance: 10_000, p1xReserved: 0 },
  });
  return id;
}

/** GOLD'un KENDİSİ — nakit rayının taşıdığı mal. */
async function mkGoldPair() {
  const item = await prisma.item.create({
    data: {
      name: `Gold ${++seq}`,
      imageUrl: 'https://example.com/g.png',
      itemCode: `GOLD_NR_${seq}`,
      consumable: false,
      description: 'nakit rayı fixture',
      status: 'ACTIVE',
    },
  });
  // Tohumdaki `tradepair-gold-usd` ile AYNI şekil: GOLD tabanı, P1X kotasyonu.
  const pair = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE', minQuantity: 1 },
  });
  return { item, pair };
}

const ver = (userId: string, itemId: string, quantity: number, origin: 'PURCHASE' | 'DROP') =>
  prisma.userItem.create({
    data: { userId, itemId, level: 0, quantity, origin, acquisition: 'UNKNOWN' },
  });

const ilan = (userId: string, techNetworkId: string, quantity = 10) =>
  createMarketDeployment({
    userId,
    techNetworkId,
    side: 'SELL',
    type: 'LIMIT',
    // Fiyat DİZE — `market.deployment.schema.ts:88` `fiyatDizesi`. Sayı
    // vermek doğrulamada düşüyor ve kapıya HİÇ ulaşılmıyordu.
    price: '5',
    quantity,
  } as never);

// Ev üslubu: sıfırlama BİR KEZ (`beforeAll`). Her testte çağırmak 15 sn'lik
// kanca tavanını aşıyor ve nöbet KURULMADAN düşüyordu — düşen kanca bir kanıt
// değil bir körlüktür. İzolasyon `uid`/`seq` ile kullanıcı ve item düzeyinde.
// Kanca kendi tavanını verir (ev üslubu: `matching.price.guard.test.ts:184`
// de 120000 yazıyor). Varsayılan 15 sn sıfırlamaya yetmiyor ve süit KURULMADAN
// düşüyordu; düşen bir kanca kanıt değil körlüktür.
beforeAll(async () => {
  await resetDatabase();
}, 120000);

describe('nakit rayı — satın alınan mal P1X karşılığı satılamaz', () => {

  it('N1 · satın alınmış GOLD, P1X karşılığı İLAN EDİLEMEZ', async () => {
    const u = await mkUser('a');
    const { item, pair } = await mkGoldPair();
    await ver(u, item.id, 1000, 'PURCHASE');

    await expect(ilan(u, pair.id)).rejects.toMatchObject({
      code: 'PURCHASED_ITEM_NOT_TRADABLE',
    });
  });

  it('N2 · AYNI item dürüstçe kazanılmışsa İLAN EDİLEBİLİR (yasak sınıfa değil kökene)', async () => {
    const u = await mkUser('b');
    const { item, pair } = await mkGoldPair();
    await ver(u, item.id, 1000, 'DROP');

    const emir = await ilan(u, pair.id);
    expect(emir).toBeTruthy();
    const satir = await prisma.marketDeployment.findFirst({ where: { userId: u } });
    expect(satir).not.toBeNull();
  });

  it('N4 · RET GERİYE İZ BIRAKMAZ — emir satırı da rezervasyon da yok', async () => {
    const u = await mkUser('c');
    const { item, pair } = await mkGoldPair();
    const ui = await ver(u, item.id, 1000, 'PURCHASE');

    await expect(ilan(u, pair.id)).rejects.toBeDefined();

    expect(await prisma.marketDeployment.count({ where: { userId: u } })).toBe(0);
    expect(await prisma.marketItemReservation.count({ where: { userItemId: ui.id } })).toBe(0);
    // Ve mal hâlâ oyuncunun elinde — ret sırasında hiçbir şey tüketilmedi.
    const kalan = await prisma.userItem.findUniqueOrThrow({ where: { id: ui.id } });
    expect(kalan.quantity).toBe(1000);
  });

  it('N3 · İKİ YOL AYNI HÜKMÜ KURAR — kapı tek ekranda yaşamaz', async () => {
    const u = await mkUser('d');
    const { item, pair } = await mkGoldPair();
    await ver(u, item.id, 1000, 'PURCHASE');

    // Yol 1 — marketplace ilanı
    const yol1 = await ilan(u, pair.id).then(
      () => null,
      (e: { code?: string }) => e.code,
    );
    // Yol 2 — eski vitrin yolu (aynı kapının bilinen sahibi)
    const { createStoreItem } = await import(
      '../../src/features/store/item/store.item.service'
    );
    const ui = await prisma.userItem.findFirstOrThrow({ where: { userId: u, itemId: item.id } });
    const yol2 = await Promise.resolve()
      .then(() =>
        // `sellerId` ZORUNLU (store.item.schema.ts:54) — eksikken doğrulama
        // düşüyor ve kapıya ULAŞILMIYORDU: ret alıyordum ama YANLIŞ SEBEPLE.
        // Bir testin kırmızı olması, sınadığını sandığı şeyi sınadığı anlamına
        // gelmez.
        createStoreItem({ userItemId: ui.id, sellerId: u, price: '5', quantity: 10 } as never),
      )
      .then(
        () => null,
        (e: { code?: string }) => e.code,
      );

    expect(yol1).toBe('PURCHASED_ITEM_NOT_TRADABLE');
    expect(yol2).toBe('PURCHASED_ITEM_NOT_TRADABLE');
  });
});
