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
 * Aynı yüklemin BELLEK İÇİ hâli — elde zaten bir satır varken (#382: arşivden
 * geri kurulan abonelik canlı mı). `aktifAbonelikWhere` ile AYNI iki şart;
 * biri değişirse öteki de değişmeli (nöbet:
 * `tests/subscription/abonelik-arsivi-kurallar.test.ts`).
 */
export function abonelikAktifMi(
  sub: { status: SubscriptionStatus; expiresAt: Date | null },
  now: Date,
): boolean {
  return sub.status === SubscriptionStatus.ACTIVE && (sub.expiresAt === null || sub.expiresAt > now);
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

/**
 * 🔴 GRACE'TEKİ ABONELİK — YETKİ DEĞİL, GÖRÜNTÜ (PK-ekonomi-05, 2026-09-07).
 *
 * KAPATILAN KUSUR: Apple'ın billing-retry penceresinde webhook `status`u
 * ACTIVE bırakır ve `expiresAt`e DOKUNMAZ — yani expiresAt geçmişte kalır.
 * `aktifAbonelikWhere` `expiresAt > now` istediği için `/subscriptions/active`
 * **NULL** dönüyordu ve ödeyen oyuncu uygulamada *"aboneliğin yok"* görüyordu.
 * Aynı anda `subscription-role.guard` (status ACTIVE/PAST_DUE, zaman şartı YOK)
 * ona hakkını vermeye devam ediyordu. **İki defter, iki gerçek**
 * ([[feedback_var_olmak_anlamli_degil]]) — ve kaybedilen şey geri
 * KAZANILABİLİR gelirdi: oyuncuya kartını düzeltmesi hiç söylenmiyordu.
 *
 * ⚠ NİYE `aktifAbonelikWhere`E DOKUNMUYORUM: o yüklem VIP · görev · reklam
 * ödülü · `/active` olmak üzere DÖRT yerde yetki kararı veriyor. Grace'i oraya
 * eklemek dört özelliğin yetki semantiğini birden değiştirirdi ve grace'in
 * BİTİŞ TARİHİ şemada yok — sınırsız bir hak doğardı. Bu yüklem yalnız
 * "oyuncuya ne göstereceğiz" sorusunu cevaplar.
 *
 * ⚠ Ve grace **kanıtla** aranır (`graceStartedAt`), desenle DEĞİL:
 * "expiresAt geçmiş + ACTIVE" deseni, düşen bir webhook'un sonsuza dek ACTIVE
 * bıraktığı satırla birebir aynı görünür (yukarıdaki prod ölçümü). O oyuncuya
 * *"Apple yeniden deniyor"* demek sessiz kalmaktan kötüdür.
 */
export function graceGoruntusuWhere(
  userId: string,
  now: Date,
): Prisma.UserSubscriptionWhereInput {
  return {
    userId,
    graceStartedAt: { not: null },
    status: { in: [SubscriptionStatus.ACTIVE, SubscriptionStatus.PAST_DUE] },
    // Grace, bitişi GEÇMİŞ bir aboneliğin devamıdır; süresi dolmamışsa zaten
    // `aktifAbonelikWhere` yakalar ve orası kazanır.
    expiresAt: { lte: now },
  };
}

/** Oyuncuya gösterilecek üç hâl. `none` = gösterilecek bir şey yok. */
export type AbonelikGoruntusu = 'active' | 'inGrace' | 'none';
