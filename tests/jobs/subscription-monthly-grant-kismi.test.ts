/**
 * AYLIK GRANT CRON'U — KISMİ DAĞITIM ve JOB-KATMANI İDEMPOTENCY (2026-08-22).
 *
 * ═══ NEDEN VAR — İKİ DAR BOŞLUK, "sıfır test" DEĞİL ══════════════════════
 * `processMonthlySubscriptionGrants` artık testsiz DEĞİL: `cift-satir-tek-grant`
 * çift-satır kapısını, `grant-race` / `grant-summary` / `grant-actual-price`
 * servis katmanını çiviliyor. Bu dosya o süitin ÖLÇMEDİĞİ iki şeyi kapatır —
 * ikisi de planın *"para hareket ettiren her gözetimsiz iş"* kuralından:
 *
 *  (b) **BAŞARISIZLIKTA KISMİ DAĞITIM BIRAKMAZ.** Job her satırı
 *      `prisma.$transaction` içinde grant ediyor ve `catch` yalnız
 *      `cron:subscription.monthlyGrant.failed` yazıp DÖNGÜYE DEVAM ediyor.
 *      Koruma YAPISAL olarak duruyordu ama hiçbir test onu MUTASYONLA
 *      kanıtlamıyordu: throw enjeksiyonu tests/ altında 0 isabetti. Yani
 *      "transaction sarmalayıcısı" bir iddiaydı. Sarmalayıcı kaldırılsa
 *      oyuncu GOLD'u alır, `SubscriptionGrantLog` yazılmaz → **ertesi gün
 *      cron aynı ayı BİR KEZ DAHA öder.** Sessiz para yaratımı.
 *
 *  (c) **JOB-KATMANI PRE-CHECK'İ ÇİVİLENMEMİŞTİ.** Job, transaction'a
 *      girmeden önce `subscriptionGrantLog.findUnique({ grant_idempotency })`
 *      ile bakıp `skipped++/continue` yapıyor. Bu blok SİLİNSE servis
 *      katmanının kendi idempotency'si devreye girer, hiçbir çift kayıt
 *      oluşmaz ve **mevcut süit YEŞİL kalır** — kusur görünmez olur.
 *      Görünmez olan şey ucuz değildir: her satır için gereksiz bir
 *      advisory lock + transaction açılır ve `granted` sayacı ŞİŞER
 *      (hiçbir şey verilmediği hâlde "N grant verildi" raporlanır). Bir
 *      cron'un kendi raporu yalan söylüyorsa gözetim biter.
 *
 * ═══ VAKUM DERSİ — bu dosyanın kendi tuzağı ══════════════════════════════
 * "Yarım kaldı" ile "hiç başlamadı" AYNI ŞEKLE sahiptir: ikisinde de
 * kullanıcıda kayıt yok. Bu yüzden iki koruma var:
 *   1. İlk test spy KURULMADAN zemini ölçer — iki kullanıcı da grant ALIR.
 *   2. Patlama testinde throw, gerçek `grantTierRewards` çağrısı DÖNDÜKTEN
 *      sonra atılır ve o çağrının ÖZETİ yakalanır (`icerdekiOzet`). Özet
 *      doluysa yazımlar transaction İÇİNDE fiilen olmuştur; sonra da
 *      geri alınmıştır. Throw önce atılsaydı test rollback'i değil
 *      "hiç başlamadı"yı ölçerdi.
 *
 * ═══ SIRA ÖNEMLİ — "devam etti" iddiası ══════════════════════════════════
 * Job satırları `orderBy: id` ile geziyor. Patlayan satır SONUNCU olsaydı
 * "döngü devam etti" iddiası ölçülemezdi (job patlamadan sonra dursa da test
 * yeşil kalırdı). Bu yüzden iki satır yaratılıp **id'si KÜÇÜK olan** patlatılır:
 * sağlam satır patlamadan SONRA işlenir.
 *
 * ⚠ Bu dosya `resetDatabase()` ÇAĞIRMAZ. Seed'ler upsert/varlık-kontrollü,
 * iddialar ise kullanıcıya çapalı ya da "iki koşu arası fark" biçiminde;
 * yabancı satır varken de doğru ölçerler. Truncate etmemek aynı DB'yi
 * paylaşan diğer süitleri kırmamak için bilinçli bir tercihtir.
 */
import prisma from '../../src/core/config/db';
import logger from '../../src/core/config/logger';
import { processMonthlySubscriptionGrants } from '../../src/jobs/subscription-monthly-grant.job';
import * as grantService from '../../src/features/subscription/grant/subscription-grant.service';
import { seed } from '../seed/seed.start';
import { seedGames, seedCategories, seedItems, seedMasterItems } from '../../src/seed/start';

const EK = `kismi${Date.now()}`;
let planT1 = '';
let spId = '';

/** Grant çapası `startsAt` (`month-index.ts#grantAnchorOf`); monthIndex >= 1 için geçmiş. */
const GECMIS = new Date(Date.now() - 45 * 24 * 3600 * 1000);
const SIMDI = new Date();

/** Bu dosyanın yarattığı TÜM abonelik satırları — sayaç iddiaları buna dayanır. */
const benimSatirlarim: string[] = [];

/**
 * Patlatma testinde HANGİ kullanıcının düştüğü uuid sırasına bağlıdır (aşağıda
 * gerekçesi yazılı), o yüzden testler arası buradan taşınır. İlk yazımda telafi
 * testi sabit bir ad varsayıyordu — sıralama ters düştüğünde ölçtüğü şey
 * "düşen satır" değil rastgele bir satır olurdu.
 */
let patlayanKullanici = '';
let saglamKullanici = '';

async function kullaniciYap(ek: string): Promise<string> {
  const u = await prisma.user.create({
    data: {
      id: `${EK}${ek}`,
      email: `${EK}${ek}@t.local`,
      username: `${EK}${ek}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

async function satirYap(userId: string): Promise<string> {
  const s = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planT1,
      storeProductId: spId,
      platform: 'APPLE',
      status: 'ACTIVE',
      startsAt: GECMIS,
      expiresAt: null,
      originalTransactionId: `tx.${userId}`,
    } as any,
  });
  benimSatirlarim.push(s.id);
  return s.id;
}

/** O kullanıcının MONTHLY_RENEWAL kayıt sayısı. */
async function ayGrantSayisi(userId: string): Promise<number> {
  return prisma.subscriptionGrantLog.count({
    where: { userId, reason: 'MONTHLY_RENEWAL' },
  });
}

/**
 * EKONOMİ MUTASYONU — rollback'in gerçek kanıtı log satırı DEĞİL, GOLD'dur.
 * `SubscriptionGrantLog` yokluğu tek başına yeterli değil: yazım sırası
 * "önce içerik, sonra log" (`grantTierRewards` 3 → 4). Sarmalayıcı kalksaydı
 * tam da GOLD kalır, log kalmazdı — yani en pahalı hâl budur ve ayrıca ölçülür.
 */
async function goldMiktari(userId: string): Promise<number> {
  const gold = await prisma.item.findUnique({
    where: { itemCode: 'GOLD' },
    select: { id: true },
  });
  // Kurulum arızası ölçüm gibi görünmesin: GOLD yoksa "0 gold" doğru DEĞİL,
  // ANLAMSIZDIR. Sessiz sıfır yerine iş durur.
  if (!gold) throw new Error('kurulum arızalı: GOLD item yok — ölçüm anlamsız');
  const satirlar = await prisma.userItem.findMany({
    where: { userId, itemId: gold.id },
    select: { quantity: true },
  });
  return satirlar.reduce((t, r) => t + r.quantity, 0);
}

/** Tier 1 aylık grant `tier-grant.config.ts` → gold: 1_500. */
const T1_AYLIK_GOLD = 1_500;

beforeAll(async () => {
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();

  const role = await prisma.role.findFirstOrThrow({ where: { name: 'USER' } });

  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 0.99,
    } as any,
  });
  spId = sp.id;

  const p1 = await prisma.subscriptionPlan.create({
    data: { name: `Basic ${EK}`, duration: 'MONTHLY', roleToAssignId: role.id, tierLevel: 1 } as any,
  });
  planT1 = p1.id;
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('aylık grant cron — kısmi dağıtım bırakmaz', () => {
  it('🔴 VAKUM KORUMASI: spy YOKKEN iki kullanıcı da grant ALIR (zemin çalışıyor)', async () => {
    // Bu test olmadan sonraki testin "patlayan kullanıcıda hiçbir şey yok"
    // iddiası yalancıdır: cron hiç çalışmasa da aynı şekle sahip olurdu.
    const uA = await kullaniciYap('zemina');
    const uB = await kullaniciYap('zeminb');
    await satirYap(uA);
    await satirYap(uB);

    const r = await processMonthlySubscriptionGrants(SIMDI);

    expect(await ayGrantSayisi(uA)).toBe(1);
    expect(await ayGrantSayisi(uB)).toBe(1);
    // Ekonomi fiilen hareket etti — "log yazıldı ama içerik verilmedi" değil.
    expect(await goldMiktari(uA)).toBe(T1_AYLIK_GOLD);
    expect(await goldMiktari(uB)).toBe(T1_AYLIK_GOLD);
    // ⚠ `>=`: yabancı satır varsa sayaç şişebilir; iddia kullanıcıya çapalı
    // olanlarda, bu satır yalnız "sayaç da hareket etti"yi söyler.
    expect(r.granted).toBeGreaterThanOrEqual(2);
  }, 120000);

  it('🔴 BİR SATIR PATLARSA: o satır TAMAMEN geri alınır, diğerleri grant ALIR', async () => {
    const ikiz1 = await kullaniciYap('ikiz1');
    const ikiz2 = await kullaniciYap('ikiz2');
    const sub1 = await satirYap(ikiz1);
    const sub2 = await satirYap(ikiz2);

    // SIRA ÇİVİSİ — job `orderBy: id`. Patlayanı id'si KÜÇÜK olan yapıyoruz ki
    // sağlam satır patlamadan SONRA işlensin; "döngü devam etti" ancak böyle
    // ölçülebilir. (uuid rastgele; hangi kullanıcının patlayacağı buradan çıkar —
    // bu yüzden ad değil SIRA belirleyicidir ve sonuç modül düzeyine taşınır.)
    const [kucuk, buyuk] = [sub1, sub2].sort();
    const patlayanSub = kucuk;
    const patlayanUser = patlayanSub === sub1 ? ikiz1 : ikiz2;
    const saglamUser = buyuk === sub1 ? ikiz1 : ikiz2;
    patlayanKullanici = patlayanUser;
    saglamKullanici = saglamUser;

    const gercek = grantService.grantTierRewards;
    /** Transaction İÇİNDE, İLK YAZIMDAN SONRA oluşan özet — vakum kanıtı. */
    let icerdekiOzet: grantService.GrantSummary | null | undefined;
    let patlamaSayisi = 0;

    const spy = jest
      .spyOn(grantService, 'grantTierRewards')
      .mockImplementation(async (userId, tierLevel, ctx, tx) => {
        // ⚠ GERÇEK GRANT ÖNCE KOŞAR: GOLD + scroll + log satırı transaction
        // içinde fiilen yazılır. Throw'u buradan SONRA atmak şart — önce
        // atsaydık test rollback'i değil "hiç başlamadı"yı ölçerdi (vakum).
        const ozet = await gercek(userId, tierLevel, ctx, tx);
        if (ctx.subscriptionId === patlayanSub) {
          icerdekiOzet = ozet;
          patlamaSayisi++;
          throw new Error('enjekte: grant yazıldıktan SONRA düştü');
        }
        return ozet;
      });
    /**
     * ⚠ VAKUM (bu dosyada bizzat yaşandı): satırlar `logSpy.mock.calls`ten
     * OKUNAMAZ — `finally` içindeki `mockRestore()` çağrı kaydını da SİLER ve
     * geriye BOŞ LİSTE kalır. Boş liste "hiç loglanmadı" ile aynı şekle
     * sahiptir; ilk koşuda kapı tam bu yüzden yanlış KIRMIZI verdi. Satırlar
     * bu yüzden çağrı ANINDA dışarı yazılır.
     */
    const hataSatirlari: string[] = [];
    const logSpy = jest.spyOn(logger, 'error').mockImplementation(((...args: unknown[]) => {
      hataSatirlari.push(args.map(x => (typeof x === 'string' ? x : JSON.stringify(x))).join(' '));
      return logger;
    }) as never);

    let r: Awaited<ReturnType<typeof processMonthlySubscriptionGrants>>;
    try {
      // İş FIRLATMAMALI: bir satırın düşmesi cron'un tamamını düşüremez.
      r = await processMonthlySubscriptionGrants(SIMDI);
    } finally {
      spy.mockRestore();
      logSpy.mockRestore();
    }

    // ── VAKUM KAPISI: throw gerçekten YAZIMDAN SONRA atıldı mı?
    expect(patlamaSayisi).toBe(1);
    expect(icerdekiOzet).not.toBeNull();
    expect(icerdekiOzet?.gold).toBe(T1_AYLIK_GOLD); // içerik uygulanmıştı

    // ── ROLLBACK: patlayan satırda NE log NE ekonomi kaldı.
    expect(await ayGrantSayisi(patlayanUser)).toBe(0);
    expect(await goldMiktari(patlayanUser)).toBe(0);

    // ── DÖNGÜ DEVAM ETTİ: sonraki satır tam grant aldı.
    expect(await ayGrantSayisi(saglamUser)).toBe(1);
    expect(await goldMiktari(saglamUser)).toBe(T1_AYLIK_GOLD);
    expect(r!.granted).toBeGreaterThanOrEqual(1);

    // ── HATA GÖRÜNÜR: yutulan istisna log'a düşmeli, yoksa gözetim biter.
    const dusen = hataSatirlari.find(x => x.includes('cron:subscription.monthlyGrant.failed'));
    expect(dusen).toBeDefined();
    expect(dusen).toContain(patlayanSub);
  }, 120000);

  it('🔴 TELAFİ EDİLEBİLİR: düşen satır BİR SONRAKİ turda grant alır', async () => {
    // Kısmi dağıtım bırakmamak tek başına yetmez — kalıcı kayıp da olmamalı.
    // Patlayan kullanıcı önceki testte hiç grant almamıştı; bu tur almalı.
    expect(patlayanKullanici).not.toBe(''); // önceki test koşmadıysa ölçüm yok
    expect(await ayGrantSayisi(patlayanKullanici)).toBe(0); // zemin
    expect(await ayGrantSayisi(saglamKullanici)).toBe(1); // zemin

    await processMonthlySubscriptionGrants(SIMDI);

    expect(await ayGrantSayisi(patlayanKullanici)).toBe(1);
    expect(await ayGrantSayisi(saglamKullanici)).toBe(1); // ikinci ödeme YOK
  }, 120000);
});

describe('aylık grant cron — job-katmanı idempotency pre-check ÇİVİSİ', () => {
  it('🔴 İKİNCİ KOŞU HİÇBİR ŞEY GRANT ETMEZ — pre-check silinirse bu KIRILIR', async () => {
    // Zemini boşalt: bu koşudan sonra uygun HER satırın bu ay log'u vardır.
    const drenaj = await processMonthlySubscriptionGrants(SIMDI);
    expect(drenaj.scanned).toBeGreaterThanOrEqual(benimSatirlarim.length);

    const oncekiToplam = await prisma.subscriptionGrantLog.count({
      where: { reason: 'MONTHLY_RENEWAL' },
    });

    const r = await processMonthlySubscriptionGrants(SIMDI);

    // ── VAKUM KAPISI: `granted === 0` iddiası ancak satırlar GERÇEKTEN
    // tarandıysa bir şey söyler. Taranmamış bir dünyada 0 === 0 bedavadır.
    expect(r.scanned).toBeGreaterThanOrEqual(benimSatirlarim.length);

    // ── MUTASYON-DUYARLI ÇEKİRDEK: pre-check (`existing` + `continue`)
    // silinirse job her satır için transaction açar, servis katmanı sessizce
    // `null` döner ve job onu BAŞARILI SAYAR → `granted` satır sayısı kadar
    // olur, `skipped` çöker. Mevcut süit bu mutasyonda YEŞİL kalıyordu.
    expect(r.granted).toBe(0);
    expect(r.skipped).toBeGreaterThanOrEqual(benimSatirlarim.length);

    // ── Ve elbette: ikinci koşu tek bir satır bile yazmadı.
    const sonrakiToplam = await prisma.subscriptionGrantLog.count({
      where: { reason: 'MONTHLY_RENEWAL' },
    });
    expect(sonrakiToplam).toBe(oncekiToplam);
  }, 120000);
});
