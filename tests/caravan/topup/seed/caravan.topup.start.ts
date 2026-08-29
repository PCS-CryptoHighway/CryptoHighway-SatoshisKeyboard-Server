import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../../../../src/core/config/db';
import * as fs from 'fs';
import * as path from 'path';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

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
