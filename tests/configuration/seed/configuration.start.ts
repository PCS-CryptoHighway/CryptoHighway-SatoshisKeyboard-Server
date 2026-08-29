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
