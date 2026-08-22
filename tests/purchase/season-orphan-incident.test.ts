/**
 * YETİM SEZON PAKETİ — "para alındı, premium açılmadı" artık DEFTERE DÜŞER
 * (2026-08-22).
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `grantSeasonPremiumByPackKey`, anahtar `__premium_pass` biçimindeyken
 * eşleşen `SeasonDefinition` bulamazsa `logger.error` basıp `return`
 * ediyordu. Akış BAŞARIYLA devam ediyordu: bir satır önce
 * `purchase.pack.granted` "başarı" olarak basılmış, `Purchase` COMPLETED
 * yazılmış, `PurchaseIncident` defteri BOŞ. Yani `/admin/kpi` açık-borç
 * panosu 0 gösteriyor, destek talebinde eşleştirilecek satır yok, kaç
 * oyuncunun başına geldiği SAYILAMIYOR.
 *
 * Karşı emsal: `purchase.service.ts` defteri YALNIZ `catch (createError)`
 * dalında dolduruyor — defter SADECE throw yolunda yazılıyordu; bu dal
 * throw etmediği için hiç görünmüyordu.
 *
 * ═══ ÇİVİLENEN İDDİALAR ══════════════════════════════════════════════════
 *  1. Yetim `__premium_pass` → `PurchaseIncident` +1, `stage` =
 *     'season_orphan_packkey', `productRef` = packKey.
 *  2. KARŞI İDDİA (zorunlu): eşleşen sezon VARKEN aynı akış → defter
 *     DEĞİŞMEZ ve `premium` = true. (Her satın almada olay yazan bir kod da
 *     1. iddiada yeşil olurdu; ayıran şey budur.)
 *  3. Normal paket (`__premium_pass` DEĞİL) → sahte borç YAZILMAZ.
 *  4. Kayıt AYNI İŞLEMDE yazılır: dış `$transaction` geri alınırsa satır da
 *     gider. (`prisma.` yazılsaydı "olay var, satın alma yok" hayaleti
 *     kalırdı; bu iddia `tx.` → `prisma.` mutasyonunda KIZARIR.)
 *  5. `provider` UYDURULMAZ, `Purchase` satırından OKUNUR — bu yüzden
 *     senaryo bilerek GOOGLE ile kurulur: sabit 'APPLE' yazan kod kızarır.
 *  6. `/admin/kpi` panosu bu stage'i SAYAR **ve** satırı EŞLEŞTİRİLEBİLİR
 *     biçimde (transactionId + payloadJson) GÖSTERİR. Pano bir `stage`
 *     filtresi kazanırsa ya da detay listesi kalkarsa bu iddia kızarır.
 */
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import {
  grantSeasonPremiumByPackKey,
  SEASON_ORPHAN_PACKKEY_STAGE,
} from '../../src/features/season/season.service';
import { resetDatabase } from '../utils/resetDatabase';

const USER = 'u-orphan-season';
const YETIM_KEY = 'hayalet_sezon__premium_pass';
const GERCEK_KOD = 'S-ORPHAN-REAL';
const GERCEK_KEY = `${GERCEK_KOD}__premium_pass`;

let gercekSezonId = '';

/**
 * Üretim yolunun ŞEKLİNİ taklit eder: `_processPurchaseTransaction` önce
 * `tx.purchase.create` yapar, SONRA PACK dalında grant köprüsünü çağırır.
 * Nöbet sadakati: sıra bozulursa provider okuması da bozulur — o yüzden
 * burada da AYNI sıra kurulur.
 */
async function satinAlmaAkisi(
  transactionId: string,
  packKey: string,
  provider: 'APPLE' | 'GOOGLE',
  sonundaPatla = false,
) {
  return prisma.$transaction(async tx => {
    await tx.purchase.create({
      data: {
        userId: USER,
        provider,
        transactionId,
        originalTransactionId: `orig-${transactionId}`,
        status: 'COMPLETED',
        type: 'PACK',
        priceUsd: 9.99,
      },
    });
    await grantSeasonPremiumByPackKey(tx, USER, packKey, transactionId);
    if (sonundaPatla) throw new Error('grant sonrası kopma (rollback senaryosu)');
  });
}

beforeAll(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: USER,
      username: 'uorphanseason',
      email: 'u-orphan-season@cryptohighway.test',
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  const sezon = await prisma.seasonDefinition.create({
    data: {
      code: GERCEK_KOD,
      title: 'Orphan Control Season',
      status: 'ACTIVE',
      active: true,
      startsAt: new Date('2026-08-01T00:00:00Z'),
      endsAt: new Date('2026-12-31T00:00:00Z'),
      xpPerTier: 1000,
      maxTier: 10,
      premiumPackKey: GERCEK_KEY,
    },
  });
  gercekSezonId = sezon.id;
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('🔴 VAKUM KORUMASI — kapı kendi kurulumunu değil GERÇEĞİ ölçüyor', () => {
  it('kurulum GERÇEKTEN ayakta: kullanıcı + kontrol sezonu var, defter BOŞ başlıyor', async () => {
    // Bu olmadan aşağıdaki "defter değişmedi" iddiaları boş bir DB'de de
    // yeşil yanardı — `all([])` sınıfı sahte başarı.
    expect(gercekSezonId).toBeTruthy();
    expect(await prisma.user.count({ where: { id: USER } })).toBe(1);
    expect(
      await prisma.seasonDefinition.count({ where: { premiumPackKey: GERCEK_KEY } }),
    ).toBe(1);
    // Ve yetim anahtarın karşılığı GERÇEKTEN yok — senaryo kurulabiliyor.
    expect(
      await prisma.seasonDefinition.count({ where: { premiumPackKey: YETIM_KEY } }),
    ).toBe(0);
    expect(await prisma.purchaseIncident.count()).toBe(0);
  });

  it('sabit dize İTHAL EDİLDİ — yazan ile okuyan aynı `stage`i kullanıyor', () => {
    // Testin kendi dizesini yazması, kaynak dizeyi değiştiren bir mutasyonu
    // KAÇIRIRDI (iki dize sessizce ayrışır).
    expect(SEASON_ORPHAN_PACKKEY_STAGE).toBe('season_orphan_packkey');
  });
});

describe('YETİM packKey — borç deftere düşer', () => {
  it('🔴 1) yetim `__premium_pass` → PurchaseIncident +1, stage doğru, ürün eşleşiyor', async () => {
    const once = await prisma.purchaseIncident.count();
    await satinAlmaAkisi('tx-orphan-1', YETIM_KEY, 'GOOGLE');
    const sonra = await prisma.purchaseIncident.count();
    expect(sonra).toBe(once + 1);

    const kayit = await prisma.purchaseIncident.findFirstOrThrow({
      where: { transactionId: 'tx-orphan-1' },
    });
    expect(kayit.stage).toBe(SEASON_ORPHAN_PACKKEY_STAGE);
    expect(kayit.productRef).toBe(YETIM_KEY);
    expect(kayit.userId).toBe(USER);
    // AÇIK BİR BORÇ olarak doğar.
    expect(kayit.resolvedAt).toBeNull();
    // Telafi girdisi taşınıyor: ne verilecekti.
    expect(kayit.payloadJson).toMatchObject({
      grant: 'season_premium_pass',
      packKey: YETIM_KEY,
      providerResolved: true,
    });
    // İade eşleştirmesinin iki çapası.
    expect(kayit.originalTransactionId).toBe('orig-tx-orphan-1');
  });

  it('🔴 5) `provider` UYDURULMAZ, Purchase satırından OKUNUR (GOOGLE)', async () => {
    // Senaryo bilerek GOOGLE ile kuruldu: kod `provider`ı sabit 'APPLE'
    // yazsaydı bu iddia KIZARIRDI. "Bilinmeyeni bilinmiş gibi göstermek"
    // sınıfı bu depoda en pahalı hata sınıfıdır.
    const kayit = await prisma.purchaseIncident.findFirstOrThrow({
      where: { transactionId: 'tx-orphan-1' },
    });
    expect(kayit.provider).toBe('GOOGLE');
    expect(kayit.errorCode).toBe('SEASON_ORPHAN_PACKKEY');
  });

  it('🔴 2) KARŞI İDDİA: eşleşen sezon VARKEN defter DEĞİŞMEZ, premium AÇILIR', async () => {
    // Her satın almada olay yazan bozuk bir kod 1. iddiada da yeşil olurdu.
    // Ayırt eden tek şey budur.
    const once = await prisma.purchaseIncident.count();
    await satinAlmaAkisi('tx-real-1', GERCEK_KEY, 'APPLE');
    expect(await prisma.purchaseIncident.count()).toBe(once);

    const ilerleme = await prisma.userSeasonProgress.findUnique({
      where: { userId_seasonId: { userId: USER, seasonId: gercekSezonId } },
    });
    expect(ilerleme?.premium).toBe(true);
    expect(ilerleme?.premiumTxId).toBe('tx-real-1');
  });

  it('🔴 3) NORMAL paket (premium biçiminde değil) → sahte borç YAZILMAZ', async () => {
    const once = await prisma.purchaseIncident.count();
    await satinAlmaAkisi('tx-normal-1', 'starter_pack', 'APPLE');
    expect(await prisma.purchaseIncident.count()).toBe(once);
  });

  it('🔴 4) KAYIT AYNI İŞLEMDE: dış transaction geri alınırsa satır da GİDER', async () => {
    // `prisma.` (işlem DIŞI) yazılsaydı burada "olay var, satın alma yok"
    // hayalet satırı kalırdı — üstelik purchase.service'in kendi catch'i
    // AYRICA bir `grant_failed` yazacağı için aynı işlem İKİ kez
    // defterlenirdi. Bu iddia `tx.` → `prisma.` mutasyonunda KIZARIR.
    const once = await prisma.purchaseIncident.count();
    await expect(
      satinAlmaAkisi('tx-orphan-rollback', YETIM_KEY, 'APPLE', true),
    ).rejects.toThrow();
    expect(await prisma.purchaseIncident.count()).toBe(once);
    expect(
      await prisma.purchaseIncident.count({ where: { transactionId: 'tx-orphan-rollback' } }),
    ).toBe(0);
    // Ve gerçekten geri alındı: satın alma satırı da yok.
    expect(
      await prisma.purchase.count({ where: { transactionId: 'tx-orphan-rollback' } }),
    ).toBe(0);
  });
});

describe('🔴 6) PANO ÇIKTISI — sayar VE eşleştirilebilir gösterir', () => {
  it('/admin/kpi açık borcu sayar, stage kırılımına düşürür ve satırı GÖSTERİR', async () => {
    // ⚠ Bu kapı panonun KURULUMUNU değil ÇIKTISINI ölçer: gerçek HTTP ucu
    // gerçek secret'la çağrılır ve dönen gövde okunur.
    process.env.ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || 'test-secret';
    const res = await request(app)
      .get('/admin/kpi')
      .set('X-Admin-Secret', process.env.ADMIN_API_SECRET!);
    expect(res.status).toBe(200);

    const p = res.body.live.purchaseIncidents;
    expect(p.acik).toBe(1);
    // Yeni stage panonun kırılımına KENDİLİĞİNDEN düşer — sorgu `stage`e
    // göre daraltılırsa bu satır kızarır.
    expect(p.asamaSayaci[SEASON_ORPHAN_PACKKEY_STAGE]).toBe(1);
    expect(p.not).toContain('AÇIK BORÇ VAR');

    // …ve sayı EYLEME DÖNÜŞTÜRÜLEBİLİR: iade `transactionId` ile eşleşir,
    // telafi `payloadJson`dan okunur.
    expect(Array.isArray(p.acikKayitlar)).toBe(true);
    const satir = p.acikKayitlar.find(
      (k: { transactionId: string }) => k.transactionId === 'tx-orphan-1',
    );
    expect(satir).toBeDefined();
    expect(satir.stage).toBe(SEASON_ORPHAN_PACKKEY_STAGE);
    expect(satir.productRef).toBe(YETIM_KEY);
    expect(satir.originalTransactionId).toBe('orig-tx-orphan-1');
    expect(satir.payloadJson).toMatchObject({ packKey: YETIM_KEY });
    // Kırpma OLMADIĞI da söylenir — sessizce kesilen liste okuyanı yanıltır.
    expect(p.acikKayitGosterilmeyen).toBe(0);
  });

  it('ÇÖZÜLEN borç açık listeden DÜŞER — pano yalancı alarm basmaz', async () => {
    await prisma.purchaseIncident.updateMany({
      where: { transactionId: 'tx-orphan-1' },
      data: { resolvedAt: new Date(), resolutionNote: 'sezon seed edildi, premium elle açıldı' },
    });
    process.env.ADMIN_API_SECRET = process.env.ADMIN_API_SECRET || 'test-secret';
    const res = await request(app)
      .get('/admin/kpi')
      .set('X-Admin-Secret', process.env.ADMIN_API_SECRET!);
    const p = res.body.live.purchaseIncidents;
    expect(p.acik).toBe(0);
    expect(p.cozulmus).toBe(1);
    expect(p.acikKayitlar).toEqual([]);
    expect(p.asamaSayaci[SEASON_ORPHAN_PACKKEY_STAGE]).toBeUndefined();
  });
});
