import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';

/**
 * PAKET SATIN ALMA — HTTP KAPISI.
 *
 * NEDEN VAR (2026-08-07 canlı hatası): Starter Pack satın alınamıyordu ve
 * kullanıcı şunu görüyordu:
 *   "body.type: Invalid discriminator value. Expected 'ITEM' | 'TOPUP'"
 *
 * Özellik EKSİK DEĞİLDİ — komut şemasında, serviste (PackDefinition köprüsü
 * dahil) ve istemcide baştan sona yazılmıştı. Eksik olan tek şey, HTTP istek
 * şemasındaki union'a PACK'in eklenmemiş olmasıydı: her paket isteği servise
 * VARMADAN doğrulayıcıda ölüyordu.
 *
 * Bu testler kapının açık kaldığını çivilerler. Sözleşme:
 *   1. `type: 'PACK'` gövdesi doğrulayıcıyı GEÇER (400 discriminator YOK),
 *   2. tanımlı bir paket gerçekten grant edilir,
 *   3. aynı işlem iki kez grant ETMEZ,
 *   4. tanımsız paket sessizce grant edilmez.
 */

const PACK_APPLE_ID = 'com.cryptohighway.test.pack.starter';

let user: { idToken: string; localId: string };

let txCounter = 0;
const nextTx = () => `test_tx_pack_${Date.now()}_${++txCounter}`;

const buyPack = async (body: Record<string, unknown>) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ type: 'PACK', provider: 'APPLE', ...body });

beforeAll(async () => {
  await resetDatabase();
  await seed();
  await purchaseSeed();
  user = await signInTestUser('user@cryptohighway.com', 'Test1234!');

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

  // Paket tanımı: içeriği bilerek SADE (yalnız Gold) — sınanan şey paketin
  // içeriği değil, HTTP kapısının açık olması ve grant'in koşması.
  await prisma.packDefinition.upsert({
    where: { key: 'test_starter' },
    update: { active: true, appleProductId: PACK_APPLE_ID },
    create: {
      key: 'test_starter',
      name: 'Test Starter Pack',
      appleProductId: PACK_APPLE_ID,
      googleProductId: `${PACK_APPLE_ID}.google`,
      active: true,
      gold: 100,
      itemsJson: [],
      priceUsd: 4.99,
    },
  });
}, 90000);

describe('POST /purchases — type: PACK', () => {
  it('PACK gövdesi doğrulayıcıyı GEÇER (canlı discriminator hatası)', async () => {
    const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt: nextTx() });

    // ASIL İDDİA: artık 400 "Invalid discriminator value" ALINMIYOR.
    expect(res.status).not.toBe(400);
    expect(JSON.stringify(res.body)).not.toContain('Invalid discriminator');
  }, 30000);

  it('tanımlı paket gerçekten grant edilir', async () => {
    const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt: nextTx() });
    expect(res.status).toBe(200);

    const purchases = await prisma.purchase.findMany({
      where: { userId: user.localId, type: 'PACK' },
    });
    expect(purchases.length).toBeGreaterThan(0);
  }, 30000);

  it('aynı işlem İKİNCİ kez grant ETMEZ (idempotency)', async () => {
    // Mock sağlayıcı yalnız `tx:` önekli makbuzda DETERMİNİSTİK bir
    // transactionId üretir (mock.adapter: "gerçek Apple aynı receipt için aynı
    // transactionId döner — replay senaryosu ancak böyle sürülebilir").
    // Öneksiz makbuzla her çağrı yeni kimlik alır ve replay hiç sınanmaz.
    const receipt = `tx:pack-replay-${Date.now()}`;
    const first = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
    const before = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });

    const second = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
    const after = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });

    expect(after).toBe(before);

    // TESLİM BAYRAĞI (2026-08-12) — sayı sabit kalmak YETMEZ.
    //
    // Grant'ın tekrarlanmaması sunucu tarafında doğruydu, ama istemci bunu
    // ÖĞRENEMİYORDU: yanıt iki çağrıda da aynı görünüyordu, bu yüzden
    // `PurchaseScreen` ikinci kez de koşulsuz "PACK SECURED" töreni oynatıp
    // içerik listesini yeniden basıyordu. Yani oyuncuya, o an VERİLMEMİŞ olan
    // içerik verilmiş gibi gösteriliyordu — bu bir yalandır ve abonelik yolu
    // aynı durumu zaten `nothingGranted` ile dürüstçe modelliyor.
    //
    // Çivilenen invaryant: **tören yalnız GERÇEKTEN teslim edilen çağrıda
    // hak edilir.** Bayrak yanlış tarafa düşerse bu iki satır kırılır.
    expect(first.body?.data?.delivered).toBe(true);
    expect(second.body?.data?.delivered).toBe(false);
  }, 30000);

  /**
   * TEK SEFERLİK PAKET TEKRAR İNDİRME (2026-09-18 · 21.300 · Reader TestFlight 393).
   * Canlıda starter_499 İKİ KEZ teslim edildi: iki satır AYNI ilk işleme bağlıydı.
   * Tek seferlik ürünü tekrar "alınca" Apple para almaz, eski hakkı yeni bir
   * transactionId ile yeniden verir. Kapı yalnız transactionId'ye bakıyordu.
   */
  describe('tek seferlik paket tekrar indirilince', () => {
    it('AYNI ilk işlemin tekrarı İKİNCİ KEZ grant ETMEZ (satır doğmaz, delivered=false)', async () => {
      const ilk = `rd-${Date.now()}`;
      const once = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });

      const alim = await buyPack({ packProductId: PACK_APPLE_ID, receipt: `redownload:${ilk}:${ilk}` });
      expect(alim.status).toBe(200);
      expect(alim.body?.data?.delivered).toBe(true);

      const tekrar = await buyPack({ packProductId: PACK_APPLE_ID, receipt: `redownload:${ilk}:${ilk}-2` });
      expect(tekrar.status).toBe(200);
      expect(tekrar.body?.data?.delivered).toBe(false);

      const ucuncu = await buyPack({ packProductId: PACK_APPLE_ID, receipt: `redownload:${ilk}:${ilk}-3` });
      expect(ucuncu.body?.data?.delivered).toBe(false);

      const sonra = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });
      expect(sonra).toBe(once + 1); // üç "alım", TEK teslim
    }, 30000);

    it('bu hesapta ÖNCESİ OLMAYAN ilk işlemin geri yüklemesi VERİLİR (hak kesilmez)', async () => {
      // Oyuncu başka bir hesapta/eski bir kurulumda almış, bu hesaba ilk kez
      // geri yüklüyor: bu hesap o hakkı hiç almamış ⇒ bir kez teslim edilir.
      const ilk = `rd-yeni-${Date.now()}`;
      const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt: `redownload:${ilk}:${ilk}-geri` });
      expect(res.status).toBe(200);
      expect(res.body?.data?.delivered).toBe(true);
    }, 30000);
  });

  it('packProductId eksikse 400 — sessizce geçmez', async () => {
    const res = await buyPack({ receipt: nextTx() });
    expect(res.status).toBe(400);
  }, 30000);

  it('tanımsız paket grant EDİLMEZ', async () => {
    const res = await buyPack({
      packProductId: 'com.cryptohighway.yok.boyle.paket',
      receipt: nextTx(),
    });
    expect(res.status).toBeGreaterThanOrEqual(400);
  }, 30000);

  /**
   * SIRALAMA DERSİ (2026-08-10 tip denetimi): PACK çözümü `active: true`
   * filtresiyle koşuyor ve idempotency kontrolünden ÖNCE geliyordu. Paket
   * satıştan kalktığında (sezon bitişi, pencere kapanışı) ÖDEMİŞ kullanıcının
   * restore'u mevcut Purchase satırına hiç ulaşamadan 404 alıyordu.
   * Sözleşme: satılabilirlik YENİ satışı durdurur, ÖDENMİŞ hakkı asla.
   */
  describe('paket satıştan kalktığında', () => {
    const setActive = (active: boolean) =>
      prisma.packDefinition.update({ where: { key: 'test_starter' }, data: { active } });

    afterEach(async () => {
      await setActive(true);
    });

    it('ÖDEMİŞ kullanıcının restore’u çalışır (eskiden 404)', async () => {
      const receipt = `tx:pack-inactive-restore-${Date.now()}`;
      const first = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
      expect(first.status).toBe(200);
      const before = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });

      await setActive(false);

      const restore = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
      expect(restore.status).toBe(200);
      const after = await prisma.purchase.count({ where: { userId: user.localId, type: 'PACK' } });
      expect(after).toBe(before); // çift grant yok
    }, 30000);

    it('YENİ satış kabul edilmez — 410 (kuyrukta yaşar, para alınmaz)', async () => {
      await setActive(false);
      const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt: nextTx() });
      expect(res.status).toBe(410);
    }, 30000);
  });

  /**
   * Ö-2 — GELİRİN OTORİTESİ (2026-08-12).
   *
   * `Purchase` tablosunda tutar kolonu YOKTU: "N satın alma ne kadar getirdi"
   * sorusu koddan cevaplanamıyordu. Artık fiyat satın alma ANINDA dondurulur.
   *
   * Sözleşmenin İKİ yarısı da sınanır — ikincisi daha önemlisi:
   *   (1) fiyat çözülebiliyorsa YAZILIR,
   *   (2) çözülemiyorsa NULL kalır — 0 yazılmaz. Prod'da `defaultPrice = 0`
   *       olan aktif bir SKU var; onu "0 USD gelir" diye kaydetmek, olmayan
   *       veriyi varmış gibi göstermek olurdu ve gelir raporunu sessizce
   *       yanlışlardı. Bilinmeyen fiyat, uydurulmuş fiyattan iyidir.
   */
  describe('gelir kaydı (Ö-2)', () => {
    it('katalog fiyatı satın alma anında DONDURULUR', async () => {
      const receipt = `tx:pack-price-${Date.now()}`;
      const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
      expect(res.status).toBe(200);

      const row = await prisma.purchase.findFirstOrThrow({
        where: { userId: user.localId, type: 'PACK' },
        orderBy: { createdAt: 'desc' },
      });
      // PackDefinition.priceUsd = 4.99 (yukarıdaki seed)
      expect(row.priceUsd).not.toBeNull();
      expect(Number(row.priceUsd)).toBeCloseTo(4.99, 2);
    }, 30000);

    it('fiyat çözülemezse NULL kalır — SIFIR YAZILMAZ', async () => {
      // Kataloğu prod'daki bozuk SKU'nun aynısına çevir: aktif ama fiyatı 0.
      await prisma.packDefinition.update({
        where: { key: 'test_starter' },
        data: { priceUsd: 0 },
      });
      try {
        const receipt = `tx:pack-price-zero-${Date.now()}`;
        const res = await buyPack({ packProductId: PACK_APPLE_ID, receipt });
        expect(res.status).toBe(200); // teslimat fiyattan BAĞIMSIZ sürer

        const row = await prisma.purchase.findFirstOrThrow({
          where: { userId: user.localId, type: 'PACK' },
          orderBy: { createdAt: 'desc' },
        });
        expect(row.priceUsd).toBeNull();
      } finally {
        await prisma.packDefinition.update({
          where: { key: 'test_starter' },
          data: { priceUsd: 4.99 },
        });
      }
    }, 30000);
  });
  it('🔴 UCUZ MAKBUZLA PAHALI ÜRÜN ALINAMAZ (fraud grant kapısı)', async () => {
    // `purchase.service.ts:329` — Apple'ın imzalı transaction'ından dönen
    // GERÇEK productId, istemcinin iddia ettiği ürünle aynı olmalı. Yoksa
    // $0.99'luk gerçek bir makbuzla $44.99'luk ürün talep edilebilir.
    //
    // ⚠ BU KAPI BUGÜNE DEK SINANAMIYORDU (2026-08-16 bulgusu): mock adaptör
    // istenen productId'yi AYNEN geri döndürüyordu, yani uyuşmazlık test
    // ortamında ateşlenmesi İMKÂNSIZDI. Koruma vardı ama ÇİVİSİ YOKTU — bir
    // refactor onu silse bütün süit yine yeşil kalırdı. Mock'a `mismatch:`
    // yolu eklendi (fail/invalid/tx: önekleriyle aynı ev deseni).
    const before = await prisma.purchase.count({
      where: { userId: user.localId, type: 'PACK' },
    });

    // İstemci PACK_APPLE_ID iddia ediyor; sağlayıcı BAŞKA ürün döndürüyor.
    const res = await buyPack({
      packProductId: PACK_APPLE_ID,
      receipt: 'mismatch:com.cryptohighway.test.some.cheap.item',
    });

    expect(res.status).toBe(400);
    expect(JSON.stringify(res.body)).toContain('PURCHASE_VALIDATION_ERROR');

    // VE HİÇBİR ŞEY GRANT EDİLMEMELİ — 400 dönüp yine de yazan bir yol,
    // 200 dönmekten farksızdır.
    const after = await prisma.purchase.count({
      where: { userId: user.localId, type: 'PACK' },
    });
    expect(after).toBe(before);
  }, 30000);

});
