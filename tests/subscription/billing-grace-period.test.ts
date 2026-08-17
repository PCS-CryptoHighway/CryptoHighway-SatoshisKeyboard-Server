/**
 * BILLING GRACE PERIOD — ÖDEYEN ABONE ERKEN DÜŞÜRÜLMEZ (2026-08-17).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * The Reader ASC'de "Turn On Billing Grace Period" diyaloğunu açtı. Diyaloğun
 * KENDİ cümlesi bir yükümlülük koyuyor:
 *   *"As the developer, you'll be required to ... provide paid services to
 *    subscribers during this grace period."*
 *
 * O an ölçüldü: `subscription.service.ts` `DID_FAIL_TO_RENEW`i `EXPIRED` ile
 * AYNI DALDA tutuyordu ve `subtype`ı HİÇ okumuyordu. Grace KAPALIYKEN bu
 * doğruydu. Ama grace AÇILDIĞI AN aynı kod, Apple'ın grace'i BAŞLATTIĞI
 * bildirimde aboneyi ANINDA düşürürdü:
 *   · özelliğin tüm faydası sıfırlanır (abone yine erişimini kaybeder),
 *   · Apple'ın yukarıdaki şartı ihlal edilir.
 * Yani ASC'deki düğmeye basmak, bu düzeltme olmadan **hiçbir şey
 * değiştirmezdi** — "açtım ama işe yaramadı" sınıfının bir örneği daha.
 *
 * ═══ APPLE'IN SEMANTİĞİ (kütüphane sabitleriyle, tahminle değil) ═════════
 *   `DID_FAIL_TO_RENEW` + `GRACE_PERIOD` → grace BAŞLADI, erişim KORUNUR
 *   `DID_FAIL_TO_RENEW` (subtype yok)    → grace yok, biter
 *   `GRACE_PERIOD_EXPIRED`               → grace kurtarmadı, biter
 *   `EXPIRED`                            → biter
 *
 * Çivilenen invaryant: **grace başlangıcında abonelik durumu YAZILMAZ.**
 */
import { NotificationTypeV2, Subtype } from '@apple/app-store-server-library';

const ORIG_TX = 'grace-test-original-tx';

// JWS doğrulaması mock'lanır — bu test imza yolunu değil KARAR yolunu sınar.
jest.mock('../../src/features/store-provider/apple.jws-verifier', () => ({
  verifyAndDecodeNotification: jest.fn(),
  verifyAndDecodeTransaction: jest.fn(),
  verifyAndDecodeRenewalInfo: jest.fn(),
  VerificationException: class VerificationException extends Error {},
}));

// ⚠ `$transaction` callback'i GERÇEKTEN çağırmalı: durum güncellemesi
// `prisma.$transaction(async tx => tx.userSubscription.update(...))` içinde
// yapılıyor, yani spy `tx` üzerinde olmalı. İlk yazımda callback'i çağırmayan
// bir mock kullandım ve dört test düştü — KOD DEĞİL TESTİM yanlıştı; hatayı
// okumadan "kusur buldum" demedim.
jest.mock('../../src/core/config/db', () => {
  const userSubscription = { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() };
  const client: any = {
    userSubscription,
    purchase: { findFirst: jest.fn() },
    userRole: { deleteMany: jest.fn(), create: jest.fn(), findFirst: jest.fn() },
  };
  client.$transaction = jest.fn(async (cb: any) =>
    typeof cb === 'function' ? cb(client) : undefined,
  );
  return { __esModule: true, default: client };
});

import {
  verifyAndDecodeNotification,
  verifyAndDecodeTransaction,
} from '../../src/features/store-provider/apple.jws-verifier';
import prisma from '../../src/core/config/db';
import { processAppleWebhook } from '../../src/features/subscription/subscription.service';

const mockNotif = verifyAndDecodeNotification as jest.Mock;
const mockTx = verifyAndDecodeTransaction as jest.Mock;
const db = prisma as unknown as {
  userSubscription: { findUnique: jest.Mock; update: jest.Mock; create: jest.Mock };
  purchase: { findFirst: jest.Mock };
};

function bildirim(type: NotificationTypeV2, subtype?: Subtype) {
  mockNotif.mockResolvedValue({
    notificationType: type,
    subtype,
    data: { signedTransactionInfo: 'jws' },
  });
  mockTx.mockResolvedValue({
    originalTransactionId: ORIG_TX,
    expiresDate: Date.now() + 86_400_000,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  // Abonelik VAR — yani "bulunamadı" dalına düşülmüyor; test edilen şey
  // KARAR, veri yokluğu değil.
  db.userSubscription.findUnique.mockResolvedValue({
    id: 'sub-1',
    userId: 'u-1',
    subscriptionPlan: { tierLevel: 1 },
  });
  db.userSubscription.update.mockResolvedValue({});
});

describe('Billing grace period — ödeyen abone erken düşürülmez', () => {
  it('🔴 DID_FAIL_TO_RENEW + GRACE_PERIOD → durum YAZILMAZ (erişim korunur)', async () => {
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW, Subtype.GRACE_PERIOD);

    const r = await processAppleWebhook({ signedPayload: 'x' });

    expect(r).toEqual({ success: true });
    // Kritik iddia: hiçbir durum güncellemesi YOK. Eski kodda burada
    // EXPIRED yazılıyordu ve grace'in tüm faydası siliniyordu.
    expect(db.userSubscription.update).not.toHaveBeenCalled();
    // `expiresAt`e de dokunulmamalı: Apple bu aşamada yeni bir bitiş tarihi
    // VAAT ETMEZ; yazmak, kurtarma olursa yanlış tarihi çivilemek olurdu.
    expect(db.userSubscription.findUnique).not.toHaveBeenCalled();
  });

  it('DID_FAIL_TO_RENEW (subtype YOK) → EXPIRED yazılır', async () => {
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW);

    await processAppleWebhook({ signedPayload: 'x' });

    // Grace yoksa davranış AYNEN eskisi gibi kalmalı — bu test o
    // regresyon sınırıdır (düzeltme "her şeyi sustur"a kaymasın).
    expect(db.userSubscription.update).toHaveBeenCalled();
    const arg = db.userSubscription.update.mock.calls[0][0];
    expect(arg.data.status).toBe('EXPIRED');
  });

  it('GRACE_PERIOD_EXPIRED → EXPIRED yazılır (grace kurtarmadı)', async () => {
    bildirim(NotificationTypeV2.GRACE_PERIOD_EXPIRED);

    await processAppleWebhook({ signedPayload: 'x' });

    expect(db.userSubscription.update).toHaveBeenCalled();
    expect(db.userSubscription.update.mock.calls[0][0].data.status).toBe('EXPIRED');
  });

  it('EXPIRED → EXPIRED yazılır', async () => {
    bildirim(NotificationTypeV2.EXPIRED);

    await processAppleWebhook({ signedPayload: 'x' });

    expect(db.userSubscription.update).toHaveBeenCalled();
    expect(db.userSubscription.update.mock.calls[0][0].data.status).toBe('EXPIRED');
  });

  it('GRACE_PERIOD subtype YALNIZ DID_FAIL_TO_RENEW dalında muaf — sınır testi', async () => {
    // Aynı subtype başka bir bildirimde gelirse muafiyet UYGULANMAMALI;
    // aksi hâlde muafiyet sessizce genişler.
    bildirim(NotificationTypeV2.GRACE_PERIOD_EXPIRED, Subtype.GRACE_PERIOD);

    await processAppleWebhook({ signedPayload: 'x' });

    expect(db.userSubscription.update).toHaveBeenCalled();
    expect(db.userSubscription.update.mock.calls[0][0].data.status).toBe('EXPIRED');
  });
});
