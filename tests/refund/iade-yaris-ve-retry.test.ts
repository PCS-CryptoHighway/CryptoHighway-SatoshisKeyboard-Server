/**
 * K-5 · K-6 · K-7 — İADE YOLUNUN ÜÇ SESSİZ KAYBI (rapor 08, 2026-08-29)
 *
 * ═══ K-5 · ATOMİK OLMAYAN OKU-HESAPLA-YAZ ════════════════════════════════
 * Dört yerde `const yeni = (satir?.quantity ?? 0) - dus` okunup
 * `update({ quantity: yeni })` ile MUTLAK yazılıyordu. Okuma ile yazma
 * arasındaki pencerede araya giren bir grant (atomik `increment`)
 * **tamamen silinir** — mutlak yazım onu ezer. READ COMMITTED engellemez.
 * 🪞 Aynı serviste P1X tarafı satır kilidiyle DOĞRU yapıyordu; item tarafı
 * almamıştı ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ═══ K-6 · `reverseRefund` İDEMPOTENCY TRANSACTION DIŞINDA ═══════════════
 * `if (refund.reversedAt) return` transaction'ın DIŞINDA okunuyor, içerideki
 * damga KOŞULSUZ yazılıyordu. İki eşzamanlı REFUND_REVERSED (Apple retry +
 * elle tetik) ikisi de `null` görür ⇒ item/gold **İKİ KEZ** geri yüklenir.
 *
 * ═══ K-7 · GOOGLE WEBHOOK TÜM HATALARI YUTUP 200 DÖNÜYORDU ═══════════════
 * Pub/Sub 200'ü ACK sayar ve mesajı BİR DAHA GÖNDERMEZ. İşleme hatasında
 * iade **kalıcı olarak kaybolur**: para iade edilmiş, grant geri alınmamış,
 * hiçbir yerde iz yok.
 * ⚠ Doğru düzeltme "hep 500 dön" DEĞİL: ayrıştırma hatası KALICIDIR ve 5xx
 * dönmek zehirli-mesaj döngüsü açar. Ayrım nöbetin kendisidir.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seedGames, seedCategories, seedItems } from '../../src/seed/start';
import { reverseRefund } from '../../src/features/refund/refund.service';
import { handleGoogleWebhook } from '../../src/features/refund/refund.controller';
import * as refundService from '../../src/features/refund/refund.service';
import { PaymentProvider, PurchaseStatus, PurchaseType, RefundReason } from '@prisma/client';

const EK = `rf${Date.now()}`.slice(0, 10);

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

async function goldItemId(): Promise<string> {
  const g = await prisma.item.findUnique({ where: { itemCode: 'GOLD' }, select: { id: true } });
  if (!g) throw new Error('GOLD seed yok');
  return g.id;
}

async function goldVer(userId: string, quantity: number) {
  const itemId = await goldItemId();
  await prisma.userItem.upsert({
    where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
    update: { quantity },
    create: { userId, itemId, level: 0, quantity },
  });
}

async function goldMiktari(userId: string): Promise<number> {
  const itemId = await goldItemId();
  const r = await prisma.userItem.findUnique({
    where: { user_item_unique_user_item: { userId, itemId, level: 0 } },
  });
  return r?.quantity ?? 0;
}

let fikstürSayaci = 0;

/**
 * İade edilmiş bir TOPUP satın alması kurar (reverseRefund'ın girdisi).
 *
 * ⚠ Şema OKUNDU, tahmin edilmedi: `TopUp` bir `StoreProduct` FK'sı ister
 * (`tests/faz0/segment-rollup.test.ts:39` emsali) ve `Refund` hem `userId`
 * hem `type` ister. `StoreProduct`ın ürün kimlikleri UNIQUE olduğu için her
 * çağrı kendi benzersizini üretir — aynı Gold tutarını iki test kullanabilir.
 */
async function iadeliTopupKur(userId: string, gold: number) {
  const n = ++fikstürSayaci;
  // Fikstür UYDURULMADI — `tests/faz0/segment-rollup.test.ts:39` emsali:
  // `TopUp` bir `StoreProduct` FK'sı ister (`key`/`defaultPrice` alanları YOK).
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
    data: { storeProductId: urun.id, currency: 'GOLD', amount: gold },
  });
  const purchase = await prisma.purchase.create({
    data: {
      userId,
      provider: PaymentProvider.APPLE,
      transactionId: `${EK}tx${n}`,
      status: PurchaseStatus.REFUNDED,
      type: PurchaseType.TOPUP,
      topupId: topup.id,
      isTest: false,
    },
  });
  await prisma.refund.create({
    data: {
      purchaseId: purchase.id,
      userId,
      reason: RefundReason.ADMIN_MANUAL,
      type: PurchaseType.TOPUP,
      itemQuantity: 0,
    },
  });
  return purchase.id;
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

describe('K-6 · `reverseRefund` yarışta ÇİFT KREDİ vermez', () => {
  it('🔴 VAKUM KORUMASI: tek çağrı GERÇEKTEN kredi veriyor', async () => {
    const U = `${EK}vak`;
    await kullaniciKur(U);
    await goldVer(U, 0);
    const pid = await iadeliTopupKur(U, 500);

    const r = await reverseRefund(pid);
    expect({ reversed: r.reversed, gold: await goldMiktari(U) }).toEqual({
      reversed: true,
      gold: 500,
    });
  }, 90000);

  it('🔴 BRIEF KRİTERİ: iki eşzamanlı geri-alma — kredi BİR KEZ verilir', async () => {
    const U = `${EK}yar`;
    await kullaniciKur(U);
    await goldVer(U, 0);
    const pid = await iadeliTopupKur(U, 500);

    // Kusurlu hâlde: ikisi de `reversedAt === null` okur, ikisi de kredi
    // verir ⇒ 1000 Gold. Doğru davranış: 500.
    const sonuclar = await Promise.allSettled([reverseRefund(pid), reverseRefund(pid)]);
    const basarili = sonuclar.filter(
      s => s.status === 'fulfilled' && s.value.reversed,
    ).length;

    expect({
      gold: await goldMiktari(U),
      reversedDonenSayisi: basarili,
      neden:
        'Apple retry + elle tetik aynı anda gelebilir. İdempotency kontrolü ' +
        'transaction DIŞINDA okunursa ikisi de kazanır ve item/gold iki kez yüklenir.',
    }).toMatchObject({ gold: 500, reversedDonenSayisi: 1 });
  }, 120000);

  it('ÜÇÜNCÜ ÇAĞRI NO-OP — damga kalıcı', async () => {
    const U = `${EK}nop`;
    await kullaniciKur(U);
    await goldVer(U, 0);
    const pid = await iadeliTopupKur(U, 300);

    await reverseRefund(pid);
    const ikinci = await reverseRefund(pid);
    expect({ ikinci: ikinci.reversed, gold: await goldMiktari(U) }).toEqual({
      ikinci: false,
      gold: 300,
    });
  }, 90000);
});

describe('K-5 · kredi ATOMİK — araya giren grant silinmez', () => {
  it('🔴 geri-alma ile eşzamanlı bir grant KAYBOLMAZ', async () => {
    const U = `${EK}atm`;
    await kullaniciKur(U);
    await goldVer(U, 100);
    const pid = await iadeliTopupKur(U, 500);
    const itemId = await goldItemId();

    // Kusurlu (oku-hesapla-yaz) hâlde: `kredile` 100 okur, 600 yazar; araya
    // giren +50 atomik artış EZİLİR ⇒ 600. Doğru davranış: 650.
    await Promise.all([
      reverseRefund(pid),
      prisma.userItem.update({
        where: { user_item_unique_user_item: { userId: U, itemId, level: 0 } },
        data: { quantity: { increment: 50 } },
      }),
    ]);

    expect({
      gold: await goldMiktari(U),
      neden:
        'Mutlak yazım, okuma-yazma penceresinde gelen atomik bir artışı siler. ' +
        'READ COMMITTED bunu engellemez — aynı satır okunup üzerine yazılır.',
    }).toMatchObject({ gold: 650 });
  }, 120000);
});

describe('K-5 · YAPI — miktar ATOMİK yazılır, JS\'te hesaplanmaz', () => {
  /**
   * 🔴 NEDEN YAPISAL BİR İDDİA DA GEREKLİ.
   *
   * Yukarıdaki davranış testi `Promise.all` ile kurulu ve ÇAKIŞMAYI GARANTİ
   * ETMEZ: araya giren artış transaction penceresinin dışına düşerse
   * oku-hesapla-yaz bile doğru sonucu verir. Nitekim mutasyon (M2: atomik
   * `increment` → RMW) ilk turda YEŞİL kaldı — test o yola ulaşmıyordu
   * ([[feedback_koruma_zamanlamaya_birakilmaz]]).
   *
   * Emsal `tests/reward/kontenjan-yarisi.test.ts` çözümü yazmış: davranışın
   * yanına, korumanın ŞEKLİNİ ölçen bir iddia konur.
   */
  function yalnizKod(): string {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('path');
    return fs
      .readFileSync(path.join(process.cwd(), 'src/features/refund/refund.service.ts'), 'utf-8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map((l: string) => (l.trimStart().startsWith('//') ? '' : l))
      .join('\n');
  }

  it('🔴 VAKUM: yorum sökücü çalıştı (kural yorumda da yazılı)', () => {
    const kod = yalnizKod();
    expect(kod.length).toBeGreaterThan(1000);
    expect(kod).not.toContain('OKU-HESAPLA-YAZ SÖKÜLDÜ');
  });

  it('🔴 tek geçiş ATOMİK `increment` kullanıyor', () => {
    const kod = yalnizKod();
    expect(kod).toMatch(/update:\s*\{\s*quantity:\s*\{\s*increment:\s*delta\s*\}/);
  });

  it('🔴 `userItem` MUTLAK miktarla yazılmıyor — RMW deseni kalmadı', () => {
    const kod = yalnizKod();
    // (a) `(x?.quantity ?? 0) ±` — JS'te hesaplama
    const jsHesap = [...kod.matchAll(/\?\.quantity\s*\?\?\s*0\s*\)\s*[-+]/g)].length;
    // (b) `mevcut.quantity + qty` — aynı sınıf
    const jsToplam = [...kod.matchAll(/\.quantity\s*[-+]\s*\w/g)].length;
    expect({
      jsHesap,
      jsToplam,
      neden:
        'Mutlak yazım, okuma-yazma penceresinde gelen atomik bir artışı EZER. ' +
        'Aynı serviste P1X tarafı satır kilidiyle doğru yapıyordu; item tarafı almamıştı.',
    }).toMatchObject({ jsHesap: 0, jsToplam: 0 });
  });
});

describe('K-7 · Google webhook — KALICI hata 200, GEÇİCİ hata 5xx', () => {
  const ORJ = process.env.GOOGLE_PUBSUB_SECRET;
  beforeAll(() => {
    process.env.GOOGLE_PUBSUB_SECRET = 'test-secret';
  });
  afterAll(() => {
    process.env.GOOGLE_PUBSUB_SECRET = ORJ;
  });

  function sahteRes() {
    const kayit: { kod?: number; govde?: string } = {};
    const res = {
      status(k: number) {
        kayit.kod = k;
        return this;
      },
      send(g: string) {
        kayit.govde = g;
        return this;
      },
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return { res: res as any, kayit };
  }

  const istek = (data: string) =>
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    ({ query: { token: 'test-secret' }, get: () => '', body: { message: { data, messageId: 'm1' } } } as any);

  it('🔴 VAKUM: geçerli mesaj 200 alıyor (yoksa aşağıdaki ayrım anlamsız)', async () => {
    const { res, kayit } = sahteRes();
    const gecerli = Buffer.from(JSON.stringify({ version: '1.0' })).toString('base64');
    await handleGoogleWebhook(istek(gecerli), res, (() => undefined) as never);
    expect(kayit.kod).toBe(200);
  }, 60000);

  it('AYRIŞTIRILAMAYAN mesaj → 200 (kalıcı hata, zehirli-mesaj döngüsü açılmaz)', async () => {
    const { res, kayit } = sahteRes();
    const bozuk = Buffer.from('bu JSON değil {{{').toString('base64');
    await handleGoogleWebhook(istek(bozuk), res, (() => undefined) as never);
    expect({ kod: kayit.kod, govde: kayit.govde }).toMatchObject({ kod: 200 });
  }, 60000);

  it('🔴 BRIEF KRİTERİ: İŞLEME hatası → 5xx (Pub/Sub yeniden gönderir)', async () => {
    const casus = jest
      .spyOn(refundService, 'processGoogleRefund')
      .mockRejectedValueOnce(new Error('DB düştü'));

    const { res, kayit } = sahteRes();
    const gecerli = Buffer.from(
      JSON.stringify({ oneTimeProductNotification: { purchaseToken: 't', sku: 's', notificationType: 2 } }),
    ).toString('base64');
    await handleGoogleWebhook(istek(gecerli), res, (() => undefined) as never);

    expect({
      kod: kayit.kod,
      cagrildi: casus.mock.calls.length,
      neden:
        '200 dönmek Pub/Sub için ACK demektir; mesaj bir daha gelmez ve iade ' +
        'KALICI olarak kaybolur (para iade edilmiş, grant geri alınmamış).',
    }).toMatchObject({ kod: 503, cagrildi: 1 });
    casus.mockRestore();
  }, 60000);
});
