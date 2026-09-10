/**
 * 🔴 GÜNLÜK HXP KOTASI GÖRÜNÜR OLDU — SESSİZ KAYBIN KAPATILMASI (2026-09-10)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `tickSeasonXp` içinde tek satır vardı ve o satır TAMAMEN SESSİZDİ:
 *
 *     const used = await prisma.seasonXpEvent.count({ … });
 *     if (used >= cfg.dailyCap) return;          // ← hiçbir yere söylenmiyor
 *
 * Sonuç: oyuncu 50. Omegatsu'dan sonra TAM AYNI emeği veriyor, **0 HXP**
 * alıyor ve bunu öğrenebileceği tek bir yüzey yok. Kaybedilen ödül değil,
 * o ödüle harcanan ZAMANDIR — `rewardEligible` (GEREK-1076) ile birebir
 * aynı sınıf kusur, yalnız orada "sonradan" söyleniyordu, burada HİÇ.
 *
 * ═══ VE KURAL İKİ YERDEYDİ ═══════════════════════════════════════════════
 * `HighwayPassView.hxpSources` aynı tabloyu (100/1 · 20/50 · 30/30 · 40/25 ·
 * 25/10) ELLE ikinci kez yazıyordu. İki kopya kaçınılmaz olarak iki gerçeğe
 * ayrışır; ayrıştığında hangisinin yalan söylediğini kimse göremez. Artık
 * tek kaynak `XP_CONFIG` — istemci HESAPLAMAZ, OKUR.
 *
 * ═══ BU DOSYANIN ÇİVİLEDİĞİ YASALAR ══════════════════════════════════════
 *   YASA-0  VAKUM       — kurulum gerçekten oldu (yoksa hepsi boşluğa yeşil)
 *   YASA-1  TEK KAYNAK  — kota tablosu XP_CONFIG'ten TÜRETİLİR, elle yazılmaz
 *   YASA-2  CANLI SAYAÇ — `used` gerçekten bugünkü olayları sayar
 *   YASA-3  DOLDU SÖYLENİR — cap dolunca `remaining:0` VE tick fiilen 0 öder
 *   YASA-4  KIRPMA GİZLEMEZ — ham sayı cap'i aşsa bile `remaining` negatif olmaz
 *   YASA-5  2× YALANI TAŞINMAZ — DOUBLE_YIELD açıkken `xp` fiilen ödeneni söyler
 *   YASA-6  ARŞİVDE KOTA YOK — HXP işlemeyen sezonda kota vaadi çizilmez
 *   YASA-7  GÜN SINIRI — dünkü olay bugünün kotasını yemez
 *
 * ⚠ EKONOMİ DEĞİŞMEDİ. Hiçbir cap, hiçbir XP değeri, hiçbir tick noktası
 * değişmedi. Bu iş yalnız VAR OLAN kuralın oyuncuya GÖRÜNEN yüzünü açar.
 */
import prisma from '../../src/core/config/db';
import {
  getSeasonHome,
  tickSeasonXp,
  XP_CONFIG,
  __resetDoubleYieldCache,
} from '../../src/features/season/season.service';
import { EFFORT_METRICS } from '../../src/features/season/effort-metrics.config';
import { toUtcMidnight } from '../../src/utils/time';
import redisClient from '../../src/core/config/redis';

const USER = 'kotaGorunurlukUser01';
const SEASON_CODE = 'kota_gorunurluk_season';
const DY_KOD = 'kota_gorunurluk_dy';
const XP_PER_TIER = 100;
const MAX_TIER = 5;
/** Sezon penceresinin TAM ORTASI — arşiv testi bunun dışına çıkar. */
const NOW = new Date('2027-03-15T12:00:00Z');
const DUN = new Date('2027-03-14T12:00:00Z');

let seasonId: string;

async function setSeasonFlag(enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key: 'SEASON_ENABLED' },
    update: { enabled, rolloutPercent: 100 },
    create: { key: 'SEASON_ENABLED', enabled, rolloutPercent: 100 },
  });
  await redisClient.del('feature-flags:all').catch(() => undefined);
}

/** `adet` kadar HAM olay yazar — tick'in tavan kapısının saydığı satırlar. */
async function olayYaz(metric: string, adet: number, ne: Date = NOW) {
  const dayKey = toUtcMidnight(ne);
  for (let i = 0; i < adet; i++) {
    await prisma.seasonXpEvent.create({
      data: {
        userId: USER,
        seasonId,
        metric,
        xp: 1,
        dayKeyUtc: dayKey,
        dedupeKey: `kota:${metric}:${dayKey.toISOString()}:${i}`,
      },
    });
  }
}

/** Kullanıcının sezon HXP'si — satır YOKSA 0 (beforeEach onu siliyor). */
async function xpOku(): Promise<number> {
  const p = await prisma.userSeasonProgress.findUnique({
    where: { userId_seasonId: { userId: USER, seasonId } },
  });
  return p?.xp ?? 0;
}

/** Home'dan tek metriğin kota satırı. */
async function kotaSatiri(metric: string, ne: Date = NOW) {
  const home = await getSeasonHome(USER, ne);
  return home.dailyQuota?.find(q => q.metric === metric);
}

async function seasonDurumu(status: string, active: boolean, endsAt: Date) {
  await prisma.seasonDefinition.update({
    where: { id: seasonId },
    data: { status, active, endsAt },
  });
}

let oncekiBayrak: boolean | null = null;

/**
 * ⚠ BU DOSYA `resetDatabase()` ÇAĞIRMAZ — KASITLI.
 *
 * Lokal test DB'si bu makinede AYNI ANDA birden fazla oturum tarafından
 * kullanılıyor ve global `TRUNCATE` ölçüldü: `[reset] YARIŞ: TRUNCATE kilit
 * alamadı (kod=57014)` ile 13/13 test düştü. Global reset yalnız kırılgan
 * değil, DÜŞMANCA: başka bir hattın verisini siler.
 *
 * Bunun yerine izolasyon KİMLİKLE kurulur: kendi kullanıcım, kendi sezon
 * kodum, kendi etkinlik kodum ve **2027 Mart** penceresi (diğer sezon
 * testleri GERÇEK `now` üzerinde sezon kuruyor — 2026-09 çakışırdı).
 */
/**
 * Fikstürü GARANTİLER — ve her testten önce yeniden garantiler.
 *
 * 🔴 NEDEN HER TESTTEN ÖNCE: aynı lokal DB'yi paylaşan BAŞKA bir oturum
 * `resetDatabase()` → global `TRUNCATE` koşuyor ve bu suite ORTASINDA
 * ölçüldü: 7 test geçti, sonra `seasonDefinition.update` → "No record was
 * found for an update" ile 6 test düştü. Yani düşüşün sebebi kod değil,
 * altımdan çekilen masaydı. Fikstür idempotent upsert olduğu için bir
 * TRUNCATE artık yalnız bir yeniden-kurulum maliyetidir, kırmızı değil.
 */
async function kurulumuGarantile(deneme = 0): Promise<void> {
  try {
    await kurulumuKur();
  } catch (err) {
    // 🔴 SEBEP BASILIR, YUTULMAZ. Paylaşılan DB'de başka bir oturumun
    // TRUNCATE'i fikstürün ORTASINA düşebiliyor (ölçüldü: `seasonRewardTier
    // .create` → FK/kayıt yok). Bu bir ÜRÜN kusuru değil, altımdan çekilen
    // masadır — ama sessizce yutulursa gerçek bir kurulum kusuruyla AYNI
    // görünür. Tek tekrar hakkı: ikincisi de düşerse KIRMIZI çıkar.
    if (deneme >= 1) throw err;
    // eslint-disable-next-line no-console
    console.warn('[kota-fikstur] yeniden kuruluyor — paylaşılan DB yarışı:', String(err).slice(0, 120));
    await kurulumuGarantile(deneme + 1);
  }
}

async function kurulumuKur() {
  await prisma.user.upsert({
    where: { id: USER },
    update: { status: 'ACTIVE', isVerified: true },
    create: {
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

  const PENCERE = {
    status: 'ACTIVE',
    active: true,
    startsAt: new Date('2027-03-01T00:00:00Z'),
    endsAt: new Date('2027-04-01T00:00:00Z'),
    xpPerTier: XP_PER_TIER,
    maxTier: MAX_TIER,
  };
  const season = await prisma.seasonDefinition.upsert({
    where: { code: SEASON_CODE },
    update: PENCERE,
    create: { code: SEASON_CODE, title: 'Kota Test Season', ...PENCERE },
  });
  seasonId = season.id;

  const tierSayisi = await prisma.seasonRewardTier.count({ where: { seasonId } });
  if (tierSayisi !== MAX_TIER) {
    await prisma.seasonRewardTier.deleteMany({ where: { seasonId } });
    await prisma.seasonRewardTier.createMany({
      data: Array.from({ length: MAX_TIER }, (_, i) => ({
        seasonId,
        tier: i + 1,
        track: 'FREE',
        deltaGold: 100,
        itemsJson: [],
        label: `FREE ${i + 1}`,
      })),
      skipDuplicates: true,
    });
  }
}

beforeAll(async () => {
  const mevcut = await prisma.featureFlag.findUnique({ where: { key: 'SEASON_ENABLED' } });
  oncekiBayrak = mevcut ? mevcut.enabled : null;
  await setSeasonFlag(true);
  await kurulumuGarantile();
}, 120000);

afterAll(async () => {
  await prisma.seasonXpEvent.deleteMany({ where: { userId: USER } });
  await prisma.liveEvent.deleteMany({ where: { code: DY_KOD } });
  await prisma.userSeasonProgress.deleteMany({ where: { userId: USER } });
  await prisma.seasonRewardTier.deleteMany({ where: { seasonId } });
  await prisma.seasonDefinition.deleteMany({ where: { code: SEASON_CODE } });
  if (oncekiBayrak !== null) await setSeasonFlag(oncekiBayrak);
  await prisma.$disconnect();
  await redisClient.quit().catch(() => undefined);
});

beforeEach(async () => {
  await setSeasonFlag(true);
  await kurulumuGarantile();
  await prisma.seasonXpEvent.deleteMany({ where: { userId: USER } });
  await prisma.userSeasonProgress.deleteMany({ where: { userId: USER } });
  await prisma.liveEvent.deleteMany({ where: { code: DY_KOD } });
  __resetDoubleYieldCache();
});
describe('YASA-0 — VAKUM: kurulum gerçekten oldu', () => {
  it('sezon açık, home available ve kota tablosu GELİYOR', async () => {
    // Bu dosyanın HER iddiası bu satıra dayanıyor. Sezon kurulmazsa
    // `dailyQuota` undefined döner ve `?.find()` her testte undefined
    // üretir; `toBeUndefined()` bekleyen bir iddia boşluğa yeşil yanardı
    // ([[feedback-vakum-basari]]: exit 0 yalan söyleyebilir).
    const home = await getSeasonHome(USER, NOW);
    expect(home.available).toBe(true);
    expect(Array.isArray(home.dailyQuota)).toBe(true);
    expect(home.dailyQuota).toHaveLength(EFFORT_METRICS.length);
    expect(EFFORT_METRICS.length).toBe(5); // sözlük daralırsa BURADA görünür
  });
});

describe('YASA-1 — TEK KAYNAK: kota tablosu XP_CONFIG tablosundan TÜRETİLİR', () => {
  it('metrik kümesi EFFORT_METRICS ile BİREBİR (5/5, eksik de fazla da yok)', async () => {
    const home = await getSeasonHome(USER, NOW);
    const gelen = (home.dailyQuota ?? []).map(q => q.metric).sort();
    expect(gelen).toEqual([...EFFORT_METRICS].sort());
  });

  it('🔴 her satırın cap/xp değeri XP_CONFIG ile AYNI — elle yazılmış sabit yok', async () => {
    const home = await getSeasonHome(USER, NOW);
    for (const metric of EFFORT_METRICS) {
      const satir = home.dailyQuota?.find(q => q.metric === metric);
      expect(satir).toBeDefined();
      // Elle yazılmış tek bir sabit (örn. hepsine `dailyCap: 50`) bu
      // döngüde 5 metrikten en az 4'ünü kırar.
      expect(satir!.dailyCap).toBe(XP_CONFIG[metric].dailyCap);
      expect(satir!.xp).toBe(XP_CONFIG[metric].xp); // DOUBLE_YIELD kapalı ⇒ 1×
    }
  });

  it('KONTROL — istemcinin ELLE yazdığı tablo bugün hâlâ bu sayıları söylüyor', () => {
    // iOS `hxpSources` bu beş çifti taşıyordu. Kopya sunucuya taşındı;
    // bu satır, taşınan değerlerin AYNI ekonomi olduğunun kanıtıdır
    // (bir ekonomi değişikliği DEĞİL, bir görünürlük işi).
    expect(XP_CONFIG.LOGIN).toEqual({ xp: 100, dailyCap: 1 });
    expect(XP_CONFIG.OMEGATSU_COMPLETE).toEqual({ xp: 20, dailyCap: 50 });
    expect(XP_CONFIG.LFA_DROP).toEqual({ xp: 30, dailyCap: 30 });
    expect(XP_CONFIG.TRADE_COMPLETE).toEqual({ xp: 40, dailyCap: 25 });
    expect(XP_CONFIG.FIGHTARENA_BOUT).toEqual({ xp: 25, dailyCap: 10 });
  });
});

describe('YASA-2 — CANLI SAYAÇ: `used` gerçekten bugünü sayar', () => {
  it('🔴 ÖNCE 0/50 → 38 olaydan SONRA 38/50 (kalan 12)', async () => {
    const once = await kotaSatiri('OMEGATSU_COMPLETE');
    expect(once).toMatchObject({ used: 0, remaining: 50, dailyCap: 50 });

    await olayYaz('OMEGATSU_COMPLETE', 38);

    const sonra = await kotaSatiri('OMEGATSU_COMPLETE');
    expect(sonra).toMatchObject({ used: 38, remaining: 12, dailyCap: 50 });
  });

  it('sayaç METRİĞE ÖZEL — bir metriğin olayı diğerinin kotasını yemez', async () => {
    await olayYaz('OMEGATSU_COMPLETE', 7);
    expect((await kotaSatiri('OMEGATSU_COMPLETE'))!.used).toBe(7);
    expect((await kotaSatiri('LFA_DROP'))!.used).toBe(0);
    expect((await kotaSatiri('LFA_DROP'))!.remaining).toBe(30);
  });
});

describe('YASA-3 — DOLDU SÖYLENİR: sessiz kayıp artık ÖLÇÜLEBİLİR', () => {
  it('🔴 cap dolunca remaining:0 VE tick fiilen 0 HXP öder (aynı an, aynı gerçek)', async () => {
    const cap = XP_CONFIG.LFA_DROP.dailyCap; // 30
    await olayYaz('LFA_DROP', cap);

    const satir = await kotaSatiri('LFA_DROP');
    expect(satir).toMatchObject({ used: cap, remaining: 0 });

    // Ve şimdi kusurun kendisi: oyuncu 31. drop'u kazanıyor.
    const oncekiXp = await xpOku();
    await tickSeasonXp(USER, 'LFA_DROP', 1, NOW);
    const sonrakiXp = await xpOku();

    // Emek verildi, HXP GELMEDİ — eskiden bu tamamen sessizdi.
    expect(sonrakiXp).toBe(oncekiXp);
    // Artık ekranda karşılığı VAR: remaining 0.
    expect((await kotaSatiri('LFA_DROP'))!.remaining).toBe(0);
  });

  it('KONTROL — kota DOLMAMIŞKEN tick gerçekten ÖDÜYOR (kapı her şeyi kesmiyor)', async () => {
    // Bu satır olmadan yukarıdaki test, "tick hiç çalışmıyor" hâliyle de
    // yeşil kalırdı ([[feedback-vakum-basari]]).
    const once = await xpOku();
    await tickSeasonXp(USER, 'LFA_DROP', 1, NOW);
    const sonra = await xpOku();
    expect(sonra - once).toBe(XP_CONFIG.LFA_DROP.xp);
    expect((await kotaSatiri('LFA_DROP'))!.used).toBe(1);
  });
});

describe('YASA-4 — KIRPMA REMAINING\'İ GİZLEMEZ', () => {
  it('🔴 ham sayı cap\'i AŞSA bile used=cap ve remaining=0 (negatif ASLA)', async () => {
    const cap = XP_CONFIG.FIGHTARENA_BOUT.dailyCap; // 10
    await olayYaz('FIGHTARENA_BOUT', cap + 3);

    const satir = await kotaSatiri('FIGHTARENA_BOUT');
    expect(satir!.used).toBe(cap); // 13 değil 10 — "13/10" oyuncuya bir şey anlatmaz
    expect(satir!.remaining).toBe(0); // -3 DEĞİL
    expect(satir!.remaining).toBeGreaterThanOrEqual(0);
  });
});

describe('YASA-5 — 2× YALANI TAŞINMAZ', () => {
  it('🔴 DOUBLE_YIELD açıkken `xp` fiilen ödeneni söyler (2×) + bayrak true', async () => {
    await prisma.liveEvent.create({
      data: {
        code: DY_KOD,
        title: 'DY',
        type: 'DOUBLE_YIELD',
        status: 'ACTIVE',
        active: true,
        startsAt: new Date('2027-03-01T00:00:00Z'),
        endsAt: new Date('2027-04-01T00:00:00Z'),
      },
    });
    __resetDoubleYieldCache();

    const home = await getSeasonHome(USER, NOW);
    expect(home.doubleYield).toBe(true);
    for (const metric of EFFORT_METRICS) {
      const satir = home.dailyQuota?.find(q => q.metric === metric);
      // Ham `XP_CONFIG.xp` göndermek, istemcinin elle yazdığı yalanı
      // sunucuya TAŞIMAK olurdu: tick 2× ödüyor, kart 1× diyordu.
      expect(satir!.xp).toBe(XP_CONFIG[metric].xp * 2);
    }
    // Cap bir KEZ sınırıdır — 2× onu değiştirmez.
    expect(home.dailyQuota?.find(q => q.metric === 'LFA_DROP')!.dailyCap).toBe(30);
  });

  it('KONTROL — DOUBLE_YIELD kapalıyken bayrak false ve xp 1×', async () => {
    const home = await getSeasonHome(USER, NOW);
    expect(home.doubleYield).toBe(false);
    expect(home.dailyQuota?.find(q => q.metric === 'LFA_DROP')!.xp).toBe(30);
  });
});

describe('YASA-7 — GÜN SINIRI: dünkü emek bugünün kotasını yemez', () => {
  it('🔴 dün yazılan 50 olay, bugünün `used` değerini 0 bırakır', async () => {
    await olayYaz('OMEGATSU_COMPLETE', 50, DUN);
    const bugun = await kotaSatiri('OMEGATSU_COMPLETE', NOW);
    expect(bugun).toMatchObject({ used: 0, remaining: 50 });

    // KONTROL — aynı satırlar DÜNÜN penceresinden bakınca DOLU görünür,
    // yani sorgu gerçekten `dayKeyUtc` üzerinden ayırıyor (satırlar var).
    const dun = await kotaSatiri('OMEGATSU_COMPLETE', DUN);
    expect(dun).toMatchObject({ used: 50, remaining: 0 });
  });
});

describe('YASA-6 — ARŞİVDE KOTA YOK', () => {
  it('🔴 bitmiş sezonda `dailyQuota` HİÇ gönderilmez (ölü vaat çizilmez)', async () => {
    // Arşiv modu: aktif sezon yok, ama toplanmamış kazanılmış ödül var.
    await prisma.userSeasonProgress.upsert({
      where: { userId_seasonId: { userId: USER, seasonId } },
      update: { xp: XP_PER_TIER * 2 },
      create: { userId: USER, seasonId, xp: XP_PER_TIER * 2 },
    });
    const SONRA = new Date('2027-04-05T12:00:00Z');
    await seasonDurumu('ENDED', false, new Date('2027-04-01T00:00:00Z'));

    const home = await getSeasonHome(USER, SONRA);
    // KONTROL — ekran gerçekten AÇIK (arşiv modu), yani `available:false`
    // yüzünden boşluğa yeşil yanmıyoruz.
    expect(home.available).toBe(true);
    expect(home.season?.archived).toBe(true);
    // Ve kota YOK: bitmiş sezonda HXP işlemez, "kalan 50" bir yalan olurdu.
    expect(home.dailyQuota).toBeUndefined();
    expect(home.doubleYield).toBeUndefined();
  });
});
