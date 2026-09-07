/**
 * BOT OYUNCULAR — hesap yaratımı (idempotent, tekrar çalıştırılabilir).
 *
 *   npx tsx scripts/seed-bots.ts [--dry]
 *
 * ────────────────────────────────────────────────────────────────────────────
 * NEDEN `createUser()` KULLANILMIYOR
 *
 * `user.service.createUser` → `sendRewardEvent({type:'USER_CREATED'})` →
 * `tryGrantEarlyUserReward` zinciri var ve EARLY ADOPTER kontenjanı
 * 10.000 KİŞİYLE SINIRLI (`early-user-reward.service.ts`). Botları o yoldan
 * yaratmak, gerçek oyunculara ayrılmış 6 kontenjanı + 6 Basic aboneliği
 * YAKARDI. Bu yüzden `caravan_trader` vendor deseni izlenir: doğrudan
 * `prisma.user.upsert` + elle rol + elle MemoryCore.
 *
 * ────────────────────────────────────────────────────────────────────────────
 * VENDOR'DAN FARKI
 *
 * `caravan_trader` yalnız SATAR ve parası yoktur — bu yüzden MemoryCore'u
 * ve rolü yoktur. Bot OYUNCULAR ise oynayacak: MemoryCore (bakiye havuzları)
 * ve `USER` rolü ZORUNLU. Terminal ticareti için ayrıca KEYBOARD item'ı
 * kuşanmaları gerekir (`deployment.service.resolveKeyboardMultiplier` yoksa
 * 403 KEYBOARD_REQUIRED verir).
 *
 * ────────────────────────────────────────────────────────────────────────────
 * PARA BASMA SORUSU — BİLEREK SINIRLI
 *
 * Bot'a P1X vermek yeni P1X mint etmektir. Bu yüzden bot bakiyesi
 * `createMemoryCore`'un verdiği standart başlangıç bakiyesiyle SINIRLIDIR —
 * ek fon YOKTUR. Bot kaybederse fakirleşir ve oynayamaz hâle gelir; bu
 * kabul edilen davranıştır. Alternatifi (botu sürekli fonlamak) ekonomiye
 * sınırsız arz basardı.
 */

import prisma from '../src/core/config/db';
import logger from '../src/core/config/logger';
import { createMemoryCore } from '../src/features/memoryCore/memoryCore.service';
import { assignRole } from '../src/features/role/role.service';
import { addUserItemByCode } from '../src/features/user/item/user.item.service';
import { BOT_ID_PREFIX, invalidateBotIdentityCache } from '../src/features/bots/bot.identity';

/** The Reader'ın verdiği isimler — sıra korunur. */
const BOT_USERNAMES = [
  'ErikGE',
  'nariongt',
  'surt34',
  'lebendelegende04',
  'kaambiraaaaaaaaa',
  'tony_trades25',
] as const;

const DRY = process.argv.includes('--dry');

/** Kullanıcı adından kararlı bir kimlik türet (yeniden çalıştırma güvenli). */
function botIdFor(username: string): string {
  return `${BOT_ID_PREFIX}${username.toLowerCase()}`;
}

async function main() {
  console.log(`\nBOT OYUNCU SEED${DRY ? ' (KURU ÇALIŞTIRMA — hiçbir şey yazılmaz)' : ''}\n`);

  for (const username of BOT_USERNAMES) {
    const id = botIdFor(username);
    const email = `${id}@cryptohighway.internal`;

    // Aynı kullanıcı adını GERÇEK bir oyuncu almışsa ASLA üzerine yazma.
    const clash = await prisma.user.findUnique({
      where: { username },
      select: { id: true, isBot: true },
    });
    if (clash && clash.id !== id) {
      console.log(
        `  ⚠ ${username.padEnd(20)} ATLANDI — bu kullanıcı adı başka bir hesaba ait (${clash.isBot ? 'bot' : 'GERÇEK OYUNCU'})`,
      );
      continue;
    }

    if (DRY) {
      const existing = await prisma.user.findUnique({ where: { id }, select: { id: true } });
      console.log(`  · ${username.padEnd(20)} ${existing ? 'zaten var' : 'YARATILACAK'}  (${id})`);
      continue;
    }

    await prisma.user.upsert({
      where: { id },
      update: { username, isBot: true, status: 'ACTIVE' },
      create: {
        id,
        username,
        email,
        name: username,
        // Firebase hesabı YOK — bot HTTP/WS ile giremez, yalnız servis
        // katmanından oynar. `User.id` düz String olduğu için bu geçerlidir
        // (caravan_trader'ın canlı kanıtı).
        provider: 'SYSTEM',
        platform: 'SERVER',
        identities: {},
        status: 'ACTIVE',
        isVerified: true,
        isBot: true,
      },
    });

    // Rol — servis katmanı izin sormasa da invariant tutarlılığı için.
    // SUPER_ADMIN/ADMIN ASLA verilmez: o roller leaderboard filtrelerini
    // ve tüm izin kapılarını açar.
    try {
      await assignRole({ userId: id, roleName: 'USER', assignedBy: 'SYSTEM' });
    } catch {
      // zaten atanmışsa sorun değil
    }

    // MemoryCore — bakiye havuzları. Zaten varsa createMemoryCore kendi
    // idempotency'sine bakar; hata verirse yut ve devam et.
    try {
      const core = await prisma.memoryCore.findUnique({ where: { userId: id } });
      if (!core) await createMemoryCore(id);
    } catch (error) {
      logger.warn('bot.seed.memorycore.skip', { id, error: String(error) });
    }

    // KEYBOARD — Terminal ticaretinin ön koşulu. Yoksa createOrder 403 verir.
    try {
      await prisma.$transaction(tx =>
        addUserItemByCode(tx, id, 'KEYBOARD', 1, 0, 'EARNED', 'UNKNOWN'),
      );
    } catch (error) {
      logger.warn('bot.seed.keyboard.skip', { id, error: String(error) });
    }

    console.log(`  ✓ ${username.padEnd(20)} hazır  (${id})`);
  }

  if (!DRY) invalidateBotIdentityCache();

  const total = await prisma.user.count({ where: { isBot: true } });
  console.log(`\ntoplam bot hesabı: ${total}\n`);
  await prisma.$disconnect();
}

main().catch(async error => {
  console.error('\nHATA:', (error as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
