/**
 * O-3 — WEBHOOK ABONELİK YARATMASI OKU-SONRA-YAZ İDİ (rapor 08, 2026-08-29)
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `updateSubscriptionStatus` sırası şuydu: `findUnique` → (yok) → `create`.
 * Aynı `originalTransactionId` için iki webhook eşzamanlı gelirse İKİSİ de
 * `null` görüyor, ikinci `create` `originalTransactionId @unique` üzerinde
 * **P2002** ile patlıyordu. Apple bir hata gördüğünde AYNI bildirimi yeniden
 * gönderir — ve her denemede aynı hatayı alır: **sonsuz retry**, düzelmeyen
 * kuyruk, ve o abonelik için sonraki bildirimlerin de gecikmesi.
 *
 * ⇒ Çözüm O-2 ile AYNI sözlük: `createMany({ skipDuplicates })` →
 *   `ON CONFLICT DO NOTHING`. Hata doğmuyor, yakalanması gerekmiyor.
 *
 * ═══ 🔴 VE KOD OKUNURKEN İKİNCİ BİR AÇIK ÇIKTI — RAPORDA YOKTU ══════════
 * Eski yaratma dalı `return newSubscription` diyordu: yani webhook'la DOĞAN
 * bir abonelik `roleToAssignId`i **hiç atamıyordu**. Rol ancak bir SONRAKİ
 * webhook geldiğinde veriliyordu; arada oyuncu ÖDEDİĞİ HÂLDE rolsüz kalıyordu.
 * ⇒ İki dal birleştirildi: yaratma artık `return` etmiyor, ORTAK güncelleme +
 *   rol yoluna düşüyor. Tek yol = ayrışamaz yol
 *   ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⚠ JWS doğrulaması mock'lanır — bu nöbet imza yolunu değil KARAR yolunu
 *   sınar (`billing-grace-period.test.ts` emsali birebir).
 */
import fs from 'fs';
import path from 'path';
import { NotificationTypeV2 } from '@apple/app-store-server-library';

const ORIG_TX = 'o3-race-original-tx';

jest.mock('../../src/features/store-provider/apple.jws-verifier', () => ({
  verifyAndDecodeNotification: jest.fn(),
  verifyAndDecodeTransaction: jest.fn(),
  verifyAndDecodeRenewalInfo: jest.fn(),
  VerificationException: class VerificationException extends Error {},
}));

jest.mock('../../src/core/config/db', () => {
  const userSubscription = {
    findUnique: jest.fn(),
    update: jest.fn(),
    create: jest.fn(),
    createMany: jest.fn(),
    findFirst: jest.fn(),
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const client: any = {
    userSubscription,
    purchase: { findFirst: jest.fn() },
    userRole: { deleteMany: jest.fn(), create: jest.fn(), findFirst: jest.fn(), upsert: jest.fn(), createMany: jest.fn() },
    subscriptionGrantLog: { findFirst: jest.fn(), create: jest.fn() },
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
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
  userSubscription: {
    findUnique: jest.Mock;
    update: jest.Mock;
    create: jest.Mock;
    createMany: jest.Mock;
  };
  purchase: { findFirst: jest.Mock };
  userRole: { upsert: jest.Mock; createMany: jest.Mock };
};

const ROL_ID = 'role-premium';

function bildirimKur() {
  mockNotif.mockResolvedValue({
    notificationType: NotificationTypeV2.SUBSCRIBED,
    data: { signedTransactionInfo: 'jws' },
  });
  mockTx.mockResolvedValue({
    originalTransactionId: ORIG_TX,
    expiresDate: Date.now() + 86_400_000,
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  bildirimKur();

  // Abonelik YOK → yaratma dalına düşülür.
  db.userSubscription.findUnique.mockResolvedValue(null);

  // Purchase VAR ve planı `roleToAssignId` taşıyor.
  db.purchase.findFirst.mockResolvedValue({
    userId: 'u-o3',
    provider: 'APPLE',
    caravanItem: {
      storeProduct: {
        id: 'sp-1',
        subscriptionPlans: [{ id: 'plan-1', roleToAssignId: ROL_ID, tierLevel: 1 }],
      },
    },
  });

  db.userSubscription.createMany.mockResolvedValue({ count: 1 });
  db.userSubscription.update.mockResolvedValue({});
});

describe('O-3 · webhook abonelik yaratma yarışı', () => {
  it('🔴 VAKUM KORUMASI: abonelik YOKKEN gerçekten yaratılıyor', async () => {
    // Bu olmadan "rol atandı" iddiası boşluğa bakar: hiç yaratılmıyorsa
    // aşağıdaki her şey anlamsız ([[feedback_vakum_basari]]).
    // Yaratmadan SONRAKİ geri okuma satırı bulur.
    db.userSubscription.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'sub-o3', userId: 'u-o3', subscriptionPlan: { roleToAssignId: ROL_ID } });

    await processAppleWebhook({ signedPayload: 'x' });

    expect(db.userSubscription.createMany).toHaveBeenCalledTimes(1);
    // Ve sahiplenme ÇAKIŞMAYA DAYANIKLI olmalı — düz `create` değil.
    expect(db.userSubscription.create).not.toHaveBeenCalled();
    expect(db.userSubscription.createMany.mock.calls[0][0]).toMatchObject({
      skipDuplicates: true,
    });
  });

  it('🔴 YARATILAN ABONELİK ROL ALIR (eski kod erken `return` ediyordu)', async () => {
    db.userSubscription.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'sub-o3', userId: 'u-o3', subscriptionPlan: { roleToAssignId: ROL_ID } });

    await processAppleWebhook({ signedPayload: 'x' });

    // 🔴 ASIL İDDİA: yaratma dalı artık ORTAK güncelleme + rol yoluna düşüyor.
    // Eskiden burada `return newSubscription` vardı ⇒ rol HİÇ atanmıyordu ve
    // oyuncu ödediği hâlde bir sonraki webhook'a kadar rolsüz kalıyordu.
    // Rol yazımı da aynı sözlükte (2026-10-01, sk-upsert-yarisi): boş update'li
    // `upsert` SELECT + INSERT koşar ve eşzamanlı ilk atamada P2002 atardı.
    expect(db.userSubscription.update).toHaveBeenCalledTimes(1);
    expect(db.userRole.upsert).not.toHaveBeenCalled();
    expect(db.userRole.createMany).toHaveBeenCalledTimes(1);
    expect(db.userRole.createMany.mock.calls[0][0]).toEqual({
      data: { userId: 'u-o3', roleId: ROL_ID },
      skipDuplicates: true,
    });
  });

  it('🔴 YARIŞI KAYBEDEN webhook DÜŞMEZ — ve iş yine tamamlanır', async () => {
    // Karşı webhook satırı önce yarattı: `ON CONFLICT DO NOTHING` ⇒ count 0.
    db.userSubscription.createMany.mockResolvedValue({ count: 0 });
    db.userSubscription.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'sub-o3', userId: 'u-o3', subscriptionPlan: { roleToAssignId: ROL_ID } });

    // Eski kodda burası P2002 fırlatırdı ⇒ Apple sonsuz retry.
    await expect(processAppleWebhook({ signedPayload: 'x' })).resolves.toBeDefined();

    // Ve kaybeden istek de durumu/rolü uyguluyor — sessizce çıkmıyor.
    expect(db.userSubscription.update).toHaveBeenCalledTimes(1);
    expect(db.userRole.createMany).toHaveBeenCalledTimes(1);
  });
});

describe('YAPISAL: yaratma dalında düz `create` KALMADI', () => {
  it('🔴 `userSubscription.create(` yaratma yolunda yok; sahiplenme `skipDuplicates` taşıyor', () => {
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/subscription/subscription.service.ts'),
      'utf-8',
    );
    // Davranış testi mock üzerinden ölçer; bu iddia KAYNAKTA düz `create`in
    // geri gelmesini yakalar — mock'lar yanılabilir, kaynak yanılmaz.
    expect(kaynak).not.toMatch(/userSubscription\.create\(/);
    expect(kaynak).toMatch(/userSubscription\.createMany\(/);
    expect(kaynak).toMatch(/skipDuplicates: true/);
  });
});
