/**
 * SEZON AÇILIŞI — paket adımı + yerel kapı nöbeti (2026-09-25)
 *
 * `scripts/open-season-2.core.ts` sezonu ve premium paketini BİRLİKTE açar.
 * Çivilenen iddialar:
 *  1. YEREL KAPI: hedef tutmazsa HİÇBİR ŞEY yazılmaz (ALLOW_WRITE olsa bile).
 *     Karşı iddia: hedef tutunca aynı veride açılır (her koşumu kesen kapı da
 *     1'de yeşil olurdu).
 *  2. ÖN KONTROL YAZMAZ: write=false → paket de sezon da kapalı kalır, kalkan
 *     bu sezonun ölü butonunu hâlâ görür.
 *  3. GERÇEK KOŞUM: ikisi birlikte açılır, fiyat DEĞİŞMEZ, kalkanda bu sezonun
 *     ihlali 0.
 *  4. YARIM AÇILIŞ YOK: SKU yoksa / fiyat uyuşmazsa / sezon ENDED ise ne paket
 *     ne sezon açılır.
 *
 * Kapı testi ayrıca kendini korur: bağlandığı DB `_test` ile bitmiyorsa
 * dosya ilk iddiada düşer — geliştirme DB'sine asla yazmaz.
 */
import prisma from '../../src/core/config/db';
import { runStorefrontAudit } from '../../src/features/purchase/storefront-guard';
import { sezonAcilisi, yerelKapi, YEREL_HEDEF, type Hedef } from '../../scripts/open-season-2.core';

const GUN = 24 * 60 * 60 * 1000;
const KOD = 'gtest_acilis';
const PAKET = `${KOD}__premium_pass`;
const APPLE = 'com.test.gtest.acilis';
let testHedefi: Hedef;

async function temizle() {
  await prisma.seasonDefinition.deleteMany({ where: { code: { startsWith: 'gtest_' } } });
  await prisma.packDefinition.deleteMany({ where: { key: { startsWith: 'gtest_' } } });
  await prisma.storeProduct.deleteMany({ where: { appleProductId: { startsWith: 'com.test.gtest' } } });
}

/**
 * Yerel `season_launch_1`in ölçülen hâli: ACTIVE, pencere açık, active=false, paket pasif.
 * Takvim zincirinin öncülü de testin kendisidir (`gtest_acilis_onceki`, tam bitişik): kontrol en son biten sezonu
 * öncül sayar, test DB'si paralel süitlerle paylaşılır (Blok 398). Öncül başlangıca bitişik olduğu için daha önce
 * biten yabancı sezon onu geçemez; sonuç DB'nin geri kalanından bağımsızdır.
 */
async function kur(o: { sku?: boolean; skuFiyat?: number; status?: string } = {}) {
  const baslangic = new Date(Date.now() - 2 * GUN);
  if (o.sku !== false) {
    await prisma.storeProduct.create({
      data: {
        appleProductId: APPLE,
        googleProductId: `${APPLE}.g`,
        productType: 'NON_CONSUMABLE',
        status: 'ACTIVE',
        priceTier: '2',
        defaultPrice: o.skuFiyat ?? 4.99,
        managementName: PAKET,
      },
    });
  }
  await prisma.packDefinition.create({
    data: { key: PAKET, appleProductId: APPLE, googleProductId: `${APPLE}.g`, name: PAKET, priceUsd: 4.99, active: false },
  });
  await prisma.seasonDefinition.create({
    data: {
      code: `${KOD}_onceki`,
      title: `${KOD}_onceki`,
      status: 'ENDED',
      active: false,
      maxTier: 1,
      startsAt: new Date(baslangic.getTime() - 30 * GUN),
      endsAt: baslangic,
    },
  });
  const sezon = await prisma.seasonDefinition.create({
    data: {
      code: KOD,
      title: KOD,
      status: o.status ?? 'ACTIVE',
      active: false,
      maxTier: 2,
      startsAt: baslangic,
      endsAt: new Date(Date.now() + 28 * GUN),
      premiumPackKey: PAKET,
    },
  });
  await prisma.seasonRewardTier.createMany({
    data: [1, 2].flatMap(tier => [
      { seasonId: sezon.id, tier, track: 'FREE', deltaGold: 10 },
      { seasonId: sezon.id, tier, track: 'PREMIUM', deltaGold: 20 },
    ]),
  });
}

async function durum() {
  const [pack, sezon, sku] = await Promise.all([
    prisma.packDefinition.findUnique({ where: { key: PAKET } }),
    prisma.seasonDefinition.findUnique({ where: { code: KOD } }),
    prisma.storeProduct.findUnique({ where: { appleProductId: APPLE } }),
  ]);
  return { pack: pack!, sezon: sezon!, sku };
}

beforeAll(async () => {
  const [r] = await prisma.$queryRaw<{ port: number; db: string }[]>`
    SELECT inet_server_port() AS port, current_database() AS db`;
  testHedefi = { port: Number(r.port), db: r.db };
});
beforeEach(temizle);
afterAll(async () => {
  await temizle();
  await prisma.$disconnect();
});

describe('sezon açılışı — paket + sezon birlikte, yalnız yerel', () => {
  it('🔴 koruma: bu süit yalnız _test veritabanında koşar', () => {
    expect(testHedefi.db).toMatch(/_test$/);
  });

  it('1 · yerel kapı: varsayılan hedef (cryptohighway_sk) test DB\'sini REDDEDER, ALLOW_WRITE olsa da yazmaz', async () => {
    await kur();
    expect((await yerelKapi(YEREL_HEDEF)).gecti).toBe(false);

    const s = await sezonAcilisi({ seasonCode: KOD, write: true });
    expect(s.kod).toBe('YEREL_DEGIL');
    expect(s.yazilan).toEqual([]);
    const d = await durum();
    expect(d.pack.active).toBe(false);
    expect(d.sezon.active).toBe(false);
  }, 30000);

  it('1b · yerel kapı: port tutmazsa da reddeder', async () => {
    expect((await yerelKapi({ ...testHedefi, port: testHedefi.port + 1 })).gecti).toBe(false);
    expect((await yerelKapi(testHedefi)).gecti).toBe(true);
  }, 30000);

  it('2 · ön kontrol: tüm kontroller OK/AÇILACAK, hiçbir şey yazılmaz, kalkan ölü butonu hâlâ görür', async () => {
    await kur();
    const s = await sezonAcilisi({ seasonCode: KOD, write: false, hedef: testHedefi });

    expect(s.kod).toBe('ON_KONTROL_TEMIZ');
    expect(s.kontroller.filter(k => k.durum === 'EKSİK')).toEqual([]);
    expect(s.kontroller.find(k => k.ad === 'premium paket')!.durum).toBe('AÇILACAK');
    expect(s.kontroller.find(k => k.ad === 'açılış bayrağı')!.durum).toBe('AÇILACAK');
    expect(s.yazilan).toEqual([]);
    // Kalkanın C1.7-B kuralı: ACTIVE + pencere açık + active=false → ÖLÜ_BUTON.
    expect(s.sezonIhlalleri.some(v => v.surface === 'seasonWindow' && v.kind === 'ÖLÜ_BUTON')).toBe(true);

    const d = await durum();
    expect(d.pack.active).toBe(false);
    expect(d.sezon.active).toBe(false);
  }, 30000);

  it('2b · yabancı geçmiş sezon (paralel süitin satırı) varken ön kontrol yine temiz — takvim zinciri testin kendi öncülünü okur', async () => {
    // Blok 398: tam süitte başka süitler aynı test DB'sine geçmişte biten sezon yazar (ör. `bos-pack` 2026-10-01,
    // `season` 2026-08-01). Takvim zinciri kontrolü (`open-season-2.core.ts` §4) en son biten sezonu öncül sayar;
    // test öncülünü kendisi kurmazsa boşluk > 60 sn → EKSİK → ENGEL (2 ve 3 kırmızı, tek başına yeşil).
    await kur();
    await prisma.seasonDefinition.create({
      data: {
        code: 'gtest_yabanci_gecmis',
        title: 'gtest_yabanci_gecmis',
        status: 'ENDED',
        active: false,
        maxTier: 1,
        startsAt: new Date(Date.now() - 40 * GUN),
        endsAt: new Date(Date.now() - 10 * GUN),
      },
    });
    const s = await sezonAcilisi({ seasonCode: KOD, write: false, hedef: testHedefi });
    expect(s.kontroller.find(k => k.ad === 'takvim zinciri')!.durum).toBe('OK');
    expect(s.kod).toBe('ON_KONTROL_TEMIZ');
  }, 30000);

  it('3 · gerçek koşum: paket + sezon birlikte açılır, fiyat aynı, kalkanda bu sezonun ihlali 0', async () => {
    await kur();
    const s = await sezonAcilisi({ seasonCode: KOD, write: true, hedef: testHedefi });

    expect(s.kod).toBe('ACILDI');
    expect(s.yazilan).toEqual([
      `PackDefinition{${PAKET}}.active=true`,
      `SeasonDefinition{${KOD}}.active=true`,
    ]);
    const d = await durum();
    expect(d.pack.active).toBe(true);
    expect(d.sezon.active).toBe(true);
    expect(d.pack.priceUsd).toBe(4.99);
    expect(d.sku!.defaultPrice).toBe(4.99);
    expect(s.sezonIhlalleri).toEqual([]);

    // Bağımsız ölçüm: kalkanı betikten ayrı koş.
    const bagimsiz = (await runStorefrontAudit()).violations.filter(v => v.id === KOD || v.id === PAKET);
    expect(bagimsiz).toEqual([]);

    // İkinci koşum idempotent: yapılacak bir şey yok.
    const tekrar = await sezonAcilisi({ seasonCode: KOD, write: true, hedef: testHedefi });
    expect(tekrar.kod).toBe('ZATEN_ACIK');
    expect(tekrar.yazilan).toEqual([]);
  }, 30000);

  it.each([
    ['SKU yok', { sku: false }],
    ['fiyat uyuşmuyor', { skuFiyat: 5.99 }],
    ['sezon ENDED', { status: 'ENDED' }],
  ])('4 · yarım açılış yok: %s → ne paket ne sezon açılır', async (_ad, o) => {
    await kur(o);
    const s = await sezonAcilisi({ seasonCode: KOD, write: true, hedef: testHedefi });

    expect(s.kod).toBe('ENGEL');
    expect(s.yazilan).toEqual([]);
    const d = await durum();
    expect(d.pack.active).toBe(false);
    expect(d.sezon.active).toBe(false);
    if (d.sku) expect(d.sku.defaultPrice).toBe((o as { skuFiyat?: number }).skuFiyat ?? 4.99);
  }, 30000);
});
