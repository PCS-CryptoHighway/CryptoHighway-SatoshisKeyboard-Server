/**
 * H2O PARA YOLU (M2 · S2-e, `M2-MIMARI-NOTU.md` §3.5 · §4.6 · §7 · §9 D9 D10)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  H1 — KAPALI DOĞAR: `SK_IAP_H2O_ENABLED` kapalıyken H2O TOPUP 410
 *       PRODUCT_NOT_DELIVERABLE (D1 sözleşmesi: ödeme öncesi, işlem kuyrukta
 *       yaşar); Purchase satırı doğmaz, H2O düşmez. VAKUM: aynı koşuda açınca 200.
 *  H2 — TESLİM: bayrak açık (şemsiye + allowUserIds) → 200 `delivered: true`,
 *       `UserItem(H2O).quantity` = amount × 100 (centi), köken PURCHASE,
 *       `EconomyMutation` kind SK_H2O_TOPUP · source IAP · itemsJson H2O,
 *       Purchase.type TOPUP; P1X DEĞİŞMEZ.
 *  H3 — IDEMPOTENT: aynı makbuz ikinci kez → 200 `delivered: false`, miktar aynı,
 *       tek mutasyon.
 *  H4 — KURTARMA: reinstall yolu (type ITEM + Apple ürün dizesi) H2O TOPUP
 *       olarak teslim eder (BUG-AVI 1 yolu H2O'yu da tanır).
 *  H5 — ITEM TERMINAL'E GİRMEZ: nakit H2O (PURCHASE) ilan edilemez; kazanılmış
 *       H2O (kit, EARNED) da ilan edilemez — para birimi kapısı (`para.rules`).
 *       Hediye ve takas aynı kapıyı sorar (kaynak çivisi).
 *  H6 — İADE: Apple iadesi H2O defterinden centi düşer, P1X'e dokunmaz; geri
 *       alma centi olarak geri yazar.
 *  H7 — SEED (KARAR 20): üç H2O ürünü `INACTIVE` doğar (ASC ürünü + bayrak
 *       açılana dek), fiyat haritasında 0,99 · 4,99 · 9,99; TopUp miktarı
 *       250 · 1.875 · 6.250 = aynı basamaktaki Gold ÷ 4 (Scroll Pack takas
 *       oranı); kur her basamakta yükselir, ölü basamak yok; seeder null
 *       miktarlı satırı hâlâ YARATMAZ (gelecekteki kararsız satır için).
 *  H8 — MİKTAR KODDA DEĞİL: purchase.service H2O adedini yalnız DB'deki
 *       `TopUp.amount`tan çevirir (`h2odanCenti(payload.amount…)`), sabit sayı yok.
 *
 * H1–H6'daki miktar (40 H2O) TEST FIXTURE'ıdır; gerçek kademe miktarları
 * `topup.seed.json`dadır (H7, `DERSLER.md` KARAR 20).
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { setSecureContext } from '../../src/core/config/context';
import { SK_IAP_H2O_BAYRAGI, SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { createStoreItem } from '../../src/features/store/item/store.item.service';
import { processAppleRefund, reverseRefund } from '../../src/features/refund/refund.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import {
  FIYATI_READERDA_SKULAR,
  USD_BY_APPLE_PRODUCT_ID,
} from '../../src/features/store-product/catalog-prices.config';
import { H2O_UNIT_SCALE, PARA_BIRIMI_ITEM_KODLARI, h2odanCenti } from '../../src/features/sk-cekirdek/para.rules';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.resolve(__dirname, '..', '..');
const H2O_ADET = 40; // fixture — gerçek kademe miktarları seed'de (H7)
const H2O_CENTI = H2O_ADET * H2O_UNIT_SCALE;
const SKU = 'com.test.h2o.tier1'; // fixture öneki (katalog nöbeti `com.cryptohighway.*` bakar)

let user: { idToken: string; localId: string };
let topupId = '';
let h2oItemId = '';

async function bayrak(key: string, enabled: boolean, payload?: unknown) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: (payload ?? null) as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: (payload ?? null) as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

const satinAl = (body: Record<string, unknown>) =>
  request(app).post('/purchases').set('Authorization', `Bearer ${user.idToken}`).send(body);

async function h2o(uid: string) {
  const r = await prisma.userItem.findMany({ where: { userId: uid, item: { itemCode: 'H2O' } } });
  return { toplam: r.reduce((n, x) => n + x.quantity, 0), satirlar: r };
}

async function p1x(uid: string): Promise<string | null> {
  const m = await prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } });
  return m ? m.p1xBalance.toString() : null;
}

const mutasyonlar = (uid: string) =>
  prisma.economyMutation.findMany({ where: { userId: uid, kind: 'SK_H2O_TOPUP' } });

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems(); // SK eşyaları (H2O dahil) buradan doğar
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');
  const item = await prisma.item.findUniqueOrThrow({ where: { itemCode: 'H2O' }, select: { id: true } });
  h2oItemId = item.id;

  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: SKU,
      googleProductId: SKU,
      productType: 'CONSUMABLE',
      managementName: 'H2O fixture',
      priceTier: 'READER',
      status: 'ACTIVE',
    },
  });
  const tu = await prisma.topUp.create({ data: { storeProductId: sp.id, currency: 'H2O', amount: H2O_ADET } });
  topupId = tu.id;
  await bayrak('ADS_ENABLED', false);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('H2O TOPUP — POST /purchases', () => {
  it('H1 · kapalı doğar: bayrak kapalıyken 410, Purchase yok, H2O yok — açınca 200 (vakum)', async () => {
    await bayrak(SK_KAPI_BAYRAGI, false);
    await bayrak(SK_IAP_H2O_BAYRAGI, false);
    const once = await h2o(user.localId);
    const r1 = await satinAl({ type: 'TOPUP', topupId, receipt: 'tx:h2o-kapali', provider: 'APPLE' });
    expect(r1.status).toBe(410);
    expect(r1.body.code ?? r1.body.errorCode ?? JSON.stringify(r1.body)).toContain('PRODUCT_NOT_DELIVERABLE');
    expect((await h2o(user.localId)).toplam).toBe(once.toplam);
    expect(await prisma.purchase.count({ where: { userId: user.localId } })).toBe(0);

    // Şemsiye açık, modül kapalı → yine 410.
    await bayrak(SK_KAPI_BAYRAGI, true);
    const r2 = await satinAl({ type: 'TOPUP', topupId, receipt: 'tx:h2o-kapali', provider: 'APPLE' });
    expect(r2.status).toBe(410);

    // Modül yalnız bu kullanıcıya (testçi yolu) → 200 (vakum kanıtı H2'de sürer).
    await bayrak(SK_IAP_H2O_BAYRAGI, false, { allowUserIds: [user.localId] });
    const r3 = await satinAl({ type: 'TOPUP', topupId, receipt: 'tx:h2o-kapali', provider: 'APPLE' });
    expect(r3.status).toBe(200);
  }, 30_000);

  it('H2 · teslim: centi H2O, köken PURCHASE, SK_H2O_TOPUP · IAP, P1X değişmez', async () => {
    const p1xOnce = await p1x(user.localId);
    const once = (await h2o(user.localId)).toplam;
    const r = await satinAl({ type: 'TOPUP', topupId, receipt: 'tx:h2o-teslim', provider: 'APPLE' });
    expect(r.status).toBe(200);
    expect(r.body.data?.delivered ?? r.body.delivered).toBe(true);
    expect(r.body.data?.type ?? r.body.type).toBe('TOPUP');

    const sonra = await h2o(user.localId);
    expect(sonra.toplam - once).toBe(H2O_CENTI);
    expect(H2O_CENTI).toBe(h2odanCenti(H2O_ADET));
    expect(sonra.satirlar.every((s) => s.origin === 'PURCHASE')).toBe(true);
    expect(await p1x(user.localId)).toBe(p1xOnce);

    const m = await mutasyonlar(user.localId);
    const son = m.find((x) => x.idempotencyKey === 'iap:APPLE:mock_tx:h2o-teslim');
    expect(son).toBeDefined();
    expect(son!.source).toBe('IAP');
    expect(son!.itemsJson).toEqual([{ itemCode: 'H2O', quantity: H2O_CENTI }]);
    expect(Number(son!.deltaP1x)).toBe(0);
  }, 30_000);

  it('H3 · idempotent: aynı makbuz → delivered:false, miktar ve mutasyon sayısı aynı', async () => {
    const once = (await h2o(user.localId)).toplam;
    const mOnce = (await mutasyonlar(user.localId)).length;
    const r = await satinAl({ type: 'TOPUP', topupId, receipt: 'tx:h2o-teslim', provider: 'APPLE' });
    expect(r.status).toBe(200);
    expect(r.body.data?.delivered ?? r.body.delivered).toBe(false);
    expect((await h2o(user.localId)).toplam).toBe(once);
    expect((await mutasyonlar(user.localId)).length).toBe(mOnce);
  }, 30_000);

  it('H4 · kurtarma yolu: type ITEM + Apple ürün dizesi → H2O TOPUP teslim', async () => {
    const once = (await h2o(user.localId)).toplam;
    const r = await satinAl({ type: 'ITEM', caravanItemId: SKU, receipt: 'tx:h2o-kurtarma', provider: 'APPLE' });
    expect(r.status).toBe(200);
    expect(r.body.data?.type ?? r.body.type).toBe('TOPUP');
    expect((await h2o(user.localId)).toplam - once).toBe(H2O_CENTI);
  }, 30_000);
});

describe('H5 · H2O Item Terminal\'e girmez (para birimi kapısı)', () => {
  const ctx = (uid: string) => ({ userId: uid, roles: ['USER'], permissions: ['storeItem/OWN_CREATE'] });

  it('nakit H2O (PURCHASE) ilan edilemez', async () => {
    const satir = await prisma.userItem.findFirstOrThrow({
      where: { userId: user.localId, itemId: h2oItemId, origin: 'PURCHASE' },
    });
    await expect(
      setSecureContext(ctx(user.localId), () =>
        createStoreItem({ userItemId: satir.id, sellerId: user.localId, price: '1', quantity: 1 }),
      ),
    ).rejects.toMatchObject({ statusCode: 400, message: 'Currency cannot be listed on the market' });
  });

  it('kazanılmış H2O (EARNED, kit emsali) de ilan edilemez — köken değil, para birimi', async () => {
    const ikinci = 'sk_h2o_earned_user_000000001';
    await prisma.user.create({
      data: {
        id: ikinci, username: 'skh2oearned', email: 'sk.h2o.earned@cryptohighway.com',
        identities: {}, provider: 'password', platform: 'IOS', status: 'ACTIVE',
      },
    });
    const satir = await prisma.$transaction((tx) =>
      addUserItemByCode(tx as never, ikinci, 'H2O', 4_000, 0, 'EARNED', 'UNKNOWN'),
    );
    expect(satir.origin).toBe('EARNED');
    await expect(
      setSecureContext(ctx(ikinci), () =>
        createStoreItem({ userItemId: satir.id, sellerId: ikinci, price: '1', quantity: 1 }),
      ),
    ).rejects.toMatchObject({ statusCode: 400, message: 'Currency cannot be listed on the market' });
  });

  it('hediye · takas · çift açma aynı listeden sorar (kaynak çivisi) ve liste GOLD + H2O', () => {
    expect([...PARA_BIRIMI_ITEM_KODLARI]).toEqual(['GOLD', 'H2O']);
    for (const rel of [
      'src/features/store/item/store.item.service.ts',
      'src/features/gift/gift.service.ts',
      'src/features/barter/barter.service.ts',
      'src/features/marketplace/pair/trade.pair.service.ts',
      'src/features/lfa/lfa.drop.ts',
    ]) {
      const kod = fs.readFileSync(path.join(KOK, rel), 'utf8');
      expect(kod).toMatch(/paraBirimiMi\(/);
    }
  });
});

describe('H6 · iade — H2O defterinden düşer, P1X\'e dokunmaz, geri alma centi yazar', () => {
  const OTX = '3000009999777101';

  it('Apple iadesi centi düşer; geri alma geri yazar', async () => {
    // Bu kullanıcıya AYRI bir teslim: iade edilecek satın alma tekil olsun.
    const r = await satinAl({ type: 'TOPUP', topupId, receipt: 'redownload:h2o-iade:h2o-iade', provider: 'APPLE' });
    expect(r.status).toBe(200);
    const purchaseId: string = r.body.data?.id ?? r.body.id;
    await prisma.purchase.update({ where: { id: purchaseId }, data: { originalTransactionId: OTX } });

    const once = (await h2o(user.localId)).toplam;
    const p1xOnce = await p1x(user.localId);
    const sonuc = await processAppleRefund(OTX, 'mock_rd_tx_h2o-iade');
    expect(sonuc).not.toBeNull();
    expect(sonuc!.type).toBe('TOPUP');
    expect((await h2o(user.localId)).toplam).toBe(once - H2O_CENTI);
    expect(await p1x(user.localId)).toBe(p1xOnce);
    expect((await prisma.purchase.findUniqueOrThrow({ where: { id: purchaseId } })).status).toBe('REFUNDED');

    const geri = await reverseRefund(purchaseId);
    expect(geri.reversed).toBe(true);
    expect((await h2o(user.localId)).toplam).toBe(once);
  }, 30_000);
});

describe('H7 · seed — KARAR 20 merdiveni, karanlık doğar', () => {
  const urunler = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed/storeproduct.seed.json'), 'utf8')) as Array<{
    id: string; appleProductId: string; status?: string; productType?: string;
  }>;
  const topuplar = JSON.parse(fs.readFileSync(path.join(KOK, 'src/seed/topup.seed.json'), 'utf8')) as Array<{
    id: string; currency: string; amount: number | null; storeProductId: string;
  }>;
  const pidById = new Map(urunler.map((u) => [u.id, u.appleProductId]));
  const basamak = (currency: string) =>
    topuplar
      .filter((t) => t.currency === currency)
      .map((t) => {
        const pid = pidById.get(t.storeProductId) as string;
        return { pid, amount: t.amount as number, usd: USD_BY_APPLE_PRODUCT_ID[pid] };
      })
      .sort((x, y) => x.usd - y.usd);

  it('üç H2O ürünü: CONSUMABLE · INACTIVE (açıkça) · fiyat haritasında 0,99 · 4,99 · 9,99', () => {
    const h2oUrunler = urunler.filter((u) => /h2o_tier_[123]$/.test(u.appleProductId));
    expect(h2oUrunler.map((u) => u.appleProductId)).toEqual([
      'com.cryptohighway.h2o_tier_1', 'com.cryptohighway.h2o_tier_2', 'com.cryptohighway.h2o_tier_3',
    ]);
    expect(h2oUrunler.map((u) => USD_BY_APPLE_PRODUCT_ID[u.appleProductId])).toEqual([0.99, 4.99, 9.99]);
    for (const u of h2oUrunler) {
      expect(u.status).toBe('INACTIVE');
      expect(u.productType).toBe('CONSUMABLE');
      expect(FIYATI_READERDA_SKULAR.has(u.appleProductId)).toBe(false);
    }
    expect(FIYATI_READERDA_SKULAR.size).toBe(0);
  });

  it('üç H2O TopUp satırı: 250 · 1.875 · 6.250 H2O', () => {
    const h2o = basamak('H2O');
    expect(h2o.map((b) => [b.pid, b.amount])).toEqual([
      ['com.cryptohighway.h2o_tier_1', 250],
      ['com.cryptohighway.h2o_tier_2', 1875],
      ['com.cryptohighway.h2o_tier_3', 6250],
    ]);
    // centi tamsayı kalır (H2O_UNIT_SCALE)
    for (const b of h2o) expect(Number.isInteger(h2odanCenti(b.amount))).toBe(true);
  });

  it('KARAR 20 kuralı: her basamakta H2O = aynı fiyattaki Gold ÷ 4 (Scroll Pack 120 Gold = 30 H2O)', () => {
    const gold = basamak('GOLD');
    const h2o = basamak('H2O');
    expect(gold.map((g) => g.usd)).toEqual(h2o.map((h) => h.usd));
    // Oran seed'e değil paket kuralına bağlı: iki yer ayrışırsa bu kırılır.
    const paketKod = fs.readFileSync(path.join(KOK, 'src/features/sk-klavye/packs.rules.ts'), 'utf8');
    const m = paketKod.match(/name: 'Scroll Pack'[\s\S]*?price: \{ gold: (\d+), h2o: (\d+)/);
    expect(m).not.toBeNull(); // vakum koruması: kural okunamadıysa kırmızı
    expect(Number(m?.[1]) / Number(m?.[2])).toBe(4);
    gold.forEach((g, i) => expect(h2o[i].amount * 4).toBe(g.amount));
  });

  it('merdiven: kur her basamakta yükselir, ölü basamak yok (Gold merdiveniyle aynı nöbet)', () => {
    const h2o = basamak('H2O');
    for (let i = 1; i < h2o.length; i += 1) {
      expect(h2o[i].amount / h2o[i].usd).toBeGreaterThan(h2o[i - 1].amount / h2o[i - 1].usd);
      const tekrar = Math.floor(h2o[i].usd / h2o[0].usd);
      expect(h2o[0].amount * tekrar).toBeLessThan(h2o[i].amount);
    }
  });

  it('GOLD satırları eskisi gibi sayı taşır — kural onları değiştirmedi', () => {
    expect(basamak('GOLD').map((g) => g.amount)).toEqual([1000, 7500, 25000]);
  });

  it('seeder null miktarlı satırı YARATMAZ (kaynak çivisi)', () => {
    const kod = fs.readFileSync(path.join(KOK, 'src/seed/start.ts'), 'utf8');
    const govde = kod.slice(kod.indexOf('async function seedTopUps'), kod.indexOf('await prisma.topUp.create'));
    expect(govde).toMatch(/topup\.amount === null/);
    expect(govde).toMatch(/continue;/);
  });

  it('H8 · purchase.service H2O adedini yalnız DB\'den çevirir — sabit miktar yok', () => {
    const kod = fs
      .readFileSync(path.join(KOK, 'src/features/purchase/purchase.service.ts'), 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[;,)\s])\/\/[^\n]*/g, '$1');
    expect(kod).toMatch(/h2odanCenti\(payload\.amount\.toNumber\(\)\)/);
    expect(kod).toMatch(/itemCode:\s*'H2O'/);
    expect(kod).toMatch(/kind:\s*'SK_H2O_TOPUP'/);
    expect(kod).not.toMatch(/h2odanCenti\(\s*\d/);
  });
});
