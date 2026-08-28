import { MemoryCoreTransactionType } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import { createVerify } from 'crypto';
import axios from 'axios';
import prisma from '../../../core/config/db';
import { kullanicininAktifAboneligiWhere } from '../../subscription/subscription.predicate';
import { depositFunds } from '../../memoryCore/memoryCore.service';
import { applyMutation } from '../../memoryCore/economy.service';
import logger from '../../../core/config/logger';
import { HttpError, ErrorCode } from '../../../core/types/error';
import { evaluateFlagsForUser } from '../../configuration/feature-flag.service';

// NOTE: Despite the `_USD` suffix, this is an IN-GAME currency amount (virtual
// P1X / balance units credited via depositFunds), NOT real-world US dollars.
// No real money is ever paid out. The name is kept for backward compatibility.
export const AD_REWARD_USD = new Decimal('1000');

/**
 * FAZ-2 rewarded-ads — placement sistemi (master plan §97-106). Her placement:
 * server-tanımlı Gold ödülü + GÜNLÜK CAP + abone-suppress. custom_data
 * `userId:placement` biçiminde gelir (placement yoksa geriye-uyumlu generic
 * P1X yolu korunur). Ödül economy fasadından (applyMutation) → idempotent +
 * P1X-satılmaz invariant otomatik. Guardrail: yalnız rewarded, opt-in;
 * currency placement'lar Gold verir (P1X ASLA satılmaz).
 *
 * Gameplay-etkili placement'lar (lfa_revive/forge_boost/energy_refill) burada
 * currency VERMEZ (rewardGold: 0) — SSV yalnız idempotency+cap kaydı tutar;
 * oyun-içi etki client SDK reward callback'inde (ayrı, server-grant değil).
 */
export interface AdPlacement {
  code: string;
  /** Server-tanımlı Gold ödülü (0 = gameplay-only, currency grant yok). */
  rewardGold: number;
  /** Günlük izleme cap'i (placement başına, UTC gün). */
  dailyCap: number;
  /** Abone bu placement'tan currency ödül almaz (suppress). */
  subscriberSuppressed: boolean;
}

export const AD_PLACEMENTS: Record<string, AdPlacement> = {
  daily_wheel: { code: 'daily_wheel', rewardGold: 200, dailyCap: 1, subscriberSuppressed: false },
  reward_double: { code: 'reward_double', rewardGold: 100, dailyCap: 5, subscriberSuppressed: true },
  forge_boost: { code: 'forge_boost', rewardGold: 0, dailyCap: 3, subscriberSuppressed: false },
  lfa_revive: { code: 'lfa_revive', rewardGold: 0, dailyCap: 5, subscriberSuppressed: false },
  energy_refill: { code: 'energy_refill', rewardGold: 0, dailyCap: 3, subscriberSuppressed: false },
};

/**
 * custom_data → { userId, placementCode?, placement? }.
 *  - kolon YOK  → eski format (sadece userId) → generic P1X yolu.
 *  - kolon VAR  → yeni placement formatı; `placementCode` daima set olur,
 *    `placement` yalnız KODU tanınıyorsa. Tanınmayan kod → placement undefined
 *    AMA generic'e DÜŞMEZ (mint vektörü kapalı — processAdReward no-op yapar).
 */
function parseCustomData(customData: string): {
  userId: string;
  placementCode?: string;
  placement?: AdPlacement;
} {
  const sep = customData.indexOf(':');
  if (sep < 0) return { userId: customData };
  const userId = customData.slice(0, sep);
  const code = customData.slice(sep + 1);
  return { userId, placementCode: code, placement: AD_PLACEMENTS[code] };
}

// Cache Google public keys for 1 hour.
let keyCache: { keys: Record<string, string>; fetchedAt: number } | null = null;
const KEY_CACHE_TTL_MS = 60 * 60 * 1000;
const ADMOB_KEYS_URL = 'https://www.gstatic.com/admob/reward/verifier-keys.json';

async function getAdMobPublicKey(keyId: string): Promise<string> {
  const now = Date.now();
  if (!keyCache || now - keyCache.fetchedAt > KEY_CACHE_TTL_MS) {
    const { data } = await axios.get<{ keys: Array<{ keyId: number; pem: string }> }>(
      ADMOB_KEYS_URL,
    );
    const keys: Record<string, string> = {};
    for (const k of data.keys) {
      keys[String(k.keyId)] = k.pem;
    }
    keyCache = { keys, fetchedAt: now };
    logger.debug('caravan.ad-reward.keys-refreshed');
  }

  const pem = keyCache.keys[keyId];
  if (!pem) {
    throw new HttpError(400, 'Unknown key_id', undefined, ErrorCode.VALIDATION_ERROR);
  }

  return pem;
}

export type SsvQuery = {
  ad_network?: string;
  ad_unit?: string;
  custom_data?: string;
  reward_amount?: string;
  reward_item?: string;
  timestamp?: string;
  transaction_id?: string;
  user_id?: string;
  key_id: string;
  signature: string;
};

export function extractSignedMessage(rawQuery: string): string {
  const signatureMarker = '&signature=';
  const signatureIndex = rawQuery.indexOf(signatureMarker);

  if (signatureIndex >= 0) {
    return rawQuery.slice(0, signatureIndex);
  }

  return rawQuery.startsWith('signature=') ? '' : rawQuery;
}

function decodeBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(`${normalized}${'='.repeat(paddingLength)}`, 'base64');
}

/**
 * AdMob signs the portion of the query string before the `signature` parameter.
 * `signature` and `key_id` are not part of the signed payload.
 */
export async function verifySsvSignature(
  rawQuery: string,
  keyId: string,
  signature: string,
): Promise<void> {
  const message = extractSignedMessage(rawQuery);
  const pem = await getAdMobPublicKey(keyId);

  const verify = createVerify('SHA256');
  verify.update(message);
  verify.end();

  // AdMob provides a base64url-encoded DER ECDSA signature.
  const sigBuffer = decodeBase64Url(signature);
  const isValid = verify.verify({ key: pem, dsaEncoding: 'der' }, sigBuffer);

  if (!isValid) {
    throw new HttpError(400, 'Invalid SSV signature', undefined, ErrorCode.UNAUTHORIZED_REQUEST);
  }
}

/** Abone bugün itibarıyla ACTIVE mi (currency suppress için). */
async function hasActiveSubscription(userId: string, now: Date): Promise<boolean> {
  const sub = await prisma.userSubscription.findFirst({
    // TEK YÜKLEM (2026-08-17) — dört kopya tek kaynağa bağlandı.
    where: kullanicininAktifAboneligiWhere(userId, now),
    select: { id: true },
  });
  return sub != null;
}

/**
 * BLOKER-3 — İSTEMCİ KARTI SAYIYI UYDURMASIN DİYE.
 *
 * Bugün cap, kalan hak ve abone-bastırma YALNIZ SSV yolunda, yani ödül
 * ANINDA değerlendiriliyor ve sonucu kimse istemciye söylemiyordu. Sonuç:
 * ray "200 Gold izle-kazan" kartını cap dolmuşken de, abone-bastırma
 * altındayken de çiziyordu — oyuncu reklamı izliyor, hiçbir şey almıyor.
 * Kesinlik eşiği 0'dı; ölçülen tek şey oyuncunun boşa harcadığı dikkatti.
 *
 * Bu fonksiyon grant yolunun KULLANDIĞI kapıların AYNISINI okur (aynı UTC
 * gün penceresi, aynı `economyMutation` sayımı, aynı abone sorgusu). Ayrı
 * bir kural yazılmaz — yazılsaydı biri değişince kart yine yalan söylerdi.
 *
 * Kart sözleşmesi (istemci): bu uç cevap VERMEZSE kart RENDER EDİLMEZ.
 * Sayı uydurmak yasak; susmak serbest.
 */
export interface AdPlacementStatus {
  code: string;
  rewardGold: number;
  dailyCap: number;
  /** Bugün bu placement'tan kaç kez ödül alındı (UTC gün). */
  usedToday: number;
  /** Kalan hak — cap'e göre, asla negatif değil. */
  remainingToday: number;
  /** Abone-bastırma ŞU AN bu oyuncuda etkin mi (currency ödülü kesilir). */
  suppressed: boolean;
  /** İzlemenin bir karşılığı var mı — kart yalnız true iken çizilir. */
  available: boolean;
}

/**
 * 🔴 BAYRAK KAPISI — `ADS_ENABLED` HİÇBİR YERDE OKUNMUYORDU (2026-08-28).
 *
 * Bayrak-okuma taraması buldu: 16 bayraktan `ADS_ENABLED`in tek "okuyucusu"
 * bayrakların TANIMLANDIĞI dosyaydı — yani hiçbir yüzey ona kapılanmıyordu.
 * Prod'da bayrak **açıkça `false`** ve buna rağmen hem durum ucu hem SSV
 * callback'i çalışıyordu: **anahtar hiçbir şeyi kapatmıyordu.**
 *
 * Deponun kuralı: *açılmamış sistem yüzey olamaz.* Bir bayrağın var olup
 * okunmaması, olmamasından beterdir — çünkü kapalı SANILIR
 * ([[feedback_var_olmak_anlamli_degil]]).
 *
 * ⚠ Emsal birebir `events.service § eventsEnabled`; yeni desen icat edilmedi.
 */
async function adsEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.ADS_ENABLED?.enabled === true;
}

export async function getAdPlacementStatuses(
  userId: string,
  now: Date = new Date(),
): Promise<AdPlacementStatus[]> {
  // Kapalıyken BOŞ liste döner (fırlatmaz): istemci "gösterilecek reklam yok"
  // görür ve ray hiç çizilmez — ölü buton doğmaz.
  if (!(await adsEnabled(userId))) return [];

  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

  // Abone sorgusu bir kez — placement başına tekrarlanmaz.
  const subscribed = await hasActiveSubscription(userId, now);

  // Tek sorguda tüm placement'ların bugünkü sayımı (N+1 yok).
  const counts = await prisma.economyMutation.groupBy({
    by: ['refId'],
    where: { userId, source: 'AD_SSV', createdAt: { gte: dayStart } },
    _count: { _all: true },
  });
  const usedByCode = new Map<string, number>(
    counts.map(c => [c.refId ?? '', c._count._all]),
  );

  return Object.values(AD_PLACEMENTS).map(p => {
    const usedToday = usedByCode.get(p.code) ?? 0;
    const remainingToday = Math.max(0, p.dailyCap - usedToday);
    // Grant yolundaki kapının BİREBİR aynısı (:221-222).
    const suppressed = p.subscriberSuppressed && p.rewardGold > 0 && subscribed;
    return {
      code: p.code,
      rewardGold: p.rewardGold,
      dailyCap: p.dailyCap,
      usedToday,
      remainingToday,
      suppressed,
      // Gameplay-only placement'lar (rewardGold 0) currency vermez ama
      // GAMEPLAY karşılığı verir → cap dolmadıkça kullanılabilir.
      available: remainingToday > 0 && !suppressed,
    };
  });
}

export async function processAdReward(query: SsvQuery, now: Date = new Date()): Promise<void> {
  const { transaction_id, custom_data } = query;

  if (!transaction_id) {
    throw new HttpError(400, 'Missing transaction_id', undefined, ErrorCode.VALIDATION_ERROR);
  }
  if (!custom_data) {
    throw new HttpError(400, 'Missing user id in custom_data', undefined, ErrorCode.VALIDATION_ERROR);
  }

  const { userId, placementCode, placement } = parseCustomData(custom_data);

  // ⚠ BAYRAK KAPALIYSA ÖDÜL YOK — ama FIRLATILMAZ. Bu uç Google'ın çağırdığı
  // bir callback: hata dönmek AdMob'u sonsuz yeniden denemeye sokar
  // (controller'ın kendi yorumu bunu yazıyor). Sessiz değil ama sakin:
  // uyarılır, ödül verilmez, 200 kalır.
  if (!(await adsEnabled(userId))) {
    logger.warn('caravan.ad-reward.flag.disabled', { userId, transaction_id });
    return;
  }

  // FAZ-2 placement yolu — günlük cap + abone-suppress + economy fasadı.
  if (placement) {
    return processPlacementAdReward(userId, placement, transaction_id, now);
  }

  // Placement sözdizimi var AMA kod tanınmıyor → generic'e DÜŞME (mint vektörü).
  if (placementCode !== undefined) {
    logger.warn('caravan.ad-reward.placement.unknown', { transaction_id, userId, placementCode });
    return;
  }

  // GERİYE-UYUM: eski custom_data=userId formatı → generic P1X yolu (mevcut).
  return processGenericAdReward(userId, transaction_id, query.reward_amount);
}

/**
 * FAZ-2 placement ödülü — günlük cap (EconomyMutation source AD_SSV sayımı) +
 * abone-suppress (currency placement'lar) + idempotent grant (applyMutation).
 * Gameplay placement'ları (rewardGold: 0) currency vermez; yalnız cap/idempotency
 * kaydı tutar (oyun-içi etki client SDK reward callback'inde).
 */
async function processPlacementAdReward(
  userId: string,
  placement: AdPlacement,
  transactionId: string,
  now: Date,
): Promise<void> {
  const idempotencyKey = `ad:${transactionId}`;
  const existing = await prisma.economyMutation.findUnique({
    where: { idempotencyKey },
    select: { id: true },
  });
  if (existing) {
    logger.warn('caravan.ad-reward.placement.duplicate', { transactionId, userId, placement: placement.code });
    return;
  }

  // Günlük cap — UTC gün içi bu placement'ın grant sayısı.
  const dayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const todayCount = await prisma.economyMutation.count({
    where: { userId, source: 'AD_SSV', refId: placement.code, createdAt: { gte: dayStart } },
  });
  if (todayCount >= placement.dailyCap) {
    logger.info('caravan.ad-reward.placement.cap-reached', {
      userId, placement: placement.code, cap: placement.dailyCap,
    });
    return;
  }

  // Abone-suppress — currency ödüllü placement'lar aboneye verilmez.
  if (placement.subscriberSuppressed && placement.rewardGold > 0) {
    if (await hasActiveSubscription(userId, now)) {
      logger.info('caravan.ad-reward.placement.subscriber-suppressed', {
        userId, placement: placement.code,
      });
      return;
    }
  }

  // Gold grant (0 ise gameplay-only — kayıt yine bırakılır: cap+idempotency).
  await applyMutation({
    userId,
    kind: 'AD_REWARD',
    source: 'AD_SSV',
    deltaGold: placement.rewardGold,
    idempotencyKey,
    refId: placement.code,
    description: `Rewarded ad: ${placement.code}`,
  });

  logger.info('caravan.ad-reward.placement.success', {
    userId, placement: placement.code, rewardGold: placement.rewardGold,
  });
}

/** Eski generic yol — P1X reward (audit'ten geçmiş cap'li mint, korunur). */
async function processGenericAdReward(
  userId: string,
  transaction_id: string,
  reward_amount?: string,
): Promise<void> {
  const existing = await prisma.memoryCoreTransaction.findFirst({
    where: {
      referenceId: transaction_id,
      referenceType: 'AD_REWARD',
    },
  });

  if (existing) {
    logger.warn('caravan.ad-reward.duplicate', { transaction_id, userId });
    return;
  }

  // GÜVENLİK (audit HIGH): reward_amount client/SSV-callback'ten gelir ve cap'siz idi →
  // (özellikle ALLOW_INSECURE_ADMOB_SSV modunda) sınırsız P1X mint açığı. Sunucu-tanımlı
  // AD_REWARD_USD ile tavanla + pozitiflik guard.
  const requestedReward = reward_amount ? new Decimal(reward_amount) : AD_REWARD_USD;
  const amount = requestedReward.gt(AD_REWARD_USD) ? AD_REWARD_USD : requestedReward;
  if (amount.lte(0)) {
    logger.warn('caravan.ad-reward.nonpositive', { transaction_id, userId, reward_amount });
    return;
  }

  await prisma.$transaction(async tx => {
    await depositFunds(
      tx,
      { userId, amount, source: 'BALANCE' },
      {
        type: MemoryCoreTransactionType.REWARD,
        referenceId: transaction_id,
        referenceType: 'AD_REWARD',
        description: `Rewarded ad: ${transaction_id}`,
      },
    );
  });

  logger.info('caravan.ad-reward.success', {
    userId,
    amount: amount.toString(),
    transaction_id,
  });
}
