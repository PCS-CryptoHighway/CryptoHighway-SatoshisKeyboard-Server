/**
 * O-4 — GERİ ALINMIŞ SATIN ALMA "ZATEN SENİN" DEĞİLDİR (rapor 08, 2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `purchase()`in idempotent dalı `existingPurchase.status`u HİÇ okumadan
 * `{ ...existingPurchase, delivered: false }` dönüyordu. İstemcideki eşleme
 * (`PurchaseService.swift`) bunu **sahiplik** sayıyor:
 *     delivered ? .delivered : .alreadyOwned
 * ve `.alreadyOwned` dalı oyuncuya yeşil onaylı bir tost basıyor:
 *     "Already yours — This pack is on your account, nothing was charged."
 * Satır **REFUNDED** ise o cümlenin İKİ yarısı da yalan: paket hesapta DEĞİL
 * (clawback geri aldı) ve ücret alınıp İADE EDİLDİ.
 *
 * ═══ 🔬 VE ÖLÇÜM SUÇLUYU KAYDIRDI — DÜRÜSTÇE YAZILIYOR ═══════════════════
 * Sunucu yanıtı satırın TAMAMINI döndürüyor, yani `status: "REFUNDED"` gövdede
 * ZATEN VAR. Yani sunucu yalan söylemiyordu; **istemci okumuyordu**
 * (`PurchaseVerificationData` yalnız `delivered` alanını çözüyor).
 * ⇒ Oyuncuya görünen yalanın düzeltmesi iOS tarafındadır. Burada sunucunun
 *   yaptığı üç şey var ve üçü de ölçülebilir:
 *     1. geri alınmış satırda consume TEKRARI YAPILMAZ — hiçbir hakkı geri
 *        getirmez, yalnız sağlayıcı durumunu bulanıklaştırır;
 *     2. ayrı log adı (`purchase.idempotent.reversed`) — vaka artık görünür;
 *     3. `status`un yanıtta bulunması bir SÖZLEŞMEDİR ve buradan itibaren
 *        çivilidir: iOS düzeltmesi tam olarak o alana dayanacak.
 *
 * ⚠ Bu ayrım bilerek yazıldı: "düzelttik" demek yerine NEYİN düzeldiğini
 *   söylemek gerekiyor ([[feedback_solve_dont_diagnose]] tersi değil —
 *   burada kod okundu ve suçlu ölçümle yer değiştirdi).
 */
import request from 'supertest';
import prisma from '../../src/core/config/db';
import app from '../../src/app';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';
import { purchaseSeed } from './seed/purchase.start';
import { signInTestUser } from '../../src/utils/firebaseRestApi';
import storeProviderService from '../../src/features/store-provider';

const PACK_APPLE_ID = 'com.cryptohighway.test.pack.o4';

let user: { idToken: string; localId: string };

const alPaket = async (receipt: string) =>
  request(app)
    .post('/purchases')
    .set('Authorization', `Bearer ${user.idToken}`)
    .send({ type: 'PACK', provider: 'APPLE', packProductId: PACK_APPLE_ID, receipt });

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

  await prisma.packDefinition.upsert({
    where: { key: 'test_o4' },
    update: { active: true, appleProductId: PACK_APPLE_ID },
    create: {
      key: 'test_o4',
      name: 'O-4 Test Pack',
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

describe('O-4 · geri alınmış satın alma', () => {
  it('🔴 VAKUM KORUMASI: ilk alım GERÇEKTEN teslim ediyor', async () => {
    // Bu olmadan aşağıdaki "teslim etmedi" iddiaları boşluğa bakar.
    const res = await alPaket(`tx:o4-vakum-${Date.now()}`);
    expect({ durum: res.status, delivered: res.body?.data?.delivered }).toEqual({
      durum: 200,
      delivered: true,
    });
  }, 30000);

  it('🔴 SÖZLEŞME: idempotent tekrar `delivered:false` + satırın DURUMUNU taşır', async () => {
    // `tx:` öneki mock'ta DETERMİNİSTİK transactionId üretir ⇒ replay yolu.
    const receipt = `tx:o4-replay-${Date.now()}`;
    await alPaket(receipt);
    const tekrar = await alPaket(receipt);

    // 🔴 `status` YANITTA OLMAK ZORUNDA: iOS'un dürüst mesajı buna dayanacak.
    // Bugün istemci yalnız `delivered`ı okuyor ve onu SAHİPLİK sayıyor; alan
    // yanıttan düşerse o düzeltme sessizce imkânsızlaşır.
    expect({
      durum: tekrar.status,
      delivered: tekrar.body?.data?.delivered,
      satirDurumu: tekrar.body?.data?.status,
    }).toEqual({ durum: 200, delivered: false, satirDurumu: 'COMPLETED' });
  }, 30000);

  it('🔴 GERİ ALINMIŞ satır tekrar sorulduğunda: sağlayıcıda consume TEKRARI YAPILMAZ', async () => {
    const receipt = `tx:o4-refund-${Date.now()}`;
    const ilk = await alPaket(receipt);
    expect(ilk.status).toBe(200);

    // Apple iadesi gelmiş gibi: satır REFUNDED'a çekilir.
    const satir = await prisma.purchase.findFirstOrThrow({
      where: { userId: user.localId, type: 'PACK' },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.purchase.update({
      where: { id: satir.id },
      data: { status: 'REFUNDED' },
    });

    const casus = jest.spyOn(storeProviderService, 'consume');
    try {
      const tekrar = await alPaket(receipt);
      expect({
        durum: tekrar.status,
        delivered: tekrar.body?.data?.delivered,
        satirDurumu: tekrar.body?.data?.status,
        consumeCagrisi: casus.mock.calls.length,
      }).toEqual({
        // 200 KALIR — hata fırlatmak istemcinin transaction'ı finish etmesini
        // engeller ve Apple sonsuza dek yeniden dener (O-3'ün birebir kusuru).
        durum: 200,
        delivered: false,
        satirDurumu: 'REFUNDED',
        // Geri alınmış satın almayı "tüketmek" hiçbir hakkı geri getirmez.
        consumeCagrisi: 0,
      });
    } finally {
      casus.mockRestore();
    }
  }, 30000);
});

describe('YAPISAL: kural İKİ dalda da yazılı', () => {
  it('🔴 idempotent dal ve YARIŞ dalı, ikisi de satırın durumunu okur', () => {
    // Tek yerde kapatılan kusur ikizinde yaşar ([[feedback_ikiz_ekran]]).
    // Yarış dalını davranışla sürmek iki eşzamanlı doğrulanmış alım ister ve
    // hangi isteğin kaybettiği belirlenimsizdir — o yüzden ikiz KAYNAKTAN
    // çivileniyor. Bu bir gevşetme değil, ölçülebilir olanın seçimi.
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/purchase/purchase.service.ts'),
      'utf-8',
    );
    expect(kaynak).toMatch(/purchase\.idempotent\.reversed/);
    expect(kaynak).toMatch(/purchase\.idempotent\.race_reversed/);
    // Ve ikisi de AYNI durum kümesini soruyor — biri genişlerse diğeri de.
    const kume = kaynak.match(/PurchaseStatus\.REFUNDED\s*\|\|/g) ?? [];
    expect(kume.length).toBe(2);
  });
});
