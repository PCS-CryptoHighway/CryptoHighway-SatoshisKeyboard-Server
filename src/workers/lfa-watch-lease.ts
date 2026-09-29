import redisClient from "../core/config/redis";
import logger from "../core/config/logger";

type IsolatedClient = ReturnType<typeof redisClient.duplicate>;

/**
 * ÖMÜRLÜK WATCH BAĞLANTISI — çağrı başına DEĞİL.
 *
 * NEDEN VAR (2026-08-23, ölçülerek). `WATCH` bağlantı kapsamlıdır: MULTI/EXEC,
 * WATCH'ı yapan AYNI sokette çalışmak zorundadır. Bu yüzden LFA worker'ları
 * `redisClient.duplicate()` + `connect()` ile ayrı bir soket açıyordu — ama
 * bunu HER ÇAĞRIDA yapıyorlardı:
 *
 *   · lfa-fire.worker  → aktif ateş yükü olan KULLANICI BAŞINA, 100 ms'de bir.
 *     N=100 oyuncu → saniyede 1.000 TCP connect/disconnect.
 *   · lfa-decay.worker → decay eden KULLANICI BAŞINA, 500 ms'de bir. Combo'su
 *     5.000 olan TEK bir boştaki oyuncu, combo sıfırlanana kadar (1 puan/1,9 sn)
 *     saniyede 2 soket açtırır.
 *
 * Bu SESSİZ bir kaynak tükenmesidir: kapanan her soket 60 sn TIME_WAIT'te
 * bekler. Saniyede ~470 connect, varsayılan `ip_local_port_range` (~28.000)
 * penceresini doldurur ve süreç yeni bağlantı AÇAMAZ hâle gelir — belirtisi
 * "Redis yavaşladı" gibi görünür, sebebi görünmez.
 *
 * EMSAL: `core/config/redis.ts` içindeki `subscriber`. Orada da WATCH değil
 * ama AYRI bir sokete ihtiyaç var; çözüm bir kez `duplicate()`, bir kez
 * `connect()`, ömür boyu yeniden kullanmak. Buradaki tek fark, WATCH'ın
 * kiralanabilir olması gerektiği.
 *
 * ÜÇ ZORUNLU DAVRANIŞ (üçü de node-redis 5.9.0 kaynağından doğrulandı):
 *
 * 1) 'error' DİNLEYİCİSİ. `duplicate()` yalnız OPTIONS'ı taşır, DİNLEYİCİLERİ
 *    KOPYALAMAZ (`@redis/client/dist/lib/client/index.js` → `duplicate()`).
 *    İstemci soket hatasında `emit('error', …)` yapar; dinleyicisi olmayan bir
 *    EventEmitter'da 'error' SÜRECİ ÖLDÜRÜR. Eski koddaki her `duplicate()`
 *    dinleyicisizdi. `core/config/redis.ts` bunu subscriber için zaten
 *    yapıyor; burada da yapılır.
 *
 * 2) KİRA (tek kiracı). Bağlantı paylaşıldığı için iki iş AYNI ANDA WATCH
 *    edemez: WATCH kümesi bağlantı başınadır ve BİRİKİR; A'nın anahtarı
 *    izlenirken B WATCH ederse B'nin EXEC'i A yüzünden de iptal olur. Eski
 *    kodda bu KAZAEN güvenliydi (herkesin kendi soketi vardı). Kiracı varken
 *    gelen çağrı BEKLEMEZ, `unavailable` alır — bir sonraki tur (100/500 ms)
 *    zaten yeniden dener. Kuyruk yok, kilitlenme yok.
 *
 * 3) WATCH SIZINTISI TEMİZLİĞİ. Kira biterken sunucuda asılı kalmış bir WATCH
 *    varsa SONRAKİ kiracının EXEC'ini haksız yere iptal ettirir. `isWatching`
 *    bu deploy'da güvenilir bir göstergedir: `#watchEpoch` yalnız (a) EXEC
 *    gönderildiğinde — ki Redis o anda tüm WATCH'ları KENDİ temizler — ve
 *    (b) `dirtyWatch`/yeniden-bağlanma dallarında temizlenir; `setDirtyWatch`
 *    yalnız SENTINEL yolundan çağrılır (bu depoda sentinel yok), yeniden
 *    bağlanmada ise eski soketle birlikte sunucu tarafı WATCH da yok olur.
 *    Yani "sunucuda WATCH asılı" ⟹ `isWatching === true`. Mutlu yolda EK
 *    ROUND-TRIP YOKTUR.
 *
 * ⚠ Bu dosya LFA KURALLARINA DOKUNMAZ. Combo/decay/drop aritmetiği, 1,9 sn
 *   eşiği, 100 sn ateş ömrü, 0 tabanı — hepsi çağıranlarda ve DEĞİŞMEDİ.
 *   Değişen tek şey aynı sonucu üreten ERİŞİM biçimidir.
 */
export interface LFAWatchLease {
  /**
   * `fn`'i yeniden kullanılan WATCH bağlantısıyla çalıştırır.
   * Bağlantı meşgulse ya da kurulamıyorsa `fn` HİÇ çağrılmaz ve `unavailable`
   * döner — çağıran bu turu atlar.
   */
  run<T>(fn: (client: IsolatedClient) => Promise<T>, unavailable: T): Promise<T>;
  /** Ömür boyunca AÇILAN TCP bağlantısı sayısı. Kaynak-tükenmesi kapısının çapası. */
  readonly connectCount: number;
  /** Şu an bir kiracı var mı. Yeniden-giriş kapısının çapası. */
  readonly leased: boolean;
  /** Test/teardown — bağlantıyı kapatır. */
  close(): Promise<void>;
}

/**
 * Takılı kalmış bir kiranın bağlantıyı SONSUZA DEK kilitlemesini engeller.
 * Üretimde `reconnectStrategy` sabit 1000 ms'dir (sonsuz yeniden deneme);
 * 2026-09-28'den beri dev/test de sınırlı geri çekilmeyle sonsuz dener
 * (`core/config/redis.ts` › `devYenidenBaglanmaMs`). Bu yüzden HER ortamda
 * kopan bir soketin üzerindeki komut ÇÖZÜLMEYEBİLİR. O durumda kira
 * bırakılmazsa worker sessizce ölürdü.
 */
const DEFAULT_STUCK_MS = 30_000;

export const createLFAWatchLease = (
  label: string,
  stuckMs: number = DEFAULT_STUCK_MS,
): LFAWatchLease => {
  let client: IsolatedClient | null = null;
  let holder: symbol | null = null;
  let holderSince = 0;
  let connectCount = 0;

  /** Bağlantıyı ıskartaya çıkarır; bekleyen komutlar reddedilir. */
  const discard = () => {
    const dead = client;
    client = null;
    if (!dead) return;
    try {
      dead.destroy();
    } catch {
      // zaten kapalı — sorun değil
    }
  };

  const leaseHeld = (): boolean => {
    if (!holder) return false;
    if (Date.now() - holderSince >= stuckMs) {
      logger.error(
        `LFA watch lease (${label}) ${stuckMs}ms'den uzun süredir takılı — bağlantı ıskartaya çıkarıldı`,
      );
      discard();
      holder = null;
      return false;
    }
    return true;
  };

  const ensure = async (): Promise<IsolatedClient | null> => {
    if (client && client.isOpen) return client;
    if (client) discard();

    const next = redisClient.duplicate();
    // (1) — duplicate() dinleyicileri kopyalamaz; dinleyicisiz 'error' süreci öldürür.
    next.on("error", (err: unknown) => {
      logger.error(`❌ Redis (${label} watch) error: ${String(err)}`);
    });

    try {
      await next.connect();
    } catch (err) {
      logger.error(`LFA watch lease (${label}) connect failed:`, err);
      try {
        next.destroy();
      } catch {
        // bağlanamamış istemci — sorun değil
      }
      return null;
    }

    connectCount += 1;
    client = next;
    return client;
  };

  return {
    get connectCount() {
      return connectCount;
    },
    get leased() {
      return holder !== null;
    },

    async run<T>(fn: (c: IsolatedClient) => Promise<T>, unavailable: T): Promise<T> {
      // (2) — tek kiracı. Meşgulse BEKLEME; bu turu atla.
      if (leaseHeld()) {
        logger.debug(`LFA watch lease (${label}) meşgul — bu tur atlandı`);
        return unavailable;
      }

      const token = Symbol(label);
      holder = token;
      holderSince = Date.now();

      const leased = await ensure();
      if (!leased) {
        if (holder === token) holder = null;
        return unavailable;
      }

      try {
        return await fn(leased);
      } finally {
        // (3) — asılı WATCH SONRAKİ kiracının EXEC'ini iptal ettirir. Mutlu
        // yolda `isWatching` false'tur (EXEC sunucuda temizler) → ek RTT yok.
        try {
          if (leased.isWatching) await leased.unwatch();
        } catch {
          // temizleyemiyorsak bağlantıya güvenilmez — at, sıradaki yenisini kurar.
          discard();
        }
        if (holder === token) holder = null;
      }
    },

    async close() {
      const live = client;
      client = null;
      holder = null;
      if (!live) return;
      try {
        await live.close();
      } catch {
        try {
          live.destroy();
        } catch {
          // best-effort
        }
      }
    },
  };
};
