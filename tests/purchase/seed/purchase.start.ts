import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../../../src/core/config/db';
import * as fs from 'fs';
import * as path from 'path';
// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

export async function purchaseSeed() {
  const storeProducts = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'store-product.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
  const caravanItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'caravan-item.seed.json'), 'utf-8'),
  );
  const topups = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'topup.seed.json'), 'utf-8'));
  for (const storeProduct of storeProducts) {
    await prisma.storeProduct.upsert({
      where: { id: storeProduct.id },
      update: {},
      create: { ...storeProduct },
    });
  }

  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {},
      create: { ...game },
    });
  }
  for (const category of categories) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {},
      create: { ...category },
    });
  }
  for (const item of items) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: { ...item },
    });
  }

  for (const caravanItem of caravanItems) {
    await prisma.caravanItem.upsert({
      where: { id: caravanItem.id },
      update: {},
      create: { ...caravanItem },
    });
  }

  for (const topup of topups) {
    await prisma.topUp.upsert({
      where: { id: topup.id },
      update: {},
      create: { ...topup },
    });
  }
}
