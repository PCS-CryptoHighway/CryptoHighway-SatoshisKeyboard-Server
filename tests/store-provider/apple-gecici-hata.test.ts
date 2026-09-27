/**
 * APPLE DOĞRULAMASI: SONUÇSUZ mu, HÜKÜM mü? (DERSLER KARAR 19b, 2026-09-27)
 *
 * ═══ KAPATTIĞI KUSUR (teşhis `wf_6217c4df-57c`) ═══════════════════════════
 * `validatePurchase` her düşüşü tek şekle indiriyordu: `success:false`.
 * Oysa iki AYRI gerçek vardı:
 *   · HÜKÜM   — Apple işlemi tanımıyor (404, iki ortamda) ya da imza geçmedi.
 *               Para yolu haklı olarak kapanır: 400.
 *   · SONUÇSUZ — 5xx / 5000001 / 429 / ağ / 401-403 (bizim anahtar) / anahtar
 *               dosyası okunamadı (ENOENT; `generateJWT` try DIŞINDAYDI → 500).
 *               İşlem geçerli olabilir; yalnız SORULAMADI.
 * İkisi de istemciye "doğrulama hatası" gidiyor, ödenmiş teslimin kaydı
 * kalmıyordu. Şimdi adaptör `transient` alanıyla ayırır; `purchase.service`
 * ve `subscription-purchase.service` sonuçsuzu 503 + bekleyen teslim kaydına
 * çevirir (`tests/purchase/bekleyen-teslim.test.ts`).
 *
 * ═══ ÖLÇÜM YOLU ═══════════════════════════════════════════════════════════
 * HTTP katmanı mock (axios), imza `jsonwebtoken.sign` mock, anahtar dosyası
 * `fs.readFileSync` spy — YALNIZ ENOENT senaryosunda gerçek dosya sistemi
 * (var olmayan bir Key ID) kullanılır; sınanan şey tam o yol. JWS doğrulayıcı
 * mock: bir senaryoda GERÇEK `VerificationException` fırlatır.
 * Karşı iddia (başarı yolu `transient` taşımaz) zorunlu: her düşüşü sonuçsuz
 * sayan bir kod da "geçici" testlerinde yeşil olurdu.
 */
import type { AxiosInstance } from 'axios';
import fs from 'fs';

const getMock = jest.fn();
const verifyMock = jest.fn();

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create: jest.fn(() => ({ get: getMock, put: jest.fn() }) as unknown as AxiosInstance),
  },
}));
jest.mock('jsonwebtoken', () => ({
  __esModule: true,
  default: { sign: jest.fn(() => 'test.jwt.token') },
}));
jest.mock('../../src/features/store-provider/apple.jws-verifier', () => {
  const lib = jest.requireActual('@apple/app-store-server-library');
  return {
    verifyAndDecodeTransaction: (...a: unknown[]) => verifyMock(...a),
    VerificationException: lib.VerificationException,
  };
});
jest.mock('../../src/core/config/logger', () => ({
  __esModule: true,
  default: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppleStoreAdapter } = require('../../src/features/store-provider/apple.adapter');
const { VerificationException, VerificationStatus } = jest.requireActual(
  '@apple/app-store-server-library',
);

const httpHata = (status: number, errorCode?: number) => {
  const e = new Error(`apple ${status}`) as Error & { response?: unknown };
  e.response = { status, data: errorCode ? { errorCode } : {} };
  return e;
};
const agHatasi = (code: string) => {
  const e = new Error(code) as Error & { code?: string };
  e.code = code;
  return e;
};
const anahtarVar = () =>
  (jest.spyOn(fs, 'readFileSync') as jest.SpyInstance).mockReturnValue('-----BEGIN PRIVATE KEY-----\ntest');

beforeEach(() => {
  getMock.mockReset();
  verifyMock.mockReset();
  process.env.APPLE_ISSUER_ID = 'issuer-test';
  process.env.APPLE_KEY_ID = 'TESTKEY';
  process.env.APPLE_IAP = 'sandbox';
});
afterEach(() => jest.restoreAllMocks());

describe('SONUÇSUZ (transient:true) — işlem geçersiz DEĞİL, sorulamadı', () => {
  it('🔴 anahtar dosyası okunamıyor (ENOENT) → transient:true + APPLE_KEY_UNREADABLE; Apple\'a HİÇ sorulmaz', async () => {
    process.env.APPLE_KEY_ID = `YOK_${Date.now()}`; // secrets/AuthKey_YOK_….p8 yok
    const a = new AppleStoreAdapter();
    const r = await a.validatePurchase('tx-enoent');
    expect(r).toMatchObject({
      success: false,
      isValid: false,
      transient: true,
      error: 'APPLE_KEY_UNREADABLE',
      transactionId: 'tx-enoent',
    });
    expect(getMock).not.toHaveBeenCalled();
  });

  it('🔴 5xx dört denemede de → transient:true (denemeler bitti, hüküm yok); 4 çağrı', async () => {
    anahtarVar();
    getMock.mockRejectedValue(httpHata(500));
    const r = await new AppleStoreAdapter().validatePurchase('tx-5xx');
    expect(r).toMatchObject({ success: false, transient: true, transactionId: 'tx-5xx' });
    expect(getMock).toHaveBeenCalledTimes(4);
  });

  it('5000001 (GeneralInternalError) sürerse → transient:true', async () => {
    anahtarVar();
    getMock.mockRejectedValue(httpHata(500, 5000001));
    const r = await new AppleStoreAdapter().validatePurchase('tx-5000001');
    expect(r.transient).toBe(true);
  });

  it('ağ hatası (ECONNRESET) → transient:true', async () => {
    anahtarVar();
    getMock.mockRejectedValue(agHatasi('ECONNRESET'));
    const r = await new AppleStoreAdapter().validatePurchase('tx-ag');
    expect(r.transient).toBe(true);
  });

  it('429 hız sınırı → transient:true', async () => {
    anahtarVar();
    getMock.mockRejectedValue(httpHata(429));
    const r = await new AppleStoreAdapter().validatePurchase('tx-429');
    expect(r.transient).toBe(true);
  });

  it('401 (bizim anahtar/yetki) → transient:true, TEK çağrı (tekrar çözmez ama işlemin suçu değil)', async () => {
    anahtarVar();
    getMock.mockRejectedValue(httpHata(401));
    const r = await new AppleStoreAdapter().validatePurchase('tx-401');
    expect(r.transient).toBe(true);
    expect(getMock).toHaveBeenCalledTimes(1);
  });
});

describe('HÜKÜM (transient:false) — para yolu haklı olarak kapanır', () => {
  it('🔴 404 iki ortamda da → transient:false; 2 çağrı (ayardaki + öteki ortam)', async () => {
    anahtarVar();
    getMock.mockRejectedValue(httpHata(404));
    const r = await new AppleStoreAdapter().validatePurchase('tx-404');
    expect(r).toMatchObject({ success: false, transient: false, error: 'Transaction not found. (404)' });
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('🔴 imza doğrulaması düştü (VerificationException) → transient:false', async () => {
    anahtarVar();
    getMock.mockResolvedValue({ data: { signedTransactionInfo: 'jws' } });
    verifyMock.mockRejectedValue(new VerificationException(VerificationStatus.VERIFICATION_FAILURE));
    const r = await new AppleStoreAdapter().validatePurchase('tx-imza');
    expect(r.success).toBe(false);
    expect(r.transient).toBe(false);
  });

  it('KARŞI İDDİA: başarı yolu transient TAŞIMAZ', async () => {
    anahtarVar();
    getMock.mockResolvedValue({ data: { signedTransactionInfo: 'jws' } });
    verifyMock.mockResolvedValue({ transactionId: 'tx-ok', productId: 'p.ok', environment: 'Sandbox' });
    const r = await new AppleStoreAdapter().validatePurchase('tx-ok');
    expect(r).toMatchObject({ success: true, isValid: true, productId: 'p.ok', isTest: true });
    expect(r.transient).toBeUndefined();
  });
});
