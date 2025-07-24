import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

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
        game_code: game.game_code,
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
        price: item.price,
        currency: item.currency,
        image_url: item.image_url,
        item_code: item.item_code,
        description: item.description,
        status: item.status,
      },
    });
  }
}
