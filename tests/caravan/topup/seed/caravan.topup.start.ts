import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function topupSeed() {
  const storeProducts = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'storeproduct.seed.json'), 'utf-8'),
  );

  for (const storeProduct of storeProducts) {
    await prisma.storeProduct.upsert({
      where: { id: storeProduct.id },
      update: {},
      create: {
        id: storeProduct.id,
        fiatAmount: storeProduct.fiatAmount,
        fiatCurrency: storeProduct.fiatCurrency,
        googleProductId: storeProduct.googleProductId,
        appleProductId: storeProduct.appleProductId,
        priceTier: storeProduct.priceTier,
      },
    });
  }
}
