/**
 * "BU ABONELİK ŞU AN AKTİF Mİ" — TEK YÜKLEM.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * NEDEN VAR (2026-08-17)
 *
 * Bu soruyu soran **DÖRT ayrı kopya** vardı ve dördü de kendi `where`ini elle
 * yazıyordu:
 *
 *   src/features/subscription/subscription.service.ts  getUserActiveSubscription
 *   src/features/vip/vip.service.ts                    hasActiveSubscription
 *   src/features/caravan/ad-reward/…service.ts         hasActiveSubscription
 *   src/features/mission/mission.progress.service.ts   syncPaidTier
 *
 * Ölçüm (2026-08-17, prod): dördü de BUGÜN doğru. Ama bu bir tasarım değil,
 * geçmiş bir düzeltmenin kalıntısı — N-29'da tam bu iki kopya BİRBİRİNDEN
 * AYRILMIŞTI: `mission.progress` yalnız `expiresAt > now` bakıyordu ve
 * **süresiz** abonelikleri (erken-destekçi ömür boyu Basic hattı) dışlıyordu.
 * Prod ölçümü o gün 12 aboneliğin 10'unda `expiresAt` NULL olduğunu gösterdi:
 * abonelerin %83'ü "abonesi yok" sayılıyordu. Düzeltmenin kendi yorumu kuralı
 * yazmış:
 *
 *   *"İki fonksiyon 'bu abonelik aktif mi' sorusuna farklı cevap veremez."*
 *
 * Kural doğru ama MEKANİZMASI yoktu — dört kopya hâlâ elle yazılıyordu ve
 * beşincisi ilk yazıldığı gün sapabilirdi. Bu dosya o mekanizmadır.
 *
 * ─────────────────────────────────────────────────────────────────────────────
 * YÜKLEMİN İKİ ŞARTI VE NEDEN İKİSİ DE ZORUNLU
 *
 *   status = ACTIVE            → Apple webhook'unun söylediği son gerçek.
 *   expiresAt IS NULL          → SÜRESİZ hak. Uydurma değil: ilk-10.000 kurucu
 *                                ödülü "ömür boyu Basic" veriyor
 *                                (`early-user-reward.service`). Prod'da 15
 *                                aktif aboneliğin 13'ü bu hattan.
 *   expiresAt > now            → süreli hak, henüz dolmamış.
 *
 * ⚠ `status` TEK BAŞINA YETMEZ ve bu ölçülmüş bir gerçektir: prod'da **süresi
 * GEÇMİŞ olduğu hâlde `status` hâlâ ACTIVE** olan satır var. Sebebi tasarımsal:
 * ACTIVE → EXPIRED geçişini YALNIZ Apple webhook'u yapıyor
 * (`NotificationTypeV2.EXPIRED`); webhook düşerse satır sonsuza dek ACTIVE
 * kalır. `subscription-monthly-grant.job` bunu zaten biliyor ve kendi
 * savunmasını yazmış (*"expiresAt expired ise skip — aslında status=EXPIRED
 * olmalı ama güvenlik"*). Yani `expiresAt` kontrolü bir cila değil, sistemin
 * TAŞIYICI kolonudur.
 *
 * 🚫 BİLEREK YAPILMAYAN: "süresi dolanı ACTIVE'den düşüren süpürücü" YAZILMADI.
 * Webhook GECİKEBİLİR (Apple grace period tam da bunun için var); erken düşen
 * bir süpürücü ÖDEYEN oyuncunun hakkını iptal eder — bayat bir `status`
 * kolonundan çok daha pahalı bir hata. Revokasyon politikası bir ürün
 * kararıdır ve kararsız uygulanmaz.
 */

import { Prisma, SubscriptionStatus } from '@prisma/client';

/**
 * Prisma `where` parçası. Kullanıcı kısıtı ÇAĞIRANA aittir — bu fonksiyon
 * yalnız "aktiflik" sorusunu cevaplar, "kimin" sorusunu değil.
 *
 * @param now Kararın verildiği an. Test edilebilirlik için ZORUNLU parametre:
 *            içeride `new Date()` çağıran bir yüklem, zaman sınırındaki
 *            davranışını sınayamaz.
 */
export function aktifAbonelikWhere(now: Date): Prisma.UserSubscriptionWhereInput {
  return {
    status: SubscriptionStatus.ACTIVE,
    OR: [
      { expiresAt: null }, // süresiz hak (ömür boyu Basic hattı)
      { expiresAt: { gt: now } }, // süreli hak, henüz dolmamış
    ],
  };
}

/**
 * Aynı yüklem, kullanıcıyla birlikte — dört çağrı yerinin ihtiyacı budur.
 */
export function kullanicininAktifAboneligiWhere(
  userId: string,
  now: Date,
): Prisma.UserSubscriptionWhereInput {
  return { userId, ...aktifAbonelikWhere(now) };
}
