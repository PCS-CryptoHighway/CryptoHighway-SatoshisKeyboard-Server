/**
 * §9b-2 · GÜNLÜK MEYDAN OKUMA — IDEMPOTENCY REDIS'TE YAŞIYORDU (2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `claimDailyReward` yarışı `SET NX` ile doğru kesiyordu — ama o anahtar
 * **tek KALICI kayıttı**. Kodun kendi yorumu bunu itiraf ediyordu:
 *     *"DB seviyesinde günlük idempotency yok"*
 *
 * Sonuçları:
 *   · Redis flush / eviction / kalıcılıksız restart ⇒ anahtar gider ⇒
 *     **aynı gün ikinci kez P1X ödenir**. Hiçbir test kırılmaz, hiçbir log
 *     kırmızı yanmaz — sessiz kaybın tam tanımı.
 *   · Ve `catch` dalı `del(key)` yapıyordu: transaction COMMIT olduktan
 *     sonra fırlayan bir hata (bağlantı kopması) parayı ödenmiş bırakıp
 *     claim'i serbest bırakırdı ⇒ dar ama gerçek bir çift ödeme yolu.
 *
 * ⇒ Grant artık ekonomi fasadından geçiyor: DB idempotency
 *   (`EconomyMutation.idempotencyKey @unique`) + denetim satırı + P1X
 *   invaryantı, üçü tek yerde.
 * ⚠ Fasadın `DAILY_CHALLENGE_REWARD` kind'ı ZATEN VARDI — bu yolun oraya
 *   bağlanması planlanmış ama hiç yapılmamıştı.
 * ⚠ Redis SÖKÜLMEDİ: hızlı yol olarak kalıyor. Değişen şey, GERÇEK kapının
 *   artık DB olması.
 *
 * ═══ BU SÜİT REDIS'İ KALICI OLARAK KAYIP TAKLİT EDER ════════════════════
 * `get` daima `null`, `set` daima `'OK'` (NX hep başarılı) — yani Redis
 * kapısı HİÇ tutmuyor. Geriye tek savunma DB kalıyor. Eski kodda ikinci
 * claim P1X'i İKİNCİ KEZ öderdi; testin ölçtüğü tam olarak budur.
 */
jest.mock('../../src/core/config/redis', () => ({
  __esModule: true,
  default: {
    // Redis "boş" — her seferinde yeni bir gün gibi davranır (flush sonrası).
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue('OK'),
    setEx: jest.fn(),
    del: jest.fn(),
    isOpen: false,
  },
  redisOptions: { url: 'redis://localhost:6379' },
  publisher: { publish: jest.fn().mockResolvedValue(1), setEx: jest.fn().mockResolvedValue('OK') },
  subscriber: { subscribe: jest.fn(), unsubscribe: jest.fn(), isOpen: false },
}));

import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { claimDailyReward, getUserChallengeStatus } from '../../src/features/daily-challenge/daily-challenge.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';

let USER = '';

const utcBugun = () => {
  const n = new Date();
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()));
};

async function bakiye(): Promise<string> {
  const core = await prisma.memoryCore.findUnique({ where: { userId: USER } });
  return core?.p1xBalance.toString() ?? '-1';
}

beforeAll(async () => {
  const t = Date.now();
  USER = `dcidem${t}`.slice(0, 20);
  // ⚠ Fikstür UYDURULMADI: `tests/daily-challenge/bugunku-zincir.test.ts` emsali.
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

  // Bugün eşiği GEÇMİŞ bir oyuncu — claim yolu gerçekten koşsun.
  const durum = await getUserChallengeStatus(USER);
  await prisma.userMissionProgress.upsert({
    where: { userId: USER },
    create: {
      userId: USER,
      currentChainCount: durum.targetChain + 10,
      dailyChainCount: durum.targetChain + 10,
      dailyChainDate: utcBugun(),
    },
    update: {
      currentChainCount: durum.targetChain + 10,
      dailyChainCount: durum.targetChain + 10,
      dailyChainDate: utcBugun(),
    },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('§9b-2 · claim idempotency DB’de', () => {
  it('🔴 VAKUM KORUMASI: ilk claim GERÇEKTEN ödüyor', async () => {
    // Bu olmadan "ikinci claim ödemedi" iddiası boşluğa bakar.
    const once = await bakiye();
    const r = await claimDailyReward(USER);
    expect({ basarili: r.success, odendiMi: (await bakiye()) !== once }).toEqual({
      basarili: true,
      odendiMi: true,
    });
    expect(r.rewardP1x).toBeGreaterThan(0);
  }, 90000);

  it('🔴 REDIS KAYBOLSA BİLE İKİNCİ CLAIM ÖDEMEZ (asıl iddia)', async () => {
    // Redis mock'u HER ZAMAN "anahtar yok" diyor ⇒ eski kodda bu çağrı
    // P1X'i İKİNCİ KEZ öderdi. Tek savunma DB idempotency'si.
    const once = await bakiye();
    const r = await claimDailyReward(USER);
    expect({
      basarili: r.success,
      zatenAlinmis: r.alreadyClaimed,
      odul: r.rewardP1x,
      bakiyeDegistiMi: (await bakiye()) !== once,
    }).toEqual({ basarili: false, zatenAlinmis: true, odul: 0, bakiyeDegistiMi: false });
  }, 90000);

  it('🔴 DEFTERDE TAM BİR SATIR — anahtar belirlenimli', async () => {
    const durum = await getUserChallengeStatus(USER);
    const satirlar = await prisma.economyMutation.findMany({
      where: { userId: USER, kind: 'DAILY_CHALLENGE_REWARD' },
      select: { idempotencyKey: true },
    });
    expect(satirlar.length).toBe(1);
    // Anahtar kullanıcı + UTC gün ⇒ aynı gün ikinci kez üretilemez.
    expect(satirlar[0].idempotencyKey).toBe(`daily-challenge:${USER}:${durum.date}`);
  }, 90000);
});

describe('YAPISAL: grant fasattan geçer', () => {
  it('🔴 `depositFunds` doğrudan çağrılmıyor, `applyMutationTx` çağrılıyor', () => {
    // Davranış testi bir senaryo ölçer; bu iddia YOLUN KENDİSİNİ çiviler.
    // Fasat baypas edilirse DB idempotency'si de denetim satırı da gider —
    // ve o hâl, Redis çalışırken testin göremeyeceği kadar sessiz olur.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/daily-challenge/daily-challenge.service.ts'),
      'utf-8',
    );
    const govde = kaynak
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(govde).toMatch(/applyMutationTx\(/);
    expect(govde).not.toMatch(/depositFunds\(/);
  });
});
