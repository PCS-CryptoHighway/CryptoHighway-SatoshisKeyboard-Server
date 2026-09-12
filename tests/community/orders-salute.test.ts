/**
 * SALUTE (Tanıklık) NÖBETİ — Order Feed'in tek oyuncu fiili.
 *
 * ═══ ÖLÇÜLEN KUSUR (2026-09-10) ══════════════════════════════════════════
 * `OrderHubView.swift` → `reaction|Reaction|SALUTE|salute|onTapGesture` = 0
 * isabet; `/orders` router'ında tek uç (GET /standings). Akış %100 salt-okur.
 *
 * ═══ ÇİVİLENEN YASALAR ═══════════════════════════════════════════════════
 *  Y-S1 KAZANIM YOLU     tanıklık hakkı YALNIZ LFA'dan doğar (0 koşu = 0 hak)
 *  Y-S2 SATIN ALINAMAZ   altın/bakiye kotayı BİR TANE bile artırmaz
 *  Y-S3 TAVAN            koşu sayısı ne olursa olsun kota tavanı aşamaz
 *  Y-S4 İDEMPOTENS       aynı ana ikinci dokunuş sayıyı da kotayı da oynatmaz
 *  Y-S5 KENDİNE YOK      kendi anına tanıklık reddedilir (çiftlik kapısı)
 *  Y-S6 TARİKAT SINIRI   başka Order'ın anı BULUNAMAZ (varlık sızdırmaz)
 *  Y-S7 MUSLUK DEĞİL     ne verene ne alana para/puan/katkı ÜRETİLİR
 *  Y-S8 ÖDÜL TANIK OLUNANA  `witnessed` alanın DEĞİL, tanık olunanın
 *  Y-S9 KARANLIK         ORDERS_ENABLED kapalıyken hem okuma hem yazma kapalı
 *  Y-S10 SLOT KİLİDİ     günlük kota şemayla kilitli (aynı slot iki kez YOK)
 */

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { __resetOrderCache } from '../../src/features/orders/orders.service';
import {
  SALUTE_DAILY_CAP,
  getSaluteAllowance,
  ilkBosSlot,
  getSaluteFeed,
  saluteFeedEvent,
} from '../../src/features/orders/orders.salute.service';
import { HttpError } from '../../src/core/types/error';
import { resetDatabase } from '../utils/resetDatabase';

const GIVER = 'salUserGiver000001'; // BUSHIDO — tanıklık eden
const HERO = 'salUserHero0000001'; // BUSHIDO — tanık olunan
const OUTSIDER = 'salUserTempest0001'; // TEMPEST — başka tarikat
const NOW = new Date('2026-07-21T12:00:00Z');
const DAY_UTC = new Date('2026-07-21T00:00:00Z');

async function setOrdersFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'ORDERS_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'ORDERS_ENABLED', enabled, rolloutPercent: 100 },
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

async function createIdentityItem(itemCode: string): Promise<string> {
  const it = await prisma.item.create({
    data: { itemCode, name: itemCode, imageUrl: '', description: itemCode, status: 'ACTIVE', consumable: false },
  });
  return it.id;
}

/** Bugün BİYOLOJİK LFA koşusu — kotanın TEK kaynağı. */
async function setLfaRunsToday(userId: string, playCount: number) {
  await prisma.lfaLeaderboard.upsert({
    where: { userId_periodType_periodStart: { userId, periodType: 'DAILY', periodStart: DAY_UTC } },
    update: { playCount },
    create: { userId, periodType: 'DAILY', periodStart: DAY_UTC, playCount, bestScore: 1, mr: 1 },
  });
}

async function makeFeedEvent(order: string, userId: string, label: string) {
  const e = await prisma.orderFeedEvent.create({
    data: { order, userId, username: userId, kind: 'CHAIN', label, createdAt: new Date(NOW.getTime() - 60_000) },
  });
  return e.id;
}

async function goldOf(userId: string): Promise<number> {
  const ui = await prisma.userItem.findFirst({
    where: { userId, item: { itemCode: 'GOLD' } },
    select: { quantity: true },
  });
  return ui?.quantity ?? 0;
}

let goldItemId = '';

beforeAll(async () => {
  await resetDatabase();
  for (const u of [GIVER, HERO, OUTSIDER]) await createUser(u);

  const b1 = await createIdentityItem('BUSHIDO_ZANSHIN_BLADE');
  const t1 = await createIdentityItem('TEMPEST_SUSANOO_BANNER');
  goldItemId = await createIdentityItem('GOLD');

  await prisma.userItem.create({ data: { userId: GIVER, itemId: b1, quantity: 1, level: 0 } });
  await prisma.userItem.create({ data: { userId: HERO, itemId: b1, quantity: 1, level: 0 } });
  await prisma.userItem.create({ data: { userId: OUTSIDER, itemId: t1, quantity: 1, level: 0 } });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setOrdersFlag(true);
  __resetOrderCache();
  await prisma.orderSalute.deleteMany({});
  await prisma.orderFeedEvent.deleteMany({});
  await prisma.lfaLeaderboard.deleteMany({});
  await prisma.orderContribution.deleteMany({});
  await prisma.userItem.deleteMany({ where: { itemId: goldItemId } });
});

// ── Y-S1 · Y-S2 · Y-S3 — KAZANIM YOLU ───────────────────────────────────────

describe('SALUTE — hak LFA\'dan kazanılır, satın alınamaz', () => {
  it('Y-S1: 0 LFA koşusu → 0 hak ve tanıklık REDDEDİLİR', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 0);

    const a = await getSaluteAllowance(GIVER, NOW);
    expect(a.lfaRunsToday).toBe(0);
    expect(a.earned).toBe(0);
    expect(a.remaining).toBe(0);

    await expect(saluteFeedEvent(GIVER, ev, NOW)).rejects.toMatchObject({ code: 'SALUTE_NO_QUOTA' });
    expect(await prisma.orderSalute.count()).toBe(0);
  });

  it('Y-S1: 1 LFA koşusu → 1 hak; tanıklık geçer ve kota düşer', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 1);

    const r = await saluteFeedEvent(GIVER, ev, NOW);
    expect(r.fresh).toBe(true);
    expect(r.salutes).toBe(1);
    expect(r.allowance.remaining).toBe(0);
    expect(r.allowance.spent).toBe(1);

    const ev2 = await makeFeedEvent('BUSHIDO', HERO, 'Primal drop');
    await expect(saluteFeedEvent(GIVER, ev2, NOW)).rejects.toMatchObject({ code: 'SALUTE_NO_QUOTA' });
    expect(await prisma.orderSalute.count()).toBe(1);
  });

  it('Y-S2: sınırsız altın kotayı BİR TANE bile artırmaz', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 0);
    await prisma.userItem.create({
      data: { userId: GIVER, itemId: goldItemId, quantity: 999_999_999, level: 0 },
    });

    const a = await getSaluteAllowance(GIVER, NOW);
    expect(a.earned).toBe(0);
    expect(a.remaining).toBe(0);
    await expect(saluteFeedEvent(GIVER, ev, NOW)).rejects.toMatchObject({ code: 'SALUTE_NO_QUOTA' });
  });

  it('Y-S3: 99 koşu bile tavanı aşamaz', async () => {
    await setLfaRunsToday(GIVER, 99);
    const a = await getSaluteAllowance(GIVER, NOW);
    expect(a.lfaRunsToday).toBe(99);
    expect(a.earned).toBe(SALUTE_DAILY_CAP);
    expect(a.remaining).toBe(SALUTE_DAILY_CAP);
  });
});

// ── Y-S4 · Y-S5 · Y-S6 — KAPILAR ────────────────────────────────────────────

describe('SALUTE — kapılar', () => {
  it('Y-S4: aynı ana ikinci dokunuş sayıyı da kotayı da oynatmaz (idempotent)', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 3);

    const first = await saluteFeedEvent(GIVER, ev, NOW);
    expect(first.fresh).toBe(true);
    expect(first.allowance.spent).toBe(1);

    const second = await saluteFeedEvent(GIVER, ev, NOW);
    expect(second.fresh).toBe(false);
    expect(second.salutes).toBe(1);
    expect(second.allowance.spent).toBe(1);
    expect(await prisma.orderSalute.count({ where: { feedEventId: ev } })).toBe(1);
  });

  it('Y-S5: kendi anına tanıklık REDDEDİLİR ve sayaç kımıldamaz', async () => {
    const mine = await makeFeedEvent('BUSHIDO', GIVER, 'my own 500-chain');
    await setLfaRunsToday(GIVER, 5);

    await expect(saluteFeedEvent(GIVER, mine, NOW)).rejects.toMatchObject({ code: 'SALUTE_SELF' });
    expect(await prisma.orderSalute.count()).toBe(0);
    const a = await getSaluteAllowance(GIVER, NOW);
    expect(a.spent).toBe(0);
  });

  it('Y-S6: başka tarikatın anı BULUNAMAZ (hiç olmayanla aynı cevap)', async () => {
    const foreign = await makeFeedEvent('TEMPEST', OUTSIDER, 'Ancient drop');
    await setLfaRunsToday(GIVER, 5);

    await expect(saluteFeedEvent(GIVER, foreign, NOW)).rejects.toMatchObject({ code: 'SALUTE_NOT_FOUND' });
    await expect(saluteFeedEvent(GIVER, 'yok-boyle-bir-an', NOW)).rejects.toMatchObject({
      code: 'SALUTE_NOT_FOUND',
    });
    expect(await prisma.orderSalute.count()).toBe(0);
  });
});

// ── Y-S7 · Y-S8 — ÖDÜL ──────────────────────────────────────────────────────

describe('SALUTE — ödül musluk değildir, tanık olunana gider', () => {
  it('Y-S7: ne verene ne alana altın/katkı puanı ÜRETİLMEZ', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 5);
    await prisma.userItem.create({ data: { userId: GIVER, itemId: goldItemId, quantity: 100, level: 0 } });
    await prisma.userItem.create({ data: { userId: HERO, itemId: goldItemId, quantity: 100, level: 0 } });

    const before = { giver: await goldOf(GIVER), hero: await goldOf(HERO) };
    await saluteFeedEvent(GIVER, ev, NOW);
    const after = { giver: await goldOf(GIVER), hero: await goldOf(HERO) };

    expect(after.giver).toBe(before.giver);
    expect(after.hero).toBe(before.hero);
    // Order katkı puanı da doğmaz — salute kolektif yarışa PARA/PUAN taşımaz.
    expect(await prisma.orderContribution.count()).toBe(0);
  });

  it('Y-S8: witnessed TANIK OLUNANIN sayacıdır, tanıklık edenin değil', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 5);
    await saluteFeedEvent(GIVER, ev, NOW);

    const heroView = await getSaluteFeed(HERO, NOW);
    const giverView = await getSaluteFeed(GIVER, NOW);

    expect(heroView.feed?.witnessed).toBe(1);
    expect(giverView.feed?.witnessed).toBe(0);

    const row = giverView.feed?.items.find(i => i.id === ev);
    expect(row?.salutes).toBe(1);
    expect(row?.saluted).toBe(true);
    expect(row?.mine).toBe(false);

    const ownRow = heroView.feed?.items.find(i => i.id === ev);
    expect(ownRow?.mine).toBe(true); // kendi anı → buton çıkmaz
    expect(ownRow?.saluted).toBe(false);
  });
});

// ── Y-S9 — KARANLIK ─────────────────────────────────────────────────────────

describe('SALUTE — karanlık (ORDERS_ENABLED)', () => {
  it('Y-S9: flag kapalıyken okuma available:false, yazma ORDERS_DARK', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, '120-chain');
    await setLfaRunsToday(GIVER, 5);
    await setOrdersFlag(false);

    const view = await getSaluteFeed(GIVER, NOW);
    expect(view.available).toBe(false);
    expect(view.feed).toBeUndefined();

    await expect(saluteFeedEvent(GIVER, ev, NOW)).rejects.toMatchObject({ code: 'ORDERS_DARK' });
    expect(await prisma.orderSalute.count()).toBe(0);
  });
});

// ── Y-S10 — SLOT KİLİDİ (koruma zamanlamaya bırakılmadı) ────────────────────

describe('SALUTE — günlük kota ŞEMAYLA kilitli', () => {
  it('Y-S10: aynı (kullanıcı, gün, slot) ikinci kez YAZILAMAZ', async () => {
    const ev1 = await makeFeedEvent('BUSHIDO', HERO, 'a');
    const ev2 = await makeFeedEvent('BUSHIDO', HERO, 'b');
    await setLfaRunsToday(GIVER, 5);

    await prisma.orderSalute.create({
      data: {
        feedEventId: ev1,
        fromUserId: GIVER,
        toUserId: HERO,
        order: 'BUSHIDO',
        dayKeyUtc: DAY_UTC,
        slot: 0,
      },
    });

    // AYNI slot, FARKLI an → veritabanı reddeder (kota aşımı yapısal olarak imkânsız)
    let code: string | undefined;
    try {
      await prisma.orderSalute.create({
        data: {
          feedEventId: ev2,
          fromUserId: GIVER,
          toUserId: HERO,
          order: 'BUSHIDO',
          dayKeyUtc: DAY_UTC,
          slot: 0,
        },
      });
    } catch (err) {
      code = (err as { code?: string }).code;
    }
    expect(code).toBe('P2002');
    expect(await prisma.orderSalute.count({ where: { fromUserId: GIVER } })).toBe(1);
  });

  // ═══ Y-S12 — SLOT SEÇİMİNİN SAF ÇEKİRDEĞİ ════════════════════════════
  //
  // ⚠ NİYE SAF ÇEKİRDEK SINANIYOR: eşzamanlılık dalı (çarpışma → tekrar)
  //   YALNIZ gerçek yarışta koşar ve izole süitte ÜRETİLEMEZ — `Promise.all`
  //   burada sıralanıyor ve kusuru SAKLIYOR. Kuralı saf bir fonksiyona
  //   çıkarmak, zamanlamaya bırakılmış bir korumayı ÖLÇÜLEBİLİR yapar
  //   ([[feedback_koruma_zamanlamaya_birakilmaz]]).
  describe('Y-S12: ilkBosSlot — kullanılmamış en küçük slot', () => {
    it('BOŞLUĞU bulur (sayım yanıltır)', () => {
      // İki satır var ama slot 0 BOŞ: sayımdan seçen kod 2'yi derdi.
      expect(ilkBosSlot([1, 2], 3)).toBe(0);
    });
    it('sırayla dolarken bir sonrakini verir', () => {
      expect(ilkBosSlot([0], 2)).toBe(1);
    });
    it('🔴 SINIR `earned` — kazanılmamış hak DAĞITILMAZ', () => {
      // Kota 2 doluysa üçüncü slot AÇILMAZ. `cap` (tavan) verilseydi 2
      // dönerdi ve oyuncu kazanmadığı hakkı kullanırdı — deploy kapısının
      // yakaladığı tam bu.
      expect(ilkBosSlot([0, 1], 2)).toBeNull();
      expect(ilkBosSlot([0, 1], 10)).toBe(2); // tavan verilseydi böyle olurdu
    });
    it('boş listede ilk slot', () => {
      expect(ilkBosSlot([], 2)).toBe(0);
    });
  });

  // ═══ Y-S11 — SLOT ÇEKİŞMESİ HAKKI YEMEZ (2026-09-12) ══════════════════
  //
  // 🔴 NASIL BULUNDU: deploy kapısında Y-S10 kırıldı (2 yerine 1 satır),
  //   izole koşumda 6/6 geçti. Dağılım ölçüldü — "bir kez geçti" bir dağılım
  //   değildir ([[feedback_flaky_test_is_signal]]).
  //
  // MEKANİZMA: `slot` bir SAYIMDAN seçiliyordu (`allowance.spent`). Eşzamanlı
  // istekler aynı sayıyı okur, aynı slot'a yazmaya çalışır, benzersizlik
  // kısıtı birini geçirir — ve kod ORADA VAZGEÇİYORDU. Kota 2 iken ikinci
  // hak HİÇ KULLANILMIYORDU: oyuncu hızlı dokunduğu için KENDİ kazandığı
  // hakkı kaybediyordu. Sessiz kayıp.
  //
  // ⚠ EŞZAMANLILIK TESTİ ZAMANLAMAYA BIRAKILMAZ ([[feedback_koruma_
  //   zamanlamaya_birakilmaz]]): `Promise.all` izole koşumda sıralanabiliyor
  //   ve kusuru SAKLIYOR. Bu test yarışın SONUCUNU deterministik kurar:
  //   slot 1 DOLU, slot 0 BOŞ. Sayımdan seçen kod `spent = 1` okur, DOLU
  //   slot 1'i dener, çarpar ve pes eder. Boş yerden seçen kod slot 0'ı
  //   bulur ve hakkı kullanır.
  it('Y-S11: slot BOŞLUĞU varken hak yenmez — boş slot bulunur', async () => {
    const ev = await makeFeedEvent('BUSHIDO', HERO, 'chain-bosluk');
    await setLfaRunsToday(GIVER, 2);

    // Slot 1 dolu, slot 0 BOŞ — sayımdan seçen kod dolu slot'u hedefler.
    const eskiEv = await makeFeedEvent('BUSHIDO', HERO, 'chain-onceki');
    await prisma.orderSalute.create({
      data: {
        feedEventId: eskiEv,
        fromUserId: GIVER,
        toUserId: HERO,
        order: 'BUSHIDO',
        dayKeyUtc: DAY_UTC,
        slot: 1,
      },
    });

    // 🔴 VAKUM: hak GERÇEKTEN duruyor mu — yoksa "yazıldı" iddiası kotanın
    //   zaten bitmiş olmasıyla da boşa çıkardı.
    const hak = await getSaluteAllowance(GIVER, NOW);
    expect(hak.remaining).toBeGreaterThan(0);

    const sonuc = await saluteFeedEvent(GIVER, ev, NOW);

    expect(sonuc.saluted).toBe(true);
    expect(sonuc.fresh).toBe(true);
    const satir = await prisma.orderSalute.findUnique({
      where: { feedEventId_fromUserId: { feedEventId: ev, fromUserId: GIVER } },
      select: { slot: true },
    });
    // ASIL İDDİA: boş olan slot 0 kullanıldı, hak yenmedi.
    expect(satir?.slot).toBe(0);
    expect(await prisma.orderSalute.count({ where: { fromUserId: GIVER } })).toBe(2);
  });

  it('Y-S10: eşzamanlı 5 tanıklık, kota 2 → tam olarak 2 satır', async () => {
    const events: string[] = [];
    for (let i = 0; i < 5; i++) events.push(await makeFeedEvent('BUSHIDO', HERO, `chain-${i}`));
    await setLfaRunsToday(GIVER, 2);

    const results = await Promise.allSettled(events.map(e => saluteFeedEvent(GIVER, e, NOW)));
    const ok = results.filter(r => r.status === 'fulfilled').length;
    const rows = await prisma.orderSalute.count({ where: { fromUserId: GIVER } });

    expect(rows).toBe(2);
    expect(ok).toBe(2);
    // Reddedilenler SESSİZ değil: her biri kendi kodunu taşır.
    const reddedilen = results
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map(r => (r.reason as HttpError).code);
    expect(reddedilen).toHaveLength(3);
    expect(reddedilen.every(c => c === 'SALUTE_NO_QUOTA' || c === 'SALUTE_RACE')).toBe(true);
  });
});
