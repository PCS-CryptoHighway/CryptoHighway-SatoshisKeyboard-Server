import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function walletSeed() {
  const wallets = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'wallet.seed.json'), 'utf-8'));

  for (const wallet of wallets) {
    await prisma.wallet.upsert({
      where: { id: wallet.id },
      update: {},
      create: {
        id: wallet.id,
        userId: wallet.userId,
        usdBalance: wallet.usdBalance,
        pcsBalance: wallet.pcsBalance,
        solanaWalletAddress: wallet.solanaWalletAddress,
      },
    });
  }
}
