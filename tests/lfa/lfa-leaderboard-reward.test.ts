import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { __processLeaderboardRewardsForTest } from '../../src/workers/lfa-leaderboard-reward.worker';
import { resolvePeriodDates } from '../../src/utils/time';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * 🔴 LFA SIRALAMA ÖDÜLÜ — ÜÇ KUSUR TEK YERDEYDİ (2026-08-19, denetim 3/3 × 2)
 *
 * Bu worker LFA ödüllerinin **TEK** yolu: `scheduler.ts` LFA'yı DB tabanlı
 * servisin dışında bırakıyor (`if (board === 'lfa') continue;`). Yani o
 * servisin disiplini (dağıtım defteri · başarısız listesi · kısmi durum)
 * buraya hiç uğramamıştı.
 *
 * ── 1 · HATA YUTULUYORDU
 * `grantRewardItem` `Promise<void>` dönüyordu ve `catch` hatayı yutuyordu;
 * çağıran `rewarded++`ı KOŞULSUZ yapıyordu. 80 grant'ın 80'i de patlasa log
 * *"Daily rewards distributed to 80 players"* diyordu. **Log yalan söylüyordu.**
 *
 * ── 2 · KANIT YOK EDİLİYORDU
 * `redisClient.del(leaderboardKey)` her hâlükârda koşuyordu. Kimse ödül almasa
 * bile o günün sıralaması geri dönülemez biçimde siliniyor, ve bu yolda bir
 * defter kaydı da yazılmadığı için *"kim ne aldı"* sorusunun cevabı hiçbir
 * yerde kalmıyordu.
 *
 * ── 3 · İDEMPOTENT DEĞİLDİ
 * Tek "işlendi" işareti `del` çağrısının KENDİSİYDİ ve grant'lardan SONRA,
 * korumasız koşuyordu. Redis bir saniyeliğine düşerse zset dünkü üyeleri
 * taşımaya devam eder ve ertesi gece AYNI top-100'e İKİNCİ kez ödül verilir.
 * `userItem.upsert` + `increment: 1` her koşuda bir tane daha ekler; hiçbir
 * idempotency çapası (`applyMutationTx`/`idempotencyKey`) kullanılmıyordu.
 * PM2 bu süreci rutin yeniden başlatıyor (`max_memory_restart: '250M'`).
 *
 * ÇİVİLENEN: defter `del`den ÖNCE yazılır · sayaç GERÇEKLEŞENİ sayar ·
 * hiçbir şey teslim edilemediyse sıralama KORUNUR.
 */

const KEY = 'lfa:leaderboard:test-daily';
const SIMDI = new Date('2026-08-19T00:00:04.000Z');
const KAZANANLAR = ['lfaRw1', 'lfaRw2', 'lfaRw3'];

/**
 * Ödüllendirilebilir item — zorunlu alanlar ŞEMADAN okundu (`model Item`
 * sınırına kadar). İlk yazımda `imageUrl` ve `description` eksikti ve test
 * çalışma zamanında patladı: şemayı GÖZDEN geçirmek yetmiyor, sınırına kadar
 * OKUMAK gerekiyor.
 */
const odulItem = (kod: string, ad: string) => ({
  itemCode: kod,
  name: ad,
  imageUrl: `https://example.test/${kod}.png`,
  description: `${ad} — test reward item`,
  status: 'ACTIVE',
  consumable: false,
});

async function kullanici(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
}

/** Zset'i kurar — üye biçimi worker'ın beklediği gibi `…:<userId>`. */
async function siralamaKur(ids: string[]) {
  await redisClient.del(KEY);
  for (let i = 0; i < ids.length; i++) {
    await redisClient.zAdd(KEY, [{ score: 0, value: `${String(i).padStart(3, '0')}:${ids[i]}` }]);
  }
}

async function defterSatiri() {
  const { periodType, periodStart } = resolvePeriodDates(
    'DAILY',
    new Date(SIMDI.getTime() - 24 * 60 * 60 * 1000),
  );
  return prisma.leaderboardRewardDistribution.findUnique({
    where: {
      leaderboardId_periodType_periodStart: {
        leaderboardId: 'lfa',
        periodType,
        periodStart,
      },
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
  if (!redisClient.isOpen) await redisClient.connect();
  for (const id of KAZANANLAR) await kullanici(id);
}, 60000);

afterAll(async () => {
  // ⚠ Global teardown istemciyi ZATEN kapatıyor olabilir; kapalı istemciye
  // komut göndermek süiti "failed to run" yapıyordu — testler yeşilken.
  // Yeşil görünen bir sonucun altındaki hata, hatanın en pahalı biçimidir.
  if (redisClient.isOpen) await redisClient.del(KEY).catch(() => undefined);
});

beforeEach(async () => {
  await prisma.leaderboardRewardDistribution.deleteMany({ where: { leaderboardId: 'lfa' } });
  await prisma.userItem.deleteMany({ where: { userId: { in: KAZANANLAR } } });
});

describe('LFA sıralama ödülü — defter + idempotency + kanıt', () => {
  it('🔴 HİÇBİR ödül verilemezse SIRALAMA SİLİNMEZ ve dönem FAILED yazılır', async () => {
    // Gerçek başarısızlık yolu: katalogda ödüllendirilebilir item YOK
    // (`items.length === 0` → grant false döner). Eski kodda bu sessizdi,
    // sayaç yine de artıyor ve zset siliniyordu.
    await prisma.item.deleteMany({});
    await siralamaKur(KAZANANLAR);

    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(r.status).toBe('FAILED');
    expect(r.rewarded).toBe(0);
    expect(r.failed).toBe(KAZANANLAR.length);
    // 🔴 ASIL ÇİVİ: kanıt duruyor.
    expect(r.reset).toBe(false);
    expect(await redisClient.exists(KEY)).toBe(1);
    // Defter FAILED — yani bir sonraki koşu YENİDEN DENER.
    expect((await defterSatiri())?.status).toBe('FAILED');
  });

  it('🔴 AYNI DÖNEM İKİNCİ KEZ İŞLENMEZ — çift ödül engellenir', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({
      data: odulItem('LFA_RW_TEST', 'Rw Test'),
    });
    await siralamaKur(KAZANANLAR);

    const ilk = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
    expect(ilk.status).toBe('COMPLETED');
    expect(ilk.rewarded).toBe(KAZANANLAR.length);

    const adet1 = await prisma.userItem.aggregate({
      where: { userId: { in: KAZANANLAR } },
      _sum: { quantity: true },
    });
    expect(adet1._sum.quantity).toBe(KAZANANLAR.length);

    // `del` düşmüş gibi zset'i geri koy — eski kodun çift dağıtım senaryosu.
    await siralamaKur(KAZANANLAR);
    const ikinci = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(ikinci.status).toBe('SKIPPED');
    const adet2 = await prisma.userItem.aggregate({
      where: { userId: { in: KAZANANLAR } },
      _sum: { quantity: true },
    });
    // ESKİ HÂLDE BURASI 6 OLURDU (upsert increment her koşuda bir daha ekler).
    expect(adet2._sum.quantity).toBe(KAZANANLAR.length);
  });

  it('SAĞLAM turda defter COMPLETED + sıralama sıfırlanır (yanlış alarm yok)', async () => {
    await prisma.item.deleteMany({});
    await prisma.item.create({
      data: odulItem('LFA_RW_TEST2', 'Rw Test 2'),
    });
    await siralamaKur(KAZANANLAR);

    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);

    expect(r.status).toBe('COMPLETED');
    expect(r.reset).toBe(true);
    expect(await redisClient.exists(KEY)).toBe(0);
    const d = await defterSatiri();
    expect(d?.status).toBe('COMPLETED');
    // Defter KİMİN alamadığını da taşır — "kim ne aldı" sorusu cevaplanabilir.
    expect((d?.meta as any)?.rewarded).toBe(KAZANANLAR.length);
    expect((d?.meta as any)?.failedUserIds).toEqual([]);
  });

  it('BOŞ sıralamada defter yazılmaz, hiçbir şey silinmez', async () => {
    await redisClient.del(KEY);
    const r = await __processLeaderboardRewardsForTest(KEY, 'Daily', 'DAILY', SIMDI);
    expect(r.status).toBe('EMPTY');
    expect(await defterSatiri()).toBeNull();
  });
});
