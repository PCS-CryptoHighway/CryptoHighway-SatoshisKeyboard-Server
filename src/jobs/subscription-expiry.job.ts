/**
 * ABONELİK SÜRE UZLAŞTIRMASI — `status`ü GERÇEĞE döndürür (2026-08-21).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `SubscriptionStatus.EXPIRED` bugüne dek YALNIZ Apple webhook'undan
 * yazılıyordu (`subscription.service#processAppleWebhook`). Zamanlanmış
 * hiçbir denetim yoktu. Yani bir bildirim kaçarsa (ağ, uç kapalı, Apple
 * göndermedi) abonelik **sonsuza dek `ACTIVE`** kalıyor — `expiresAt` aylar
 * önce geçmiş olsa bile.
 *
 * Bu teorik değil: prod'da ÖLÇÜLDÜ — `Ultimate Monthly`, `expiresAt`
 * 2026-06-04'te doldu, 2,5 ay sonra hâlâ `ACTIVE`.
 * `subscription-monthly-grant.job` bunu zaten atlıyor ve kendi yorumu durumu
 * teşhis etmiş: *"expiresAt expired ise skip (aslında status=EXPIRED olmalı
 * ama güvenlik)."* Teşhis yazılmış, tedavi yazılmamıştı.
 *
 * ⚠ BU KALEM BİR TUR ERTELENDİ VE BU BİR HATAYDI: geçen turda bulunup
 * *"bugün zararsız"* denip geçildi. [[feedback-no-defer]] — *sorun → dur →
 * çöz → devam.* "Zararsız" olan, veriyi okuyan HER YENİ kodun kendi savunma
 * kontrolünü yazmak zorunda kalmasıdır; ve o kontrollerden biri (MRR'deki
 * GRACE_PERIOD) fiilen yanlış yazıldı. Yalan söyleyen bir sütun, onu okuyan
 * herkesi tek tek yanıltır.
 *
 * ═══ NE YAPAR, NE YAPMAZ ═════════════════════════════════════════════════
 * YAPAR : `status = ACTIVE` VE `expiresAt < now` olan satırı `EXPIRED` yapar
 *         ve webhook'un yaptığı GÜVENLİ rol sökümünü AYNEN uygular
 *         (`removeSubscriptionRoleSafely`) — iki yol aynı durumu bırakmalı,
 *         yoksa "hangi yoldan geçtiğine göre farklı sonuç" doğar.
 * YAPMAZ: `expiresAt IS NULL` satırlara DOKUNMAZ. Bu hayati: prod'daki 13
 *         aboneliğin hepsi ömür-boyu kurucu hediyesidir (`early-user-reward`)
 *         ve NULL "süresiz" demektir, "süresi bilinmiyor" değil. SQL'de
 *         `NULL < now` sonucu NULL'dur (true değil), yani filtre onları
 *         yapısal olarak dışlar — ama bu davranışa GÜVENİLMEZ, test EDİLİR.
 * YAPMAZ: `GRACE_PERIOD` satırlara dokunmaz. Grace'te `expiresAt`in geçmiş
 *         olması NORMALDİR (Apple ödemeyi yeniden deniyor); onu EXPIRED
 *         yapmak, hakkı Apple'dan ÖNCE elinden almak olurdu.
 * YAPMAZ: DÖNGÜ kurmaz. `market.deployment.expiration.job`ta `while(true)` +
 *         değişmeyen filtre bir kez SONSUZ DÖNGÜ üretmişti (heap tükendi);
 *         burada tek geçiş, sabit iş.
 */
import prisma from '../core/config/db';
import logger from '../core/config/logger';
import { SubscriptionStatus } from '@prisma/client';
import { removeSubscriptionRoleSafely } from '../features/subscription/subscription-role.guard';

export interface ExpiryOutcome {
  /** Süresi dolmuş bulunan ACTIVE abonelik sayısı. */
  bulunan: number;
  /** `EXPIRED` yazılan satır sayısı. */
  kapatilan: number;
  /** Rolü fiilen sökülen (temel rol atlanır → çoğu zaman 0). */
  rolSokulen: number;
  /** İşlenemeyen satır — sessiz kalmaz. */
  basarisiz: number;
}

export async function processSubscriptionExpiry(
  now: Date = new Date(),
): Promise<ExpiryOutcome> {
  const adaylar = await prisma.userSubscription.findMany({
    where: {
      status: SubscriptionStatus.ACTIVE,
      // `expiresAt: { lt: now }` NULL satırları KAPSAMAZ (SQL: NULL < x → NULL).
      // Ömür-boyu hediyeler bu yüzden yapısal olarak korunur.
      expiresAt: { lt: now },
    },
    select: {
      id: true,
      userId: true,
      expiresAt: true,
      subscriptionPlan: { select: { name: true, roleToAssignId: true } },
    },
  });

  const sonuc: ExpiryOutcome = {
    bulunan: adaylar.length,
    kapatilan: 0,
    rolSokulen: 0,
    basarisiz: 0,
  };

  for (const s of adaylar) {
    try {
      await prisma.$transaction(async tx => {
        await tx.userSubscription.update({
          where: { id: s.id },
          data: { status: SubscriptionStatus.EXPIRED },
        });
        sonuc.kapatilan += 1;

        const roleId = s.subscriptionPlan?.roleToAssignId;
        if (roleId) {
          const sokuldu = await removeSubscriptionRoleSafely(tx, s.userId, roleId, {
            excludeSubscriptionId: s.id,
            reason: 'expiry_reconcile',
          });
          if (sokuldu) sonuc.rolSokulen += 1;
        }
      });
      logger.info('subscription.expiry.reconciled', {
        subscriptionId: s.id,
        userId: s.userId,
        plan: s.subscriptionPlan?.name,
        expiresAt: s.expiresAt?.toISOString(),
      });
    } catch (err) {
      // PER-ÖĞE yakalama, BİLEREK: bu bir DÖNGÜ işidir ve bir satır düşerse
      // diğerleri devam etmelidir (emsal: `subscription-monthly-grant.job`).
      // Ama sayılır — "kaç satır işlenemedi" sorulabilir olmalı.
      sonuc.basarisiz += 1;
      logger.error('subscription.expiry.failed', {
        subscriptionId: s.id,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  if (sonuc.bulunan > 0) {
    logger.info('subscription.expiry.run', sonuc);
  }
  return sonuc;
}
