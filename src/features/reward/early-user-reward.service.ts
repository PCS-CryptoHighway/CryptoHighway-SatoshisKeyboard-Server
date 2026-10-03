import crypto from 'crypto';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { prismaProblems } from '../../utils/problems';
import { HttpError } from '../../core/types/error';
import { Decimal } from '@prisma/client/runtime/library';
import {
  getPreRegistrationCount,
  isPreRegisteredEmail,
} from '../pre-registration/pre-registration.service';
import { sendNotificationEvent } from '../notification/notification.queue';
import { NotificationTopic, PaymentProvider, SubscriptionGrantReason, SubscriptionStatus } from '@prisma/client';
import { addUserItemByCode } from '../user/item/user.item.service';
import { grantTierRewards } from '../subscription/grant/subscription-grant.service';
import { ikiDilde, sayiDizesiMetni, sayiMetni } from '../sk-cekirdek/sayi.rules';

/**
 * Early User Reward — İlk 10.000 kullanıcıya **Basic subscription ömür boyu hediye**
 * + mevcut welcome content (3.000 GOLD + APS/OMEGATSU/FIRE master item'ları).
 *
 * Prensip: "Dönüştür, silme" (plan §16 + feedback_transform_dont_delete).
 *   Eski davranış (3.000 GOLD + 3 master grant) SAKLANIR.
 *   Üstüne Basic UserSubscription (lifetime, originalTransactionId=null marker) EKLENİR.
 *   Final tier spec (§10.5 / §19.7) geldiğinde bu welcome content Basic first-grant
 *   içeriği olarak sayılır; ek/değişiklik oradan yönetilir.
 *
 * Spec (2026-04-23):
 *   Kullanıcı "ilk 10.000 üyeye Basic subscription hediye" kararı aldı. Mevcut
 *   item/gold hediyesi Basic'in welcome seti olarak korunur.
 *   Premium/Pro/Ultimate dört tier de herkes için ücretli IAP.
 *
 * İdempotency: ikinci çağrı → `earlyUserReward.findUnique(userId)` hit → noop return.
 * Slot yönetimi: PREREG + GENERAL segment split korunur.
 */

/**
 * 🔴 KONTENJANIN TEK KAYNAĞI (18.14, 2026-09-06'da `export` oldu).
 *
 * Bu sayı bir YASADIR ve İKİ YERDE yazılıydı: burada ve halka açık
 * `/stats/user-count` ucunda (`EARLY_BIRD_LIMIT = 10000`). İki kopya
 * sessizce ayrışabilir — biri değişir, oyuncuya gösterilen kıtlık başka bir
 * kanunu anlatmaya başlar. Artık tek yerde durur ve uç buradan okur.
 */
export const EARLY_USER_TOTAL_SLOTS = 10_000;

/**
 * TÜKETİLMİŞ kontenjan — kapının KENDİ saydığı şey (`earlyUserReward` satırları).
 *
 * 🔴 NEDEN AYRI BİR FONKSİYON (18.14): halka açık sayaç `User` tablosunu
 * sayıyordu ve bu, kapının saydığı şey DEĞİL. Fark ölçüldü (2026-09-06):
 * `User` 108 ↔ tüketilmiş kontenjan 18. Yani "9.892 kişilik yer kaldı"
 * denirken gerçek 9.982'ydi.
 *
 * Farkın kaynağı yapısal, bir veri kazası değil: ödül `if (!user?.email)
 * return` ile korunuyor ⇒ **misafir hesap kontenjan TÜKETEMEZ** (prod'da 77
 * misafir vardı), bot sayılmaz, Firebase karşılığı ölmüş satırlar da sayılmaz.
 *
 * Kapı `PREREG` ve `GENERAL` kovalarını ayrı sayar; burada TOPLAM tüketim
 * okunur — ikisi de aynı tablonun satırıdır, üçüncü bir segment YOKTUR.
 */
export async function getEarlyUserSlotsUsed(): Promise<number> {
  const [prereg, general] = await Promise.all([
    prisma.earlyUserReward.count({ where: { segment: 'PREREG' } }),
    prisma.earlyUserReward.count({ where: { segment: 'GENERAL' } }),
  ]);
  return prereg + general;
}

/**
 * Kontenjan tahsisinin GLOBAL kilit anahtarı.
 *
 * Sabit bir dize — `hashtext` ile bigint'e çevrilir. Deponun diğer advisory
 * kilitleri per-user (`hashtext(userId)`); bu tekil olmak ZORUNDA çünkü
 * korunan şey bir kullanıcının satırı değil, PAYLAŞILAN sayaçtır.
 */
const EARLY_USER_SLOT_LOCK = 'early-user-reward:slots';
const EARLY_USER_REWARD_GOLD = new Decimal('3000');
// 2026-07-05 spec: ilk 10k kullanıcı Pro/leverage'da anında 1x işlem açabilsin.
// KEYBOARD şart (deployment.service resolveKeyboardMultiplier → yoksa 403
// KEYBOARD_REQUIRED; leverage = level + 1, level 0 = 1x). APS/OMEGATSU çıktı —
// daha önce grant edilenlerde kalır, oyun içinden hâlâ edinilebilirler
// (badge.blueprint.ts eski üçlüyü istemeye devam eder; bilinçli ürün kararı).
// T0-7: export — grant-katalog testi (tests/seed/grant-catalog.test.ts) bu
// listeyi kanonik seed'e karşı sınar; elle kopyalanmış liste drift üretir.
export const EARLY_USER_REWARD_ITEMS = ['FIRE_MASTER', 'KEYBOARD', 'REFINE_MASTER'];
const BASIC_APPLE_PRODUCT_ID = 'com.cryptohighway.sub.basic';

/**
 * MİSAFİR B3 — kimlik çapası anahtarı: normalize e-postanın sha256 hex'i.
 * Düz metin saklanmaz; aynı normalizasyon (trim+lowercase) grant yolundaki
 * `email` değişkeniyle BİREBİR aynıdır — fark, çapayı deler.
 */
export function hashEmailForAnchor(email: string): string {
  return crypto.createHash('sha256').update(email.trim().toLowerCase()).digest('hex');
}

export const tryGrantEarlyUserReward = async (userId: string) => {
  try {
    logger.debug('earlyUserReward.check.start', { userId });

    await prisma.$transaction(async tx => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, email: true },
      });
      if (!user?.email) {
        logger.warn('earlyUserReward.user_has_no_email', { userId });
        return;
      }
      const email = user.email.trim().toLowerCase();
      const emailHash = hashEmailForAnchor(email);

      // 0. KİMLİK çapası (B3). Hesap çapası (aşağıdaki earlyUserReward
      // satırı) userId'ye Cascade'li: hesabını silen kullanıcı e-postasını
      // serbest bırakıp AYNI kimlikle yeniden kayıt olunca hediyeyi (3000
      // GOLD + 3 master + ömürlük Basic + kontenjan slotu) İKİNCİ kez
      // alabiliyordu. Bu çapa silinmeden sağ çıkar: kimlik başına BİR kez.
      const identityAnchor = await tx.earlyUserGrantAnchor.findUnique({
        where: { emailHash },
      });

      // 1. Idempotency anchor.
      // Eski versiyonda welcome content (3K GOLD + 3 master) yazılmış ama
      // Basic subscription grant'ı YOKTU (BASIC_APPLE_PRODUCT_ID seed'de
      // henüz tanımlanmamıştı, branch warn'a giderdi). Bu user'lar için
      // earlyUserReward row var ama UserSubscription yok — Early Adopter
      // Basic hediyesinden mahrum kalıyorlar. Self-heal: row varsa AMA
      // Basic sub yoksa, sadece Basic sub'ı grant et.
      const existing = await tx.earlyUserReward.findUnique({
        where: { userId: user.id },
      });
      if (existing) {
        // B3 tembel geri-doldurma: eski grant'lerin kimlik çapası yoktu;
        // satırı görülen her hesap için çapa sessizce tamamlanır (backfill
        // script'i kaçırdıysa bile sistem kendini onarır).
        if (!identityAnchor) {
          await tx.earlyUserGrantAnchor.create({
            data: { emailHash, segment: existing.segment },
          });
        }
        const hasBasicSub = await tx.userSubscription.findFirst({
          where: {
            userId: user.id,
            subscriptionPlan: {
              storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID },
            },
            status: SubscriptionStatus.ACTIVE,
          },
        });
        if (hasBasicSub) {
          logger.info('earlyUserReward.already_granted', {
            userId: user.id,
            segment: existing.segment,
          });
          return;
        }
        // Self-heal path — existing welcome content + idempotency row kalır,
        // sadece eksik Basic sub'ı grant edip return ederiz.
        logger.info('earlyUserReward.backfill.basicSubMissing', {
          userId: user.id,
          segment: existing.segment,
        });
        await grantBasicSubscriptionOnly(tx, user.id);
        return;
      }

      // 1.5 KİMLİK çapası hükmü (B3): hesap satırı YOK ama kimlik çapası
      // VAR → bu e-posta hediyesini daha önce tüketti (hesap silinip
      // yeniden doğmuş). Ödül kimlik başına bir kezdir — grant YOK.
      if (identityAnchor) {
        logger.info('earlyUserReward.identity_already_consumed', {
          userId: user.id,
          segment: identityAnchor.segment,
        });
        return;
      }

      // 2. Slot eligibility — PREREG / GENERAL.
      //
      // 🔴 KONTENJAN KİLİTSİZ SAYILIYORDU (2026-08-22)
      //
      // Aşağıdaki `count()` çağrıları transaction İÇİNDE ama sayım KİLİT
      // ALMAZ. PostgreSQL varsayılan izolasyonu READ COMMITTED'da bir
      // transaction, diğerinin henüz commit etmemiş satırını GÖRMEZ: iki
      // eşzamanlı istek 9.999'u birlikte okur, ikisi de "slot var" der,
      // ikisi de yazar ⇒ 10.001. `userId @unique` AYNI kişiyi engeller,
      // KONTENJANI korumaz — korunması gereken şey satır değil, SAYI.
      //
      // Ödül `3.000 Gold + 3 master + ÖMÜR BOYU Basic abonelik`. Yani her
      // fazladan slot KALICI bir gelir kaybıdır. Ve aşım tam kontenjanın
      // dolduğu anda olur — yani launch'ta, eşzamanlılığın en yüksek olduğu
      // dakikada. "İlk kohort BİR KEZ gelir."
      //
      // ⚠ KİLİT GLOBAL, per-user DEĞİL. Deponun diğer beş advisory kilidi
      // `hashtext(userId)` kullanıyor çünkü orada yarış AYNI kullanıcının
      // iki isteği arasında. Burada yarış İKİ FARKLI kullanıcı arasında —
      // per-user anahtar hiçbir şey korumazdı.
      //
      // ⚠ MÜMKÜN OLDUĞUNCA GEÇ alınır: yukarıdaki "zaten ödül almış" dalları
      // kontenjan tüketmez ve kilide girmez. Kilit tx sonunda otomatik bırakılır.
      // `::text` cast'i şart — fonksiyon void döner, Prisma deserialize edemez.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext(${EARLY_USER_SLOT_LOCK}))::text`;

      const isPreReg = await isPreRegisteredEmail(email);
      const preRegTotal = await getPreRegistrationCount();
      const reservedPreRegSlots = Math.min(preRegTotal, EARLY_USER_TOTAL_SLOTS);
      const generalSlots = EARLY_USER_TOTAL_SLOTS - reservedPreRegSlots;
      const [preRegGrantedCount, generalGrantedCount] = await Promise.all([
        tx.earlyUserReward.count({ where: { segment: 'PREREG' } }),
        tx.earlyUserReward.count({ where: { segment: 'GENERAL' } }),
      ]);

      let segment: 'PREREG' | 'GENERAL' | null = null;
      if (isPreReg) {
        if (preRegGrantedCount < reservedPreRegSlots) {
          segment = 'PREREG';
        } else {
          logger.info('earlyUserReward.prereg_slots_exhausted', {
            userId: user.id,
            preRegTotal,
            reservedPreRegSlots,
            preRegGrantedCount,
          });
        }
      } else {
        if (generalGrantedCount < generalSlots) {
          segment = 'GENERAL';
        } else {
          logger.info('earlyUserReward.general_slots_exhausted', {
            userId: user.id,
            generalSlots,
            generalGrantedCount,
          });
        }
      }

      if (!segment) {
        logger.info('earlyUserReward.not_eligible', {
          userId: user.id,
          isPreReg,
          preRegTotal,
          reservedPreRegSlots,
          preRegGrantedCount,
          generalSlots,
          generalGrantedCount,
        });
        return;
      }

      // 3. Welcome content (korunan davranış): 3.000 GOLD + 3 master item.
      //    Bu içerik, spec §19.7 Basic first-grant satırı doldurulana kadar
      //    minimum viable grant olarak durur.
      await addUserItemByCode(
        tx, user.id, 'GOLD', EARLY_USER_REWARD_GOLD.toNumber(), 0, 'EARNED',
        'UNKNOWN',
      );
      let keyboardUserItemId: string | null = null;
      for (const itemCode of EARLY_USER_REWARD_ITEMS) {
        // İLK 10.000 OYUNCU ödülü — bir ETKİNLİK kazanımıdır ve rozet
        // HAK EDER: oyuncu erken geldi, bu geri alınamaz bir gerçektir.
        const granted = await addUserItemByCode(
          tx, user.id, itemCode, 1, 0, 'EARNED', 'EARNED_EVENT', 'İlk 10.000 oyuncu',
        );
        if (itemCode === 'KEYBOARD') keyboardUserItemId = granted.id;
      }

      // 3.5 Keyboard auto-equip (2026-07-05 spec): ilk 10k, klavye TAKILI başlar →
      // Pro'da anında 1x işlem. resolveKeyboardMultiplier crypto slot'larında (1-3)
      // slot filtrelemeden arar; slot 1'e koymak yeterli. equipUserItem helper'ı
      // tx dışı prisma + swap/badge yan etkileri taşıdığından burada KULLANILMAZ;
      // satır doğrudan tx ile yazılır. Akış earlyUserReward anchor'ı ile idempotent,
      // yine de unique çakışmalarına karşı upsert (userItemId+gameSlug).
      // Boş update'li upsert'in eşzamanlı ilk yazım yarışı BURADA YOK: transaction
      // `EARLY_USER_SLOT_LOCK` advisory kilidini tutar. `createMany skipDuplicates`e
      // ÇEVRİLMEZ — hedefsiz ON CONFLICT ikinci tekil indeksi (userId+gameSlug+slot)
      // de sessizce yutardı (tests/sk/sk-upsert-yarisi.test.ts sınıf nöbeti istisnası).
      if (keyboardUserItemId) {
        await tx.userItemEquipment.upsert({
          where: {
            userItemId_gameSlug: { userItemId: keyboardUserItemId, gameSlug: 'crypto' },
          },
          update: {},
          create: {
            userId: user.id,
            userItemId: keyboardUserItemId,
            gameSlug: 'crypto',
            slot: 1,
          },
        });
      }

      // 4. Basic subscription grant (yeni davranış — additive).
      //    UserSubscription row → "ACTIVE — Early Supporter" rozet mümkün olur.
      const basicPlan = await tx.subscriptionPlan.findFirst({
        where: { storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID } },
      });

      if (basicPlan) {
        const newSub = await tx.userSubscription.create({
          data: {
            userId: user.id,
            subscriptionPlanId: basicPlan.id,
            storeProductId: basicPlan.storeProductId,
            // Real Apple/Google purchase değil — grant marker.
            platform: PaymentProvider.APPLE,
            status: SubscriptionStatus.ACTIVE,
            startsAt: new Date(),
            expiresAt: null, // Lifetime
            isAutoRenewing: false,
          },
        });

        // Plan'ın rol ataması (idempotent upsert).
        if (basicPlan.roleToAssignId) {
          // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
          await tx.userRole.createMany({ data: { userId: user.id, roleId: basicPlan.roleToAssignId }, skipDuplicates: true });
        }

        // Tier grant — EARLY_ADOPTER reason. Legacy welcome content'e ek olarak
        // Basic tier first-grant (plan §10.5 / §19.7) uygulanır. Aylık tick
        // `lfa-subscription-monthly-grant` cron'u tarafından sürdürülecek.
        await grantTierRewards(
          user.id,
          1, // Basic
          {
            reason: SubscriptionGrantReason.EARLY_ADOPTER,
            subscriptionId: newSub.id,
            monthIndex: 0,
          },
          tx,
        );

        logger.info('earlyUserReward.basicSubGranted', {
          userId: user.id,
          subscriptionId: newSub.id,
          subscriptionPlanId: basicPlan.id,
        });
      } else {
        // Seed tamamlanmamış — welcome content yine de grant edilir, subscription sonra gelir.
        logger.warn('earlyUserReward.basicPlanMissing', {
          userId: user.id,
          productId: BASIC_APPLE_PRODUCT_ID,
          hint: 'Run seedStoreProducts + seedSubscriptionPlans.',
        });
      }

      // 5. Idempotency anchor row + kimlik çapası (B3) — aynı transaction:
      // grant, hesap çapası ve kimlik çapası birlikte doğar ya da doğmaz.
      await tx.earlyUserReward.create({
        data: {
          userId: user.id,
          segment,
        },
      });
      await tx.earlyUserGrantAnchor.create({
        data: { emailHash, segment },
      });

      logger.info('earlyUserReward.granted', {
        userId: user.id,
        segment,
        welcomeGold: EARLY_USER_REWARD_GOLD.toString(),
        welcomeItems: EARLY_USER_REWARD_ITEMS,
        basicSubGranted: !!basicPlan,
      });

      // 6. Bildirim.
      const playerNumber = preRegGrantedCount + generalGrantedCount + 1;
      await sendNotificationEvent({
        userId: user.id,
        topic: NotificationTopic.SYSTEM,
        templateKey: 'early_user_reward',
        data: {
          // KARAR 52 (i): sayı cihazın dilinde (TR `3.000 Gold`, `10.000 kişilik`);
          // `#{{playerNumber}}` bir sıra etiketidir, gruplanmaz.
          amountGold: ikiDilde(dil => sayiDizesiMetni(EARLY_USER_REWARD_GOLD.toString(), dil)),
          playerNumber: playerNumber.toString(),
          cap: ikiDilde(dil => sayiMetni(EARLY_USER_TOTAL_SLOTS, dil)),
          tier: 'Basic',
        },
      });
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'EarlyUserReward');
  }
};

/**
 * Backfill helper — eski earlyUserReward row'u olan user'lar için yalnız
 * Basic subscription grant'ı uygular. Welcome content + idempotency row
 * zaten yazıldığı için DUPLICATE etmez. Plan seed güncel olmalı.
 */
async function grantBasicSubscriptionOnly(tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0], userId: string) {
  const basicPlan = await tx.subscriptionPlan.findFirst({
    where: { storeProduct: { appleProductId: BASIC_APPLE_PRODUCT_ID } },
  });
  if (!basicPlan) {
    logger.warn('earlyUserReward.backfill.basicPlanMissing', {
      userId,
      productId: BASIC_APPLE_PRODUCT_ID,
      hint: 'Run seedStoreProducts + seedSubscriptionPlans.',
    });
    return;
  }
  const newSub = await tx.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: basicPlan.id,
      storeProductId: basicPlan.storeProductId,
      platform: PaymentProvider.APPLE,
      status: SubscriptionStatus.ACTIVE,
      startsAt: new Date(),
      expiresAt: null,
      isAutoRenewing: false,
    },
  });
  if (basicPlan.roleToAssignId) {
    // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
    await tx.userRole.createMany({ data: { userId, roleId: basicPlan.roleToAssignId }, skipDuplicates: true });
  }
  await grantTierRewards(
    userId,
    1,
    {
      reason: SubscriptionGrantReason.EARLY_ADOPTER,
      subscriptionId: newSub.id,
      monthIndex: 0,
    },
    tx,
  );
  logger.info('earlyUserReward.backfill.basicSubGranted', {
    userId,
    subscriptionId: newSub.id,
    subscriptionPlanId: basicPlan.id,
  });
}
