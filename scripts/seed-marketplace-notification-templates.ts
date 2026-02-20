import { PrismaClient } from '@prisma/client';
import { seedMarketplaceNotificationTemplates } from '../src/seed/notification-template.seed';

const prisma = new PrismaClient();

async function main() {
  const result = await seedMarketplaceNotificationTemplates(prisma);
  console.log('✅ Marketplace notification templates seeded', result);
}

main()
  .catch(error => {
    console.error('❌ Failed to seed marketplace notification templates', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
