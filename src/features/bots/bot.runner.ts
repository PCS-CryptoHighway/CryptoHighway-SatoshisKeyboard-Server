/**
 * BOT OYUNCU DÖNGÜSÜ — dünyayı canlı gösteren, kimseden bir şey çalmayan oyuncular.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NE YAPAR / NE YAPMAZ
 *
 * YAPAR : LFA oynar (asıl iş — tek doğru zincir 6 sistemi birden besler:
 *         leaderboard, streak, quest, season, event, order katkısı).
 * YAPMAZ: LFA mekaniğine dokunmaz. Sayı, oran, formül, eşik — hiçbirine.
 *         Yalnız gerçek oyuncunun kullandığı giriş noktasını çağırır
 *         (`handleLFAAction`), tıpkı bir istemci gibi.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NEDEN "İNSAN GİBİ" TEMPO ZORUNLU — süs değil, işlevsel
 *
 * `lfa.socket.ts` içinde anti-cheat var: APS > 35 ya da sürekli düz ritim
 * gören kullanıcı `lfa:flagged_users` kümesine girer. Flag'lenen kullanıcı
 * LEADERBOARD'A YAZILMAZ, streak ilerlemez, TME işlemez — AMA DROP ALMAYA
 * DEVAM EDER. Yani kötü ayarlanmış bir bot, sıralamaya hiç giremezken
 * ekonomiye item basmaya devam eder: mümkün olan en kötü sonuç.
 *
 * Bu yüzden tempo insan varyansına sahiptir ve tavanı anti-cheat eşiğinin
 * BELİRGİN altındadır. Hız burada bir erdem değil, risktir.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NEREDE ÇALIŞIR
 *
 * WORKER prosesinde. API prosesi 320MB heap ile ve pm2'de 350M'de yeniden
 * başlıyor; sürekli bir döngüyü oraya koymak API'yi öldürür.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * KAPALI DOĞAR
 *
 * `BOTS_ENABLED` bayrağı kapalı olduğu sürece hiçbir şey yapmaz. Bayrak
 * KULLANICI-BAZLI değil GLOBAL okunur (`prisma.featureFlag`), çünkü döngünün
 * sahibi bir kullanıcı değil sistemdir.
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { handleLFAAction } from '../lfa/lfa.socket';
import { getBotUserIds } from './bot.identity';

/** Anti-cheat eşiği 35 APS. Tavanımız bunun belirgin altında. */
const MAX_APS = 9;
const MIN_APS = 3;

/** Bir seansta atılacak dokunuş aralığı. */
const MIN_TAPS_PER_SESSION = 12;
const MAX_TAPS_PER_SESSION = 40;

/** Aynı anda kaç bot oynasın — hepsi birden oynarsa desen belli olur. */
const MAX_CONCURRENT_BOTS = 2;

/**
 * Botun istemciye mesaj yollayacak muhatabı yok; yutulur.
 *
 * `false` DÖNER, `true` DEĞİL (2026-08-22): `sendToClient` artık teslim
 * sonucunu bildiriyor ve botun muhatabı OLMADIĞI için dürüst cevap
 * "teslim edilmedi"dir. `true` demek, LFA drop yolunun güvenlik ağını
 * bir yalanla kaldırırdı. Bekleyen anahtar 5 dakikalık TTL'iyle kendiliğinden
 * düşer — bot için zararsız.
 */
const noopSend = (_userId: string, _message: object): boolean => false;

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** `BOTS_ENABLED` — global okuma (kullanıcı-bazlı değerlendirme değil). */
export async function botsEnabled(): Promise<boolean> {
  try {
    const flag = await prisma.featureFlag.findUnique({
      where: { key: 'BOTS_ENABLED' },
      select: { enabled: true },
    });
    return flag?.enabled === true;
  } catch (error) {
    // Bayrak okunamıyorsa KAPALI kabul et — belirsizlikte oynamaz.
    logger.warn('bot.runner.flag.unreadable', {
      error: String((error as Error)?.message ?? error),
    });
    return false;
  }
}

/**
 * Tek bir bot için bir LFA seansı.
 *
 * Ritim insan varyanslıdır: her dokunuşun aralığı bağımsız olarak rastgelenir
 * ve seans ortasında "duraksama" ihtimali vardır — gerçek bir oyuncunun
 * dikkati de düz değildir. Düz ritim anti-cheat'in aradığı imzadır.
 */
async function playLfaSession(userId: string): Promise<number> {
  const taps = Math.floor(randomBetween(MIN_TAPS_PER_SESSION, MAX_TAPS_PER_SESSION));
  // Seans boyunca hedeflenen ortalama hız; botlar birbirinden farklı oynasın.
  const sessionAps = randomBetween(MIN_APS, MAX_APS);
  let delivered = 0;

  for (let i = 0; i < taps; i++) {
    // Her dokunuş için bağımsız sapma — makine düzlüğü kırılır.
    const jitter = randomBetween(0.6, 1.6);
    const delayMs = Math.max(40, (1000 / sessionAps) * jitter);
    await sleep(delayMs);

    // Ara sıra duraksa (dikkat dağılması). Gerçek oyuncu da böyle.
    if (Math.random() < 0.06) {
      await sleep(randomBetween(700, 2600));
    }

    try {
      await handleLFAAction(userId, { action: 'Normal', timestamp: Date.now() }, noopSend);
      delivered++;
    } catch (error) {
      // Bir botun hatası döngüyü öldürmez; seansı bitir, sıradakine geç.
      logger.warn('bot.runner.lfa.tap.failed', {
        userId,
        error: String((error as Error)?.message ?? error),
      });
      break;
    }
  }

  return delivered;
}

/**
 * Bir tur: rastgele birkaç bot seçilir, her biri bir seans oynar.
 * Turlar arası bekleme çağıranın işidir (cron / döngü).
 */
export async function runBotTick(): Promise<{ played: number; taps: number }> {
  if (!(await botsEnabled())) return { played: 0, taps: 0 };

  const botIds = await getBotUserIds();
  if (!botIds || botIds.size === 0) return { played: 0, taps: 0 };

  // Karıştır ve bir alt küme al — hepsi aynı anda oynarsa desen belli olur.
  const shuffled = Array.from(botIds).sort(() => Math.random() - 0.5);
  const chosen = shuffled.slice(0, Math.min(MAX_CONCURRENT_BOTS, shuffled.length));

  let taps = 0;
  const results = await Promise.allSettled(chosen.map(id => playLfaSession(id)));
  for (const r of results) {
    if (r.status === 'fulfilled') taps += r.value;
  }

  logger.info('bot.runner.tick.done', { played: chosen.length, taps });
  return { played: chosen.length, taps };
}
