/**
 * KALKAN §6-6 (2026-08-09) — CONSUMPTION_REQUEST CEVAPLAYICISI.
 *
 * Apple, bir consumable iade talebinde "teslim ettin mi / tüketildi mi /
 * hesap ne durumda" diye sorar (App Store Server Notification:
 * CONSUMPTION_REQUEST). Cevap, iade kararına GİRDİDİR — bugüne dek bu kanal
 * loglanıp geçiliyordu: teslim ettiğimiz Gold'un iadesine karşı elimizdeki
 * tek meşru savunma sessiz kalıyordu (Apple iade köprüsüyle birlikte iade
 * SAVUNMASININ iki yarısı: köprü sonucu işler, bu cevap kararı bilgilendirir).
 *
 * DÜRÜSTLÜK KAPISI — customerConsented UYDURULAMAZ: Apple bu alanı "müşteri
 * tüketim verisinin paylaşımına rıza verdi" beyanı olarak tanımlar. Rıza
 * metni (Privacy Policy) kullanıcı tarafından yayımlanana kadar CEVAP
 * GÖNDERİLMEZ (skip + açık log). Açma anahtarı: APPLE_CONSUMPTION_CONSENT=1
 * (.env — flip kullanıcının kararıdır, koddaki her şey hazır bekler).
 *
 * Alan doldurma ilkesi: BİLDİĞİMİZİ söyleriz, bilmediğimizi "undeclared"
 * bırakırız — yanlış beyan, cevapsızlıktan kötüdür.
 */
import { PaymentProvider, PurchaseStatus } from '@prisma/client';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { sendAppleConsumptionInfo } from '../store-provider';

export interface ConsumptionFacts {
  accountCreatedAt: Date | null;
  isSuspended: boolean;
  delivered: boolean;
}

/**
 * SAF payload kurucusu — App Store Server API ConsumptionRequest şeması.
 * Bucket'lar Apple'ın tanımıyla birebir; bilinmeyen alanlar 0 (undeclared).
 */
export function buildConsumptionPayload(facts: ConsumptionFacts, now: Date = new Date()) {
  return {
    // 0 undeclared · 1 0-3g · 2 3-10g · 3 10-30g · 4 30-90g · 5 90-180g ·
    // 6 180-365g · 7 365g+
    accountTenure: accountTenureBucket(facts.accountCreatedAt, now),
    appAccountToken: '',
    // Tüketim izlenmiyor (Gold havuza karışır) → 0 undeclared. Yanlış
    // "tüketildi" beyanı yasak.
    consumptionStatus: 0,
    customerConsented: true, // gönderim ancak rıza kapısı açıkken olur
    // 0 teslim edildi ve çalışıyor · teslim kanıtımız Purchase COMPLETED
    deliveryStatus: facts.delivered ? 0 : 5,
    lifetimeDollarsPurchased: 0,
    lifetimeDollarsRefunded: 0,
    platform: 1, // Apple
    playTime: 0,
    // Teslim edilmiş consumable'da tercihimiz meşru olarak "reddet" (2);
    // teslim kanıtı yoksa tercih beyan etmeyiz (0). Karar daima Apple'ın.
    refundPreference: facts.delivered ? 2 : 0,
    sampleContentProvided: false,
    // 0 undeclared · 1 aktif · 2 askıda · 3 kapatılmış
    userStatus: facts.isSuspended ? 2 : 1,
  };
}

export function accountTenureBucket(createdAt: Date | null, now: Date): number {
  if (!createdAt) return 0;
  const days = (now.getTime() - createdAt.getTime()) / (24 * 60 * 60 * 1000);
  if (days < 0) return 0;
  if (days <= 3) return 1;
  if (days <= 10) return 2;
  if (days <= 30) return 3;
  if (days <= 90) return 4;
  if (days <= 180) return 5;
  if (days <= 365) return 6;
  return 7;
}

type ConsumptionSender = (
  transactionId: string,
  body: Record<string, unknown>,
) => Promise<boolean>;

export async function respondToConsumptionRequest(
  originalTransactionId: string,
  transactionId: string | undefined,
  send: ConsumptionSender = sendAppleConsumptionInfo,
): Promise<'sent' | 'skipped_no_consent' | 'skipped_no_purchase' | 'failed'> {
  // DÜRÜSTLÜK KAPISI — rıza beyanı uydurulamaz (üstteki blok).
  if (process.env.APPLE_CONSUMPTION_CONSENT !== '1') {
    logger.warn('apple.consumption.skipped_no_consent', {
      originalTransactionId,
      hint: 'Privacy Policy rıza metni yayımlanınca APPLE_CONSUMPTION_CONSENT=1',
    });
    return 'skipped_no_consent';
  }

  const purchase = await prisma.purchase.findFirst({
    where: {
      provider: PaymentProvider.APPLE,
      OR: [
        { transactionId: transactionId ?? originalTransactionId },
        { transactionId: originalTransactionId },
        { originalTransactionId },
      ],
    },
    select: {
      status: true,
      transactionId: true,
      user: { select: { createdAt: true, isSuspended: true } },
    },
  });

  if (!purchase) {
    // Bilmediğimiz işlem hakkında beyan YAPILMAZ.
    logger.info('apple.consumption.skipped_no_purchase', { originalTransactionId });
    return 'skipped_no_purchase';
  }

  const payload = buildConsumptionPayload({
    accountCreatedAt: purchase.user?.createdAt ?? null,
    isSuspended: purchase.user?.isSuspended === true,
    delivered: purchase.status === PurchaseStatus.COMPLETED,
  });

  const ok = await send(transactionId ?? purchase.transactionId, payload);
  return ok ? 'sent' : 'failed';
}
