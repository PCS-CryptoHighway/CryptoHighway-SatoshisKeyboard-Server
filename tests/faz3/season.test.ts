import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import {
  getSeasonHome,
  tickSeasonXp,
  claimReward,
  claimAll,
  grantSeasonPremiumByPackKey,
  __resetDoubleYieldCache,
} from '../../src/features/season/season.service';
import { processSeasonRollover } from '../../src/jobs/season-rollover.job';
import { __setStorefrontAuditForTest } from '../../src/features/purchase/storefront-guard';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-3 Highway Pass (Season) — servis + rollover testleri:
 *  - dark-launch (SEASON_ENABLED kapalı → available:false; claim 404)
 *  - HXP accrual: server-authoritative; günlük cap; dedupe
 *  - tier = floor(xp/xpPerTier), capped
 *  - claim: kazanılmamış tier 409; premium şerit gate 403; idempotent (Gold bir kez)
 *  - premium grant (IAP köprüsü) → premium claim açılır (retro-unlock)
 *  - claimAll retro-unlock kaskadı
 *  - rollover: SCHEDULED→ACTIVE, süresi geçen ACTIVE→ENDED
 */

const USER = 'faz3SeasonUser000001';
const SEASON_CODE = 'faz3_test_season';
const XP_PER_TIER = 100;
const MAX_TIER = 5;
const NOW = new Date('2026-07-21T12:00:00Z');

let seasonId: string;
let goldItemId: string;

async function setSeasonFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'SEASON_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'SEASON_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

async function goldBalance(): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId: USER, itemId: goldItemId },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

async function setXp(xp: number) {
  await prisma.userSeasonProgress.upsert({
    where: { userId_seasonId: { userId: USER, seasonId } },
    update: { xp },
    create: { userId: USER, seasonId, xp },
  });
}

beforeAll(async () => {
  await resetDatabase();

  const gold = await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      id: 'faz3-item-gold',
      itemCode: 'GOLD',
      name: 'Gold',
      imageUrl: '',
      description: 'Gold (test)',
      status: 'ACTIVE',
      consumable: true,
    },
  });
  goldItemId = gold.id;

  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(USER);

  const season = await prisma.seasonDefinition.create({
    data: {
      code: SEASON_CODE,
      title: 'Test Season',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date('2026-07-01T00:00:00Z'),
      endsAt: new Date('2026-08-01T00:00:00Z'),
      xpPerTier: XP_PER_TIER,
      maxTier: MAX_TIER,
      premiumPackKey: `${SEASON_CODE}__premium_pass`,
    },
  });
  seasonId = season.id;

  for (let tier = 1; tier <= MAX_TIER; tier++) {
    for (const track of ['FREE', 'PREMIUM'] as const) {
      await prisma.seasonRewardTier.create({
        data: {
          seasonId,
          tier,
          track,
          deltaGold: track === 'FREE' ? 100 : 250,
          itemsJson: [],
          label: `${track} ${tier}`,
        },
      });
    }
  }
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setSeasonFlag(true);
});

describe('season — dark launch', () => {
  it('SEASON_ENABLED kapalıyken home available:false ve claim 404', async () => {
    await setSeasonFlag(false);
    const home = await getSeasonHome(USER, NOW);
    expect(home.available).toBe(false);
    await expect(claimReward(USER, 1, 'FREE', NOW)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('season — HXP accrual (server-authoritative)', () => {
  it('LOGIN günlük cap=1 → ikinci tick no-op', async () => {
    await setXp(0);
    await tickSeasonXp(USER, 'LOGIN', 1, NOW);
    let p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.xp).toBe(100);
    await tickSeasonXp(USER, 'LOGIN', 1, NOW); // aynı gün → cap dolu
    p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.xp).toBe(100);
  });

  it('🔴 DEVİR BOŞLUĞUNDA HXP kaybı SESSİZ kalmaz — takvim "sezon içi" derken uyarı yanar', async () => {
    // BU GECE (2026-08-19T21:13Z) YAŞANACAK OLAN PENCERE:
    // devir cron'u saat başı koşuyordu, sezon 21:13'te bitiyordu → 47 dakika
    // boyunca `getActiveSeason` null döner (Sezon 1 penceresi kapandı, Sezon 2
    // hâlâ SCHEDULED) ve `tickSeasonXp` çıplak `return` ederdi. Oyuncu oynar,
    // HXP'si çöpe gider, HİÇBİR İZ KALMAZ.
    //
    // Tarife dakika başına indi (pencere ≤60 sn) ama SIFIR değil; sıfır
    // olmadığı sürece kayıp ÖLÇÜLEBİLİR olmalı.
    await setXp(0);
    const uyarilar: any[] = [];
    const orj = (logger as any).warn;
    (logger as any).warn = (msg: any, meta?: any) => {
      uyarilar.push({ msg, meta });
      return orj.call(logger, msg, meta);
    };
    try {
      // Sezonu SCHEDULED'a çeker: takvim penceresi NOW'ı KAPSIYOR ama etiket
      // yazılmamış — devir tikinin geciktiği anın birebir modeli.
      await prisma.seasonDefinition.update({
        where: { id: seasonId },
        data: { status: 'SCHEDULED' },
      });

      await tickSeasonXp(USER, 'LOGIN', 1, NOW);

      const p = await prisma.userSeasonProgress.findUnique({
        where: { userId_seasonId: { userId: USER, seasonId } },
      });
      expect(p?.xp).toBe(0); // kayıp GERÇEK — bu test onu onaylamıyor, GÖRÜNÜR kılıyor
      const hit = uyarilar.find(u => u.msg === 'season.xp.lost_in_rollover_gap');
      expect(hit).toBeDefined();
      expect(hit.meta.status).toBe('SCHEDULED');
    } finally {
      (logger as any).warn = orj;
      await prisma.seasonDefinition.update({
        where: { id: seasonId },
        data: { status: 'ACTIVE' },
      });
    }
  });

  it('GERÇEK boşlukta (takvimde sezon yok) uyarı YANMAZ — yanlış alarm yok', async () => {
    await setXp(0);
    const uyarilar: any[] = [];
    const orj = (logger as any).warn;
    (logger as any).warn = (msg: any, meta?: any) => {
      uyarilar.push({ msg, meta });
      return orj.call(logger, msg, meta);
    };
    try {
      // Sezonun penceresini NOW'ın TAMAMEN DIŞINA taşır: sezonlar arası
      // meşru boşluk. Kaybedilen bir şey yok → alarm da yok.
      await prisma.seasonDefinition.update({
        where: { id: seasonId },
        data: {
          status: 'SCHEDULED',
          startsAt: new Date(NOW.getTime() + 10 * 24 * 3600 * 1000),
          endsAt: new Date(NOW.getTime() + 40 * 24 * 3600 * 1000),
        },
      });

      await tickSeasonXp(USER, 'LOGIN', 1, NOW);

      expect(uyarilar.find(u => u.msg === 'season.xp.lost_in_rollover_gap')).toBeUndefined();
    } finally {
      (logger as any).warn = orj;
      await prisma.seasonDefinition.update({
        where: { id: seasonId },
        data: {
          status: 'ACTIVE',
          startsAt: new Date(NOW.getTime() - 24 * 3600 * 1000),
          endsAt: new Date(NOW.getTime() + 24 * 3600 * 1000),
        },
      });
    }
  });

  it('bilinmeyen metric → no-op', async () => {
    await setXp(0);
    await tickSeasonXp(USER, 'NONEXISTENT', 1, NOW);
    const p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.xp).toBe(0);
  });
});

describe('season — home + tier', () => {
  it('tier = floor(xp/xpPerTier), claimable earned+track', async () => {
    await setXp(300); // tier 3
    const home = await getSeasonHome(USER, NOW);
    expect(home.available).toBe(true);
    expect(home.progress?.tier).toBe(3);
    expect(home.progress?.premium).toBe(false);
    // FREE tier<=3 claimable; PREMIUM claimable değil (premium yok)
    const free2 = home.tiers?.find(t => t.tier === 2 && t.track === 'FREE');
    const prem2 = home.tiers?.find(t => t.tier === 2 && t.track === 'PREMIUM');
    const free4 = home.tiers?.find(t => t.tier === 4 && t.track === 'FREE');
    expect(free2?.claimable).toBe(true);
    expect(prem2?.claimable).toBe(false); // premium kapalı
    expect(free4?.claimable).toBe(false); // kazanılmamış
  });
});

describe('season — claim', () => {
  it('kazanılmamış tier → 409', async () => {
    await setXp(300); // tier 3
    await expect(claimReward(USER, 4, 'FREE', NOW)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('premium şerit premium olmadan → 403', async () => {
    await setXp(300);
    await expect(claimReward(USER, 2, 'PREMIUM', NOW)).rejects.toMatchObject({ statusCode: 403 });
  });

  it('FREE claim Gold verir + idempotent (ikinci alreadyClaimed, Gold bir kez)', async () => {
    await setXp(300);
    const before = await goldBalance();
    const r1 = await claimReward(USER, 1, 'FREE', NOW);
    expect(r1.claimed).toBe(true);
    expect(await goldBalance()).toBe(before + 100);
    const r2 = await claimReward(USER, 1, 'FREE', NOW);
    expect(r2.alreadyClaimed).toBe(true);
    expect(await goldBalance()).toBe(before + 100); // double YOK
  });
});

describe('season — premium grant + retro-unlock', () => {
  it('grantSeasonPremiumByPackKey premium açar; sonra PREMIUM claim edilir', async () => {
    await setXp(300);
    await prisma.$transaction(tx =>
      grantSeasonPremiumByPackKey(tx, USER, `${SEASON_CODE}__premium_pass`, 'tx-prem-1'),
    );
    const p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.premium).toBe(true);
    const r = await claimReward(USER, 2, 'PREMIUM', NOW);
    expect(r.claimed).toBe(true);
  });

  it('premium pack DEĞİLSE grant no-op (normal paket etkilenmez)', async () => {
    await prisma.$transaction(tx =>
      grantSeasonPremiumByPackKey(tx, USER, 'starter_pack', 'tx-normal-1'),
    );
    // premium zaten önceki testte true; bu no-op sadece hata atmamalı
    expect(true).toBe(true);
  });

  /**
   * S-19 — PARA ALINIR, HİÇBİR ŞEY VERİLMEZ sınıfının üç sessizliği.
   *
   * `grantSeasonPremiumByPackKey` üç yerde sessizce dönüyordu ve üçü de
   * oyuncunun ödemesinin karşılıksız kalabileceği yollardı:
   *   1. `findFirst` SIRASIZDI — aynı `premiumPackKey`i taşıyan iki sezon
   *      varsa hangisinin döneceği garanti değildi. Teorik değil: mağaza
   *      denetimi bu depoda mükerrer SKU'yu FİİLEN buldu (aynı adı taşıyan
   *      iki aktif "Starter Pack", biri $0).
   *   2. Anahtar `__premium_pass` biçimindeyken eşleşen sezon YOKSA dal
   *      tamamen sessizdi — seed/ASC uyuşmazlığı görünmez kalıyordu.
   *   3. Zaten premium olan oyuncudan İKİNCİ bir ödeme gelirse iz bırakmadan
   *      dönülüyordu.
   *
   * Çivilenen invaryant: **grant hâlâ idempotenttir (asla iki kez verilmez)
   * ama artık hiçbir dal SESSİZ değildir; ve çok sezonlu eşleşmede seçim
   * BELİRLENİMLİDİR (en yeni sezon kazanır).**
   */
  it('S-19: aynı packKey İKİNCİ sezona YAZILAMAZ (unique kısıt P2002) — belirlenimsizlik DB katında ölür', async () => {
    // GÜNCELLEME (2026-08-15): bu test eskiden "iki sezon aynı packKey'i
    // taşırsa en yenisi kazanır" senaryosunu kuruyordu. O dünya artık
    // KURULAMAZ: 20260810190000_season_premium_pack_key_unique migration'ı
    // (prod'da canlı) premiumPackKey'i unique yaptı — belirlenimsiz seçimin
    // KALICI çözümü servis sırası değil, kısıtın kendisidir. Servisteki
    // orderBy(startsAt desc) derinlemesine savunma olarak kodda durur;
    // burada çivilenen şey kısıtın gerçekten yaşadığıdır (test DB şemayla
    // tam senkronlanınca eski senaryo P2002 ile patladı — bu test o günü
    // bir daha yaşatmamak için kısıtı DOĞRUDAN sınar).
    const SHARED_KEY = 'shared__premium_pass';
    await prisma.seasonDefinition.create({
      data: {
        code: 's19-older',
        title: 'S19 Older',
        status: 'ENDED',
        active: false,
        startsAt: new Date('2026-01-01T00:00:00Z'),
        endsAt: new Date('2026-01-31T00:00:00Z'),
        xpPerTier: 1000,
        maxTier: 10,
        premiumPackKey: SHARED_KEY,
      },
    });

    await expect(
      prisma.seasonDefinition.create({
        data: {
          code: 's19-newer',
          title: 'S19 Newer',
          status: 'SCHEDULED',
          active: false,
          startsAt: new Date('2026-09-01T00:00:00Z'),
          endsAt: new Date('2026-09-30T00:00:00Z'),
          xpPerTier: 1000,
          maxTier: 10,
          premiumPackKey: SHARED_KEY,
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });

    // Tek sahip sezona grant hâlâ belirlenimli çalışır.
    const older = await prisma.seasonDefinition.findUniqueOrThrow({
      where: { premiumPackKey: SHARED_KEY },
    });
    await prisma.$transaction(tx =>
      grantSeasonPremiumByPackKey(tx, USER, SHARED_KEY, 'tx-s19-1'),
    );
    const onOlder = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId: older.id } },
    });
    expect(onOlder?.premium).toBe(true);
  }, 30000);

  it('S-19: zaten premium iken İKİNCİ ödeme grant TEKRARLAMAZ (idempotent korunur)', async () => {
    const KEY = `${SEASON_CODE}__premium_pass`;
    const before = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(before?.premium).toBe(true); // önceki test açtı

    await prisma.$transaction(tx =>
      grantSeasonPremiumByPackKey(tx, USER, KEY, 'tx-prem-SECOND'),
    );

    const after = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    // premium açık KALIR ama işlem kimliği DEĞİŞMEZ — ikinci grant yok.
    expect(after?.premium).toBe(true);
    expect(after?.premiumTxId).toBe(before?.premiumTxId);
  }, 30000);

  it('claimAll kalan claimable tierlari toplar (retro-unlock kaskadi)', async () => {
    // xp 300 + premium; tier 1 FREE ve tier 2 PREMIUM önceki testlerde claim edildi.
    await setXp(300);
    const res = await claimAll(USER, NOW);
    const keys = res.granted.map(g => `${g.tier}:${g.track}`);
    // Kalan earned: FREE 2,3 + PREMIUM 1,3 (1 FREE ve 2 PREMIUM zaten claimed)
    expect(keys).toEqual(expect.arrayContaining(['2:FREE', '3:FREE', '1:PREMIUM', '3:PREMIUM']));
    expect(keys).not.toContain('1:FREE'); // zaten claimed
    expect(keys).not.toContain('2:PREMIUM'); // zaten claimed
    // Hepsi idempotent — tekrar claimAll boş
    const again = await claimAll(USER, NOW);
    expect(again.granted).toHaveLength(0);
  });
});

describe('season — DOUBLE_YIELD güvenli hedefi (HXP 2×)', () => {
  afterEach(async () => {
    await prisma.liveEvent.deleteMany({ where: { type: 'DOUBLE_YIELD' } });
    __resetDoubleYieldCache();
  });

  it('DOUBLE_YIELD AKTİFken HXP 2×; kapalıyken 1× (toplam ödül SABİT — sadece hızlanır)', async () => {
    __resetDoubleYieldCache();
    await setXp(0);
    // Event yok → 1× (OMEGATSU_COMPLETE = 20)
    await tickSeasonXp(USER, 'OMEGATSU_COMPLETE', 1, NOW);
    let p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.xp).toBe(20);

    // DOUBLE_YIELD event ACTIVE + cache reset → sonraki tick 2× (40)
    await prisma.liveEvent.create({
      data: {
        code: 'faz3_dy',
        title: '2X',
        type: 'DOUBLE_YIELD',
        status: 'ACTIVE',
        active: true,
        startsAt: new Date('2026-07-20T00:00:00Z'),
        endsAt: new Date('2026-07-25T00:00:00Z'),
      },
    });
    __resetDoubleYieldCache();
    await tickSeasonXp(USER, 'OMEGATSU_COMPLETE', 1, NOW);
    p = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId } },
    });
    expect(p?.xp).toBe(60); // 20 (1×) + 40 (2×)
  });
});

describe('season — SATILAMAYAN premium CTA çizilmez (2026-08-12)', () => {
  /**
   * `hasPremium` "premium şerit TANIMLI mı" der; kilitli tier'ların çizilmesi
   * ona bakar. Satın alma CTA'sı ise AYRI bir soruya bakmalı: "şu an
   * satılıyor mu". Fark para yüzeyinde patlıyordu — Sezon 1'in premium ürünü
   * ASC'de yokken CTA çiziliyor, oyuncu Packs sekmesine düşüyor ve kart
   * orada olmuyordu (kartlar StoreKit ürünü yoksa render edilmiyor).
   * CTA hiçbir yere çıkmıyordu.
   *
   * Çivilenen invaryant: **kalkan bir pack'i ÖLÜ_BUTON diye işaretlediyse
   * o pack'in satış CTA'sı sunucu tarafından KAPATILIR.**
   */
  it('premiumPackKey VAR ve kalkan engellemiyor → premiumPurchasable true', async () => {
    await prisma.seasonDefinition.update({
      where: { id: seasonId },
      data: { premiumPackKey: 'season_test__premium_pass' },
    });
    const home = await getSeasonHome(USER, NOW);
    expect(home.season?.hasPremium).toBe(true);
    // Kalkan test ortamında küme kurmaz → `isPackBlocked` false döner
    // (storefront-guard.ts:430-431: küme yoksa AÇIK — kalkan tek hata
    // noktası olamaz).
    expect(home.season?.premiumPurchasable).toBe(true);
  });

  it('🔴 KALKAN pack\'i ÖLÜ_BUTON işaretlediyse premiumPurchasable FALSE — canlı vaka', async () => {
    // BU TESTİN VARLIK SEBEBİ: ilk yazımda kalkan kümesi test ortamında BOŞ
    // olduğu için mutasyon (kalkan kapısını kaldır) YAKALANMADI — iki sürüm
    // de aynı davranıyordu. Kalkanı gerçekten yükleyip ölçüyoruz.
    //
    // Prod'un BUGÜNKÜ hâli birebir bu: `season_launch_1` premium'u ASC'de
    // yok → kalkan ÖLÜ_BUTON diyor → CTA kapanmalı.
    const KEY = 'season_test__premium_pass';
    await prisma.seasonDefinition.update({
      where: { id: seasonId },
      data: { premiumPackKey: KEY },
    });

    __setStorefrontAuditForTest({
      violations: [],
      ranAt: new Date(),
      blockedPackKeys: new Set([KEY]),
      blockedProductIds: new Set(),
      blockedCaravanItemIds: new Set(),
      blockedTopupIds: new Set(),
    });

    try {
      const home = await getSeasonHome(USER, NOW);
      // Şerit VAR (kilitli tier'lar çizilir)…
      expect(home.season?.hasPremium).toBe(true);
      // …ama SATILAMAZ (CTA çizilmez). Eski hâlde burası true idi ve oyuncu
      // hiçbir yere çıkmayan bir "Unlock Premium Pass" görüyordu.
      expect(home.season?.premiumPurchasable).toBe(false);
    } finally {
      __setStorefrontAuditForTest(null);
    }
  });

  it('premiumPackKey YOK → premiumPurchasable false (CTA çizilmez)', async () => {
    await prisma.seasonDefinition.update({
      where: { id: seasonId },
      data: { premiumPackKey: null },
    });
    const home = await getSeasonHome(USER, NOW);
    expect(home.season?.premiumPurchasable).toBe(false);
  });
});

describe('season — Free-first (premiumPackKey yok → premium gizli)', () => {
  it('premiumPackKey null + SAHİP DEĞİL → yalnız FREE tier, hasPremium false (ölü CTA yok)', async () => {
    await prisma.seasonDefinition.update({ where: { id: seasonId }, data: { premiumPackKey: null } });
    await prisma.userSeasonProgress.update({
      where: { userId_seasonId: { userId: USER, seasonId } },
      data: { premium: false },
    });
    await setXp(300);
    const home = await getSeasonHome(USER, NOW);
    expect(home.season?.hasPremium).toBe(false);
    expect(home.tiers?.length).toBeGreaterThan(0);
    expect(home.tiers?.every(t => t.track === 'FREE')).toBe(true);
  });

  it('premiumPackKey null ama SAHİP → ödenmiş şerit görünür, satış CTA kapalı', async () => {
    // Ödenmiş içerik, ürün satıştan kalksa bile ekrandan KAYBOLMAZ. Aynı anda
    // hasPremium=false olduğu için tekrar satış butonu çıkmaz.
    await prisma.userSeasonProgress.update({
      where: { userId_seasonId: { userId: USER, seasonId } },
      data: { premium: true },
    });
    const home = await getSeasonHome(USER, NOW);
    expect(home.season?.hasPremium).toBe(false); // satılmıyor
    expect(home.progress?.premium).toBe(true); // ama sahibi
    expect(home.tiers?.some(t => t.track === 'PREMIUM')).toBe(true);
    // restore
    await prisma.seasonDefinition.update({
      where: { id: seasonId },
      data: { premiumPackKey: `${SEASON_CODE}__premium_pass` },
    });
  });
});

/**
 * SÖZLEŞME: "ALDIĞIN ŞERİT KAPANMAZ" (satış kataloğu K1, 2026-08-10).
 *
 * Regresyon kaynağı: claimReward sezonu yalnız `endsAt > now` ile çözüyordu →
 * sezon bitişinde ÖDENMİŞ premium şeritte kazanılmış ama claim edilmemiş her
 * ödül 404'e düşüp kalıcı yanıyordu. HXP sezona bağlı KALIR; kazanılmış ödül
 * süresizdir.
 */
describe('season — arşiv claim (şerit kapanmaz)', () => {
  const AFTER = new Date('2026-08-15T12:00:00Z'); // sezon 2026-08-01'de bitti

  it('bitmiş sezonda KAZANILMAMIŞ tier hâlâ 409 — kapı gevşemedi', async () => {
    await setXp(300); // tier 3
    await expect(claimReward(USER, 4, 'FREE', AFTER)).rejects.toMatchObject({ statusCode: 409 });
  });

  it('sezon bittikten SONRA kazanılmış FREE ödül claim edilir (eskiden 404)', async () => {
    await setXp(500); // tier 5
    const before = await goldBalance();
    const r = await claimReward(USER, 4, 'FREE', AFTER);
    expect(r.claimed).toBe(true);
    expect(await goldBalance()).toBe(before + 100);
  });

  it('ÖDENMİŞ premium şerit sezon bitince de teslim edilir', async () => {
    await setXp(500);
    const before = await goldBalance();
    const r = await claimReward(USER, 4, 'PREMIUM', AFTER);
    expect(r.claimed).toBe(true);
    expect(await goldBalance()).toBe(before + 250);
  });

  it('home arşiv modunda açılır (archived:true) ve toplanacak şey bitince kapanır', async () => {
    await setXp(500);
    const home = await getSeasonHome(USER, AFTER);
    expect(home.available).toBe(true);
    expect(home.season?.archived).toBe(true);
    expect(new Date(home.season!.endsAt).getTime()).toBeLessThan(AFTER.getTime());
    expect(home.tiers?.some(t => t.claimable)).toBe(true);

    const res = await claimAll(USER, AFTER);
    expect(res.granted.length).toBeGreaterThan(0);

    // Toplanacak bir şey kalmadı → ölü arşiv kartı gösterilmez.
    const after = await getSeasonHome(USER, AFTER);
    expect(after.available).toBe(false);
  });
});

describe('season — rollover', () => {
  it('SCHEDULED→ACTIVE (pencere içinde), süresi geçen ACTIVE→ENDED', async () => {
    const scheduled = await prisma.seasonDefinition.create({
      data: {
        code: 'faz3_rollover_sched',
        title: 'Sched',
        status: 'SCHEDULED',
        active: false,
        startsAt: new Date('2026-07-20T00:00:00Z'),
        endsAt: new Date('2026-09-01T00:00:00Z'),
      },
    });
    const expired = await prisma.seasonDefinition.create({
      data: {
        code: 'faz3_rollover_exp',
        title: 'Exp',
        status: 'ACTIVE',
        active: true,
        startsAt: new Date('2026-06-01T00:00:00Z'),
        endsAt: new Date('2026-07-01T00:00:00Z'),
      },
    });

    await processSeasonRollover(NOW);

    const s = await prisma.seasonDefinition.findUnique({ where: { id: scheduled.id } });
    const e = await prisma.seasonDefinition.findUnique({ where: { id: expired.id } });
    expect(s?.status).toBe('ACTIVE');
    expect(e?.status).toBe('ENDED');
  });

  /**
   * N-21 (2026-08-11) — ARŞİV, AKTİF SEZONUN YANINDA DA ERİŞİLEBİLİR.
   *
   * `getSeasonHome` sezonu `active ?? archived[0]` ile seçiyordu: arşiv
   * YALNIZ aktif sezon yokken açılıyordu. Sezon 2 başladığı AN, Sezon 1'in
   * toplanmamış ödülleri ekrandan kayboluyordu — `claimReward` onları hâlâ
   * verebiliyor (aday sezonları geziyor) ama oyuncunun o kademeleri
   * GÖREBİLECEĞİ bir yol kalmıyordu. "Aldığın şerit kapanmaz" sözü,
   * Sezon 2'nin ilk günü sessizce yalana dönüyordu.
   *
   * Bu, 19 Ağustos'ta canlıya çıkacak bir kırıktı: Sezon 1 o gece bitiyor.
   */
  describe('N-21 — arşiv, aktif sezonun yanında', () => {
    const OLD_CODE = 'faz3_old_season';
    let oldSeasonId: string;

    beforeAll(async () => {
      const old = await prisma.seasonDefinition.create({
        data: {
          code: OLD_CODE,
          title: 'Old Season',
          status: 'ENDED',
          active: false,
          startsAt: new Date('2026-05-01T00:00:00Z'),
          endsAt: new Date('2026-06-01T00:00:00Z'), // NOW'dan ÖNCE
          xpPerTier: XP_PER_TIER,
          maxTier: MAX_TIER,
        },
      });
      oldSeasonId = old.id;
      for (let tier = 1; tier <= 3; tier++) {
        await prisma.seasonRewardTier.create({
          data: { seasonId: oldSeasonId, tier, track: 'FREE', deltaGold: 50, itemsJson: [], label: `OLD ${tier}` },
        });
      }
      // Oyuncu eski sezonda tier 2'ye kadar ilerlemiş, HİÇ claim etmemiş.
      await prisma.userSeasonProgress.create({
        data: { userId: USER, seasonId: oldSeasonId, xp: 2 * XP_PER_TIER },
      });
    });

    it('AKTİF SEZON AÇIKKEN bekleyen arşiv ödülleri GÖRÜNÜR', async () => {
      const home = await getSeasonHome(USER, NOW);
      expect(home.available).toBe(true);
      // Aktif sezon hâlâ ana ekran.
      expect(home.season?.code).toBe(SEASON_CODE);
      expect(home.season?.archived).toBe(false);
      // Eski hâlde burası undefined olurdu → oyuncu 2 ödülünü göremezdi.
      const pending = home.pendingArchives ?? [];
      const old = pending.find(a => a.code === OLD_CODE);
      expect(old).toBeDefined();
      expect(old?.claimableCount).toBe(2); // tier 1 ve 2, FREE
    });

    it('ARŞİVDE TOPLANACAK ŞEY KALMAYINCA giriş KAYBOLUR (ölü buton yok)', async () => {
      // İkisini de claim edilmiş say.
      for (const tier of [1, 2]) {
        await prisma.userSeasonRewardClaim.create({
          data: { userId: USER, seasonId: oldSeasonId, tier, track: 'FREE' },
        });
      }
      const home = await getSeasonHome(USER, NOW);
      const pending = home.pendingArchives ?? [];
      expect(pending.find(a => a.code === OLD_CODE)).toBeUndefined();
    });
  });
});

/**
 * 🔴 DEVİR SABAHI — ARŞİV TOPLANABİLİR Mİ (2026-08-19)
 *
 * Denetim bulgusu: `claimAll` iş listesini YALNIZ `getSeasonHome().tiers`ten
 * alıyordu ve o liste TEK sezondan üretiliyor (`active ?? archived[0]`).
 * Aktif sezon varken liste YENİ sezonun tier'larıdır; devir sabahı yeni
 * sezonda xp=0 olduğu için hiçbiri claimable değildir.
 *
 * Sonuç: Sezon 1'de toplanmamış ödülü olan oyuncunun `claim-all` çağrısı
 * `{granted: []}` döner — hata yok, log yok, 200. Ve iOS `hasClaimable`
 * false gördüğü için "Claim All" butonunu ZATEN çizmez: toplu yol hem
 * sunucuda boş döner hem istemcide görünmez. Ödül `pendingArchives` ile
 * SAYI olarak gösteriliyordu — gösterilen ama toplanamayan ödül,
 * gösterilmeyeninden daha kötüdür.
 *
 * Bir katman daha derin ikinci kırık: `claimReward` aday döngüsü ilk UYGUN
 * sezonda `break` ediyor ve "burada zaten alınmış mı" diye SORMUYORDU.
 * Aktifin tier 1'i alınmışsa, arşivdeki alınmamış tier 1'e API'den de
 * ulaşılamıyordu — kazanılmış hak, aynı numarayı taşıyan yeni bir tier
 * tarafından gölgeleniyordu.
 */
describe('devir sabahı — arşiv ödülleri', () => {
  const ARSIV_CODE = 'faz3_rollover_archive';
  let arsivId: string;

  beforeAll(async () => {
    const arsiv = await prisma.seasonDefinition.create({
      data: {
        code: ARSIV_CODE,
        title: 'Rollover Archive',
        status: 'ENDED',
        active: false,
        startsAt: new Date('2026-04-01T00:00:00Z'),
        endsAt: new Date('2026-05-01T00:00:00Z'),
        xpPerTier: XP_PER_TIER,
        maxTier: MAX_TIER,
      },
    });
    arsivId = arsiv.id;
    for (let tier = 1; tier <= 2; tier++) {
      await prisma.seasonRewardTier.create({
        data: { seasonId: arsivId, tier, track: 'FREE', deltaGold: 77, itemsJson: [], label: `ARSIV ${tier}` },
      });
    }
    await prisma.userSeasonProgress.create({
      data: { userId: USER, seasonId: arsivId, xp: 2 * XP_PER_TIER },
    });
  });

  it('🔴 claimAll AKTİF SEZON AÇIKKEN arşivi de TOPLAR', async () => {
    // Devir sabahının birebir modeli: yeni sezonda xp=0 → orada claimable YOK.
    await setXp(0);

    const home = await getSeasonHome(USER, NOW);
    expect(home.season?.code).toBe(SEASON_CODE);
    expect((home.tiers ?? []).filter(t => t.claimable)).toHaveLength(0);
    // …ama arşivde bekleyen VAR ve sayı olarak görünüyor.
    const bekleyen = (home.pendingArchives ?? []).find(a => a.code === ARSIV_CODE);
    expect(bekleyen?.claimableCount).toBe(2);

    const res = await claimAll(USER, NOW);

    // ESKİ HÂLDE BURASI 0 İDİ — sessiz boş dönüş.
    expect(res.granted.length).toBe(2);
    expect(res.granted.every(g => g.claimed)).toBe(true);
    // Ve gerçekten arşiv sezonuna yazıldı.
    const claims = await prisma.userSeasonRewardClaim.findMany({
      where: { userId: USER, seasonId: arsivId },
    });
    expect(claims).toHaveLength(2);
  });

  it('🔴 AYNI TIER aktifte alınmışsa arşivdeki kopya GÖLGELENMEZ', async () => {
    // Aktif sezonda tier 1 FREE'yi kazan ve al.
    await setXp(1 * XP_PER_TIER);
    const ilk = await claimReward(USER, 1, 'FREE', NOW);
    expect(ilk.claimed || ilk.alreadyClaimed).toBe(true);

    // Arşivde AYNI numaralı, HENÜZ ALINMAMIŞ bir tier bırak.
    await prisma.userSeasonRewardClaim.deleteMany({
      where: { userId: USER, seasonId: arsivId, tier: 1, track: 'FREE' },
    });

    // ESKİ HÂLDE: aday döngüsü aktifi seçer, `existing` bulur,
    // `alreadyClaimed` döner ve ARŞİVE HİÇ BAKMAZ.
    const r = await claimReward(USER, 1, 'FREE', NOW);
    expect(r.claimed).toBe(true);

    const arsivClaim = await prisma.userSeasonRewardClaim.findUnique({
      where: {
        userId_seasonId_tier_track: { userId: USER, seasonId: arsivId, tier: 1, track: 'FREE' },
      },
    });
    expect(arsivClaim).not.toBeNull();
  });

  it('hiçbir adayda alınmamış kopya kalmadıysa alreadyClaimed döner (409 DEĞİL)', async () => {
    // Sözleşme korunuyor: bu bir hata değil, bir DURUM.
    const r = await claimReward(USER, 1, 'FREE', NOW);
    expect(r.claimed).toBe(false);
    expect(r.alreadyClaimed).toBe(true);
  });
});
