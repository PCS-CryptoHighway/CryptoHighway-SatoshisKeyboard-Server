/**
 * BOT KİMLİĞİ — tek kaynak.
 *
 * NEDEN VAR (2026-08-05): `User.isBot` alanı şemada AYLARDIR duruyordu ama
 * `src/features/`, `src/workers/`, `src/jobs/` altında **hiçbir sorgu onu
 * okumuyordu**. Yani sisteme bir bot eklendiği an gerçek oyuncudan ayırt
 * edilemez hâle geliyor ve ödül dağıtımlarında insanların yerini alıyordu.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * KURAL — TEK CÜMLE
 *
 *   Bot SIRALAMADA GÖRÜNÜR, ÖDÜL DAĞITIMINDA YOKTUR.
 *
 * Gerekçe: botların varlık sebebi dünyayı canlı göstermek. Sıralamadan
 * silinirlerse bu amaç kaybolur. Ama bir insanın ödülü, bir botun üstünde
 * olması yüzünden ASLA küçülemez — aksi hâlde oyuncudan gerçek değer
 * çalınmış olur ve oyunun dürüstlük çizgisi kırılır.
 *
 * Bu yüzden ödül yollarında iki adım uygulanır:
 *   1. botlar listeden DÜŞÜLÜR,
 *   2. kalanlar 1..N olarak YENİDEN sıralanır.
 * Yani bir bot 1. sıradaysa, 2. sıradaki insan 1. sıranın ödülünü alır —
 * bot hiç yokmuş gibi. "Bot ödül almaz" yeterli DEĞİLDİR; bot sıra da işgal
 * etmemelidir.
 * ────────────────────────────────────────────────────────────────────────────
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';

/** Bot kullanıcı kimliklerinin ön eki — kimlik tek bakışta okunur olsun. */
export const BOT_ID_PREFIX = 'bot_';

/** Kimlik listesi nadiren değişir; her ödül turunda DB'yi dövmenin anlamı yok. */
const CACHE_TTL_MS = 5 * 60 * 1000;
let cachedIds: Set<string> | null = null;
let cachedAt = 0;

/**
 * Tüm bot kullanıcı kimlikleri.
 *
 * HATA DURUMUNDA BOŞ KÜME DÖNMEZ — `null` döner ve çağıran filtrelemeyi
 * ATLAR. Sebep: boş küme "bot yok" demektir ve ödül yolları botları insan
 * sayarak dağıtım yapar. Bilinmeyeni "temiz" saymak, bu sistemde en pahalı
 * hatadır (aynı ders `PRICE_MISSING` sınıfında da öğrenildi).
 */
export async function getBotUserIds(): Promise<Set<string> | null> {
  const now = Date.now();
  if (cachedIds && now - cachedAt < CACHE_TTL_MS) return cachedIds;

  try {
    const rows = await prisma.user.findMany({
      where: { isBot: true },
      select: { id: true },
    });
    cachedIds = new Set(rows.map(r => r.id));
    cachedAt = now;
    return cachedIds;
  } catch (error) {
    logger.error('bot.identity.lookup.failed', {
      error: String((error as Error)?.message ?? error),
    });
    // Bayat önbellek, hiç bilgiden iyidir.
    if (cachedIds) return cachedIds;
    return null;
  }
}

/** Önbelleği düşür (bot ekleme/silme sonrası). */
export function invalidateBotIdentityCache(): void {
  cachedIds = null;
  cachedAt = 0;
}

/**
 * Sıralı bir userId listesinden botları düşürür.
 * `null` (kimlik okunamadı) durumunda liste OLDUĞU GİBİ döner ve bunu
 * çağıranın loglaması beklenir — sessizce yanlış dağıtım yapmaktansa
 * bilinen bir belirsizlikle devam etmek yeğdir.
 */
export function withoutBots<T>(
  entries: T[],
  botIds: Set<string> | null,
  userIdOf: (entry: T) => string,
): T[] {
  if (!botIds || botIds.size === 0) return entries;
  return entries.filter(e => !botIds.has(userIdOf(e)));
}

/** Kullanıcı bot mu? (tekil kontrol) */
export async function isBotUser(userId: string): Promise<boolean> {
  if (userId.startsWith(BOT_ID_PREFIX)) return true;
  const ids = await getBotUserIds();
  return ids?.has(userId) ?? false;
}
