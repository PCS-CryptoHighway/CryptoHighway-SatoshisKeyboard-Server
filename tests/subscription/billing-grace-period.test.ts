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
jest.mock('../../src/features/notification/notification.queue', () => ({
  sendNotificationEvent: jest.fn().mockResolvedValue(undefined),
}));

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
import { sendNotificationEvent } from '../../src/features/notification/notification.queue';
import { readFileSync } from 'fs';
import { resolve } from 'path';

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
    // Kritik iddia: hiçbir DURUM güncellemesi YOK. Eski kodda burada
    // EXPIRED yazılıyordu ve grace'in tüm faydası siliniyordu.
    // (Alan bazlı sınama aşağıda — `status`/`expiresAt` hâlâ yasak.)
    expect(
      db.userSubscription.update.mock.calls.some(
        ([a]: any[]) => 'status' in (a.data ?? {}) || 'expiresAt' in (a.data ?? {}),
      ),
    ).toBe(false);
    // `expiresAt`e de dokunulmamalı: Apple bu aşamada yeni bir bitiş tarihi
    // VAAT ETMEZ; yazmak, kurtarma olursa yanlış tarihi çivilemek olurdu.
    //
    // ⚠ VEKİL DÜZELTİLDİ (20.9 · 2026-09-07). Bu satır eskiden
    //     expect(db.userSubscription.findUnique).not.toHaveBeenCalled()
    // idi ve "hiçbir OKUMA yapılmadı" diyordu — oysa korumak istediği yasa
    // "hiçbir YAZMA yapılmadı"dır. Grace dalına oyuncuya haber vermek için
    // SALT-OKUR bir `userId` sorgusu eklenince nöbet kırmızı yandı, ama
    // ihlal edilen bir yasa YOKTU: okuma `expiresAt`e dokunmaz.
    // Vekil, ANLAMINA çekildi — yasa GENİŞLETİLMEDİ, DARALTILMADI: yazma
    // yollarının HEPSİ (update + create) hâlâ yasak.
    //
    // ═══ VEKİL İKİNCİ KEZ ANLAMINA ÇEKİLDİ (PK-ekonomi-05 · 2026-09-07) ═══
    // Yasa şudur ve iki yerde de yazılıdır: **grace'te DURUM ve BİTİŞ
    // yazılmaz** — çünkü ikisi de aboneyi düşürür ya da yanlış tarih çiviler.
    // Vekil ise *"satıra hiç dokunulmaz"* diyordu; bu, yasanın kendisinden
    // GENİŞ bir cümledir ve o genişlik bugün bir kusuru korur hâle geldi:
    // grace'in HİÇBİR İZİ kalmadığı için `/subscriptions/active` ödeyen
    // oyuncuya "aboneliğin yok" diyordu (rol kapısı hakkını verirken).
    // ⇒ `graceStartedAt` — grace'in KANITI — yazılabilir. Yasağın koruduğu
    //   iki alan (`status`, `expiresAt`) HÂLÂ yasak ve aşağıda ALAN ADIYLA
    //   sınanıyor; `create` de hâlâ yasak.
    // Bu bir istisna değil, vekilin düzeltilmesidir: yasa aynı kaldı.
    expect(db.userSubscription.create).not.toHaveBeenCalled();
    for (const [arg] of db.userSubscription.update.mock.calls) {
      expect(Object.keys(arg.data)).toEqual(['graceStartedAt']);
      expect(arg.data.status).toBeUndefined();
      expect(arg.data.expiresAt).toBeUndefined();
    }
  });

  it('🔴 grace BAŞLARKEN kanıtı yazılır — yoksa oyuncu "abonesi yok" görür', async () => {
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW, Subtype.GRACE_PERIOD);

    await processAppleWebhook({ signedPayload: 'x' });

    // Grace ÇIKARILAMAZ, KANITLANIR: "expiresAt geçmiş + status ACTIVE"
    // deseni, DÜŞEN BİR WEBHOOK'un sonsuza dek ACTIVE bıraktığı satırla
    // birebir aynı görünür. Çoktan bitmiş oyuncuya "Apple yeniden deniyor"
    // demek sessiz kalmaktan KÖTÜDÜR.
    expect(db.userSubscription.update).toHaveBeenCalled();
    const [arg] = db.userSubscription.update.mock.calls[0];
    expect(arg.where).toEqual({ originalTransactionId: ORIG_TX });
    expect(arg.data.graceStartedAt).toBeInstanceOf(Date);
  });

  // ⚠ `RENEWAL_EXTENDED` seçildi, `DID_RENEW` DEĞİL: ikisi de ACTIVE yazar ama
  // `DID_RENEW` ayrıca aylık grant yolunu çağırıyor ve bu dosyanın mock kümesi
  // onu taşımıyor (ilk denemem 500 verdi — KOD DEĞİL TESTİM yanlıştı).
  // Sınanan şey "ACTIVE yazıldığında kanıt temizlenir mi", grant yolu değil.
  it('grace KURTARILINCA (ACTIVE yazılınca) kanıt TEMİZLENİR', async () => {
    bildirim(NotificationTypeV2.RENEWAL_EXTENDED);

    await processAppleWebhook({ signedPayload: 'x' });

    // Temizlemeyi unutmak, kurtulmuş oyuncuya sonsuza dek "ödemen alınamadı"
    // demek olurdu — düzeltilen kusurun aynadaki hâli.
    const yazim = db.userSubscription.update.mock.calls.find(
      ([a]: any[]) => a.data?.status === 'ACTIVE',
    );
    expect(yazim).toBeDefined();
    expect(yazim![0].data.graceStartedAt).toBeNull();
  });

  it('grace KURTARMAYINCA (GRACE_PERIOD_EXPIRED → EXPIRED) kanıt TEMİZLENİR', async () => {
    bildirim(NotificationTypeV2.GRACE_PERIOD_EXPIRED);

    await processAppleWebhook({ signedPayload: 'x' });

    const yazim = db.userSubscription.update.mock.calls.find(
      ([a]: any[]) => a.data?.status === 'EXPIRED',
    );
    expect(yazim).toBeDefined();
    expect(yazim![0].data.graceStartedAt).toBeNull();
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


/**
 * 🔴 20.9 (2026-09-07) — PENCERE OYUNCUYA SÖYLENİR.
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * Yukarıdaki testler grace'in DOĞRU İŞLENDİĞİNİ çiviliyor (erişim korunur).
 * Ama `subscription.service` içinde `sendNotificationEvent` **0 isabetti** ve
 * grace/billing için ŞABLON DA YOKTU: Apple kartı çekemiyor, oyuncunun
 * düzeltmek için 16 güne kadar penceresi var ve oyuncu bunu HİÇ duymuyor.
 * 16. günde erişim sessizce kayboluyordu — sessiz kayıp + önlenebilir churn.
 *
 * Bu blok "doğru davranış" değil, **HABER VERME** iddiasını çiviler.
 */
const bildirimCasusu = sendNotificationEvent as jest.Mock;

describe('20.9 — billing penceresi oyuncuya SÖYLENİR', () => {
  it('🔴 GRACE BAŞLADI → oyuncuya bildirim GİDER (erişim yine korunur)', async () => {
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW, Subtype.GRACE_PERIOD);

    await processAppleWebhook({ signedPayload: 'x' });

    // Davranış DEĞİŞMEDİ: DURUM hâlâ yazılmıyor (yasanın koruduğu iki alan
    // adıyla sınanır — vekil "satıra hiç dokunulmaz" değildir, PK-ekonomi-05).
    expect(
      db.userSubscription.update.mock.calls.some(
        ([a]: any[]) => 'status' in (a.data ?? {}) || 'expiresAt' in (a.data ?? {}),
      ),
    ).toBe(false);
    // Ve artık SESSİZ DEĞİL.
    expect(bildirimCasusu).toHaveBeenCalledTimes(1);
    expect(bildirimCasusu.mock.calls[0][0]).toMatchObject({
      userId: 'u-1',
      templateKey: 'subscription_billing_grace',
    });
  });

  it('🔴 GRACE BİTTİ → SONUCU da söylenir', async () => {
    bildirim(NotificationTypeV2.GRACE_PERIOD_EXPIRED);

    await processAppleWebhook({ signedPayload: 'x' });

    expect(bildirimCasusu).toHaveBeenCalledTimes(1);
    expect(bildirimCasusu.mock.calls[0][0]).toMatchObject({
      templateKey: 'subscription_billing_grace_ended',
    });
  });

  it('🔴 NORMAL SÜRE SONU bir ÖDEME SORUNU DEĞİLDİR — yanlış bilgi verilmez', async () => {
    // `EXPIRED` grace'ten gelmez; oyuncuya "ödeme alınamadı" demek YALAN olurdu.
    bildirim(NotificationTypeV2.EXPIRED);

    await processAppleWebhook({ signedPayload: 'x' });

    expect(bildirimCasusu).not.toHaveBeenCalled();
  });

  it('grace OLMAYAN yenileme başarısızlığı da bildirim ÜRETMEZ (kapsam sınırı)', async () => {
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW); // subtype YOK
    await processAppleWebhook({ signedPayload: 'x' });
    expect(bildirimCasusu).not.toHaveBeenCalled();
  });

  it('🔴 BİLDİRİM DÜŞERSE WEBHOOK DÜŞMEZ — ama sessiz de kalmaz', async () => {
    bildirimCasusu.mockRejectedValueOnce(new Error('kuyruk yok'));
    bildirim(NotificationTypeV2.DID_FAIL_TO_RENEW, Subtype.GRACE_PERIOD);

    // Apple ASSN v2'de 2xx = ONAY; buradan fırlatmak, durumu doğru yazmış bir
    // webhook'u başarısız göstermek olurdu.
    await expect(processAppleWebhook({ signedPayload: 'x' })).resolves.toBeDefined();
  });

  it('🔴 GÖNDERİLEN HER ANAHTARIN ŞABLONU VAR (yoksa bildirim sessiz ölür)', () => {
    const seed = readFileSync(
      resolve(__dirname, '../../src/seed/notification-templates.data.ts'),
      'utf8',
    );
    for (const k of ['subscription_billing_grace', 'subscription_billing_grace_ended']) {
      expect(seed).toContain(`key: '${k}'`);
    }
    // COPY SINIRI: Apple yeni bir bitiş tarihi VAAT ETMİYOR ⇒ metinde gün
    // sayısı/geri sayım OLAMAZ (uydurma aciliyet = sahte kıtlık).
    const govde = seed.slice(seed.indexOf("key: 'subscription_billing_grace'"));
    const ilkIki = govde.slice(0, govde.indexOf("key: 'marketplace_order_filled'"));
    // ⚠ DESEN GERÇEK METNE GÖRE: seed ASCII yazıyor ("gun"), ilk yazımda
    // yalnız "gün" arıyordum ve MG5 mutasyonu ("3 gun daha") YEŞİL geçti —
    // yani nöbet süstü. Kapsam saat/gün/hafta ve EN karşılıklarını içerir.
    expect(/\b\d+\s*(g[uü]n|saat|hafta|day|days|hour|hours|week|weeks)\b/i.test(ilkIki)).toBe(
      false,
    );
  });
});
