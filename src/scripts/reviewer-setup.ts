/**
 * Reviewer Demo Account Setup — Apple App Review Preparation
 *
 * Kullanım:
 *   npm run reviewer:setup -- <FIREBASE_UID>
 *
 * Öncesi: reviewer e-postası ile uygulamadan bir kez signup yapılır
 * (iOS'ta normal akış). createUser hook'u kullanıcıyı yaratır, early
 * adopter penceresindeyse (ilk 10k) Basic subscription grant otomatik
 * tetiklenir. Bu script, üstüne demo-friendly inventory yerleştirir.
 *
 * Çıktı: Review Notes'a eklenecek özet (inventory + sub durumu).
 *
 * Idempotent — tekrar çalıştırıldığında quantity increment eder, bozmaz.
 *
 * Plan referansı: §15.3
 */

// 2026-06-12 — ts-node ile çalıştırıldığında .env auto-load yapılmıyordu;
// DATABASE_URL undefined kalıyor, Prisma init silent fail ediyor, script
// hiçbir output vermeden exit ediyordu. _bootstrap module dotenv'i import
// sıralamasında EN ÖNCE yükler (TS hoisting tuzağını aşar — direkt
// dotenv.config çağrısı inline yapıldığında diğer import'lardan sonra
// çalışıyordu).
import './_bootstrap';

import prisma from '../core/config/db';
import { Decimal } from '@prisma/client/runtime/library';
import { depositFunds } from '../features/memoryCore/memoryCore.service';
import { tryGrantEarlyUserReward } from '../features/reward/early-user-reward.service';

const STANDARD = 0;
const PARAGON = 10;
const ANCIENT = 1010;

// Demo için grant miktarları
const GOLD_GRANT = 100_000;
const SCROLL_GRANT = 1_000;
const EQUIPMENT_QTY_PER_TIER = 10;

// Reviewer needs to be able to test all forge tiers including Primal Ancient
// (cost = 11010 × 1B P1X = $11.01T). Grant 100T P1X to ACTIVITY pool — large
// enough for ~9 Primal forges, ~99 Ancient forges, or unlimited Standard/
// Paragon practice. NOT a production grant (P1X is gameplay-only per
// §19.7 Apple compliance); this is testing scaffolding only.
const P1X_GRANT_TO_ACTIVITY = new Decimal('100000000000000'); // 100T P1X

async function main() {
  const userId = process.argv[2];
  if (!userId) {
    console.error('❌ Usage: npm run reviewer:setup -- <FIREBASE_UID>');
    console.error('   UID, kullanıcı iOS sign-up akışını tamamladıktan sonra Firebase Auth console / DB\'den alınır.');
    process.exit(1);
  }

  console.log(`\n🎬 Reviewer demo setup — userId: ${userId}\n`);

  // 1. User var mı kontrol
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      userSubscriptions: { include: { subscriptionPlan: true } },
      userRoles: { include: { role: true } },
    },
  });

  if (!user) {
    console.error(`❌ User ${userId} bulunamadı. Önce iOS sign-up akışını tamamla.`);
    process.exit(1);
  }

  console.log(`✅ User bulundu: ${user.email ?? '(no email)'}`);
  console.log(`   Roles: ${user.userRoles.map(ur => ur.role.name).join(', ') || 'none'}`);

  // 2. Subscription durumu (early adopter Basic grant şimdiye çalışmış olmalı)
  let activeSubs = user.userSubscriptions.filter(s => s.status === 'ACTIVE');
  if (activeSubs.length === 0) {
    console.warn(`⚠️  Aktif subscription yok — early adopter backfill deneniyor...`);
    // Eski versiyonda earlyUserReward row var ama Basic sub yoktu (seed
    // gap). Self-heal: tryGrantEarlyUserReward yeniden çağrılır →
    // backfill branch Basic sub'ı grant eder.
    await tryGrantEarlyUserReward(userId);
    const refreshed = await prisma.user.findUnique({
      where: { id: userId },
      include: { userSubscriptions: { include: { subscriptionPlan: true } } },
    });
    activeSubs = (refreshed?.userSubscriptions ?? []).filter(s => s.status === 'ACTIVE');
    if (activeSubs.length > 0) {
      console.log(`✅ Backfill başarılı: ${activeSubs[0].subscriptionPlan.name} grant edildi.`);
    } else {
      console.warn(`⚠️  Backfill başarısız — early adopter penceresi (ilk 10k) açık mı? `);
      console.warn(`   Kontrol: SELECT count(*) FROM "User"  → ${await prisma.user.count()}`);
    }
  }
  if (activeSubs.length > 0) {
    for (const sub of activeSubs) {
      const kind = sub.originalTransactionId ? 'PAID' : 'EARLY_ADOPTER';
      console.log(
        `✅ Sub ACTIVE: ${sub.subscriptionPlan.name} (tier ${sub.subscriptionPlan.tierLevel}) — ${kind}`,
      );
    }
  }

  // 3. MemoryCore kontrol (signup'ta otomatik yaratılır, yine de güvence)
  const mc = await prisma.memoryCore.findUnique({ where: { userId } });
  if (!mc) {
    console.error(`❌ MemoryCore yok. createUser hook'u doğru çalışmamış olabilir.`);
    process.exit(1);
  }
  console.log(`✅ MemoryCore bulundu: p1xBalance=${mc.p1xBalance.toString()}`);

  // 3.5 P1X grant — ACTIVITY pool (Quantum Forge withdraw target)
  // Reviewer needs enough P1X to test all forge tiers including Primal
  // Ancient (cost = 11010 × 1B P1X = $11.01T). Grant 100T P1X to ACTIVITY
  // pool — large enough for ~9 Primal forges, ~99 Ancient forges, or
  // unlimited Standard/Paragon practice. NOT a production grant (P1X is
  // gameplay-only per §19.7 Apple compliance); this is reviewer/test
  // scaffolding only — the script is never called for normal users.
  await prisma.$transaction(async tx => {
    await depositFunds(
      tx,
      {
        userId,
        amount: P1X_GRANT_TO_ACTIVITY,
        source: 'BALANCE',
        pool: 'ACTIVITY',
      },
      {
        type: 'ADJUSTMENT',
        description: 'Reviewer demo setup — P1X grant for Quantum Reforge testing (script)',
        referenceType: 'REVIEWER_SETUP',
      },
    );
  });
  const updatedMc = await prisma.memoryCore.findUnique({ where: { userId } });
  console.log(
    `💎 P1X +${P1X_GRANT_TO_ACTIVITY.toFixed(0)} → ACTIVITY pool (new total: ${updatedMc?.p1xBalance.toString() ?? '?'})`,
  );

  // 4. GOLD grant
  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (gold) {
    await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId, itemId: gold.id, level: 0 } },
      update: { quantity: { increment: GOLD_GRANT } },
      // İNCELEME hesabı — Apple hakemine verilen içerik. Köken AÇIKÇA
      // yazılır: bu satırlar gerçek bir hesapta yaşıyor.
      create: { userId, itemId: gold.id, level: 0, quantity: GOLD_GRANT, origin: 'EARNED', acquisition: 'UNKNOWN' },
    });
    console.log(`🪙 GOLD +${GOLD_GRANT.toLocaleString()}`);
  } else {
    console.warn(`⚠️  GOLD item seed yok — seedItems çalıştırıldı mı?`);
  }

  // 5. Scroll grants
  for (const code of ['REFINEMENT_BOOST_SCROLL', 'REFINEMENT_COPY_SCROLL']) {
    const scroll = await prisma.item.findUnique({ where: { itemCode: code } });
    if (!scroll) {
      console.warn(`⚠️  ${code} seed yok`);
      continue;
    }
    await prisma.userItem.upsert({
      where: { user_item_unique_user_item: { userId, itemId: scroll.id, level: 0 } },
      update: { quantity: { increment: SCROLL_GRANT } },
      create: { userId, itemId: scroll.id, level: 0, quantity: SCROLL_GRANT, origin: 'EARNED', acquisition: 'UNKNOWN' },
    });
    console.log(`📜 ${scroll.name} +${SCROLL_GRANT.toLocaleString()}`);
  }

  // 6. Equipment (non-consumable) grants — Standard + Paragon + Ancient
  const equipment = await prisma.item.findMany({
    where: { status: 'ACTIVE', consumable: false, itemCode: { not: 'GOLD' } },
  });
  console.log(`\n📦 ${equipment.length} equipment item → grant Standard + Paragon + Ancient`);

  for (const item of equipment) {
    for (const level of [STANDARD, PARAGON, ANCIENT]) {
      await prisma.userItem.upsert({
        where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
        update: { quantity: { increment: EQUIPMENT_QTY_PER_TIER } },
        create: {
          userId, itemId: item.id, level, quantity: EQUIPMENT_QTY_PER_TIER,
          origin: 'EARNED', acquisition: 'UNKNOWN',
        },
      });
    }
    console.log(`   ✓ ${item.itemCode.padEnd(26)} — +${EQUIPMENT_QTY_PER_TIER} ×3 tier`);
  }

  // 7. Özet — Review Notes'a yapıştırılacak
  const finalUserItemCount = await prisma.userItem.count({ where: { userId } });

  console.log(`\n╔════════════════════════════════════════════════╗`);
  console.log(`║  ✅ Reviewer Demo Setup Complete              ║`);
  console.log(`╚════════════════════════════════════════════════╝\n`);

  console.log(`Review Notes için özet:`);
  console.log(`  userId:              ${userId}`);
  console.log(`  email:               ${user.email ?? '(no email)'}`);
  console.log(`  active subscription: ${activeSubs.length > 0 ? activeSubs[0].subscriptionPlan.name + ' (' + (activeSubs[0].originalTransactionId ? 'PAID' : 'EARLY_ADOPTER') + ')' : 'NONE'}`);
  console.log(`  P1X balance:         ${(updatedMc ?? mc).p1xBalance.toString()} (ACTIVITY pool granted +100T)`);
  console.log(`  GOLD quantity:       ${GOLD_GRANT.toLocaleString()} (incremented)`);
  console.log(`  BOOST scrolls:       ${SCROLL_GRANT.toLocaleString()}`);
  console.log(`  COPY scrolls:        ${SCROLL_GRANT.toLocaleString()}`);
  console.log(`  equipment tiers:     ${equipment.length} × 3 (Std/Par/Anc) × ${EQUIPMENT_QTY_PER_TIER}`);
  console.log(`  total UserItem rows: ${finalUserItemCount}\n`);

  console.log(`Reviewer için demo flow:`);
  console.log(`  1. iOS cihazda bu hesap ile login`);
  console.log(`  2. Activity tab → combo counter, inventory dolu`);
  console.log(`  3. Streak tab → ilk Omegatsu sonrası streak = 1 olacak`);
  console.log(`  4. Terminal tab → Premium CTA → PurchaseScreen → sandbox purchase flow`);
  console.log(`  5. Profile → Subscription Status → ACTIVE görünür\n`);
}

main()
  .catch(e => {
    console.error('❌ Setup failed:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
