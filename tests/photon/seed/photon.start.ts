import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function photonSeed() {
  const filePath = path.resolve(__dirname, 'user.seed.json');
  const data = fs.readFileSync(filePath, 'utf-8');
  const users = JSON.parse(data);

  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));

  for (const user of users) {
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        ...user,
      },
    });
  }
  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {},
      create: {
        ...game,
      },
    });
  }
}
