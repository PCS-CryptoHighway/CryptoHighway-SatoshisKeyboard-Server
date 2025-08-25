import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function offerSeed() {
  const configurations = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'configuration.seed.json'), 'utf-8'),
  );
  const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));

  for (const configuration of configurations) {
    await prisma.configuration.upsert({
      where: { id: configuration.id },
      update: {},
      create: {
        id: configuration.id,
        key: configuration.key,
        data: configuration.data,
      },
    });
  }

  for (const wallet of wallets) {
    await prisma.wallet.upsert({
      where: { id: wallet.id },
      update: {},
      create: {
        id: wallet.id,
        usdBalance: wallet.usdBalance,
        pcsBalance: wallet.pcsBalance,
        userId: wallet.userId,
      },
    });
  }
}
