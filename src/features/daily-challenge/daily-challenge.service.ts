/**
 * Daily LFA Challenge — Service
 *
 * Plan §16.3 Daily LFA Challenge transformation.
 *
 * Phase 1: READ-ONLY today's challenge endpoint.
 *   - getTodayChallenge() returns the deterministic modifier for UTC today
 *   - Date math UTC-aligned so all users worldwide see the same challenge
 *
 * Phase 2 (this commit): completion tracking + reward claim.
 *   - getUserChallengeStatus(userId) returns user's progress vs today's
 *     target chain count + claim eligibility
 *   - claimDailyReward(userId) verifies threshold met → grants P1X
 *     bonus to ACTIVITY pool + sets Redis flag (one claim per UTC day)
 *
 * Phase 3 (post-launch): persistent leaderboard with Prisma model.
 *
 * Design constraint (memory feedback_lfa_locked.md):
 *   LFA core mechanics are LOCKED. This service ONLY ROTATES PARAMETERS
 *   already owned by LFAStore (cps cap, dash multiplier, fire stacks,
 *   omegatsu duration). Modifier is metadata; client interprets.
 */

import {
  getModifierForDate,
  DailyChallengeModifier,
  MarketOffer,
} from './daily-challenge.config';
import logger from '../../core/config/logger';
import redisClient from '../../core/config/redis';
import { applyMutationTx } from '../memoryCore/economy.service';
import prisma from '../../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';
import { HttpError } from '../../core/types/error';
import { getProgress, recordActivity } from '../mission/mission.progress.service';
import { classicOdulKapisi, classicOdulUygunMu } from '../sk-ilerleme/hesap';
import { directionOf } from '../leverage/sanitize-side';
import { DAY_MS } from '../../utils/time';

/**
 * ÇIKIŞ SINIRI 7/7 — daily market offer.
 *
 * Denetim bulgusu (MISS #3): `side` DB'den HAM dönüyordu, kanonik modüle
 * bağlı değildi. Artık bağlı — ama `side` kelimesi BİLEREK ham bırakıldı:
 * sahadaki iOS bu alanı katı bir enum ile decode ediyor (`case attack =
 * "ATTACK"`), başka bir kelime TÜM `DailyChallengeData` decode'unu düşürür ve
 * ekran boş kalır. Diğer 6 sınırda `side` nasıl donuksa burada da öyle donuk;
 * doğru yön additive `direction` alanıyla iner.
 *
 * Saf fonksiyon — DB gerektirmez, testten doğrudan çağrılır.
 */

/**
 * 🔴 BUGÜNÜN ZİNCİRİ — "bugün" sorusuna BUGÜNÜN sayacıyla cevap (2026-08-22).
 *
 * Buradaki eşik `currentChainCount`a soruluyordu. O alan şemada BİLİNÇLİ
 * olarak çok-günlük: *"Aktif streak boyunca tamamlanan Chain Complete
 * (Omegatsu) sayisi… Aynı gün birden fazla chain olursa hepsi sayılır"* ve
 * yalnız seri KIRILINCA (≥2 gün boşluk) 1'e döner.
 *
 * Sonuç ölçüldü: hedefler 50–100 ve `recordActivity('EXECUTE')` her Omegatsu'da
 * çağrılıyor. Yani eşiği ömründe bir kez geçen oyuncu, seri kırılmadığı sürece
 * HER GÜNÜN meydan okumasını HİÇ OYNAMADAN geçmiş sayılıyor ve claim kilidi
 * UTC gece yarısı sıfırlandığı için her gün TAZE P1X alıyordu. Ekrandaki
 * `currentChain / targetChain` çubuğu da "bugün" diye ömür sayacı gösteriyordu.
 *
 * Niyet ÜÇ ayrı yerde yazılı ve hepsi "bugün" diyor: bu servisin başlığı
 * (*"user's progress vs today's target"*), config yorumu, ve oyuncu metni
 * (*"Show up and finish it."*). Yani bu bir kalibrasyon tercihi değil, yanlış
 * alanın okunmasıydı.
 *
 * ⚠ TARİH KARŞILAŞTIRMASI ŞART: sayının kendisi bayat mı taze mi olduğunu
 * söyleyemez. Kayıt dünden kalmışsa bugünkü ilerleme 0'dır.
 */
function bugunkuZincir(progress: { dailyChainCount: number; dailyChainDate: Date | null } | null): number {
  if (!progress?.dailyChainDate) return 0;
  const d = progress.dailyChainDate;
  const kayitGunu = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  const now = new Date();
  const bugun = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return kayitGunu === bugun ? progress.dailyChainCount : 0;
}

export const toClientMarketOffer = (row: {
  coin: string;
  side: string;
  sizeP1x: unknown;
  leverage: number;
  note?: string | null;
}): MarketOffer => {
  // Admin ham enum yazar; yine de savunmacı davranıp normalize ediyoruz —
  // `directionOf` yalnız ATTACK/REINFORCE'u tanır, tanımazsa alan basılmaz.
  const direction = directionOf(String(row.side).toUpperCase());
  return {
    coin: row.coin,
    side: row.side,
    ...(direction ? { direction } : {}),
    sizeP1x: Number(row.sizeP1x),
    leverage: row.leverage,
    note: row.note ?? undefined,
  };
};

export interface TodayChallengeResponse {
  date: string;             // ISO date YYYY-MM-DD (UTC midnight)
  modifier: DailyChallengeModifier;
  resetsAt: string;         // ISO datetime — when next challenge replaces this one
  serverTime: string;       // ISO datetime — current server clock for client drift sanity
  /// 2026-05-05 — Daily server-issued market position offer. Her gün present
  /// (admin panel post-launch DB-driven olunca DB'den okunacak; şimdilik
  /// `getMarketOfferForDate` deterministik default üretir). iOS bu alanla
  /// "Take Today's Position" CTA'sını sayfada gösterir.
  marketOffer?: MarketOffer;
  /// 2026-09-04 — HAFTALIK RAY (İÇ-A6). Bugünden SONRAKİ 6 UTC günü ve her
  /// birinin modifier'ı. `getModifierForDate` `dayKey % 7` ile sabit haftalık
  /// döngü kurar (7 modifier) ⇒ bugün + 6 = tam bir hafta, her gün farklı.
  /// Ray bir TAKVİMDİR: herkese aynı, sunucu deterministik — tarih/ödül
  /// vaadi değil. Opsiyonel: eski iOS istemcisi alanı yok sayar.
  /// Nöbet: tests/daily-challenge/haftalik-ray.test.ts
  upcoming?: Array<{ date: string; modifier: DailyChallengeModifier }>;
}

export interface UserChallengeStatus {
  date: string;
  modifier: DailyChallengeModifier;
  currentChain: number;     // user's current chain count (live)
  targetChain: number;
  hasMet: boolean;          // chain >= target
  claimed: boolean;         // already claimed today
  rewardP1x: number;        // amount granted on claim
  /** KARAR 53 (d) — claim kapısıyla aynı Classic ödül yüklemi; false → bağlama yolu. */
  rewardEligible: boolean;
}

export interface ClaimResult {
  success: boolean;
  alreadyClaimed: boolean;
  rewardP1x: number;
  newP1xBalance?: string;
  reason?: string;          // failure reason (e.g. "threshold not met")
}

/// Daily reward in P1X — gameplay-only currency. Modest amount that
/// scales with `bonusMultiplier`. Compliance §19.7: P1X never sold,
/// only earned through gameplay; daily challenge claim is gameplay.
const DAILY_REWARD_BASE_P1X = 100;

function utcDateKey(): string {
  const now = new Date();
  const utcMidnight = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  return utcMidnight.toISOString().slice(0, 10);
}

function claimRedisKey(userId: string, date: string): string {
  return `daily-challenge:claimed:${date}:${userId}`;
}

/**
 * 2026-05-05 — Admin-managed sticky market offer. En son insert edilen satır
 * "current" — yeni offer admin tarafından eklenmedikçe önceki kalır.
 * DB hiç boşsa null döner; iOS "Play LFA Challenge" CTA'sına fallback eder.
 *
 * Cache: 30s in-memory cache. Admin set edince cache invalidate edilir
 * (`invalidateMarketOfferCache`); aksi halde 30s'de bir DB hit, kullanıcı
 * başına maliyet ~0.
 */
let marketOfferCache: { offer: MarketOffer | null; expiresAt: number } | null = null;
const MARKET_OFFER_CACHE_TTL_MS = 30_000;

export const invalidateMarketOfferCache = (): void => {
  marketOfferCache = null;
};

const getCurrentMarketOffer = async (): Promise<MarketOffer | null> => {
  const now = Date.now();
  if (marketOfferCache && marketOfferCache.expiresAt > now) {
    return marketOfferCache.offer;
  }

  const row = await prisma.dailyMarketOffer.findFirst({
    orderBy: { createdAt: 'desc' },
  });

  const offer: MarketOffer | null = row ? toClientMarketOffer(row) : null;

  marketOfferCache = { offer, expiresAt: now + MARKET_OFFER_CACHE_TTL_MS };
  return offer;
};

/**
 * Returns today's challenge keyed on UTC date. Same response across all
 * users for the same UTC day.
 */
export const getTodayChallenge = async (): Promise<TodayChallengeResponse> => {
  const now = new Date();
  const utcMidnightToday = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const utcMidnightTomorrow = new Date(utcMidnightToday.getTime() + 24 * 60 * 60 * 1000);

  const modifier = getModifierForDate(utcMidnightToday);
  // Haftalık ray: yarından itibaren 6 ARDIŞIK gün (bugünle 7 = tek döngü).
  const upcoming = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(utcMidnightToday.getTime() + (i + 1) * DAY_MS);
    return { date: d.toISOString().slice(0, 10), modifier: getModifierForDate(d) };
  });
  // Admin-managed offer (sticky). DB boşsa null → iOS fallback CTA.
  const marketOffer = await getCurrentMarketOffer();

  logger.debug('dailyChallenge.today.served', {
    modifierId: modifier.id,
    date: utcMidnightToday.toISOString(),
    marketOffer: marketOffer ? `${marketOffer.coin}/${marketOffer.side}` : 'null',
  });

  return {
    date: utcMidnightToday.toISOString().slice(0, 10),
    modifier,
    resetsAt: utcMidnightTomorrow.toISOString(),
    serverTime: now.toISOString(),
    marketOffer: marketOffer ?? undefined,
    upcoming,
  };
};

/**
 * Admin write: yeni daily market offer ekler. Eski satır silinmez (audit
 * + history). En son insert "current" — sticky pattern.
 *
 * Web admin endpoint'i bu fonksiyonu çağırır (auth + role check route'ta).
 */
export const setDailyMarketOffer = async (input: {
  coin: string;
  side: string;
  sizeP1x: number;
  leverage: number;
  note?: string;
  createdBy?: string;
}): Promise<MarketOffer> => {
  const created = await prisma.dailyMarketOffer.create({
    data: {
      coin: input.coin,
      side: input.side,
      sizeP1x: new Decimal(input.sizeP1x),
      leverage: input.leverage,
      note: input.note,
      createdBy: input.createdBy,
    },
  });

  invalidateMarketOfferCache();

  logger.info('dailyChallenge.marketOffer.set', {
    id: created.id,
    coin: created.coin,
    side: created.side,
    createdBy: input.createdBy,
  });

  return toClientMarketOffer(created);
};

/**
 * Fetches user's challenge status — combines today's modifier with
 * current chain count + claim flag from Redis.
 */
export const getUserChallengeStatus = async (
  userId: string,
): Promise<UserChallengeStatus> => {
  const today = await getTodayChallenge();
  const date = today.date;

  // Pull live chain count from existing mission progress
  let currentChain = 0;
  try {
    const progress = await getProgress(userId);
    currentChain = bugunkuZincir(progress);
  } catch (e) {
    // Non-fatal — show 0 progress if mission progress unavailable.
    logger.warn('dailyChallenge.progress.fetch_failed', { userId, error: e });
  }

  const claimed = (await redisClient.get(claimRedisKey(userId, date))) === '1';
  const hasMet = currentChain >= today.modifier.targetScore;

  return {
    date,
    modifier: today.modifier,
    currentChain,
    targetChain: today.modifier.targetScore,
    hasMet,
    claimed,
    rewardP1x: Math.round(DAILY_REWARD_BASE_P1X * today.modifier.bonusMultiplier),
    rewardEligible: await classicOdulUygunMu(userId),
  };
};

/**
 * Verifies user crossed today's target chain → grants P1X reward and
 * sets Redis claim flag (idempotent: 24h expire on UTC day boundary).
 */
export const claimDailyReward = async (userId: string): Promise<ClaimResult> => {
  // MİSAFİR KAPISI — quest / daily-return / season claim'lerinde ZATEN var,
  // burada YOKTU (2026-08-11 denetimi). Kapının doktrini: "kalıcı kimliğe
  // bağlanmamış hesap parayla/ödülle temas edemez." Daily Challenge P1X ÖDER;
  // aynı sınıfa girer. Kapı olmadan bağlanmamış hesap günlük P1X musluğu açıyordu.
  // KARAR 53: para basan Classic kapısı → Apple/Google bağlaması (`hesap.ts`).
  await classicOdulKapisi(userId);
  const today = await getTodayChallenge();
  const date = today.date;
  const key = claimRedisKey(userId, date);

  // Idempotency check.
  const existing = await redisClient.get(key);
  if (existing === '1') {
    return {
      success: false,
      alreadyClaimed: true,
      rewardP1x: 0,
      reason: 'Already claimed today',
    };
  }

  // Verify threshold met server-side.
  let currentChain = 0;
  try {
    const progress = await getProgress(userId);
    currentChain = bugunkuZincir(progress);
  } catch (e) {
    logger.warn('dailyChallenge.claim.progress_fetch_failed', { userId, error: e });
    throw new HttpError(500, 'Could not verify chain progress', undefined, 'PROGRESS_UNAVAILABLE');
  }

  if (currentChain < today.modifier.targetScore) {
    return {
      success: false,
      alreadyClaimed: false,
      rewardP1x: 0,
      reason: `Need ${today.modifier.targetScore} chains (current: ${currentChain})`,
    };
  }

  const rewardP1x = Math.round(DAILY_REWARD_BASE_P1X * today.modifier.bonusMultiplier);

  // ATOMIK claim — grant'tan ÖNCE. Eski sıra (get → grant → set) iki eşzamanlı
  // istekte ikisinin de get'i geçip 2x P1X grant almasına izin veriyordu (race;
  // DB seviyesinde günlük idempotency yok). Redis SET NX = atomic claim-if-absent:
  // null dönerse zaten alınmış demektir.
  const now = new Date();
  const utcTomorrow = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 1, 0, 0),
  );
  const ttlSec = Math.max(60, Math.floor((utcTomorrow.getTime() - now.getTime()) / 1000));
  const claim = await redisClient.set(key, '1', { NX: true, EX: ttlSec });
  if (claim === null) {
    return {
      success: false,
      alreadyClaimed: true,
      rewardP1x: 0,
      reason: 'Already claimed today',
    };
  }

  // ═══ 🔴 IDEMPOTENCY ARTIK DB'DE — REDIS TEK BAŞINA YETMİYORDU ═════════
  //
  // Yukarıdaki `SET NX` bir YARIŞ kapısıdır ve o işi doğru yapar. Ama tek
  // KALICI kayıt oydu ve bu kodun kendi yorumu bunu itiraf ediyordu:
  // *"DB seviyesinde günlük idempotency yok"*. Sonuçları:
  //   · Redis flush / eviction / kalıcılıksız restart ⇒ anahtar gider ⇒
  //     AYNI GÜN İKİNCİ KEZ P1X ödenir. Hiçbir test kırılmaz, hiçbir log
  //     kırmızı yanmaz — sessiz kaybın tam tanımı.
  //   · Ve `catch` dalı `del(key)` yapıyor: transaction COMMIT olduktan
  //     sonra fırlayan bir hata (bağlantı kopması) parayı ödenmiş bırakıp
  //     claim'i SERBEST bırakırdı ⇒ dar ama gerçek bir çift ödeme yolu.
  //
  // ⇒ Grant artık ekonomi fasadından geçiyor. Fasat üç garantiyi tek yerde
  //   veriyor: DB idempotency (`EconomyMutation.idempotencyKey @unique`),
  //   denetim satırı, ve P1X-satılmaz invaryantı.
  // ⚠ Fasadın `DAILY_CHALLENGE_REWARD` kind'ı ZATEN VARDI — yani bu yolun
  //   oraya bağlanması planlanmış ama hiç yapılmamıştı.
  // ⚠ PARA DAVRANIŞI BİREBİR AYNI: fasat `depositFunds`a aynı `pool` ile
  //   düşüyor ve `source` şemada `'BALANCE'` varsayılanı (ölçüldü:
  //   `memoryCore.schema.ts:15`) — yani eski çağrıyla aynı.
  //
  // ⚠ REDIS SÖKÜLMEDİ: hızlı yol olarak kalıyor (DB'ye gitmeden aynı-gün
  //   tekrarını keser). Değişen şey, GERÇEK kapının artık DB olması.
  const idempotencyKey = `daily-challenge:${userId}:${date}`;
  let newBalance: string | undefined;
  let zatenOdenmis = false;
  try {
    await prisma.$transaction(async tx => {
      const sonuc = await applyMutationTx(tx, {
        userId,
        kind: 'DAILY_CHALLENGE_REWARD',
        source: 'GAMEPLAY',
        deltaP1x: rewardP1x,
        pool: 'ACTIVITY',
        idempotencyKey,
        refId: today.modifier.id,
        description: `Daily Challenge: ${today.modifier.title} (${today.modifier.id})`,
        txMeta: {
          type: 'REWARD',
          description: `Daily Challenge: ${today.modifier.title} (${today.modifier.id})`,
          referenceType: 'DAILY_CHALLENGE',
        },
      });
      zatenOdenmis = sonuc.replayed;
      const memoryCore = await tx.memoryCore.findUnique({ where: { userId } });
      if (memoryCore) {
        newBalance = memoryCore.p1xBalance.toString();
      }
    });
  } catch (err) {
    await redisClient.del(key);
    throw err;
  }

  // Redis anahtarını biz yeni koyduk ama DB "bu zaten ödendi" diyor ⇒ Redis
  // kaybolmuştu. Anahtar KALIR (hızlı yol yeniden çalışsın) ve ödeme
  // YAPILMAZ. Bu dal, eski hâlde ikinci ödemenin gerçekleştiği yerdir.
  if (zatenOdenmis) {
    logger.warn('dailyChallenge.claim.db_idempotency_hit', { userId, date, idempotencyKey });
    return {
      success: false,
      alreadyClaimed: true,
      rewardP1x: 0,
      reason: 'Already claimed today',
    };
  }

  // GÜNLÜK SERİ — spec'in dört eyleminden biri: "daily challenge".
  // 2026-08-11'de blanket auth kapısı söküldüğünde (her HTTP isteği seri
  // veriyordu) bu yol açıkta kaldı. Grant BAŞARILI olduktan sonra sayılır:
  // hedefi tutturup ödülünü almak gerçek bir oyun eylemidir.
  // Fire-and-forget; claim akışı seri hatasıyla bozulmaz (ödül zaten verildi).
    // TİP 'REACTION', 'EXECUTE' DEĞİL: seri günü işlenir ama ZİNCİR
  // ödülü işlenmez. 'EXECUTE' aynı zamanda günlük streak P1X bonusunu
  // yatırıyor (isFirstChainOfDay) — claim yoluna bağlanınca ödülün üstüne ikinci bir P1X
  // ödemesi bindiriyordu.
  // Zincir bonusu LFA'nın; terminal yalnız "bugün buradaydım" der.
  void recordActivity(userId, 'REACTION', 0).catch(err =>
    logger.warn('streak.recordActivity.dailyChallenge.failed', { userId, err }),
  );

  logger.info('dailyChallenge.claim.success', {
    userId,
    date,
    modifierId: today.modifier.id,
    chain: currentChain,
    target: today.modifier.targetScore,
    rewardP1x,
  });

  return {
    success: true,
    alreadyClaimed: false,
    rewardP1x,
    newP1xBalance: newBalance,
  };
};
