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
 * #468 · ZAMANLI YENİDEN DENEME: kurulumu düşen iş (ör. bekçinin açık pozisyon
 * okuması geçici DB hatası verdi) yalnız `ready`yi BEKLEMEZ. Redis bağlı kalırsa
 * yeni `ready` gelmez ve bekçi bir sonraki Redis kopuşuna dek kapalı kalırdı
 * (para yolu: tasfiye). Artık Redis olayından BAĞIMSIZ bir zamanlayıcı turu
 * yeniden koşar: bekleme `ilkMs · 2^(n-1)`, üst sınır `ustMs` (n = ardışık
 * başarısız tur). Zamanlayıcı ile `ready` aynı anda tetiklense de tur TEKTİR
 * (`suren` + iş durumu `kuruluyor/kuruldu`): çift kurulum yok. Her iş
 * kurulunca zamanlayıcı temizlenir (kurulmuş iş bir daha düşmez, sayaç da büyümez). İş ayrıntısı
 * (`up/retrying/waiting/starting` + son hata zamanı) `/health`e süreç içinden
 * okunur (`hazirKurulumIsAyrintisi`).
 *
 * X219 ortak kapanış: `durdur()` dinleyiciyi söker ve zamanlayıcıyı temizler;
 * kapanıştan sonra gelen bir `ready` ya da zamanlayıcı hiçbir işi başlatmaz.
 */

export type HazirIstemci = {
  readonly isReady: boolean;
  readonly isOpen: boolean;
  on(olay: 'ready', fn: () => void): unknown;
  off(olay: 'ready', fn: () => void): unknown;
  connect(): Promise<unknown>;
};

/** `kur` `false` dönerse ya da atarsa iş kurulmamış sayılır; zamanlayıcı (#468) ya da sonraki `ready` yeniden dener. */
export type HazirIs = { ad: string; kur: () => Promise<boolean | void> };

export type HazirIsDurumu = 'bekliyor' | 'kuruluyor' | 'kuruldu';

type Gunluk = {
  info: (m: string) => unknown;
  warn: (m: string) => unknown;
  error: (m: string, meta?: Record<string, unknown>) => unknown;
};

/** `/health` için iş ayrıntısı (süreç içi, ağ yok). Hata METNİ basılmaz (bağlantı dizesi sızmasın), yalnız zamanı. */
export type HazirIsAyrintisi = {
  status: 'up' | 'retrying' | 'waiting' | 'starting';
  attempts: number;
  lastErrorAt: string | null;
  nextRetryAt: string | null;
};

export type HazirKurulum = {
  /** Bir kurulum turu — testte beklenebilsin diye dışarıda. */
  tur(): Promise<void>;
  durum(): Record<string, HazirIsDurumu>;
  ayrinti(ad: string): HazirIsAyrintisi | null;
  durdur(): void;
};

/** #468 geri çekilme: ilk bekleme ve üst sınır (ms). */
export type YenidenDeneme = { ilkMs: number; ustMs: number };
export const VARSAYILAN_YENIDEN_DENEME: YenidenDeneme = { ilkMs: 1_000, ustMs: 60_000 };

export function geriCekilmeMs(ardisikHata: number, a: YenidenDeneme = VARSAYILAN_YENIDEN_DENEME): number {
  const n = Math.max(1, ardisikHata);
  return Math.min(a.ustMs, a.ilkMs * 2 ** Math.min(n - 1, 30));
}

/** Süreçteki SON kurulum — `/health` buradan okur. Kurulum yoksa `null` (→ `unknown`). */
let sonKurulum: HazirKurulum | null = null;
export function hazirKurulumIsAyrintisi(ad: string): HazirIsAyrintisi | null {
  return sonKurulum ? sonKurulum.ayrinti(ad) : null;
}

export function redisHazirOluncaKur(a: {
  istemci: HazirIstemci;
  isler: HazirIs[];
  logger: Gunluk;
  yenidenDeneme?: YenidenDeneme;
}): HazirKurulum {
  const geri = a.yenidenDeneme ?? VARSAYILAN_YENIDEN_DENEME;
  const durumlar = new Map<string, HazirIsDurumu>(a.isler.map((i) => [i.ad, 'bekliyor']));
  const hatalar = new Map<string, { attempts: number; lastErrorAt: string }>();
  let durduruldu = false;
  let suren: Promise<void> | null = null;
  let zamanlayici: ReturnType<typeof setTimeout> | null = null;
  let sonrakiDenemeAt: string | null = null;
  let ardisikBasarisizTur = 0;

  function zamanlayiciyiTemizle() {
    if (zamanlayici) clearTimeout(zamanlayici);
    zamanlayici = null;
    sonrakiDenemeAt = null;
  }

  function hataYaz(ad: string) {
    const onceki = hatalar.get(ad);
    hatalar.set(ad, { attempts: (onceki?.attempts ?? 0) + 1, lastErrorAt: new Date().toISOString() });
  }

  async function turuKos(): Promise<boolean> {
    let dusen = false;
    for (const is of a.isler) {
      if (durduruldu || !a.istemci.isReady) return dusen;
      if (durumlar.get(is.ad) !== 'bekliyor') continue;
      durumlar.set(is.ad, 'kuruluyor');
      try {
        const sonuc = await is.kur();
        durumlar.set(is.ad, sonuc === false ? 'bekliyor' : 'kuruldu');
        if (sonuc === false) {
          dusen = true;
          hataYaz(is.ad);
          a.logger.error(`❌ [RedisHazir] ${is.ad} kurulamadı — zamanlı yeniden denenecek`);
        } else {
          hatalar.delete(is.ad);
          a.logger.info(`✅ [RedisHazir] ${is.ad} kuruldu`);
        }
      } catch (err) {
        durumlar.set(is.ad, 'bekliyor');
        dusen = true;
        hataYaz(is.ad);
        a.logger.error(`❌ [RedisHazir] ${is.ad} kurulamadı — zamanlı yeniden denenecek`, { err: String(err) });
      }
    }
    return dusen;
  }

  // #468: tur bitince — iş düştüyse Redis olayından BAĞIMSIZ geri çekilmeli
  // yeniden deneme kurulur; hepsi kurulduysa zamanlayıcı temizlenir. Redis hazır
  // değilse (düşen yok, bekleyen var) zamanlayıcı kurulmaz: `ready` tetikler.
  function turSonu(dusen: boolean) {
    if (durduruldu) return;
    const hepsiKuruldu = [...durumlar.values()].every((d) => d === 'kuruldu');
    if (hepsiKuruldu) {
      zamanlayiciyiTemizle();
      return;
    }
    if (!dusen) return;
    ardisikBasarisizTur += 1;
    const bekleme = geriCekilmeMs(ardisikBasarisizTur, geri);
    zamanlayiciyiTemizle();
    sonrakiDenemeAt = new Date(Date.now() + bekleme).toISOString();
    zamanlayici = setTimeout(() => {
      zamanlayici = null;
      sonrakiDenemeAt = null;
      void tur();
    }, bekleme);
    zamanlayici.unref?.();
    a.logger.warn(`⚠️ [RedisHazir] yeniden deneme ${bekleme} ms sonra (ardışık başarısız tur ${ardisikBasarisizTur})`);
  }

  // Aynı anda TEK tur: tur sürerken gelen `ready` ya da zamanlayıcı yeni tur
  // açmaz, süreni bekler. İşler böylece SIRAYLA kurulur (WS köprüsü önce, bekçi
  // sonra; ikisi aynı anda subscriber'a yüklenmez).
  function tur(): Promise<void> {
    if (suren) return suren;
    suren = turuKos()
      .then(turSonu)
      .finally(() => {
        suren = null;
      });
    return suren;
  }

  function ayrinti(ad: string): HazirIsAyrintisi | null {
    const d = durumlar.get(ad);
    if (!d) return null;
    const h = hatalar.get(ad);
    const temel = { attempts: h?.attempts ?? 0, lastErrorAt: h?.lastErrorAt ?? null };
    if (d === 'kuruldu') return { status: 'up', ...temel, nextRetryAt: null };
    if (d === 'kuruluyor') return { status: 'starting', ...temel, nextRetryAt: null };
    return h
      ? { status: 'retrying', ...temel, nextRetryAt: sonrakiDenemeAt }
      : { status: 'waiting', ...temel, nextRetryAt: null };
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

  const kurulum: HazirKurulum = {
    tur,
    durum: () => Object.fromEntries(durumlar),
    ayrinti,
    durdur: () => {
      durduruldu = true;
      zamanlayiciyiTemizle();
      a.istemci.off('ready', hazirDinleyici);
    },
  };
  sonKurulum = kurulum;
  return kurulum;
}
