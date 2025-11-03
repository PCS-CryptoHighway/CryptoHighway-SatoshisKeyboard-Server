import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function topupSeed() {
  const storeProducts = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'store-product.seed.json'), 'utf-8'),
  );

  for (const storeProduct of storeProducts) {
    await prisma.storeProduct.upsert({
      where: { id: storeProduct.id },
      update: {},
      create: {
        ...storeProduct,
      },
    });
  }
}
