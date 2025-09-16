import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function authSeed() {
  const filePath = path.resolve(__dirname, 'user.seed.json');
  const data = fs.readFileSync(filePath, 'utf-8');
  const users = JSON.parse(data);

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        id: user.id,
        username: user.username,
        email: user.email,
        identities: user.identities,
        provider: user.provider,
        platform: user.platform,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        status: user.status,
      },
    });
  }
}
