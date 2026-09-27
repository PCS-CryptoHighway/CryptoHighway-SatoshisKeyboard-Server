/**
 * Anti-cheat false-positive'leri temizlemek için elle un-flag script'i.
 *
 * Kullanım:
 *   npm run unflag -- <userId>
 *
 * Ne yapar:
 *   - Redis `lfa:flagged_users` set'inden userId'yi çıkarır
 *   - `lfa:state:<userId>` içindeki `flatline_streak` ve `last_aps`'i sıfırlar
 *     (tekrar flaglanmasın diye temiz başlangıç)
 *
 * Neden gerekli:
 *   Biyolojik tap anti-cheat (lfa.redis.ts) APS>35 veya flatline>100 gördüğünde
 *   user'ı flaglar. Flagged kullanıcı Omegatsu tamamlasa da:
 *     - Leaderboard'a yazılmaz (lfa.socket.ts:75)
 *     - `recordActivity` tetiklenmez → streak ilerlemez
 *     - Drop devam eder ama ödül akışı kesik
 *   Normal oyuncu false-positive'e düşmüşse (hızlı combo spike) bu script
 *   temizler.
 */

import '../core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import redisClient from '../core/config/redis';

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('Usage: npm run unflag -- <userId>');
    process.exit(1);
  }

  try {
    await redisClient.connect().catch(() => {}); // zaten bağlıysa noop

    const FLAG_SET = 'lfa:flagged_users';
    const STATE_KEY = `lfa:state:${userId}`;

    // 1. Flag set'inden çıkar
    const wasFlagged = await redisClient.sIsMember(FLAG_SET, userId);
    await redisClient.sRem(FLAG_SET, userId);

    // 2. Flatline counter'ı sıfırla
    const exists = await redisClient.exists(STATE_KEY);
    if (exists) {
      await redisClient.hSet(STATE_KEY, {
        flatline_streak: '0',
        last_aps: '0',
      });
    }

    console.log('═══════════════════════════════════════════════════');
    console.log(`✓ Un-flag complete for user: ${userId}`);
    console.log(`  previous flag status: ${wasFlagged ? 'FLAGGED' : 'not flagged'}`);
    console.log(`  state key existed:    ${exists ? 'yes' : 'no'}`);
    console.log(`  redis flag set:       removed`);
    console.log(`  flatline_streak:      reset to 0`);
    console.log(`  last_aps:             reset to 0`);
    console.log('═══════════════════════════════════════════════════');
    console.log('');
    console.log('Kullanıcı bir sonraki Omegatsu\'yu tamamlayınca:');
    console.log('  • Leaderboard\'a yazılır');
    console.log('  • recordActivity tetiklenir (streak ilerler)');
    console.log('  • Chain count birikmeye devam eder');
    console.log('');

    await redisClient.disconnect().catch(() => {});
    process.exit(0);
  } catch (err) {
    console.error('Un-flag failed:', err);
    process.exit(1);
  }
}

main();
