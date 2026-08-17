import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  getOfferRail,
  recordOfferEvent,
} from '../../src/features/offer-engine/offer-engine.service';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * Dalga 9 (FAZ-1 offer-engine v1) — teklif rayı servis testleri:
 *  - dark-launch (flag kapalı → boş ray; template'ler active:false → boş)
 *  - spendVelocityFlag SUPPRESS (guardrail #6)
 *  - requiresNoPurchase segment kuralı
 *  - kişisel pencere DÜRÜST: endsAt bir kez yazılır, geçince teklif düşer
 *  - purchase event'i teklifi kalıcı gizler
 */

const USER_A = 'offerRailUserA000001';
const USER_VELOCITY = 'offerRailUserV000001';
const USER_BUYER = 'offerRailUserB000001';

async function setOffersFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'OFFERS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'OFFERS_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function createUser(id: string) {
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
}

async function createTemplate(
  code: string,
  overrides: Record<string, unknown> = {},
) {
  return prisma.offerTemplate.create({
    data: {
      code,
      kind: 'GOLD',
      title: code.toUpperCase(),
      priority: 100,
      active: true,
      ...overrides,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  await createUser(USER_A);
  await createUser(USER_VELOCITY);
  await createUser(USER_BUYER);
  await prisma.userSegment.create({
    data: { userId: USER_VELOCITY, spendVelocityFlag: true },
  });
});

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await prisma.offerEvent.deleteMany();
  await prisma.userOfferState.deleteMany();
  await prisma.offerTemplate.deleteMany();
  await setOffersFlag(true);
});

describe('offer rail — dark launch', () => {
  it('flag kapalıyken ray boş', async () => {
    await createTemplate('t_flag_off');
    await setOffersFlag(false);
    const rail = await getOfferRail(USER_A);
    expect(rail.offers).toHaveLength(0);
  });

  it('template active:false iken ray boş (çifte karanlık)', async () => {
    await createTemplate('t_inactive', { active: false });
    const rail = await getOfferRail(USER_A);
    expect(rail.offers).toHaveLength(0);
  });
});

describe('offer rail — guardrail #6 suppress', () => {
  it('spendVelocityFlag kullanıcıda ray tamamen boş', async () => {
    await createTemplate('t_suppress');
    const rail = await getOfferRail(USER_VELOCITY);
    expect(rail.offers).toHaveLength(0);
  });
});

describe('offer rail — segment + pencere + purchase', () => {
  it('aktif template döner ve öncelik sırasına dizilir', async () => {
    await createTemplate('t_low', { priority: 50 });
    await createTemplate('t_high', { priority: 5 });
    const rail = await getOfferRail(USER_A);
    expect(rail.offers.map(o => o.code)).toEqual(['t_high', 't_low']);
  });

  it('requiresNoPurchase: satın alması olan kullanıcıda teklif düşer', async () => {
    await createTemplate('t_fresh_only', {
      segmentJson: { requiresNoPurchase: true },
    });
    await prisma.purchase.create({
      data: {
        userId: USER_BUYER,
        provider: 'APPLE',
        transactionId: 'tx-offer-rail-1',
        status: 'COMPLETED',
        type: 'TOPUP',
      },
    });
    const railBuyer = await getOfferRail(USER_BUYER);
    expect(railBuyer.offers).toHaveLength(0);

    const railFresh = await getOfferRail(USER_A);
    expect(railFresh.offers.map(o => o.code)).toContain('t_fresh_only');
  });

  it('kişisel pencere: endsAt ilk görüşte yazılır ve geçince teklif düşer', async () => {
    await createTemplate('t_window', { windowHours: 1 });
    const t0 = new Date('2026-07-20T10:00:00Z');

    const first = await getOfferRail(USER_A, t0);
    expect(first.offers).toHaveLength(1);
    const endsAt = first.offers[0].endsAt;
    expect(endsAt).toBe('2026-07-20T11:00:00.000Z');

    // Pencere içinde tekrar görüş — endsAt UZAMAZ.
    const mid = await getOfferRail(USER_A, new Date('2026-07-20T10:30:00Z'));
    expect(mid.offers[0].endsAt).toBe(endsAt);

    // Pencere geçti — teklif dürüstçe düşer.
    const late = await getOfferRail(USER_A, new Date('2026-07-20T11:00:01Z'));
    expect(late.offers).toHaveLength(0);
  });

  it('purchase event teklifi kalıcı gizler', async () => {
    await createTemplate('t_buyable');
    const before = await getOfferRail(USER_A);
    expect(before.offers.map(o => o.code)).toContain('t_buyable');

    await recordOfferEvent(USER_A, 't_buyable', 'purchase');

    const after = await getOfferRail(USER_A);
    expect(after.offers.map(o => o.code)).not.toContain('t_buyable');

    const events = await prisma.offerEvent.findMany({
      where: { userId: USER_A, templateCode: 't_buyable' },
    });
    expect(events).toHaveLength(1);
  });

  it('bilinmeyen event tipi sessizce yok sayılır', async () => {
    await createTemplate('t_evt');
    await recordOfferEvent(USER_A, 't_evt', 'hack');
    const events = await prisma.offerEvent.findMany({
      where: { templateCode: 't_evt' },
    });
    expect(events).toHaveLength(0);
  });
});

describe('offer rail — segment derinliği (FAZ-1 tam sürüm)', () => {
  it('requiresPurchase: payer cross-sell — yalnız satın alması olan görür', async () => {
    await createTemplate('t_payer', { segmentJson: { requiresPurchase: true } });
    await prisma.purchase
      .create({
        data: {
          userId: USER_BUYER,
          provider: 'APPLE',
          transactionId: 'tx-payer-cross',
          status: 'COMPLETED',
          type: 'TOPUP',
        },
      })
      .catch(() => undefined); // önceki testten kalıcı olabilir; payer olması yeterli
    const railBuyer = await getOfferRail(USER_BUYER);
    expect(railBuyer.offers.map(o => o.code)).toContain('t_payer');
    const railFresh = await getOfferRail(USER_A);
    expect(railFresh.offers.map(o => o.code)).not.toContain('t_payer');
  });

  it('minLifetimeSpendUsd: yalnız spend tier eşiğini aşan payer görür', async () => {
    await createTemplate('t_whale', { segmentJson: { minLifetimeSpendUsd: 50 } });
    await prisma.userSegment.upsert({
      where: { userId: USER_BUYER },
      update: { lifetimeSpendUsd: 75, spendVelocityFlag: false },
      create: { userId: USER_BUYER, lifetimeSpendUsd: 75 },
    });
    const railWhale = await getOfferRail(USER_BUYER);
    expect(railWhale.offers.map(o => o.code)).toContain('t_whale');
    // USER_A segment yok → lifetimeSpend 0 → eşik altı → görmez.
    const railLow = await getOfferRail(USER_A);
    expect(railLow.offers.map(o => o.code)).not.toContain('t_whale');
  });

  it('minAccountAgeDays: yeni hesap olgunluk gate — erken görmez, olgunlaşınca görür', async () => {
    await createTemplate('t_mature', { segmentJson: { minAccountAgeDays: 3 } });
    // USER_A createdAt ~şimdi; T0 = hesap+1gün → gate altı.
    const created = (await prisma.user.findUnique({
      where: { id: USER_A },
      select: { createdAt: true },
    }))!.createdAt;
    const day1 = new Date(created.getTime() + 1 * 24 * 60 * 60 * 1000);
    const early = await getOfferRail(USER_A, day1);
    expect(early.offers.map(o => o.code)).not.toContain('t_mature');
    const day4 = new Date(created.getTime() + 4 * 24 * 60 * 60 * 1000);
    const mature = await getOfferRail(USER_A, day4);
    expect(mature.offers.map(o => o.code)).toContain('t_mature');
  });

  it('spendVelocity suppress, segment kurallarını EZER (savunmasız asla hedeflenmez)', async () => {
    await createTemplate('t_whale2', { segmentJson: { minLifetimeSpendUsd: 10 } });
    await prisma.userSegment.upsert({
      where: { userId: USER_VELOCITY },
      update: { lifetimeSpendUsd: 500, spendVelocityFlag: true },
      create: { userId: USER_VELOCITY, lifetimeSpendUsd: 500, spendVelocityFlag: true },
    });
    // Yüksek spender AMA spendVelocityFlag → ray tamamen boş (guardrail üstünde).
    const rail = await getOfferRail(USER_VELOCITY);
    expect(rail.offers).toHaveLength(0);
  });

  it('anchor-pricing payload rail cevabında birebir taşınır', async () => {
    await createTemplate('t_anchor', {
      payloadJson: { purchaseTab: 'packs', anchorGold: 12000, anchorLabel: 'Content value' },
    });
    const rail = await getOfferRail(USER_A);
    const offer = rail.offers.find(o => o.code === 't_anchor');
    expect(offer?.payload.anchorGold).toBe(12000);
    expect(offer?.payload.anchorLabel).toBe('Content value');
  });
  it('🔴 OLAY DEĞİL KİŞİ — aynı teklifi 50 kez görmek TEK satır yazar', async () => {
    // `offer-engine.service.ts` bu kusuru KENDİ yorumunda taşıyor ve şartını
    // da koymuştu: "Bir okuyucu yazılmadan ÖNCE bu kısıt eklenmelidir; aksi
    // hâlde ilk oran raporu YANLIŞ DOĞAR." Okuyucu (kişi bazlı huni raporu)
    // 2026-08-15'te yazıldı → şart tetiklendi.
    //
    // PROD ÖLÇÜMÜ: 605 satır · benzersiz (kişi, teklif, tip) 32 → %95 şişme.
    // Tek kişinin `gold_best_rate` görüntülemesi 244 SATIRDI; o tablodan
    // okunacak dönüşüm 19 KAT yanlış çıkardı.
    await createTemplate('t_dedupe');

    for (let i = 0; i < 50; i++) {
      await recordOfferEvent(USER_A, 't_dedupe', 'view');
    }

    const rows = await prisma.offerEvent.findMany({
      where: { userId: USER_A, templateCode: 't_dedupe', type: 'view' },
    });
    expect(rows).toHaveLength(1);

    // AYRI TİP ayrı satırdır — dedupe, huninin adımlarını birbirine karıştırmaz.
    await recordOfferEvent(USER_A, 't_dedupe', 'tap');
    const hepsi = await prisma.offerEvent.findMany({
      where: { userId: USER_A, templateCode: 't_dedupe' },
    });
    expect(hepsi).toHaveLength(2);

    // AYRI KİŞİ ayrı satırdır — yoksa payda çöker.
    await recordOfferEvent(USER_BUYER, 't_dedupe', 'view');
    const viewler = await prisma.offerEvent.findMany({
      where: { templateCode: 't_dedupe', type: 'view' },
    });
    expect(viewler).toHaveLength(2);
  });

  it('createdAt İLK görüşü tutar — tekrar görüş onu TAZELEMEZ', async () => {
    // Huninin sorusu "ne zaman İLK gördü". Upsert `update: {}` ile bunu korur;
    // tazelenirse "ilk temas" ölçüsü kaybolur.
    await createTemplate('t_firstseen');
    await recordOfferEvent(USER_A, 't_firstseen', 'view');
    const ilk = await prisma.offerEvent.findFirstOrThrow({
      where: { userId: USER_A, templateCode: 't_firstseen', type: 'view' },
    });

    await new Promise(r => setTimeout(r, 25));
    await recordOfferEvent(USER_A, 't_firstseen', 'view');
    const sonra = await prisma.offerEvent.findFirstOrThrow({
      where: { userId: USER_A, templateCode: 't_firstseen', type: 'view' },
    });

    expect(sonra.createdAt.getTime()).toBe(ilk.createdAt.getTime());
    expect(sonra.id).toBe(ilk.id);
  });

});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * PACK TEKLİFİ — İKİ PARA DAVRANIŞI, TEST KAPSAMASI SIFIRDI (2026-08-17)
 *
 * `getOfferRail` PACK şablonlarında iki şey yapıyor:
 *   (1) pack PASİFSE kartı raya HİÇ koymaz
 *   (2) pack ZATEN SATIN ALINMIŞSA kalıcı gizler
 *
 * İkisi de para yüzeyi ve bu dosyada `PACK` kelimesi HİÇ GEÇMİYORDU — yani
 * bir refactor ikisini de sessizce bozabilirdi. Bu blok önce davranışı
 * ÇİVİLER; N+1 toplu-çekim refactor'ü ondan SONRA yapıldı.
 */
describe('PACK teklifi — pasif ve satın alınmış gizlenir', () => {
  const USER_PACK = 'offerRailUserP000001';

  beforeAll(async () => {
    await createUser(USER_PACK);
  });

  async function createPack(key: string, active: boolean) {
    return prisma.packDefinition.create({
      data: {
        key,
        appleProductId: `apple.${key}`,
        googleProductId: `google.${key}`,
        name: key,
        active,
      },
    });
  }

  it('PASİF pack → kart raya HİÇ girmez', async () => {
    await createPack('pk_dead', false);
    await createTemplate('t_pack_dead', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_dead' },
    });
    const rail = await getOfferRail(USER_PACK);
    expect(rail.offers.map(o => o.code)).not.toContain('t_pack_dead');
  });

  it('AKTİF pack → kart raya girer (regresyon sınırı)', async () => {
    await createPack('pk_live', true);
    await createTemplate('t_pack_live', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_live' },
    });
    const rail = await getOfferRail(USER_PACK);
    expect(rail.offers.map(o => o.code)).toContain('t_pack_live');
  });

  it('SATIN ALINMIŞ pack → kalıcı gizlenir', async () => {
    const pack = await createPack('pk_bought', true);
    await createTemplate('t_pack_bought', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_bought' },
    });
    // Önce görünür olduğunu KANITLA — yoksa test "hep gizliydi"yi de geçer.
    const once = await getOfferRail(USER_PACK);
    expect(once.offers.map(o => o.code)).toContain('t_pack_bought');

    await prisma.purchase.create({
      data: {
        userId: USER_PACK,
        provider: 'APPLE',
        transactionId: 'tx-offer-rail-pack-1',
        status: 'COMPLETED',
        type: 'PACK',
        packId: pack.id,
      },
    });
    const sonra = await getOfferRail(USER_PACK);
    expect(sonra.offers.map(o => o.code)).not.toContain('t_pack_bought');
  });

  it('packKey karşılığı OLMAYAN şablon → kart raya girmez (yetim payload)', async () => {
    await createTemplate('t_pack_orphan', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_yok' },
    });
    const rail = await getOfferRail(USER_PACK);
    expect(rail.offers.map(o => o.code)).not.toContain('t_pack_orphan');
  });
});

