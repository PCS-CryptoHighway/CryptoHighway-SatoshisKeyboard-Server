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

export async function categorySeed() {
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));

  for (const category of categories) {
    await prisma.category.upsert({
      where: { id: category.id },
      update: {},
      create: {
        id: category.id,
        name: category.name,
      },
    });
  }

  // GAME
  for (const game of games) {
    await prisma.game.upsert({
      where: { id: game.id },
      update: {},
      create: {
        id: game.id,
        name: game.name,
        description: game.description,
        status: game.status,
        icon: game.icon,
        gameCode: game.gameCode,
      },
    });
  }
  for (const item of items) {
    await prisma.item.upsert({
      where: { id: item.id },
      update: {},
      create: {
        id: item.id,
        gameId: item.gameId,
        categoryId: item.categoryId,
        name: item.name,
        imageUrl: item.imageUrl,
        itemCode: item.itemCode,
        description: item.description,
        status: item.status,
      },
    });
  }
}
