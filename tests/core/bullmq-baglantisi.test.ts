/**
 * BullMQ bağlantısı: hangi Redis, hangi ad alanı (2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * ═══ ÖLÇÜLEN ═════════════════════════════════════════════════════════════
 * `bullmq.ts` yalnız `REDIS_HOST`/`REDIS_PORT` okuyordu (yoksa localhost:6379);
 * `redis.ts` ise `REDIS_URL` okuyor. `.env.example` ikisini "alternatif" diye
 * tanımlıyor, ama BullMQ `REDIS_URL`i hiç görmüyordu. Sonuç (lsof, redis-cli):
 * SK'nin dev sunucusu ve worker'ı kuyrukları 6379'a — başka hattın Redis'ine —
 * yazıyordu; SK'nin kendi Redis'i 6380. Aynı kuyruğa testler de yazıyordu ve
 * dev worker test olaylarını DEV veritabanında işliyordu (6379 başarısız
 * kümesindeki işlerin hepsi test fikstürü). Ayrıca analitik kuyruğu
 * `bullmqConnection`la (6379) üretip `redisOptions`la (6380) tüketiyordu.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 *  B1 — `REDIS_HOST` yoksa bağlantı `REDIS_URL`den türer (host · port ·
 *       parola · db · TLS).
 *  B2 — `REDIS_HOST` varsa bugünkü davranış AYNEN (host · port · parola).
 *  B3 — İkisi de yoksa bugünkü varsayılan: localhost:6379.
 *  B4 — Test ortamında BullMQ AYRI bir Redis db'sinde koşar: test olayı dev
 *       worker'ın dinlediği ad alanına düşemez.
 *  B5 — `REDIS_URL` hedefli kuyruklar (`bullmqUrlConnection`) bugünkü gibi
 *       URL'ye gider, test ayrımını onlar da taşır.
 *  B6 — `src`deki her BullMQ Queue/Worker bağlantısını `bullmq.ts`ten alır;
 *       satır içi ya da `redisOptions` bağlantısı test ayrımını atlar.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

type Baglanti = {
  host?: string;
  port?: number;
  password?: string;
  username?: string;
  db?: number;
  tls?: object;
};
type Modul = { bullmqConnection: Baglanti; bullmqUrlConnection?: Baglanti; BULLMQ_TEST_DB?: number };

const ANAHTARLAR = ['REDIS_HOST', 'REDIS_PORT', 'REDIS_PASSWORD', 'REDIS_URL', 'NODE_ENV'] as const;
const ESKI: Record<string, string | undefined> = {};
beforeAll(() => ANAHTARLAR.forEach((k) => (ESKI[k] = process.env[k])));
afterEach(() =>
  ANAHTARLAR.forEach((k) => {
    if (ESKI[k] === undefined) delete process.env[k];
    else process.env[k] = ESKI[k];
  }),
);

/** Modülü verilen ortamla, izole kayıt defterinde yükler. */
function yukle(env: Partial<Record<(typeof ANAHTARLAR)[number], string>>): Modul {
  ANAHTARLAR.forEach((k) => delete process.env[k]);
  Object.assign(process.env, env);
  let m: Modul | undefined;
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    m = require('../../src/core/config/bullmq') as Modul;
  });
  return m as Modul;
}

describe('BullMQ bağlantısı', () => {
  it('B1 — REDIS_HOST yok: REDIS_URL=redis://localhost:6380 → port 6380', () => {
    const { bullmqConnection: c } = yukle({ REDIS_URL: 'redis://localhost:6380', NODE_ENV: 'development' });
    expect(c.host).toBe('localhost');
    expect(c.port).toBe(6380);
  });

  it('B1 — URL parolası, kullanıcısı ve db numarası taşınır; rediss → TLS', () => {
    const { bullmqConnection: c } = yukle({
      REDIS_URL: 'rediss://kullanici:p%40rola@redis.example:6381/2',
      NODE_ENV: 'development',
    });
    expect(c).toMatchObject({ host: 'redis.example', port: 6381, username: 'kullanici', password: 'p@rola', db: 2 });
    expect(c.tls).toBeDefined();
  });

  it('B2 — REDIS_HOST verilince o (URL yok sayılır, bugünkü davranış)', () => {
    const { bullmqConnection: c } = yukle({
      REDIS_HOST: 'kuyruk.local',
      REDIS_PORT: '6390',
      REDIS_PASSWORD: 'x',
      REDIS_URL: 'redis://localhost:6380',
      NODE_ENV: 'development',
    });
    expect(c).toEqual({ host: 'kuyruk.local', port: 6390, password: 'x' });
  });

  it('B3 — ikisi de yok: localhost:6379 (bugünkü varsayılan)', () => {
    const { bullmqConnection: c } = yukle({ NODE_ENV: 'development' });
    expect(c.host).toBe('localhost');
    expect(c.port).toBe(6379);
  });

  it('B4 — test ortamında BullMQ ayrı db\'de (dev\'in db\'si değil)', () => {
    const dev = yukle({ REDIS_URL: 'redis://localhost:6380', NODE_ENV: 'development' }).bullmqConnection;
    const t = yukle({ REDIS_URL: 'redis://localhost:6380', NODE_ENV: 'test' });
    expect(t.BULLMQ_TEST_DB).toEqual(expect.any(Number));
    expect(t.bullmqConnection.db).toBe(t.BULLMQ_TEST_DB);
    expect(t.bullmqConnection.db).not.toBe(dev.db ?? 0);
    // REDIS_HOST yolunda da ayrım aynı
    const th = yukle({ REDIS_HOST: 'localhost', REDIS_PORT: '6380', NODE_ENV: 'test' });
    expect(th.bullmqConnection.db).toBe(t.BULLMQ_TEST_DB);
  });

  it('B5 — URL hedefli bağlantı: REDIS_HOST olsa da URL\'ye gider; testte ayrı db', () => {
    const d = yukle({ REDIS_HOST: 'kuyruk.local', REDIS_URL: 'redis://localhost:6380', NODE_ENV: 'development' });
    expect(d.bullmqUrlConnection).toMatchObject({ host: 'localhost', port: 6380 });
    const t = yukle({ REDIS_HOST: 'kuyruk.local', REDIS_URL: 'redis://localhost:6380', NODE_ENV: 'test' });
    expect(t.bullmqUrlConnection?.db).toBe(t.BULLMQ_TEST_DB);
  });
});

// ── B6 — kaynak taraması ────────────────────────────────────────────────────
function tsDosyalari(kok: string): string[] {
  const out: string[] = [];
  for (const ad of readdirSync(kok)) {
    const yol = join(kok, ad);
    if (statSync(yol).isDirectory()) out.push(...tsDosyalari(yol));
    else if (ad.endsWith('.ts')) out.push(yol);
  }
  return out;
}

describe('B6 — her BullMQ bağlantısı bullmq.ts\'ten', () => {
  const SRC = join(__dirname, '../../src');
  const KURUCU = /new (Queue|Worker|QueueEvents|FlowProducer)\b/;

  it('Queue/Worker kuran her dosya bağlantıyı bullmq.ts ihracından alır', () => {
    const ihlal: string[] = [];
    let kurucu = 0;
    for (const dosya of tsDosyalari(SRC)) {
      if (dosya.includes(`${join('src', 'content')}`)) continue;
      const kod = readFileSync(dosya, 'utf8');
      if (!KURUCU.test(kod) || !/from 'bullmq'/.test(kod)) continue;
      kurucu++;
      const baglantilar = [...kod.matchAll(/connection:\s*([A-Za-z_][\w.]*)/g)].map((m) => m[1]);
      const yerel = dosya.replace(join(__dirname, '../..') + '/', '');
      if (baglantilar.length === 0) ihlal.push(`${yerel}: connection yok`);
      for (const b of baglantilar) {
        if (b !== 'bullmqConnection' && b !== 'bullmqUrlConnection') ihlal.push(`${yerel}: connection: ${b}`);
      }
    }
    expect(kurucu).toBeGreaterThanOrEqual(8);
    expect(ihlal).toEqual([]);
  });
});
