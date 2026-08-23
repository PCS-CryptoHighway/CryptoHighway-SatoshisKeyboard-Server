import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { rolloutBucket } from '../../src/features/configuration/feature-flag.service';
import { claimDaily } from '../../src/features/daily-return/daily-return.service';
import {
  CYCLE_LENGTH,
  DAILY_RETURN_CALENDAR,
  DAILY_RETURN_GOLD_TOTAL,
} from '../../src/features/daily-return/daily-return.config';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * FAZ-2 Daily Return — savunma + ekonomi invariant testleri (plan §2h #11-17).
 * Dil notu: bunlar "integrity/correctness" testleridir — grant tek kapıdan,
 * her koşulda deterministik ve tekil kalmalı.
 */

const USER_RACE = 'faz2AbuseUserRace0001';
const USER_REPLAY = 'faz2AbuseUserRepl0001';
const USER_REDIS = 'faz2AbuseUserRedis001';
const USER_ATOMIC = 'faz2AbuseUserAtom0001';
const USER_ROLLOUT = 'faz2AbuseUserRoll0001';
const USER_MIDNIGHT = 'faz2AbuseUserMidn0001';

const D = (s: string) => new Date(s);

async function setDailyFlag(enabled: boolean, rolloutPercent = 100) {
  await prisma.featureFlag.upsert({
    where: { key: 'DAILY_ENABLED' },
    update: { enabled, rolloutPercent },
    create: { key: 'DAILY_ENABLED', enabled, rolloutPercent },
  });
  // Test ortamında Redis kapalı olabilir — cache zaten yoksa temizlik no-op
  // (loadAllFlags hatada DB'ye düşer; correctness cache'e bağlı değil).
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
  await createMemoryCore(id);
}

beforeAll(async () => {
  await resetDatabase();

  for (const def of [
    { id: 'faz2a-item-gold', itemCode: 'GOLD', name: 'Gold', consumable: true },
    { id: 'faz2a-item-boost', itemCode: 'REFINEMENT_BOOST_SCROLL', name: 'Boost Scroll', consumable: true },
    { id: 'faz2a-item-copy', itemCode: 'REFINEMENT_COPY_SCROLL', name: 'Copy Scroll', consumable: true },
  ]) {
    await prisma.item.upsert({
      where: { itemCode: def.itemCode },
      update: {},
      create: {
        id: def.id,
        itemCode: def.itemCode,
        name: def.name,
        imageUrl: '',
        description: `${def.name} (test)`,
        status: 'ACTIVE',
        consumable: def.consumable,
      },
    });
  }

  for (const slot of DAILY_RETURN_CALENDAR) {
    await prisma.dailyReturnSlot.upsert({
      where: { day: slot.day },
      update: { gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
      create: { day: slot.day, gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
    });
  }

  for (const u of [USER_RACE, USER_REPLAY, USER_REDIS, USER_ATOMIC, USER_ROLLOUT, USER_MIDNIGHT]) {
    await createUser(u);
  }

  await setDailyFlag(true);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Daily Return — savunma invariantları', () => {
  it('#11 paralel çifte-claim: tam 1 claim satırı + 1 mutation', async () => {
    const now = D('2026-07-18T10:00:00Z');
    const results = await Promise.allSettled([
      claimDaily(USER_RACE, now),
      claimDaily(USER_RACE, now),
    ]);

    // İkisi de çözülür: biri claimed:true, diğeri alreadyClaimed:true.
    const fulfilled = results.filter(r => r.status === 'fulfilled');
    expect(fulfilled.length).toBe(2);
    const values = fulfilled.map(r => (r as PromiseFulfilledResult<any>).value);
    expect(values.filter(v => v.claimed).length).toBe(1);
    expect(values.filter(v => v.alreadyClaimed).length).toBe(1);

    expect(await prisma.dailyReturnClaim.count({ where: { userId: USER_RACE } })).toBe(1);
    expect(
      await prisma.economyMutation.count({
        where: { userId: USER_RACE, kind: 'DAILY_RETURN_REWARD' },
      }),
    ).toBe(1);
  });

  it("#11b GÜN SINIRI YARIŞI: 23:59:59.99 + 00:00:00.01 aynı slotu İKİ KEZ ödeyemez", async () => {
    // 🔴 BU TESTİN VAR OLMA SEBEBİ MUTASYONLA ÖLÇÜLDÜ (2026-08-23).
    //
    // `claimDaily` gövdesinde bir `pg_advisory_xact_lock(hashtext(userId))`
    // var ve yorumu neyi koruduğunu birebir yazıyor: *"[userId, dayKeyUtc]
    // unique'i FARKLI dayKey'lere düşen iki isteği serileştiremez —
    // 23:59:59.99 + 00:00:00.01 çifti aynı cycleDay slotunu iki kez grant
    // edebilirdi."*
    //
    // O kilit SÖKÜLDÜĞÜNDE süit **17/17 yeşil kalıyordu.** Yani koruma
    // vardı, KAPISI YOKTU — ve koruduğu şey oyun-içi para basmaktı.
    // (#11 bunu yakalayamaz: aynı `now` ile koşar, onu zaten
    // `[userId, dayKeyUtc]` unique'i serileştirir.)
    //
    // Kilit yokken iki istek de `prev`i NULL görür ⇒ ikisi de cycleDay=1
    // hesaplar ⇒ farklı dayKey'lere yazıldıkları için unique çakışmaz ve
    // idempotencyKey de farklı olur ⇒ **aynı slot iki kez ödenir.**
    const gunSonu = D('2026-07-18T23:59:59.990Z');
    const gunBasi = D('2026-07-19T00:00:00.010Z');

    const sonuclar = await Promise.allSettled([
      claimDaily(USER_MIDNIGHT, gunSonu),
      claimDaily(USER_MIDNIGHT, gunBasi),
    ]);

    // 🔴 VAKUM: ikisi de düşerse iddia boşluğa bakar.
    const basarili = sonuclar
      .filter(r => r.status === 'fulfilled')
      .map(r => (r as PromiseFulfilledResult<any>).value)
      .filter(v => v.claimed);
    expect(basarili.length).toBeGreaterThanOrEqual(1);

    // ASIL İDDİA: iki AYRI gün talebi AYNI cycleDay slotunu tüketemez.
    const satirlar = await prisma.dailyReturnClaim.findMany({
      where: { userId: USER_MIDNIGHT },
      select: { cycleDay: true, dayKeyUtc: true, gold: true },
      orderBy: { dayKeyUtc: 'asc' },
    });
    const cycleGunleri = satirlar.map(r => r.cycleDay);
    expect(new Set(cycleGunleri).size).toBe(cycleGunleri.length);

    // Ve grant sayısı claim sayısını AŞAMAZ (para basılmadı).
    const grantSayisi = await prisma.economyMutation.count({
      where: { userId: USER_MIDNIGHT, kind: 'DAILY_RETURN_REWARD' },
    });
    expect(grantSayisi).toBe(satirlar.length);
  });

  it('#12 fasad replay katmanı: idempotencyKey önceden varsa çifte grant yok', async () => {
    // Webhook-replay simülasyonu: mutation kaydı önceden var (grant "yapılmış").
    await prisma.economyMutation.create({
      data: {
        userId: USER_REPLAY,
        kind: 'DAILY_RETURN_REWARD',
        source: 'SYSTEM',
        deltaGold: 999,
        idempotencyKey: `daily-return:${USER_REPLAY}:2026-07-18`,
      },
    });

    const res = await claimDaily(USER_REPLAY, D('2026-07-18T10:00:00Z'));
    expect(res.claimed).toBe(true); // claim satırı yeni

    // Ama grant REPLAY'lendi — Gold fiilen basılmadı (fasad ilk kaydı döndürdü).
    const gold = await prisma.userItem.findFirst({
      where: { userId: USER_REPLAY, item: { itemCode: 'GOLD' } },
    });
    expect(gold?.quantity ?? 0).toBe(0);
    expect(
      await prisma.economyMutation.count({
        where: { userId: USER_REPLAY, kind: 'DAILY_RETURN_REWARD' },
      }),
    ).toBe(1);
  });

  it('#13 Redis hatalıyken claim güvenli (correctness cache bağımsız)', async () => {
    const getSpy = jest.spyOn(redisClient, 'get').mockRejectedValue(new Error('redis down'));
    const setSpy = jest.spyOn(redisClient, 'set').mockRejectedValue(new Error('redis down'));
    try {
      const res = await claimDaily(USER_REDIS, D('2026-07-18T10:00:00Z'));
      expect(res.claimed).toBe(true); // flag DB'den okundu
      const again = await claimDaily(USER_REDIS, D('2026-07-18T11:00:00Z'));
      expect(again.alreadyClaimed).toBe(true); // idempotency DB'den
      expect(await prisma.dailyReturnClaim.count({ where: { userId: USER_REDIS } })).toBe(1);
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('#14+#15 yabancı hata maskelenmez + grant atomiktir (rollback)', async () => {
    // Slot 1 geçici olarak var olmayan bir item'a bağlanır → grant patlar.
    const original = DAILY_RETURN_CALENDAR[0];
    await prisma.dailyReturnSlot.update({
      where: { day: 1 },
      data: { itemsJson: [{ itemCode: 'NO_SUCH_ITEM_XYZ', quantity: 1, level: 0 }] },
    });

    try {
      // Hata alreadyClaimed'e MASKELENMEZ, aynen fırlar...
      await expect(claimDaily(USER_ATOMIC, D('2026-07-18T10:00:00Z'))).rejects.toBeTruthy();
      // ...ve claim satırı ROLLBACK edilmiştir (yarım iş yok).
      expect(await prisma.dailyReturnClaim.count({ where: { userId: USER_ATOMIC } })).toBe(0);
      expect(
        await prisma.economyMutation.count({
          where: { userId: USER_ATOMIC, kind: 'DAILY_RETURN_REWARD' },
        }),
      ).toBe(0);
    } finally {
      await prisma.dailyReturnSlot.update({
        where: { day: 1 },
        data: { itemsJson: original.items },
      });
    }

    // Tablo onarılınca aynı gün claim başarılı — kalıcı hasar yok.
    const res = await claimDaily(USER_ATOMIC, D('2026-07-18T12:00:00Z'));
    expect(res.claimed).toBe(true);
  });

  it('#16 rollout dilimi dışındaki kullanıcı flag-kapalı ile özdeş görür', async () => {
    const bucket = rolloutBucket(USER_ROLLOUT, 'DAILY_ENABLED');
    // rolloutPercent = bucket → bucket < bucket false → bu kullanıcıya kapalı.
    await setDailyFlag(true, bucket);
    try {
      await expect(claimDaily(USER_ROLLOUT, D('2026-07-18T10:00:00Z'))).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_AVAILABLE',
      });
      expect(await prisma.dailyReturnClaim.count({ where: { userId: USER_ROLLOUT } })).toBe(0);
    } finally {
      await setDailyFlag(true, 100);
    }
  });

  it('#18 allowlist: flag dünyaya kapalıyken listedeki hesap feature görür', async () => {
    const allowUser = 'faz2AbuseUserAllow001';
    const outsider = 'faz2AbuseUserOut00001';
    await createUser(allowUser);
    await createUser(outsider);

    await prisma.featureFlag.update({
      where: { key: 'DAILY_ENABLED' },
      data: { enabled: false, payload: { allowUserIds: [allowUser] } },
    });
    await redisClient.del('feature-flags:all').catch(() => undefined);

    try {
      // Allowlist'teki hesap claim edebilir...
      const res = await claimDaily(allowUser, D('2026-07-18T10:00:00Z'));
      expect(res.claimed).toBe(true);

      // ...dünya (listede olmayan) flag-kapalı görür.
      await expect(claimDaily(outsider, D('2026-07-18T10:00:00Z'))).rejects.toMatchObject({
        statusCode: 403,
        code: 'NOT_AVAILABLE',
      });

      // SIZINTI KORUMASI: allowUserIds istemciye giden payload'da ASLA yer almaz
      // (denetim bulgusu — /config/flags cevabında UID listesi sızıyordu).
      const { evaluateFlagsForUser } = await import(
        '../../src/features/configuration/feature-flag.service'
      );
      const flags = await evaluateFlagsForUser(allowUser);
      expect(flags.DAILY_ENABLED.enabled).toBe(true);
      expect(JSON.stringify(flags)).not.toContain('allowUserIds');
      expect(JSON.stringify(flags)).not.toContain(allowUser);
    } finally {
      await prisma.featureFlag.update({
        where: { key: 'DAILY_ENABLED' },
        data: { enabled: true, rolloutPercent: 100, payload: Prisma.DbNull },
      });
      await redisClient.del('feature-flags:all').catch(() => undefined);
    }
  });

  it('#17 CI ekonomi invariantı: takvim sabiti guardrail’leri', () => {
    expect(DAILY_RETURN_CALENDAR.length).toBe(CYCLE_LENGTH);
    expect(DAILY_RETURN_CALENDAR.map(s => s.day)).toEqual(
      Array.from({ length: CYCLE_LENGTH }, (_, i) => i + 1),
    );
    expect(DAILY_RETURN_CALENDAR.reduce((a, s) => a + s.gold, 0)).toBe(DAILY_RETURN_GOLD_TOTAL);

    for (const slot of DAILY_RETURN_CALENDAR) {
      // P1X YAPISAL olarak yok — tipte alan bile bulunmaz.
      expect('p1x' in slot).toBe(false);
      expect('deltaP1x' in slot).toBe(false);
      expect(slot.gold).toBeGreaterThanOrEqual(0);
      for (const item of slot.items) {
        expect(item.quantity).toBeGreaterThan(0);
        expect(item.itemCode).not.toBe('GOLD'); // Gold yalnız gold alanından
      }
    }

    expect(DAILY_RETURN_CALENDAR.filter(s => s.milestone).map(s => s.day)).toEqual([7, 14, 21, 28]);
  });
});
