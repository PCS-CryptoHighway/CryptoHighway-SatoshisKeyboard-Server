/**
 * 🔴 G-2 · SATIN ALMA KULLANICIYA BAĞLANMIYORDU (`appAccountToken`)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * İstemci StoreKit'te `appAccountToken`u satın alma anında kendi kullanıcı
 * kimliğine set eder ve Apple onu **imzalı** `JWSTransactionDecodedPayload`ta
 * geri verir. `IValidationResult` bu alanı **hiç taşımıyordu** ⇒ sunucu
 * *"bu işlem gerçekten bu hesabın mı"* sorusunu **soramıyordu**: satın alma
 * ÇAĞIRANIN hesabına bağlanıyordu.
 *
 * ⇒ Geçerli bir `transactionId` ele geçiren biri (paylaşılmış cihaz · sızmış
 * makbuz) onu kendi hesabından bildirip ürünü **sahiplenirdi**.
 * `@@unique(provider, transactionId)` yalnız **İKİNCİ** talebi durdurur —
 * yani hırsız önce davranırsa **kazanır**.
 *
 * ═══ 🔴 BU NÖBETİN SINIRI — YAZILI ══════════════════════════════════════
 * Kapı **zorunlu kılınmadı**: alan boşsa REDDETMEZ, ayırt edici bir satırla
 * **ÖLÇER** (`purchase.integrity.ownerUnbound`). Sebep T9: bugünkü iOS bu
 * alanı **göndermiyor** ve zorunlu kılmak **her satın almayı kırardı**.
 * Sayı, iOS yarısı indikten sonra kapının sıkılaştırılabileceği ANI verir —
 * tahminle değil ölçümle.
 *
 * ⚠ Ve KARARIN kendisi burada YAPISAL olarak çivili, davranışsal değil:
 * dal `processPurchase`ın içinde satır içi ve tam akış ~200 satırlık fixture
 * ister (StoreProduct + TopUp/Pack + MemoryCore + …). Emsal aynı sınıfta
 * aynı yolu seçiyor (`tests/purchase/canli-satis-kaniti.test.ts` — `isTest`
 * zinciri). Adaptör yarısı ise GERÇEKTEN koşturuluyor (aşağıda).
 */
import fs from 'fs';
import path from 'path';
import type { AxiosInstance } from 'axios';

const getMock = jest.fn();

jest.mock('axios', () => ({
  __esModule: true,
  default: { create: jest.fn(() => ({ get: getMock }) as unknown as AxiosInstance) },
}));

// JWS doğrulaması testin ölçtüğü şey DEĞİL — sertifika zinciri ayrı bir
// kalemin konusu. Burada yalnız "çözülmüş yükteki alan taşınıyor mu" ölçülür.
jest.mock('../../src/features/store-provider/apple.jws-verifier', () => ({
  __esModule: true,
  verifyAndDecodeTransaction: jest.fn(),
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppleStoreAdapter } = require('../../src/features/store-provider/apple.adapter');
// eslint-disable-next-line @typescript-eslint/no-var-requires
const jws = require('../../src/features/store-provider/apple.jws-verifier');

const oku = (rel: string) => fs.readFileSync(path.join(__dirname, '../..', rel), 'utf-8');

describe('G-2 · satın alma sahibi imzalı yükten okunur', () => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let adapter: any;

  beforeEach(() => {
    getMock.mockReset();
    jws.verifyAndDecodeTransaction.mockReset();
    getMock.mockResolvedValue({ data: { signedTransactionInfo: 'imzali-yuk' } });
    adapter = new AppleStoreAdapter();
    // ⚠ İMZALAMA STUB'LANIR — `generateJWT` diskten `secrets/AuthKey_*.p8`
    // okur ve testin ölçtüğü şey imza DEĞİL, alanın taşınmasıdır. Emsal aynı
    // gerekçeyle private `getWithRetry`i doğrudan çağırıyor
    // (`tests/store-provider/apple-retry-siniflandirmasi.test.ts`); burada
    // `validatePurchase`ın TAMAMI koşsun istediğim için imza noktası
    // susturuluyor, akış değil.
    adapter.generateJWT = () => 'sahte-token';
  });

  it('🔴 VAKUM KORUMASI: adaptör GERÇEKTEN koşuyor ve sonuç üretiyor', async () => {
    // Bu olmadan "alan taşındı" iddiası boşluğa bakar: hiç koşmayan bir
    // adaptör de `undefined` döndürürdü.
    jws.verifyAndDecodeTransaction.mockResolvedValue({
      transactionId: 'tx-1',
      productId: 'urun-1',
    });
    const sonuc = await adapter.validatePurchase('tx-1');
    expect(sonuc.isValid).toBe(true);
    expect(sonuc.productId).toBe('urun-1');
  });

  it('🔴 ASIL İDDİA: `appAccountToken` imzalı yükten SONUCA taşınır', async () => {
    jws.verifyAndDecodeTransaction.mockResolvedValue({
      transactionId: 'tx-2',
      productId: 'urun-1',
      appAccountToken: 'kullanici-A',
    });
    const sonuc = await adapter.validatePurchase('tx-2');
    expect(sonuc.appAccountToken).toBe('kullanici-A');
  });

  it('🔴 ALAN YOKSA `undefined` — "boş dize" DEĞİL (kapı ayrımı buna dayanıyor)', async () => {
    // Kapı `if (validationResult.appAccountToken)` ile ayırıyor; boş dize de
    // falsy olurdu ama `undefined` "istemci göndermedi"yi DOĞRU anlatır.
    jws.verifyAndDecodeTransaction.mockResolvedValue({
      transactionId: 'tx-3',
      productId: 'urun-1',
    });
    const sonuc = await adapter.validatePurchase('tx-3');
    expect(sonuc.appAccountToken).toBeUndefined();
  });

  it('🔴 ZİNCİR: arayüz → adaptör → kapı, üç halka da yerinde', () => {
    // 🔬 HANGİ HALKA DERLEYİCİ KORUMALI, HANGİSİ DEĞİL — ÖLÇÜLDÜ, tahmin
    // edilmedi (2026-08-30). İlk yazımda buraya *"opsiyonel alan, tip hatası
    // VERMEZ"* yazmıştım; **yanlıştı**:
    //   · ARAYÜZ alanı sökülürse `tsc` **3 hata** verir (adaptör ataması +
    //     kapının iki okuması) ⇒ o halka DERLEYİCİ korumalı, testten güçlü.
    //     Mutasyonu `Tests: 0 total` üretir — yani kanıt DEĞİL, körlük.
    //   · ADAPTÖR ataması ve KAPININ karşılaştırması sökülürse **sorunsuz
    //     derlenir** ⇒ koruma yok olur, hiçbir tip hatası çıkmaz.
    // Bu iddia tam da o iki halka için var (M1 · M2 · M3 onları kırıyor).
    // Emsal: `canli-satis-kaniti` `isTest` zinciri.
    expect(oku('src/features/store-provider/store-provider.interfaces.ts'))
      .toMatch(/appAccountToken\?\s*:\s*string/);
    expect(oku('src/features/store-provider/apple.adapter.ts'))
      .toMatch(/appAccountToken:\s*transactionInfo\.appAccountToken/);

    const svc = oku('src/features/purchase/purchase.service.ts');
    // Kapı FİİLEN karşılaştırıyor — yalnız okumuyor.
    // 21.301: ham `!== command.userId` DEĞİL — jeton uid'den türetilen UUID.
    expect(svc).toMatch(/!jetonBuHesabinMi\(validationResult\.appAccountToken,\s*command\.userId\)/);
    expect(svc).toMatch(/PURCHASE_OWNER_MISMATCH/);
    // Ve bağsız hâl ÖLÇÜLÜYOR (sessizce geçilmiyor).
    expect(svc).toMatch(/purchase\.integrity\.ownerUnbound/);
  });

  it('🔴 KAPI BUGÜN ZORUNLU DEĞİL — ve bu BİLEREK öyle (sınır çivili)', () => {
    // İddia: boş alan REDDEDİLMİYOR. Bu bir eksik değil, T9 kısıtı —
    // zorunlu kılmak bugünkü her satın almayı kırardı. Biri sıkılaştırmaya
    // kalkarsa iOS yarısı inmeden bu satır onu durdurur.
    const svc = oku('src/features/purchase/purchase.service.ts');
    const bas = svc.indexOf('purchase.integrity.ownerUnbound');
    expect(bas).toBeGreaterThan(-1);

    // ⚠ ÇAPA `else` BLOĞUNUN KENDİSİ — karakter penceresi DEĞİL. İlk yazımda
    // geriye 400 karakter bakmıştım ve pencere UYUŞMAZLIK dalının `throw`unu
    // yakalayıp testi haksız yere kırdı: iddia "bağsız hâl reddetmiyor" iken
    // ölçtüğü şey "yakınlarda hiç throw yok" olmuştu.
    const elseBas = svc.lastIndexOf('} else {', bas);
    expect(elseBas).toBeGreaterThan(-1);
    const blok = svc.slice(elseBas, bas + 200);
    expect(blok).toMatch(/logger\.warn/); // reddetmiyor, ÖLÇÜYOR
    expect(blok).not.toMatch(/throw new HttpError/);

    // Ve ikizi: UYUŞMAZLIK dalı gerçekten REDDEDİYOR (kapı tek yönlü değil).
    expect(svc).toMatch(/PURCHASE_OWNER_MISMATCH/);
  });
});
