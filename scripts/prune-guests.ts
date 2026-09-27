/**
 * MİSAFİR S10 — BUDAMA CLI'sı (MISAFIR_GIRIS_TASARIM §2.8).
 *
 * FAZ 1'DE KOŞTURULMAZ. Varsayılan DRY-RUN: yalnız aday listeler, hiçbir
 * şey silmez. Gerçek silme İKİ ayrı kapı ister:
 *   ALLOW_PRUNE=1 npx ts-node scripts/prune-guests.ts --days 30 --execute
 *
 * Kriter + üç tuzağın cevabı guest-prune.service.ts'te (tek kaynak).
 * Asgari bekleme 14 gün — daha agresif budama parametreyle bile açılamaz.
 */
import '../src/core/config/env'; // ORTAM İLK — redis.ts REDIS_URL'i .env'den görsün (2026-09-27)
import prisma from '../src/core/config/db';
import redisClient from '../src/core/config/redis';
import { findPrunableGuests, pruneGuestUser } from '../src/features/user/guest-prune.service';

const MIN_IDLE_DAYS = 14;

function parseArgs() {
  const args = process.argv.slice(2);
  const daysIx = args.indexOf('--days');
  const days = daysIx >= 0 ? Number(args[daysIx + 1]) : 30;
  const execute = args.includes('--execute');
  return { days, execute };
}

async function main() {
  const { days, execute } = parseArgs();

  if (!Number.isFinite(days) || days < MIN_IDLE_DAYS) {
    console.error(`--days en az ${MIN_IDLE_DAYS} olmalı (verilen: ${days}).`);
    process.exit(2);
  }
  if (execute && process.env.ALLOW_PRUNE !== '1') {
    console.error('Gerçek silme için ALLOW_PRUNE=1 zorunlu. (Dry-run için --execute vermeyin.)');
    process.exit(2);
  }

  try {
    if (!redisClient.isOpen) await redisClient.connect();
  } catch {
    // Redis yoksa dry-run yine çalışır; execute'ta ZSET temizliği warn'lanır.
  }

  const candidates = await findPrunableGuests(days);
  console.log(`\n${days} gün sessiz misafir adayı: ${candidates.length}`);
  for (const c of candidates) {
    console.log(
      `  ${c.id}  ${c.username.padEnd(22)} doğum=${c.createdAt.toISOString().slice(0, 10)} sonGiriş=${c.lastLoginAt ? c.lastLoginAt.toISOString().slice(0, 10) : '—'}`,
    );
  }

  if (!execute) {
    console.log('\nDRY-RUN — hiçbir şey silinmedi. Silmek için: ALLOW_PRUNE=1 ... --execute');
    return;
  }

  let deleted = 0;
  let skipped = 0;
  for (const c of candidates) {
    const res = await pruneGuestUser(c.id);
    if (res.deleted) deleted++;
    else skipped++;
  }
  console.log(`\nBudama tamam: ${deleted} silindi, ${skipped} atlandı (yarışta bağlanmış).`);
}

main()
  .catch(err => {
    console.error('Fatal:', err);
    process.exit(1);
  })
  .finally(async () => {
    try {
      if (redisClient.isOpen) await redisClient.close();
    } catch { /* kapanışta sorun önemsiz */ }
    await prisma.$disconnect();
  });
