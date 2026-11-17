/**
 * X373 — ödül işçisinin `failed` kaydı: yeniden denenecek deneme `warn`, SON deneme `error`
 * ══════════════════════════════════════════════════════════════════════════
 * Görülen: gerçek yarışta (kampanya satırı henüz açılmamış) BullMQ her düşen
 * denemede `failed` yayar; işçi her birini `error` yazıyordu → beklenen bir
 * yeniden deneme beş hata satırı gibi okunuyordu.
 *
 * Gerçek BullMQ (test Redis db'si) + gerçek `RewardWorker`; yalnız kuyruk adı
 * bu dosyaya özel ve `handleRewardEvent` sahte (fırlatır). Hata sınıfı, deneme
 * sayısı ve bekleme işçide değişmez — burada işe özel küçük bekleme verilir ki
 * test saniyeler sürmesin.
 *  D1 — 3 denemeli iş: 2 `warn` (attemptsMade 1, 2) + 1 `error` (son).
 *  D2 — `UnrecoverableError`: ilk denemede tek `error`, `warn` yok.
 */
import { Queue, UnrecoverableError } from 'bullmq';

import { bullmqConnection } from '../../src/core/config/bullmq';
import logger from '../../src/core/config/logger';
import { handleRewardEvent } from '../../src/features/reward/reward.service';
import { RewardWorker } from '../../src/workers/reward.worker';

jest.mock('../../src/features/reward/reward.queue', () => ({
  REWARD_QUEUE_NAME: `x373-kayit-duzeyi-${process.pid}`,
}));
jest.mock('../../src/features/reward/reward.service', () => ({
  handleRewardEvent: jest.fn(),
}));

const KUYRUK = `x373-kayit-duzeyi-${process.pid}`;
let kuyruk: Queue;
let isci: RewardWorker;
let uyari: jest.SpyInstance;
let hataKaydi: jest.SpyInstance;

const bekle = (ms: number) => new Promise(r => setTimeout(r, ms));

async function sonaDek(id: string) {
  for (let i = 0; i < 200; i++) {
    const is = await kuyruk.getJob(id);
    if (is && (await is.getState()) === 'failed') {
      await bekle(100); // `failed` yayını moveToFailed'ın hemen ardından
      return;
    }
    await bekle(25);
  }
  throw new Error(`iş ${id} sona ermedi`);
}

const kayitlar = (spy: jest.SpyInstance, id: string) =>
  spy.mock.calls.filter(([m]) => typeof m === 'string' && m.startsWith(`[RewardWorker] job ${id} `));

beforeAll(async () => {
  kuyruk = new Queue(KUYRUK, { connection: bullmqConnection });
  isci = new RewardWorker();
  await isci.start();
});

afterAll(async () => {
  await isci.stop();
  await kuyruk.obliterate({ force: true });
  await kuyruk.close();
});

beforeEach(() => {
  uyari = jest.spyOn(logger, 'warn');
  hataKaydi = jest.spyOn(logger, 'error');
});

afterEach(() => {
  uyari.mockRestore();
  hataKaydi.mockRestore();
});

it('D1 — yeniden denenecek iki deneme warn, son deneme error', async () => {
  jest.mocked(handleRewardEvent).mockRejectedValue(new Error('User campaign not found yet, retrying...'));
  const is = await kuyruk.add(
    'reward-event',
    { type: 'ORDER_CREATED', userId: 'x373_d1' },
    { attempts: 3, backoff: { type: 'fixed', delay: 20 }, jobId: 'x373-d1' },
  );

  await sonaDek(is.id!);

  const w = kayitlar(uyari, is.id!);
  expect(w).toHaveLength(2);
  expect(w.map(([, meta]) => meta.attemptsMade)).toEqual([1, 2]);
  expect(w[0][1]).toEqual(expect.objectContaining({ attempts: 3 }));
  const e = kayitlar(hataKaydi, is.id!);
  expect(e).toHaveLength(1);
  expect(e[0][0]).toBe(`[RewardWorker] job ${is.id} failed`);
  expect(handleRewardEvent).toHaveBeenCalledTimes(3);
});

it('D2 — UnrecoverableError ilk denemede tek error, warn yok', async () => {
  jest.mocked(handleRewardEvent).mockReset();
  jest.mocked(handleRewardEvent).mockRejectedValue(new UnrecoverableError('USER_NOT_FOUND: x373_d2'));
  const is = await kuyruk.add(
    'reward-event',
    { type: 'USER_CREATED', userId: 'x373_d2' },
    { attempts: 3, backoff: { type: 'fixed', delay: 20 }, jobId: 'x373-d2' },
  );

  await sonaDek(is.id!);

  expect(kayitlar(uyari, is.id!)).toHaveLength(0);
  expect(kayitlar(hataKaydi, is.id!)).toHaveLength(1);
  expect(handleRewardEvent).toHaveBeenCalledTimes(1);
});
