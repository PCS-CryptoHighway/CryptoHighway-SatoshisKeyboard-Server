/**
 * O-5 · O-6 — İADE HANGİ SATIRA İNİYOR? (rapor 08, 2026-08-29)
 *
 * ═══ O-5 · SIRASIZ `findFirst` — İADE EDİLEN SATIRI DB PLANI SEÇİYORDU ═══
 * Üç yerde (Apple iade · Google iade · Apple reverse) aynı desen vardı:
 *
 *     findFirst({ where: { provider, OR: [ …üç aday… ] } })   // orderBy YOK
 *
 * `Purchase` şemasında `@@unique([provider, transactionId])` var ama
 * `originalTransactionId` üzerinde YOK — yani bir abonelik/yenileme zinciri
 * aynı `originalTransactionId`i **birden çok satırda** taşır. `orderBy`
 * olmayınca hangisinin iade edileceğini sorgu planı seçer, ve seçim
 * KOŞUMDAN KOŞUMA DEĞİŞEBİLİR. İki somut sonuç:
 *   (a) Apple bir işlemi adıyla söylerken BAŞKA bir satır iade edilir;
 *   (b) webhook tekrarında ikinci kez BAŞKA bir satır seçilir ⇒ aynı
 *       bildirim için **İKİ satır** iade edilir (çift geri-alma).
 *
 * ═══ O-6 · BOŞ DİZE SENTINEL'İ — "bilinmiyor" bir arama anahtarı oldu ═════
 * `purchase.service.ts` iki yerde `originalTransactionId ?? ''` yazıyordu
 * (kolon şemada `String?`, yani NULL kabul ediyor) ve `refund.controller.ts`
 * hâlâ `const orderId = notification.orderId || ''` gönderiyor. Sorgu tarafı
 * bu boş dizeyi bir ADAY gibi kullanınca `{ transactionId: '' }` /
 * `{ originalTransactionId: '' }` koşulu sentinel taşıyan TÜM satırları tek
 * kovada eşleştirir ⇒ **rastgele birinin iadesi**.
 *
 * ⇒ İki kusur tek kapıda kapandı: `satinAlmaBul` boş adayı hiç SORMAZ,
 *   `transactionId`i `originalTransactionId`den ÖNCE dener, ve her adımda
 *   `orderBy: { createdAt: 'desc' }` ile BELİRLENİMLİ seçer.
 *
 * ⚠ Bu nöbet zamanlamaya değil SONUCA kuruluyor: hangi satırın `REFUNDED`
 *   olduğu okunur. Sırasız bir sorgu tek koşumda "doğru" satırı seçebilir —
 *   o yüzden yapısal iddia (tek kapı + `orderBy`) da ayrıca çivileniyor.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seedGames, seedCategories, seedItems } from '../../src/seed/start';
import { processAppleRefund, processGoogleRefund } from '../../src/features/refund/refund.service';
import { PaymentProvider, PurchaseStatus, PurchaseType } from '@prisma/client';

const EK = `em${Date.now()}`.slice(0, 10);
let fikstürSayaci = 0;

async function kullaniciKur(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

/**
 * TAMAMLANMIŞ bir TOPUP satın alması kurar.
 *
 * ⚠ Fikstür UYDURULMADI — `tests/refund/iade-yaris-ve-retry.test.ts` emsali:
 * `TopUp` bir `StoreProduct` FK'sı ister ve ürün kimlikleri UNIQUE'tir.
 * `createdAt` AÇIKÇA veriliyor: O-5'in tamamı "hangisi daha yeni" sorusudur;
 * onu `now()`un çözünürlüğüne bırakmak testi kararsız yapardı.
 */
async function satinAlmaKur(opts: {
  userId: string;
  provider?: PaymentProvider;
  transactionId: string;
  originalTransactionId?: string | null;
  createdAt: Date;
  gold?: number;
}): Promise<string> {
  const n = ++fikstürSayaci;
  const urun = await prisma.storeProduct.create({
    data: {
      googleProductId: `${EK}g${n}`,
      appleProductId: `${EK}a${n}`,
      priceTier: 'tier_x',
      defaultPrice: 0.99,
      defaultPriceCurrency: 'USD',
    },
  });
  const topup = await prisma.topUp.create({
    data: { storeProductId: urun.id, currency: 'GOLD', amount: opts.gold ?? 100 },
  });
  const p = await prisma.purchase.create({
    data: {
      userId: opts.userId,
      provider: opts.provider ?? PaymentProvider.APPLE,
      transactionId: opts.transactionId,
      originalTransactionId: opts.originalTransactionId ?? null,
      status: PurchaseStatus.COMPLETED,
      type: PurchaseType.TOPUP,
      topupId: topup.id,
      isTest: false,
      createdAt: opts.createdAt,
    },
  });
  return p.id;
}

async function durum(id: string): Promise<PurchaseStatus> {
  const p = await prisma.purchase.findUniqueOrThrow({ where: { id }, select: { status: true } });
  return p.status;
}

beforeAll(async () => {
  await resetDatabase();
  await seedGames();
  await seedCategories();
  await seedItems();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('O-5 · iade edilen satır BELİRLENİMLİ seçilir', () => {
  it('🔴 VAKUM KORUMASI: tek eşleşen satır GERÇEKTEN iade ediliyor', async () => {
    // Bu olmadan aşağıdaki "yanlış satır iade edilmedi" iddiaları BOŞLUĞA
    // bakar: hiçbir şey iade edilmiyorsa hepsi bedavaya yeşil kalır.
    const U = `${EK}vak`;
    await kullaniciKur(U);
    const OTX = `${EK}otxvak`;
    const pid = await satinAlmaKur({
      userId: U,
      transactionId: `${EK}txvak`,
      originalTransactionId: OTX,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    const sonuc = await processAppleRefund(OTX);
    expect({ bulundu: sonuc !== null, durum: await durum(pid) }).toEqual({
      bulundu: true,
      durum: PurchaseStatus.REFUNDED,
    });
  }, 90000);

  it('🔴 AYNI originalTransactionId İKİ SATIRDA: EN YENİSİ seçilir, ve seçim TEKRARLANIR', async () => {
    const U = `${EK}det`;
    await kullaniciKur(U);
    const OTX = `${EK}otxdet`;
    const eski = await satinAlmaKur({
      userId: U,
      transactionId: `${EK}txeski`,
      originalTransactionId: OTX,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const yeni = await satinAlmaKur({
      userId: U,
      transactionId: `${EK}txyeni`,
      originalTransactionId: OTX,
      createdAt: new Date('2026-06-01T00:00:00Z'),
    });

    await processAppleRefund(OTX);
    expect({ eski: await durum(eski), yeni: await durum(yeni) }).toEqual({
      eski: PurchaseStatus.COMPLETED,
      yeni: PurchaseStatus.REFUNDED,
    });

    // 🔴 ASIL PARA SONUCU: webhook tekrarı. Sırasız sorgu ikinci koşumda
    // ÖTEKİ satırı seçebilir ve aynı bildirim için İKİNCİ bir iade yapardı.
    // Belirlenimli seçim aynı satıra iner, onu `REFUNDED` görür ve DURUR.
    const tekrar = await processAppleRefund(OTX);
    expect({ tekrar, eski: await durum(eski) }).toEqual({
      tekrar: null,
      eski: PurchaseStatus.COMPLETED,
    });
  }, 90000);

  it('🔴 ÖNCELİK: Apple bir işlemi ADIYLA söylüyorsa o iade edilir — daha yenisi olsa bile', async () => {
    const U = `${EK}onc`;
    await kullaniciKur(U);
    const OTX = `${EK}otxonc`;
    const ADI_GECEN = `${EK}txadi`;
    const hedef = await satinAlmaKur({
      userId: U,
      transactionId: ADI_GECEN,
      originalTransactionId: OTX,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });
    const dahaYeni = await satinAlmaKur({
      userId: U,
      transactionId: `${EK}txyeni2`,
      originalTransactionId: OTX,
      createdAt: new Date('2026-06-01T00:00:00Z'),
    });

    await processAppleRefund(OTX, ADI_GECEN);
    // SPESİFİKLİK, YENİLİĞİ YENER: `createdAt` sıralaması yalnız aynı
    // spesifiklik düzeyindeki adaylar arasında hakemlik eder.
    expect({ hedef: await durum(hedef), dahaYeni: await durum(dahaYeni) }).toEqual({
      hedef: PurchaseStatus.REFUNDED,
      dahaYeni: PurchaseStatus.COMPLETED,
    });
  }, 90000);
});

describe('O-6 · BOŞ ADAY bir arama anahtarı DEĞİLDİR', () => {
  it('🔴 `originalTransactionId` sentinel kovası süpürülmez', async () => {
    const U = `${EK}bos`;
    await kullaniciKur(U);
    // Geçmişte `?? ''` ile yazılmış satır — prod'da BUGÜN de var olabilir.
    const sentinel = await satinAlmaKur({
      userId: U,
      transactionId: `${EK}txbos`,
      originalTransactionId: '',
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    const sonuc = await processAppleRefund('');
    expect({ sonuc, durum: await durum(sentinel) }).toEqual({
      sonuc: null,
      durum: PurchaseStatus.COMPLETED,
    });
  }, 90000);

  it("🔴 Google: `orderId || ''` boş geldiğinde eşleşme ÜRETMEZ", async () => {
    // `refund.controller.ts` bu boş dizeyi BUGÜN gönderiyor:
    //   const orderId = notification.orderId || '';
    const U = `${EK}gbos`;
    await kullaniciKur(U);
    const sentinel = await satinAlmaKur({
      userId: U,
      provider: PaymentProvider.GOOGLE,
      transactionId: '',
      originalTransactionId: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
    });

    const sonuc = await processGoogleRefund(`${EK}bilinmeyen_token`, 'sku.x', '', 2);
    expect({ sonuc, durum: await durum(sentinel) }).toEqual({
      sonuc: null,
      durum: PurchaseStatus.COMPLETED,
    });
  }, 90000);
});

describe('YAPISAL: tek kapı, ve o kapıda sıra VAR', () => {
  it('🔴 `refund.service.ts` içinde `purchase.findFirst` TEK, ve `orderBy` taşıyor', () => {
    // Davranış testi bir sorguyu ölçer; bu iddia DÖRDÜNCÜ bir sorgunun
    // sessizce eklenmesini yakalar. Kural İKİ YERE yazılırsa mutasyon yeşil
    // kalır ([[feedback_mutasyon_yesil_kalirsa]]) — tek kapı bu yüzden.
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/refund/refund.service.ts'),
      'utf-8',
    );
    const sorgular = kaynak.match(/prisma\.purchase\.findFirst\(\{[\s\S]*?\n {4}\}\)/g) ?? [];
    expect(sorgular.length).toBe(1);
    expect(sorgular[0]).toMatch(/orderBy:\s*\{\s*createdAt:\s*'desc'\s*\}/);
  });
});
