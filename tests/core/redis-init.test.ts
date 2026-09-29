import net from 'net';

/**
 * initRedis: BAĞLANTI SORUNU SÜRECİ ÖLDÜRMEZ (2026-08-05 denetimi)
 *
 * Eski hâlde `initRedis` bağlantı hatasında `process.exit(1)` çağırıyordu. İki
 * sonucu vardı:
 *   1. `server.ts` içindeki "Redis yoksa degrade modda devam et" yolu — try/catch,
 *      üç `redisReady` dalı ve `/health` raporlaması dahil — ULAŞILAMAZ ölü koddu.
 *   2. PM2 `max_restarts: 10` + `min_uptime: 10s` ile yapılandırılmış; ardışık
 *      hızlı çöküşler process'i "errored" durumuna sokar ve PM2 bir daha
 *      başlatmaz. Redis birkaç dakika düşse API elle müdahaleye kadar ölü kalır
 *      — kayıt olamayan kullanıcı para da ödeyemez.
 *
 * Bu testlerin KANITLAMA BİÇİMİ dolaysızdır: `process.exit(1)` geri gelirse jest
 * süreci burada ÖLÜR ve koşum çöker. Yani testin "geçmesi" bile bir kanıttır.
 */
describe('initRedis: bağlantı sorunu süreci öldürmez, hatayı çağırana bırakır', () => {
  const ORIGINAL_REDIS_URL = process.env.REDIS_URL;
  const ORIGINAL_TIMEOUT = process.env.REDIS_CONNECT_TIMEOUT_MS;

  afterEach(() => {
    if (ORIGINAL_REDIS_URL === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = ORIGINAL_REDIS_URL;
    if (ORIGINAL_TIMEOUT === undefined) delete process.env.REDIS_CONNECT_TIMEOUT_MS;
    else process.env.REDIS_CONNECT_TIMEOUT_MS = ORIGINAL_TIMEOUT;
  });

  /**
   * Modülü İZOLE bir kayıt defterinde yükler: `redisClient` modül yükleme
   * anında `REDIS_URL` okuyarak kurulur, dolayısıyla URL'i değiştirip yeniden
   * yüklemek şart. Logger de sahtelenir; gerçek logger dosya taşıyıcıları açar
   * ve her izole yükleme jest'i ayakta tutan yeni bir handle bırakırdı.
   */
  const loadRedisModule = () => {
    let mod: typeof import('../../src/core/config/redis') | undefined;
    jest.isolateModules(() => {
      jest.doMock('../../src/core/config/logger', () => ({
        __esModule: true,
        default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
      }));
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      mod = require('../../src/core/config/redis');
    });
    return mod!;
  };

  const destroyQuietly = (client: { isOpen?: boolean; destroy?: () => void }) => {
    try {
      if (client?.isOpen && typeof client.destroy === 'function') client.destroy();
    } catch {
      // temizlik en iyi çabadır
    }
  };

  it('Redis kapalıyken HATA FIRLATIR (süreci sonlandırmaz)', async () => {
    // Kimsenin dinlemediği port: bağlantı anında reddedilir.
    process.env.REDIS_URL = 'redis://127.0.0.1:6399';
    // 2026-09-28: dev/test de yeniden bağlanıyor, yani `connect()` artık 1 ms'de
    // değil açılış süre sınırında reddeder; sınır kısaltılır ki test 10 sn beklemesin.
    process.env.REDIS_CONNECT_TIMEOUT_MS = '400';
    const mod = loadRedisModule();

    await expect(mod.initRedis()).rejects.toBeDefined();

    // KANIT: buraya gelebildiysek süreç hayatta. `process.exit(1)` geri gelseydi
    // jest koşumu bu satıra ULAŞAMAZDI.
    expect(typeof mod.initRedis).toBe('function');

    destroyQuietly(mod.default as never);
  });

  it('Redis erişilebilir ama cevap vermiyorsa SONSUZA KADAR beklemez', async () => {
    // Soketi kabul edip tek kelime etmeyen sunucu: üretimdeki "askıda kalma"
    // tablosunun birebir aynısı. Ölçüldü: bu koşulda `connect()` ne çözülür ne
    // reddedilir — zaman sınırı olmadan `bootstrap()` orada kalır ve API portu
    // hiç açmaz.
    // Açılan soketler tutulur: `server.close()` yalnızca AÇIK BAĞLANTI
    // KALMAYINCA tamamlanır; soketleri elle kapatmazsak temizlik askıda kalır.
    const sockets: net.Socket[] = [];
    const silentServer = net.createServer(socket => {
      // Kasıtlı olarak sessiz: tek bayt bile yazmaz.
      sockets.push(socket);
    });
    await new Promise<void>(resolve => silentServer.listen(0, '127.0.0.1', resolve));
    const port = (silentServer.address() as net.AddressInfo).port;

    process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
    process.env.REDIS_CONNECT_TIMEOUT_MS = '400';
    const mod = loadRedisModule();

    const startedAt = Date.now();
    await expect(mod.initRedis()).rejects.toThrow(/timed out/i);
    const elapsed = Date.now() - startedAt;

    // Sınırın hemen üstünde bir tavan: zaman sınırı gerçekten uygulanıyor mu?
    expect(elapsed).toBeLessThan(5000);

    destroyQuietly(mod.default as never);
    destroyQuietly(mod.subscriber as never);
    for (const socket of sockets) socket.destroy();
    await new Promise<void>(resolve => silentServer.close(() => resolve()));
  }, 20000);
});
