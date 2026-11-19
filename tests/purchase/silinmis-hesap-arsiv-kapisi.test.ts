/**
 * i179 — SİLİNMİŞ HESABIN SATIN ALMASI YENİ HESAPTA YENİDEN VERİLMEZ
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * Hesap silinince `Purchase` satırları cascade ile gider ve `PurchaseArchive`e
 * yazılır (`user.service.ts` `deleteUser`). `purchase()` tekrar kontrolünü
 * yalnız `purchase` tablosunda yapıyordu — arşivi OKUYAN yoktu. `appAccountToken`
 * taşımayan işlemde (eski build · elle yeniden gönderilen makbuz) zincir:
 *     satın al → hesabı sil → yeni hesap → AYNI işlemi gönder → ürün YENİDEN verilir.
 * `@@unique(provider, transactionId)` bunu durdurmaz: silme o satırı götürdü.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Arşivde `(provider, transactionId)` varsa yeni hesaba 409
 *    `TRANSACTION_ALREADY_CLAIMED` — istemcinin ZATEN tanıdığı kod.
 * 2. 🔴 O 409 hiçbir şey teslim etmez: envanter aynı, ekonomi defteri aynı,
 *    yeni `Purchase` satırı yok. Tekrar gönderim de aynı cevabı alır.
 * 3. Kapı `(provider, transactionId)` ÇİFTİNE bakar: aynı kimlik BAŞKA
 *    sağlayıcıda arşivliyse normal teslim sürer.
 * 4. Arşivde izi olmayan taze işlem normal teslim edilir (regresyon).
 * 5. Kapının log satırı kişi kimliği TAŞIMAZ (arşiv kişisiz, log da öyle).
 *
 * Mock adaptör `tx:` önekli makbuzda DETERMİNİSTİK `transactionId` üretir ve
 * `appAccountToken` DÖNDÜRMEZ ⇒ ölçülen yol tam olarak jetonsuz
 * (`purchase.integrity.ownerUnbound`) yoldur.
 *
 * Silme, gerçek oyuncunun geçtiği yoldan: kullanıcı KENDİ bağlamıyla
 * (emsal `tests/user/purchase-archive.test.ts`).
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import { deleteUser } from '../../src/features/user/user.service';
import { setSecureContext } from '../../src/core/config/context';

type Oturum = { idToken: string; localId: string };

const PACK_APPLE_ID = 'com.cryptohighway.test.pack.i179';
const EK = `i179-${Date.now()}`;
const MAKBUZ_ESYA = `tx:${EK}-esya`;
const MAKBUZ_PAKET = `tx:${EK}-paket`;
// Mock adaptörün `tx:` yolunda ürettiği kimlik: `mock_<makbuz>`.
const ISLEM_ESYA = `mock_${MAKBUZ_ESYA}`;
const ISLEM_PAKET = `mock_${MAKBUZ_PAKET}`;

let silinecek: Oturum; // A — satın alır, sonra hesabını siler
let yeniHesap: Oturum; // B — aynı işlemi kendi hesabından gönderir

const esyaAl = (kim: Oturum, receipt: string) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${kim.idToken}`)
    .send({ type: 'ITEM', provider: 'APPLE', caravanItemId: 'caravan-item-001', receipt });

const paketAl = (kim: Oturum, receipt: string) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${kim.idToken}`)
    .send({ type: 'PACK', provider: 'APPLE', packProductId: PACK_APPLE_ID, receipt });

const kendiHesabiylaSil = (userId: string) =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] } as never, () =>
    deleteUser(userId),
  );

/** Bir hesabın teslimle değişebilecek her şeyi: envanter + ekonomi defteri + satın alma. */
const teslimIzi = async (userId: string) => {
  const esyalar = await prisma.userItem.findMany({
    where: { userId },
    orderBy: { id: 'asc' },
    select: { id: true, itemId: true, quantity: true, quantityE8: true },
  });
  return {
    esyalar: esyalar.map(e => ({ ...e, quantityE8: e.quantityE8?.toString() ?? null })),
    ekonomiKaydi: await prisma.economyMutation.count({ where: { userId } }),
    satinAlma: await prisma.purchase.count({ where: { userId } }),
  };
};

/**
 * 🔴 ARKADA KALAN YAZIM BİTMEDEN İLERLEME (iniş zinciri, 2026-11-19).
 *
 * Teslim edilen her PAKET, cevap döndükten SONRA süren bir yazım bırakır:
 * `purchase.service.ts` `void accrueVipPoints(…)` (ateşle-unut, kendi
 * `$transaction`ı). Süitin son DB işi böyle bir teslimse o işlem `afterAll`
 * `$disconnect()`ine yetişemez ve kapanmış motora düşer ⇒ 10/10 test yeşilken
 * süit "Engine is not yet connected" ile düşer. Aynı yazım A'nın silinmesiyle
 * de yarışır. Emsal kural: `tests/leverage/leverage.worker-flow.test.ts`
 * (arka plan işi `$disconnect`ten ÖNCE biter).
 *
 * `VipPointsLedger` satırı işlem COMMIT olunca görünür ⇒ satır göründüyse
 * arkada iş kalmamıştır. İddia DEĞİL, bekleme: VIP bu dosyanın ölçtüğü şey
 * değil; süre dolarsa (3 sn) o iş zaten bitmiş ya da düşmüştür.
 */
const vipYazimiBitsin = async (islem: string) => {
  const son = Date.now() + 3000;
  while (Date.now() < son) {
    const satir = await prisma.vipPointsLedger.findUnique({
      where: { source_refId: { source: 'PACK', refId: `APPLE:${islem}` } },
      select: { id: true },
    });
    if (satir) return;
    await new Promise(r => setTimeout(r, 25));
  }
};

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  silinecek = await signInTestUser('anotheruser@cryptohighway.com', 'Test1234!');
  yeniHesap = await signInTestUser('user@cryptohighway.com', 'Test1234!');

  const game = await prisma.game.findFirstOrThrow();
  const category = await prisma.category.findFirstOrThrow();
  await prisma.item.upsert({
    where: { itemCode: 'GOLD' },
    update: {},
    create: {
      name: 'Gold',
      itemCode: 'GOLD',
      imageUrl: 'https://placehold.co/200x200?text=GOLD',
      description: 'In-game currency (test)',
      status: 'ACTIVE',
      consumable: true,
      gameId: game.id,
      categoryId: category.id,
    },
  });
  await prisma.packDefinition.upsert({
    where: { key: 'test_i179' },
    update: { active: true, appleProductId: PACK_APPLE_ID },
    create: {
      key: 'test_i179',
      name: 'i179 Test Pack',
      appleProductId: PACK_APPLE_ID,
      googleProductId: `${PACK_APPLE_ID}.google`,
      active: true,
      gold: 100,
      itemsJson: [],
      priceUsd: 4.99,
    },
  });
}, 90000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('i179 · silinmiş hesabın satın alması yeni hesapta yeniden verilmez', () => {
  it('🔴 VAKUM KORUMASI: A iki işlemi GERÇEKTEN teslim alır, arşiv bu işlemler için boştur', async () => {
    // Bu olmadan aşağıdaki "B'ye teslim yok" iddiaları boşluğa bakar.
    const esya = await esyaAl(silinecek, MAKBUZ_ESYA);
    const paket = await paketAl(silinecek, MAKBUZ_PAKET);
    expect({
      esya: [esya.status, esya.body?.data?.delivered],
      paket: [paket.status, paket.body?.data?.delivered],
    }).toEqual({ esya: [200, true], paket: [200, true] });
    await vipYazimiBitsin(ISLEM_PAKET); // silmeyle yarışmasın

    const satirlar = await prisma.purchase.findMany({
      where: { userId: silinecek.localId },
      select: { provider: true, transactionId: true },
      orderBy: { transactionId: 'asc' },
    });
    expect(satirlar).toEqual(
      [
        { provider: 'APPLE', transactionId: ISLEM_ESYA },
        { provider: 'APPLE', transactionId: ISLEM_PAKET },
      ].sort((a, b) => a.transactionId.localeCompare(b.transactionId)),
    );
    expect(
      await prisma.purchaseArchive.count({
        where: { transactionId: { in: [ISLEM_ESYA, ISLEM_PAKET] } },
      }),
    ).toBe(0);
  }, 60000);

  it('🔴 ZEMİN: A hesabını KENDİ siler — User ve Purchase gider, iki işlem arşive düşer', async () => {
    await kendiHesabiylaSil(silinecek.localId);

    expect(await prisma.user.count({ where: { id: silinecek.localId } })).toBe(0);
    // `@@unique(provider, transactionId)` artık HİÇBİR ŞEYİ tutmuyor — açığın kendisi.
    expect(
      await prisma.purchase.count({
        where: { transactionId: { in: [ISLEM_ESYA, ISLEM_PAKET] } },
      }),
    ).toBe(0);
    const arsiv = await prisma.purchaseArchive.findMany({
      where: { transactionId: { in: [ISLEM_ESYA, ISLEM_PAKET] } },
      select: { provider: true, transactionId: true, reason: true },
      orderBy: { transactionId: 'asc' },
    });
    expect(arsiv).toEqual(
      [
        { provider: 'APPLE', transactionId: ISLEM_ESYA, reason: 'account_deleted' },
        { provider: 'APPLE', transactionId: ISLEM_PAKET, reason: 'account_deleted' },
      ].sort((a, b) => a.transactionId.localeCompare(b.transactionId)),
    );
  }, 60000);

  it('🔴 B aynı EŞYA işlemini gönderir: 409 TRANSACTION_ALREADY_CLAIMED, hiçbir teslim yok', async () => {
    const once = await teslimIzi(yeniHesap.localId);

    const res = await esyaAl(yeniHesap, MAKBUZ_ESYA);

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('TRANSACTION_ALREADY_CLAIMED');
    expect(await teslimIzi(yeniHesap.localId)).toEqual(once);
    // Yeni `Purchase` satırı HİÇBİR hesapta doğmadı.
    expect(await prisma.purchase.count({ where: { transactionId: ISLEM_ESYA } })).toBe(0);
  }, 30000);

  it('🔴 B aynı PAKET işlemini gönderir: 409, Gold/paket teslimi yok', async () => {
    const once = await teslimIzi(yeniHesap.localId);

    const res = await paketAl(yeniHesap, MAKBUZ_PAKET);

    expect(res.status).toBe(409);
    expect(JSON.stringify(res.body)).toContain('TRANSACTION_ALREADY_CLAIMED');
    expect(await teslimIzi(yeniHesap.localId)).toEqual(once);
    expect(await prisma.purchase.count({ where: { transactionId: ISLEM_PAKET } })).toBe(0);
    // Paket teslimi `iap:<provider>:<transactionId>` anahtarıyla deftere yazılır.
    expect(
      await prisma.economyMutation.count({
        where: { idempotencyKey: `iap:APPLE:${ISLEM_PAKET}` },
      }),
    ).toBe(0);
  }, 30000);

  it('🔴 TEKRAR GÖNDERİM: kapı kalıcıdır — ikinci ve üçüncü deneme de 409, teslim yok', async () => {
    const once = await teslimIzi(yeniHesap.localId);

    const ikinci = await esyaAl(yeniHesap, MAKBUZ_ESYA);
    const [ucuncu, dorduncu] = await Promise.all([
      esyaAl(yeniHesap, MAKBUZ_ESYA),
      paketAl(yeniHesap, MAKBUZ_PAKET),
    ]);

    expect([ikinci.status, ucuncu.status, dorduncu.status]).toEqual([409, 409, 409]);
    expect(await teslimIzi(yeniHesap.localId)).toEqual(once);
  }, 30000);

  it('BAŞKA SAĞLAYICI: aynı transactionId GOOGLE arşivindeyse APPLE işlemi normal teslim edilir', async () => {
    const receipt = `tx:${EK}-baska-saglayici`;
    await prisma.purchaseArchive.create({
      data: {
        transactionId: `mock_${receipt}`,
        provider: 'GOOGLE',
        type: 'ITEM',
        status: 'COMPLETED',
        purchasedAt: new Date(),
        reason: 'account_deleted',
      },
    });
    const once = await teslimIzi(yeniHesap.localId);

    const res = await esyaAl(yeniHesap, receipt);

    expect({ durum: res.status, delivered: res.body?.data?.delivered }).toEqual({
      durum: 200,
      delivered: true,
    });
    const sonra = await teslimIzi(yeniHesap.localId);
    expect(sonra.satinAlma).toBe(once.satinAlma + 1);
  }, 30000);

  it('REGRESYON: arşivde izi olmayan taze işlem normal teslim edilir', async () => {
    const receipt = `tx:${EK}-taze`;
    expect(await prisma.purchaseArchive.count({ where: { transactionId: `mock_${receipt}` } })).toBe(
      0,
    );
    const once = await teslimIzi(yeniHesap.localId);

    const res = await paketAl(yeniHesap, receipt);
    await vipYazimiBitsin(`mock_${receipt}`); // süitin SON teslimi: `$disconnect`ten önce bitsin

    expect({ durum: res.status, delivered: res.body?.data?.delivered }).toEqual({
      durum: 200,
      delivered: true,
    });
    const sonra = await teslimIzi(yeniHesap.localId);
    expect(sonra.satinAlma).toBe(once.satinAlma + 1);
    expect(sonra.ekonomiKaydi).toBe(once.ekonomiKaydi + 1);
  }, 30000);
});

describe('YAPISAL: kapının yeri ve log satırı', () => {
  const ham = fs.readFileSync(
    path.join(__dirname, '../../src/features/purchase/purchase.service.ts'),
    'utf-8',
  );
  // Yorumlar sökülür: kural KODDA aranır, anlatımda değil.
  const kod = ham
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .map(l => {
      const i = l.indexOf('//');
      return i < 0 ? l : l.slice(0, i);
    })
    .join('\n');

  it('🔴 arşiv `purchase` tablosundan SONRA, teslimden ÖNCE okunur', () => {
    // Sıra bir yarış kuralıdır: silme, arşiv yazımı ile satır silmeyi TEK
    // işlemde yapar. Önce `purchase` okunursa silme o okumadan sonra bitse
    // bile arşiv okuması onu görür; sıra ters olsaydı arada görünmez bir
    // pencere kalırdı.
    const tekrarKontrolu = kod.indexOf('prisma.purchase.findUnique');
    const arsivKapisi = kod.indexOf('prisma.purchaseArchive.findFirst');
    const teslim = kod.indexOf('await _processPurchaseTransaction(');
    expect(tekrarKontrolu).toBeGreaterThan(-1);
    expect(arsivKapisi).toBeGreaterThan(tekrarKontrolu);
    expect(teslim).toBeGreaterThan(arsivKapisi);
  });

  it('🔴 kapı (provider, transactionId) çiftine bakar ve mevcut 409 kodunu kullanır', () => {
    const bas = kod.indexOf('prisma.purchaseArchive.findFirst');
    const blok = kod.slice(bas, bas + 900);
    expect(blok).toMatch(/provider:\s*command\.provider/);
    expect(blok).toMatch(/transactionId:\s*validationResult\.transactionId/);
    expect(blok).toMatch(/purchase\.integrity\.archivedClaim/);
    expect(blok).toMatch(/409/);
    expect(blok).toMatch(/'TRANSACTION_ALREADY_CLAIMED'/);
  });

  it('🔴 kapının log satırı kişi kimliği TAŞIMAZ', () => {
    const bas = kod.indexOf("'purchase.integrity.archivedClaim'");
    expect(bas).toBeGreaterThan(-1);
    const cagri = kod.slice(bas, kod.indexOf('});', bas));
    expect(cagri).not.toMatch(/userId|claimedBy|attemptedUserId|email/i);
  });
});
