import { webhookV2 } from '../../src/features/v3-apple/apple.controller';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';

jest.mock('../../src/features/subscription/subscription.service', () => ({
  processAppleWebhook: jest.fn(),
}));

/**
 * SESSİZ KAYIP: APPLE PARAYI ALDI, OYUNCU SÜRESİ DOLMUŞ GÖRÜNÜYOR.
 *
 * Webhook controller'ı HER hatada 200 dönüyordu ("prevent retries"). Ama
 * servis katmanı ayrımı zaten doğru yapıyor:
 *   • imza/eksik-alan hatası → THROW ETMEZ, `{ success:false }` döner
 *   • işleme hatası (DB/transaction) → THROW EDER
 * Controller ikisini 200'e düzleyince o ayrım yok oluyordu.
 *
 * Bedeli somut ve zincirlidir:
 *   1. `DID_RENEW`, `expiresAt`i ileri taşıyan TEK olaydır.
 *   2. Yenileme sırasında geçici bir DB hatası olursa satır eski tarihte kalır.
 *   3. Aylık telafi cron'u o aboneliği ATLAR (`expiresAt < now` → skip).
 *   4. Apple 200 aldığı için bildirimi BİR DAHA GÖNDERMEZ.
 *   → Ödeyen oyuncu bir sonraki aya kadar süresi dolmuş sayılır; kimse
 *     fark etmez çünkü hiçbir yerde hata görünmez.
 *
 * Apple ASSN v2 2xx olmayan yanıtta bildirimi TEKRAR GÖNDERİR. Çivilenen
 * invaryant: **işlenemeyen bildirim 2xx ALMAZ.**
 */

const mockProcess = processAppleWebhook as jest.MockedFunction<typeof processAppleWebhook>;

function makeRes() {
  const res: any = {};
  res.sendStatus = jest.fn().mockReturnValue(res);
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

beforeEach(() => {
  mockProcess.mockReset();
});

describe('Apple webhook — işlenemeyen bildirim tekrar istenir', () => {
  it('İŞLEME HATASI (DB) → 500, Apple tekrar gönderir', async () => {
    mockProcess.mockRejectedValue(new Error('db connection lost'));
    const res = makeRes();

    await webhookV2({ body: { signedPayload: 'jws' } } as any, res, jest.fn() as any);

    // Eski hâlde burası 200'dü: bildirim kaybolur, yenileme hiç uygulanmaz.
    expect(res.sendStatus).toHaveBeenCalledWith(500);
  });

  it('BAŞARILI işleme → 200', async () => {
    mockProcess.mockResolvedValue({ success: true } as any);
    const res = makeRes();

    await webhookV2({ body: { signedPayload: 'jws' } } as any, res, jest.fn() as any);

    expect(res.sendStatus).toHaveBeenCalledWith(200);
  });

  it('İMZA DOĞRULANMADI → 200 (servis throw ETMEZ; tekrar denenecek şey yok)', async () => {
    // Servisin gerçek davranışı: VerificationException yakalanır ve
    // `{ success:false, reason:'verification_failed' }` DÖNER. Bu bildirim
    // Apple'dan gelmemiş olabilir; tekrar istemek anlamsızdır.
    mockProcess.mockResolvedValue({ success: false, reason: 'verification_failed' } as any);
    const res = makeRes();

    await webhookV2({ body: { signedPayload: 'bozuk' } } as any, res, jest.fn() as any);

    expect(res.sendStatus).toHaveBeenCalledWith(200);
  });

  it('signedPayload YOK → 200, servis hiç çağrılmaz', async () => {
    const res = makeRes();

    await webhookV2({ body: {} } as any, res, jest.fn() as any);

    expect(res.sendStatus).toHaveBeenCalledWith(200);
    expect(mockProcess).not.toHaveBeenCalled();
  });
});
