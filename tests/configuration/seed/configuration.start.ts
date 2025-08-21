import { PrismaClient } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

export async function configurationSeed() {
  const filePath = path.resolve(__dirname, 'configuration.seed.json');
  const data = fs.readFileSync(filePath, 'utf-8');
  const configurations = JSON.parse(data);

  for (const config of configurations) {
    await prisma.configuration.upsert({
      where: { id: config.id },
      update: {},
      create: {
        id: config.id,
        key: config.key,
        data: config.data,
      },
    });
  }
}
