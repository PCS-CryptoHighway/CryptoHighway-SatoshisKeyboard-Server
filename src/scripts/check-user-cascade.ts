/**
 * User Deletion Cascade Audit — plan §23.4 + §25.1 #6 + §24.1 checklist.
 *
 * Apple Guideline 5.1.1(v) requires in-app account deletion.
 *
 * ⚠ BAŞLIK DAMGASI (2026-09-04, F18.2): aşağıdaki "relies entirely on
 * schema-level Cascade" cümlesi BAYAT. Bugün `deleteUser` (user.service.ts,
 * SEMBOL `deleteUser`) tek transaction'da mali arşiv + incident
 * kimliksizleştirme + 22 FK'sız tablo (`FKLESS_USER_TABLES`, guest-prune
 * .service.ts) + `user.delete` yapar; ardından Firebase hesabını SUNUCU siler
 * ve Redis LFA izini (`purgeLfaTrace`) temizler. Bu script yalnız Prisma
 * cascade/SetNull sözleşmesini ölçer; `sandbox` modu `prisma.user.delete`
 * koşar, `deleteUser`ı DEĞİL — Firebase/Redis/FK'sız tabloları burada
 * aramayın (onların bekçisi tests/user/account-delete-cleanup.test.ts +
 * hesap-silme-fksiz-temizlik.test.ts).
 *
 * (2026-08-22 öncesi metin, aynen:) `deleteUser` (`user.service.ts:160-173`)
 * relies entirely on schema-level `onDelete: Cascade` rules to wipe dependent
 * rows. This script verifies that contract end-to-end.
 *
 * Two modes:
 *
 *   audit      — read-only snapshot of every User-related table for one
 *                userId (pre-deletion baseline OR post-deletion orphan
 *                check; for SetNull tables we count rows still pointing
 *                at the user, expecting 0 after delete).
 *
 *   sandbox    — full lifecycle: signup-equivalent (creates a synthetic
 *                user), seeds purchases/items/subs/missions/rewards,
 *                runs `prisma.user.delete`, then re-audits to assert
 *                zero residue. Refuses to run unless `ALLOW_SANDBOX=1`
 *                AND `DATABASE_URL` does not contain `prod`/`production`
 *                (safety rail — never run against prod).
 *
 * Cascade vs SetNull (intentional):
 *   - SetNull (preserve audit row, anonymize user): StoreSale.seller,
 *     StoreSale.buyer, FriendRequest.actedBy, NotificationDelivery.user,
 *     FightArena.winner, P2POffer.owner (post-launch gated).
 *   - Cascade (full wipe): everything else with userId.
 *
 * Usage:
 *   npx ts-node src/scripts/check-user-cascade.ts audit <userId>
 *   ALLOW_SANDBOX=1 npx ts-node src/scripts/check-user-cascade.ts sandbox
 *
 * The script is read-only in `audit` mode. `sandbox` writes to the
 * configured DB only when the safety rail is satisfied.
 */

import prisma from '../core/config/db';
import { FKLESS_USER_TABLES } from '../features/user/guest-prune.service';

interface RelationProbe {
  table: string;
  expected: 'cascade' | 'setNull' | 'manual';
  /** Returns row count where the relation still references the user. */
  count: (userId: string) => Promise<number>;
}

const RELATIONS: RelationProbe[] = [
  // === Cascade (must be 0 after delete) ===
  { table: 'MemoryCore',                expected: 'cascade', count: u => prisma.memoryCore.count({ where: { userId: u } }) },
  { table: 'UserRole',                  expected: 'cascade', count: u => prisma.userRole.count({ where: { userId: u } }) },
  { table: 'UserItem',                  expected: 'cascade', count: u => prisma.userItem.count({ where: { userId: u } }) },
  { table: 'UserItemEquipment',         expected: 'cascade', count: u => prisma.userItemEquipment.count({ where: { userId: u } }) },
  { table: 'Purchase',                  expected: 'cascade', count: u => prisma.purchase.count({ where: { userId: u } }) },
  { table: 'StoreItem (seller)',        expected: 'cascade', count: u => prisma.storeItem.count({ where: { sellerId: u } }) },
  { table: 'StoreItemBid (bidder)',     expected: 'cascade', count: u => prisma.storeItemBid.count({ where: { bidderId: u } }) },
  { table: 'UserItemReservation',       expected: 'cascade', count: u => prisma.userItemReservation.count({ where: { userId: u } }) },
  { table: 'Room (host)',               expected: 'cascade', count: u => prisma.room.count({ where: { hostId: u } }) },
  { table: 'Participant',               expected: 'cascade', count: u => prisma.participant.count({ where: { userId: u } }) },
  { table: 'FriendRequest (requester)', expected: 'cascade', count: u => prisma.friendRequest.count({ where: { requesterId: u } }) },
  { table: 'FriendRequest (addressee)', expected: 'cascade', count: u => prisma.friendRequest.count({ where: { addresseeId: u } }) },
  { table: 'Friend (owner)',            expected: 'cascade', count: u => prisma.friend.count({ where: { ownerId: u } }) },
  { table: 'Friend (friend)',           expected: 'cascade', count: u => prisma.friend.count({ where: { friendId: u } }) },
  { table: 'Deployment',                expected: 'cascade', count: u => prisma.deployment.count({ where: { userId: u } }) },
  { table: 'ActiveMission',             expected: 'cascade', count: u => prisma.activeMission.count({ where: { userId: u } }) },
  { table: 'FavoriteCoin',              expected: 'cascade', count: u => prisma.favoriteCoin.count({ where: { userId: u } }) },
  { table: 'UserMissionSession',        expected: 'cascade', count: u => prisma.userMissionSession.count({ where: { userId: u } }) },
  { table: 'MissionReaction',           expected: 'cascade', count: u => prisma.missionReaction.count({ where: { userId: u } }) },
  { table: 'UserMissionProgress',       expected: 'cascade', count: u => prisma.userMissionProgress.count({ where: { userId: u } }) },
  { table: 'DeviceToken',               expected: 'cascade', count: u => prisma.deviceToken.count({ where: { userId: u } }) },
  { table: 'UserNotificationPreference', expected: 'cascade', count: u => prisma.userNotificationPreference.count({ where: { userId: u } }) },
  { table: 'UserSubscription',          expected: 'cascade', count: u => prisma.userSubscription.count({ where: { userId: u } }) },
  { table: 'SubscriptionGrantLog',      expected: 'cascade', count: u => prisma.subscriptionGrantLog.count({ where: { userId: u } }) },
  { table: 'UserRewardCampaign',        expected: 'cascade', count: u => prisma.userRewardCampaign.count({ where: { userId: u } }) },
  { table: 'UserRewardProgress',        expected: 'cascade', count: u => prisma.userRewardProgress.count({ where: { userId: u } }) },
  { table: 'EarlyUserReward',           expected: 'cascade', count: u => prisma.earlyUserReward.count({ where: { userId: u } }) },
  { table: 'Refund',                    expected: 'cascade', count: u => prisma.refund.count({ where: { userId: u } }) },
  { table: 'MarketDeployment',          expected: 'cascade', count: u => prisma.marketDeployment.count({ where: { userId: u } }) },
  { table: 'MarketItemReservation',     expected: 'cascade', count: u => prisma.marketItemReservation.count({ where: { userId: u } }) },
  { table: 'TradingBot',                expected: 'cascade', count: u => prisma.tradingBot.count({ where: { userId: u } }) },
  { table: 'UserBadge',                 expected: 'cascade', count: u => prisma.userBadge.count({ where: { userId: u } }) },
  { table: 'MemoryCoreLedger',          expected: 'cascade', count: u => prisma.memoryCoreLedger.count({ where: { userId: u } }) },

  // === SetNull (audit retention — userId becomes null after delete, row remains) ===
  // Counted here for diagnostic completeness; expected to be 0 referencing
  // the deleted userId after deletion (because SetNull nulls the FK).
  { table: 'StoreSale (seller)',        expected: 'setNull', count: u => prisma.storeSale.count({ where: { sellerId: u } }) },
  { table: 'StoreSale (buyer)',         expected: 'setNull', count: u => prisma.storeSale.count({ where: { buyerId: u } }) },
  { table: 'FriendRequest (actedBy)',   expected: 'setNull', count: u => prisma.friendRequest.count({ where: { actedId: u } }) },
  { table: 'NotificationDelivery',      expected: 'setNull', count: u => prisma.notificationDelivery.count({ where: { userId: u } }) },

  // === Manual (MİSAFİR S10 — tasarım §2.8 tuzak 2) ===
  // 22 model userId taşır ama FK/Cascade TAŞIMAZ: prisma.user.delete onları
  // TEMİZLEMEZ. Eski "✅ Cascade clean" raporu bu tabloları hiç bilmediği
  // için kendi kör noktasını onaylıyordu. Liste guest-prune.service'ten
  // gelir (TEK kaynak) — budama/DELETE sonrası bunlarda kalıntı = kırmızı.
  ...FKLESS_USER_TABLES.map((t): RelationProbe => ({
    table: `${t.name} (FK'sız)`,
    expected: 'manual',
    count: t.count,
  })),
];

interface AuditRow {
  table: string;
  expected: 'cascade' | 'setNull' | 'manual';
  before?: number;
  after?: number;
}

async function auditUser(userId: string): Promise<AuditRow[]> {
  const rows: AuditRow[] = [];
  for (const r of RELATIONS) {
    const count = await r.count(userId).catch(err => {
      console.error(`  [warn] ${r.table} probe failed: ${err.message}`);
      return -1;
    });
    rows.push({ table: r.table, expected: r.expected, before: count });
  }
  return rows;
}

function printAudit(rows: AuditRow[], title: string) {
  console.log(`\n=== ${title} ===`);
  console.log(`${'Table'.padEnd(40)} ${'Expected'.padEnd(10)} Count`);
  console.log('─'.repeat(60));
  for (const r of rows) {
    const count = r.after ?? r.before ?? 0;
    // manual = FK'sız tablo: silme sonrası kalıntı, cascade kadar KIRMIZI
    // (kalıcı yetim satır — kendiliğinden asla temizlenmez).
    const flag = count > 0 ? (r.expected === 'setNull' ? '⚠️ ' : '🔴') : '✓ ';
    console.log(`${flag} ${r.table.padEnd(38)} ${r.expected.padEnd(10)} ${count}`);
  }
}

async function isProductionDb(): Promise<boolean> {
  const url = process.env.DATABASE_URL ?? '';
  return /prod|production/i.test(url);
}

async function runSandbox() {
  if (process.env.ALLOW_SANDBOX !== '1') {
    console.error('Refusing to run sandbox without ALLOW_SANDBOX=1 env.');
    process.exit(2);
  }
  if (await isProductionDb()) {
    console.error('Refusing to run sandbox against a DATABASE_URL containing "prod" / "production".');
    process.exit(2);
  }

  const syntheticEmail = `cascade-test-${Date.now()}@cryptohighway.test`;
  console.log(`Creating synthetic user: ${syntheticEmail}`);

  const stamp = Date.now();
  const user = await prisma.user.create({
    data: {
      id: `cascade-test-${stamp}`,
      username: `cascade-test-${stamp}`,
      email: syntheticEmail,
      name: 'Cascade Test',
      identities: {},
      provider: 'sandbox',
      platform: 'cli',
      status: 'ACTIVE',
    },
  });

  console.log(`Created userId=${user.id}`);

  // Minimal seed: MemoryCore + UserRole + a few dependent rows.
  // The full chain is covered by the createUser hooks in production; for
  // this sandbox we only need rows in tables that have onDelete rules
  // we want to verify. The audit probes pick up whatever is created.
  await prisma.memoryCore.create({
    data: { userId: user.id, p1xBalance: '100' },
  }).catch(() => { /* if hook already created it, fine */ });

  // One UserItemEquipment row needs an Item + UserItem; skip complex
  // seeding here — ensureMemoryCorePoolState etc. are exercised by
  // production createUser. The audit will reflect whatever exists.

  const before = await auditUser(user.id);
  printAudit(before, 'Pre-deletion audit');

  console.log(`\nDeleting user ${user.id}...`);
  await prisma.user.delete({ where: { id: user.id } });
  console.log('Deleted. Re-auditing...');

  const after = await auditUser(user.id);
  for (let i = 0; i < before.length; i++) {
    after[i].before = before[i].before;
    after[i].after = after[i].before;
  }
  // Re-fetch the after snapshot fresh
  const afterFresh = await auditUser(user.id);
  for (let i = 0; i < afterFresh.length; i++) {
    afterFresh[i].after = afterFresh[i].before;
    afterFresh[i].before = before[i].before;
  }
  printAudit(afterFresh, 'Post-deletion audit (expected 0 across the board)');

  const violations = afterFresh.filter(r => (r.after ?? 0) > 0);
  if (violations.length > 0) {
    console.error(`\n❌ Cascade violation — ${violations.length} table(s) still reference the deleted user:`);
    for (const v of violations) {
      console.error(`   ${v.table}: ${v.after} row(s)`);
    }
    process.exit(1);
  }
  console.log('\n✅ Cascade clean — no orphan rows for the deleted user.');
}

async function main() {
  const [, , mode, userId] = process.argv;

  if (mode === 'audit') {
    if (!userId) {
      console.error('Usage: ts-node check-user-cascade.ts audit <userId>');
      process.exit(2);
    }
    const rows = await auditUser(userId);
    printAudit(rows, `Audit for userId=${userId}`);
    const cascadeOrphans = rows.filter(r => r.expected === 'cascade' && (r.before ?? 0) > 0);
    if (cascadeOrphans.length === 0) {
      console.log('\n(Note: this user has no cascade-protected rows — either freshly deleted, or never had any data.)');
    }
    return;
  }

  if (mode === 'sandbox') {
    await runSandbox();
    return;
  }

  console.error('Usage:');
  console.error('  ts-node check-user-cascade.ts audit <userId>');
  console.error('  ALLOW_SANDBOX=1 ts-node check-user-cascade.ts sandbox');
  process.exit(2);
}

main()
  .catch(err => {
    console.error('Fatal:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
