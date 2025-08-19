import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function rotationSeed() {
  const storeProducts = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'storeproduct.seed.json'), 'utf-8'),
  );
  const categories = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'category.seed.json'), 'utf-8'),
  );
  const games = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'game.seed.json'), 'utf-8'));
  const configurations = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'configuration.seed.json'), 'utf-8'),
  );
  const rotations = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'caravan.rotation.seed.json'), 'utf-8'),
  );
  const items = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'item.seed.json'), 'utf-8'));
  const rotationItems = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'caravan.rotation.item.seed.json'), 'utf-8'),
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

  for (const rotation of rotations) {
    await prisma.caravanRotation.upsert({
      where: { id: rotation.id },
      update: {},
      create: {
        id: rotation.id,
        type: rotation.type,
        startsAt: rotation.startsAt,
        endsAt: rotation.endsAt,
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

  for (const rotationItem of rotationItems) {
    await prisma.caravanRotationItem.upsert({
      where: { id: rotationItem.id },
      update: {},
      create: {
        id: rotationItem.id,
        itemId: rotationItem.itemId,
        rotationId: rotationItem.rotationId,
        storeProductId: rotationItem.storeProductId,
      },
    });
  }
}
