import { PrismaClient, RewardCampaignType } from '@prisma/client';
import { handleRewardEvent } from '../src/features/reward/reward.service';

/* ─── YAZMA KORKULUĞU (2026-08-22) ───────────────────────────────────────────
 *
 * KUSUR NEYDİ: bu dosya adında "verify" taşıyor ama SALT-OKUR DEĞİL. Yazma
 * çağrıları tek tek sayıldı — 10 adet, hiçbirinin önünde kapı yoktu:
 *   rewardCampaign.create · user.create ×4 · user.delete ·
 *   rewardCampaign.update · userRewardCampaign.deleteMany ·
 *   rewardCampaign.delete · user.deleteMany
 * Dosyada `argv` / `NODE_ENV` / `DATABASE_URL` / `dry` / `apply` / `execute`
 * geçmiyordu: hedef veritabanını SEÇEN tek şey ortamdaki DATABASE_URL'di.
 *
 * NASIL GÖRÜNÜRDÜ: sessiz. `npx tsx scripts/verify-rewards.ts` üretim
 * ortamında koşulunca hiçbir uyarı vermeden CANLI tabloya
 * `TEST_FIRST_2_USERS_*` kampanyası ve `test_user_*` hesapları yazardı,
 * çıkış kodu 0 olurdu. Daha kötüsü: `user.create` bugün tip kapısında KIRIK
 * (`UserCreateInput.id` zorunlu; bu yüzden dosya tsconfig.scripts.json'da
 * dışlanmış) — yani ilk kampanya yazıldıktan SONRA patlar ve dosyanın
 * sonundaki temizliğe HİÇ ulaşmaz. Canlıda ÖKSÜZ kampanya bırakır.
 *
 * NEDEN BU ÇÖZÜM: iki koşul birden aranır, çünkü tek başına ikisi de yeter
 * değil — bayrak NİYETİ, host HEDEFİ kanıtlar. Bayrak tek başına olsaydı
 * "prod'da bilerek koştum" hâlâ mümkündü; host tek başına olsaydı yerelde
 * kazara koşum yine sessiz kalırdı. DATABASE_URL tanımsızsa kapı KAPALI
 * kalır (fail-closed) — çözümlenemeyen URL "yerel" sayılmaz.
 *
 * YARATMA ve TEMİZLİK AYNI KAPININ ARDINDA: kapı sadece silmeyi kapatsaydı
 * script yazdığı satırları bırakıp çıkardı; düzeltme yeni sızıntı doğururdu.
 * Bu yüzden kapı main()'in TAMAMINI kapsar, tek bir çağrıyı değil.
 *
 * DESEN EMSALİ: scripts/audit-storefront-integrity.ts → `const APPLY`.
 * NÖBET: tests/scripts/dogrulama-scriptleri-salt-okunur.test.ts
 * ────────────────────────────────────────────────────────────────────────── */
const EXECUTE = process.argv.includes('--execute');

/** DATABASE_URL'in host'u. Çözümlenemeyen/boş URL → '' → yerel SAYILMAZ. */
const DB_HOST = ((): string => {
  try {
    return new URL(process.env.DATABASE_URL ?? '').hostname.toLowerCase();
  } catch {
    return '';
  }
})();
/* Docker servis adları (`db`, `postgres`) BİLEREK yok: onlar prod compose
 * dosyalarında da aynı adı taşır, "yerel" kanıtı değildir. */
const LOCAL_DB = DB_HOST === 'localhost' || DB_HOST === '127.0.0.1' || DB_HOST === '[::1]';

if (!EXECUTE || !LOCAL_DB) {
  console.error('\nSALT-OKUR MOD — hiçbir şey yazılmadı, hiçbir şey silinmedi.');
  console.error(`  --execute bayrağı : ${EXECUTE ? 'VAR' : 'YOK'}`);
  console.error(
    `  DATABASE_URL host : ${DB_HOST || '(tanımsız/çözümlenemedi)'} ` +
      `${LOCAL_DB ? '(yerel)' : '(YEREL DEĞİL)'}`,
  );
  console.error(
    '\nBu script salt-okur değildir: kampanya ve sahte kullanıcı YARATIR, sonra siler.',
  );
  console.error('Yalnız yerel veritabanında ve açık niyetle koşar:');
  console.error(
    '  DATABASE_URL=postgresql://…@localhost:5432/… npx tsx scripts/verify-rewards.ts --execute\n',
  );
  process.exit(1);
}

const prisma = new PrismaClient();

async function main() {
  console.log('--- Starting Reward Verification ---');

  // 1. Setup: Create a FIRST_N_USERS campaign with limit 2
  const campaignName = 'TEST_FIRST_2_USERS_' + Date.now();
  console.log(`Creating campaign: ${campaignName}`);

  const campaign = await prisma.rewardCampaign.create({
    data: {
      name: campaignName,
      type: 'FIRST_N_USERS',
      isActive: true,
      maxParticipants: 2,
      currentParticipants: 0,
      rewards: [{ type: 'USD', amount: '100' }], // $100 reward
      description: 'Test Campaign',
    },
  });

  console.log(`Campaign created. ID: ${campaign.id}`);

  // 2. Simulate User 1 (Should get reward)
  const user1Email = `test_user_1_${Date.now()}@test.com`;
  const user1 = await prisma.user.create({
    data: {
      // `User.id` şemada `@default` TAŞIMAZ — çağıranın vermesi gerekir.
      // tsc bunu görüyordu; `scripts/` denetim dışı olduğu için okunmadı.
      id: `test_user_1_${Date.now()}`,
      username: `test_user_1_${Date.now()}`,
      email: user1Email,
      status: 'ACTIVE',
      provider: 'EMAIL',
      platform: 'WEB',
      identities: {},
    },
  });
  console.log(`User 1 Created: ${user1.id}`);

  // Trigger event manually (since we are testing logic, not full queue)
  await handleRewardEvent({ type: 'USER_CREATED', userId: user1.id });

  // Check reward
  const u1Campaign = await prisma.userRewardCampaign.findUnique({
    where: { userId_campaignId: { userId: user1.id, campaignId: campaign.id } },
  });
  console.log(`User 1 Reward Status: ${u1Campaign ? 'GRANTED' : 'FAILED'}`);

  // 3. Simulate User 2 (Should get reward)
  const user2Email = `test_user_2_${Date.now()}@test.com`;
  const user2 = await prisma.user.create({
    data: {
      // `User.id` şemada `@default` TAŞIMAZ — çağıranın vermesi gerekir.
      // tsc bunu görüyordu; `scripts/` denetim dışı olduğu için okunmadı.
      id: `test_user_2_${Date.now()}`,
      username: `test_user_2_${Date.now()}`,
      email: user2Email,
      status: 'ACTIVE',
      provider: 'EMAIL',
      platform: 'WEB',
      identities: {},
    },
  });
  console.log(`User 2 Created: ${user2.id}`);
  await handleRewardEvent({ type: 'USER_CREATED', userId: user2.id });

  const u2Campaign = await prisma.userRewardCampaign.findUnique({
    where: { userId_campaignId: { userId: user2.id, campaignId: campaign.id } },
  });
  console.log(`User 2 Reward Status: ${u2Campaign ? 'GRANTED' : 'FAILED'}`);

  // 4. Simulate User 3 (Should NOT get reward - Limit Reached)
  const user3Email = `test_user_3_${Date.now()}@test.com`;
  const user3 = await prisma.user.create({
    data: {
      // `User.id` şemada `@default` TAŞIMAZ — çağıran vermek zorunda.
      id: `test_user_3_${Date.now()}`,
      username: `test_user_3_${Date.now()}`,
      email: user3Email,
      status: 'ACTIVE',
      provider: 'EMAIL',
      platform: 'WEB',
      identities: {},
    },
  });
  console.log(`User 3 Created: ${user3.id}`);
  await handleRewardEvent({ type: 'USER_CREATED', userId: user3.id });

  const u3Campaign = await prisma.userRewardCampaign.findUnique({
    where: { userId_campaignId: { userId: user3.id, campaignId: campaign.id } },
  });
  console.log(`User 3 Reward Status: ${u3Campaign ? 'UNEXPECTEDLY GRANTED' : 'CORRECTLY DENIED'}`);

  // 5. Simulate User 1 Deletion and Re-Creation (Should get reward again?)
  // Requirement: "diyeim kullanıcı kayıt oldu hesap açtı ödülü aldı sonra hesabını sildi aynı mail ile tekrar hesap açıp tekrar ödülü alabilir eğer hala daha 10bin sayısı dolmadıysa"
  // Here 10k limit IS FULL (2/2). So they should NOT get it now.

  console.log('--- Testing Deletion/Rejoin when FULL ---');
  await prisma.user.delete({ where: { id: user1.id } });
  console.log('User 1 deleted.');

  // Re-create User 1
  const user1Reborn = await prisma.user.create({
    data: {
      // `User.id` şemada `@default` TAŞIMAZ — çağıran vermek zorunda.
      id: `test_user_1_reborn_${Date.now()}`,
      username: `test_user_1_reborn_${Date.now()}`,
      email: user1Email,
      status: 'ACTIVE',
      provider: 'EMAIL',
      platform: 'WEB',
      identities: {},
    },
  });
  console.log(`User 1 Reborn Created: ${user1Reborn.id}`);
  await handleRewardEvent({ type: 'USER_CREATED', userId: user1Reborn.id });

  const u1RebornCampaign = await prisma.userRewardCampaign.findUnique({
    where: { userId_campaignId: { userId: user1Reborn.id, campaignId: campaign.id } },
  });
  console.log(
    `User 1 Reborn Reward Status (Expect DENIED as limit is 2/2): ${u1RebornCampaign ? 'GRANTED' : 'DENIED'}`,
  );

  // 6. Increase Limit to 3 and Test Rejoin
  console.log('--- Testing Deletion/Rejoin when SLOT OPEN ---');
  await prisma.rewardCampaign.update({
    where: { id: campaign.id },
    data: { maxParticipants: 3 },
  });
  console.log('Campaign limit increased to 3.');

  // Re-trigger for User 1 Reborn (simulating a new signup event effectively, though we reuse the user record for test simplicity or creating new one)
  // Actually, handleUserCreated logic runs ONCE per user creation.
  // So trying to run it again for existing user1Reborn won't work in real life, but here we can just call it.
  // BUT, `checkAndGrantFirstNUsersReward` checks `UserRewardCampaign` existence.
  // Since User 1 Reborn didn't get it first time (limit full), they don't have a record.
  // So calling it again now should work.

  await handleRewardEvent({ type: 'USER_CREATED', userId: user1Reborn.id });

  const u1RebornCampaign2 = await prisma.userRewardCampaign.findUnique({
    where: { userId_campaignId: { userId: user1Reborn.id, campaignId: campaign.id } },
  });

  console.log(
    `User 1 Reborn Reward Status (Expect GRANTED as limit is 3): ${u1RebornCampaign2 ? 'GRANTED' : 'DENIED'}`,
  );

  console.log('--- Cleanup ---');
  await prisma.userRewardCampaign.deleteMany({ where: { campaignId: campaign.id } });
  await prisma.rewardCampaign.delete({ where: { id: campaign.id } });
  await prisma.user.deleteMany({ where: { email: { in: [user1Email, user2Email, user3Email] } } });
}

main()
  .catch(e => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
