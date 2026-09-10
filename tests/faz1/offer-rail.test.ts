import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import {
  getOfferRail,
  recordOfferEvent,
} from '../../src/features/offer-engine/offer-engine.service';
import { resetDatabase } from '../utils/resetDatabase';
import {
  runStorefrontAudit,
  refreshStorefrontGuard,
} from '../../src/features/purchase/storefront-guard';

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

/* AÇIK KANCA TAVANI (2026-09-09) — sayı bir CİLA değil, kapının OKUNABİLİRLİĞİ.
 *
 * Bu kanca `resetDatabase()` çağırıyor: PAYLAŞILAN yerel test DB'sinde 144
 * tabloya ACCESS EXCLUSIVE isteyen bir TRUNCATE. Ölçüldü (bu depo, bu makine):
 * BOŞ ve REKABETSİZ bir DB'de bile tam TRUNCATE 3,2 – 6,6 sn sürüyor; başka bir
 * ajan aynı anda sıfırlarsa gözlenen tek TRUNCATE 24,9 sn'ye çıkıyor.
 *
 * Tavan İLAN EDİLMEYİNCE jest'in genel `testTimeout: 15000`i devreye giriyordu
 * ve sıfırlayıcı KENDİ teşhis cümlesini basamadan öldürülüyordu: 22 testin
 * 22'si de "Exceeded timeout of 15000 ms for a hook" ile kırmızıya dönüyor,
 * yani "süit koşmadı" ile "22 test kırıldı" AYNI görünüyordu. Ölçüm: kırmızı
 * koşumda `deneme=1|2|3` damgalarının ÜÇÜ de basıldı ama tasarlanmış
 * `[reset] YARIŞ: … kilit alamadı` cümlesi 0 kez basıldı — kapı kendi kanıtını
 * imha ediyordu.
 *
 * Bu satır o körlüğü kaldırır: kanca artık sıfırlayıcının kendi bütçesinin
 * bitmesini BEKLEYEBİLİR, sebep stderr'e düşer. Depoda `resetDatabase` çağıran
 * 190 süitin 171'i bu tavanı zaten ilan ediyor; bu dosya ilan etmeyen 19'dan
 * biriydi. Nöbeti: tests/utils/kanca-tavani-nobeti.test.ts (cırcır).
 *
 * ⚠ Bu tavan bir ÜRÜN iddiasını gevşetmez — teklif rayının HİÇBİR testine
 * dokunmaz, yalnız kurulum kancasına ne kadar süre tanındığını söyler.
 */
beforeAll(async () => {
  await resetDatabase();
  await createUser(USER_A);
  await createUser(USER_VELOCITY);
  await createUser(USER_BUYER);
  await prisma.userSegment.create({
    data: { userId: USER_VELOCITY, spendVelocityFlag: true },
  });
}, 60_000);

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
        // 🔴 `isTest` AÇIKÇA YAZILIR (2026-08-29): kapı artık yalnız CANLI
        // ödemeyi sayıyor. Yazılmazsa satır `bilinmiyor` olur ve bayrağı
        // YAKMAZ — testin kastı ise "gerçekten ödemiş oyuncu".
        isTest: false,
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
          // Aynı gerekçe: payer cross-sell CANLI ödeyeni hedefler.
          isTest: false,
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

describe('🔴 KALKAN → RAY KABLOSU — kalkanın bloklandığı SKU raya girmez', () => {
  /**
   * NEDEN BU TEST VAR (2026-08-17, ölçüm bulgusu):
   *
   * `offer-engine.service.ts:193-198` iki kapı taşıyor — `isProductBlocked` ve
   * `isPackBlocked` — ve gerekçesi kodda yazılı: "D1 (PARA YOLU KALKANI) —
   * ihlal kümesindeki SATIŞ kartı raya HİÇ girmez: düğme görünmez,
   * 'VIEW → satmayan sekme' ölü ucu doğmaz."
   *
   * Ama bu dosyadaki 22 testin HİÇBİRİ o kabloya dokunmuyordu (grep:
   * `blocked|isPackBlocked|storefront` → BOŞ). Yani kalkanın TÜM amacı
   * — "satılamayan ürün raya girmez" — DOĞRULANMAMIŞ bir iddiaydı. O kablo
   * sessizce koparsa ray PARA ALAN ÖLÜ BUTON gösterir (ÖLÜ_BUTON sınıfı,
   * ve tam olarak gelir rayında).
   *
   * ZİNCİR (İLK YAZIMIM YANLIŞTI, ÖLÇÜMLE DÜZELTİLDİ): `isPackBlocked`
   * modül-içi `current`ten okur — ve onu `runStorefrontAudit()` YAZMAZ,
   * yalnız HESAPLAR. Yayınlayan `refreshStorefrontGuard(reason)`dır
   * (`current = result`), ve prod zinciri de odur:
   * `startStorefrontGuard() → refreshStorefrontGuard('boot') → current`.
   * İlk sürümde `runStorefrontAudit()` çağırdım, `current` null kaldı,
   * kart raya girdi ve az kalsın "kalkanın kapıları ETKİSİZ" diye YANLIŞ
   * ALARM verecektim — gelir rayında. Hatayı okumak kurtardı.
   * Dosyada `__setStorefrontAuditForTest` kancası da var ama BİLEREK
   * kullanılmıyor: kanca durumu taklit eder, `refreshStorefrontGuard`
   * GERÇEK yayın yolunu koşturur — daha güçlü kanıt.
   *
   * BLOKLAMA NASIL ÜRETİLİR: aktif bir `PackDefinition`ın `StoreProduct`
   * satırı yoksa kalkan onu `blockedPackKeys`e yazar (C1.2 kuralı, aynı
   * gün ölçüldü). Yani senaryo uydurma değil, kalkanın kendi kuralı.
   */
  const USER_SHIELD = 'offerRailUserS000001';

  beforeAll(async () => {
    await createUser(USER_SHIELD);
    await setOffersFlag(true);
  });

  it('AKTİF pack ama SATILABİLİR ÜRÜNÜ YOK → kalkan bloklar, kart raya GİRMEZ', async () => {
    await prisma.packDefinition.create({
      data: {
        key: 'pk_shield_blocked',
        appleProductId: 'apple.pk_shield_blocked',   // StoreProduct satırı YOK
        googleProductId: 'google.pk_shield_blocked',
        name: 'pk_shield_blocked',
        active: true,
      },
    });
    await createTemplate('t_pack_shield_blocked', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_shield_blocked' },
    });

    // GERÇEK yayın yolu koşar → `current` dolar (mock/kanca YOK).
    await refreshStorefrontGuard('test');
    const audit = await runStorefrontAudit();
    expect(audit.blockedPackKeys.has('pk_shield_blocked')).toBe(true);

    const rail = await getOfferRail(USER_SHIELD);
    expect(rail.offers.map(o => o.code)).not.toContain('t_pack_shield_blocked');
  }, 30000);

  it('appleProductId kapısı da çalışır (packKey taşımayan SKU kartı)', async () => {
    // `isProductBlocked` ikizi: payload packKey DEĞİL appleProductId taşıyor.
    // Aynı blokla susturulmalı — iki kapı ayrı satırlar, ikisi de çivilenir.
    await createTemplate('t_prod_shield_blocked', {
      kind: 'GOLD',
      payloadJson: { appleProductId: 'apple.pk_shield_blocked' },
    });
    await refreshStorefrontGuard('test');
    const audit = await runStorefrontAudit();
    expect(audit.blockedProductIds.has('apple.pk_shield_blocked')).toBe(true);

    const rail = await getOfferRail(USER_SHIELD);
    expect(rail.offers.map(o => o.code)).not.toContain('t_prod_shield_blocked');
  }, 30000);

  it('REGRESYON SINIRI — bloklanmayan aktif pack raya GİRER (kapı fazla susturmaz)', async () => {
    // Kapının "her şeyi sustur" hâline kaymadığını çivileyen taraf. Bu test
    // olmadan yukarıdaki ikisi, kapı TÜM kartları susturuyor olsa da yeşil
    // kalırdı — yani nöbet kendi iddiasını doğrulamazdı.
    const sp = await prisma.storeProduct.create({
      data: {
        appleProductId: 'apple.pk_shield_ok',
        googleProductId: 'google.pk_shield_ok',
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
        priceTier: 'T2',
        defaultPrice: 4.99,
        defaultPriceCurrency: 'USD',
        managementName: 'pk_shield_ok',
      },
    });
    expect(sp.id).toBeTruthy();
    await prisma.packDefinition.create({
      data: {
        key: 'pk_shield_ok',
        appleProductId: 'apple.pk_shield_ok',
        googleProductId: 'google.pk_shield_ok',
        name: 'pk_shield_ok',
        active: true,
        // 🔴 `gold` 2026-08-21'de EKLENDİ ve bu testi ZAYIFLATMAZ, GERÇEKÇİ yapar.
        // Kalkana C1.11 girdi: "aktif ama içeriği olmayan pack" artık ihlaldir
        // (gold 0 + item 0 + hiçbir sezonun premium anahtarı değil → para
        // alınır, hiçbir şey verilmez, hiçbir yerde iz kalmaz).
        // Bu test verisi `gold`/`itemsJson` HİÇ vermiyordu, yani farkında
        // olmadan tam da o boş paketi kuruyordu. Testin ASIL iddiası
        // ("bloklanmayan aktif pack raya GİRER") korunuyor; değişen tek şey,
        // "sağlam pack"in artık gerçek bir sağlam paketi temsil etmesi.
        gold: 500,
      },
    });
    await createTemplate('t_pack_shield_ok', {
      kind: 'PACK',
      payloadJson: { packKey: 'pk_shield_ok' },
    });

    await refreshStorefrontGuard('test');
    const audit = await runStorefrontAudit();
    expect(audit.blockedPackKeys.has('pk_shield_ok')).toBe(false);

    const rail = await getOfferRail(USER_SHIELD);
    expect(rail.offers.map(o => o.code)).toContain('t_pack_shield_ok');
  }, 30000);
});
