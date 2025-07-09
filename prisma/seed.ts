// prisma/seed.ts
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  await prisma.user.createMany({
    data: [
      {
        id: 'test-user-1',
        username: 'test-user-1',
        email: 'test1@example.com',
        provider: 'EMAIL',
        platform: 'ANDROID',
        isVerified: true,
        avatarUrl: 'https://example.com/avatar.png',
      },
      {
        id: 'test-user-2',
        username: 'test-user-2',
        email: 'test2@example.com',
        provider: 'GOOGLE',
        platform: 'IOS',
        isVerified: false,
      },
    ],
  });
}

main()
  .catch(e => {
    console.error('SEED ERROR:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
