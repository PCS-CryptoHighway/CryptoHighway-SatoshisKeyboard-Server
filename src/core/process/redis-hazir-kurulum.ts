/**
 * #466 · REDIS HAZIR OLUNCA KURULUM — açılışta Redis yoksa abonelikler KAYBOLMAZ.
 *
 * 🔴 KUSUR NEYDİ (2026-11-22, yerel API): API Redis kapalıyken açıldı.
 * `server.ts` WS Redis aboneliklerini (`initializeRedisSubscriptionsForWs`) ve
 * LiquidationWatcher'ı `if (redisReady)` ile YALNIZ açılışta bir kez denedi,
 * atladı ve bir daha denemedi. Redis dakikalar sonra döndü; süreç ayaktaydı,
 * ama `PUBSUB NUMSUB market:price_update` = 0 → telefona canlı fiyat gitmedi
 * (4 coin ÇEVRİMDIŞI) ve tasfiye bekçisi kapalı kaldı.
 *
 * ŞİMDİ: her iş subscriber istemcisi HAZIR olduğu an kurulur — açılışta
 * hazırsa hemen, değilse ilk `ready` olayında. `ready` her yeniden bağlanmada
 * yine gelir; kurulmuş iş İKİNCİ kez kurulmaz (node-redis kurulmuş abonelikleri
 * yeniden bağlanmada kendisi yeniler — ikinci `subscribe` çift dinleyici, yani
 * telefona çift kare ve çift tasfiye denemesi demekti). Kurulumu düşen iş
 * (`false` döner ya da atar) bir sonraki `ready`de yeniden denenir.
 *
 * Açılışta ana istemci zaman aşımına düşerse `initRedis` subscriber'a hiç
 * `connect()` çağırmaz; o istemci kapalı kalır ve `ready` HİÇ gelmez. Bu yüzden
 * kapalı istemci burada arka planda bağlatılır (yeniden bağlanma stratejisi
 * `redis.ts`te: sınırsız deneme, sınırlı bekleme).
 *
 * X219 ortak kapanış: `durdur()` dinleyiciyi söker; kapanıştan sonra gelen bir
 * `ready` hiçbir işi başlatmaz.
 */

export type HazirIstemci = {
  readonly isReady: boolean;
  readonly isOpen: boolean;
  on(olay: 'ready', fn: () => void): unknown;
  off(olay: 'ready', fn: () => void): unknown;
  connect(): Promise<unknown>;
};

/** `kur` `false` dönerse ya da atarsa iş kurulmamış sayılır ve sonraki `ready`de yeniden denenir. */
export type HazirIs = { ad: string; kur: () => Promise<boolean | void> };

export type HazirIsDurumu = 'bekliyor' | 'kuruluyor' | 'kuruldu';

type Gunluk = {
  info: (m: string) => unknown;
  warn: (m: string) => unknown;
  error: (m: string, meta?: Record<string, unknown>) => unknown;
};

export type HazirKurulum = {
  /** Bir kurulum turu — testte beklenebilsin diye dışarıda. */
  tur(): Promise<void>;
  durum(): Record<string, HazirIsDurumu>;
  durdur(): void;
};

export function redisHazirOluncaKur(a: { istemci: HazirIstemci; isler: HazirIs[]; logger: Gunluk }): HazirKurulum {
  const durumlar = new Map<string, HazirIsDurumu>(a.isler.map((i) => [i.ad, 'bekliyor']));
  let durduruldu = false;
  let suren: Promise<void> | null = null;

  async function turuKos(): Promise<void> {
    for (const is of a.isler) {
      if (durduruldu || !a.istemci.isReady) return;
      if (durumlar.get(is.ad) !== 'bekliyor') continue;
      durumlar.set(is.ad, 'kuruluyor');
      try {
        const sonuc = await is.kur();
        durumlar.set(is.ad, sonuc === false ? 'bekliyor' : 'kuruldu');
        if (sonuc === false) a.logger.error(`❌ [RedisHazir] ${is.ad} kurulamadı — sonraki ready'de yeniden denenecek`);
        else a.logger.info(`✅ [RedisHazir] ${is.ad} kuruldu`);
      } catch (err) {
        durumlar.set(is.ad, 'bekliyor');
        a.logger.error(`❌ [RedisHazir] ${is.ad} kurulamadı — sonraki ready'de yeniden denenecek`, { err: String(err) });
      }
    }
  }

  // Aynı anda TEK tur: tur sürerken gelen `ready` yeni tur açmaz, süreni bekler.
  // İşler böylece SIRAYLA kurulur (WS köprüsü önce, bekçi sonra; ikisi aynı anda
  // subscriber'a yüklenmez). Turda düşen iş bir sonraki `ready`de denenir.
  function tur(): Promise<void> {
    if (suren) return suren;
    suren = turuKos().finally(() => {
      suren = null;
    });
    return suren;
  }

  const hazirDinleyici = () => {
    void tur();
  };
  a.istemci.on('ready', hazirDinleyici);

  if (a.istemci.isReady) {
    void tur();
  } else {
    const adlar = a.isler.map((i) => i.ad).join(', ');
    a.logger.warn(`⚠️ [RedisHazir] Redis subscriber hazır değil — ${adlar} Redis hazır olunca kendiliğinden kurulacak`);
    if (!a.istemci.isOpen) {
      a.istemci.connect().catch((err) => {
        a.logger.error('❌ [RedisHazir] subscriber connect() reddetti', { err: String(err) });
      });
    }
  }

  return {
    tur,
    durum: () => Object.fromEntries(durumlar),
    durdur: () => {
      durduruldu = true;
      a.istemci.off('ready', hazirDinleyici);
    },
  };
}
