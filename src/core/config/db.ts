import { PrismaClient, Prisma } from '@prisma/client';
import logger from './logger';
import { havuzUrl, surecOku } from './db-havuz';

/**
 * Uygulama geneli için tekil Prisma istemcisi.
 * Bağlantı havuzu ve sorgular bu instance üzerinden yönetilir.
 *
 * #201 (K04): havuz boyutu süreç başına AÇIK (`db-havuz.ts`). URL'de değer
 * varsa ona dokunulmaz. `DATABASE_URL` yoksa eski davranış (Prisma kendi hatası).
 */
const hamUrl = process.env.DATABASE_URL;
const havuz = hamUrl ? havuzUrl(hamUrl, surecOku(process.env), process.env) : null;
// Log import'u asla kırmasın (logger'ı eksik mock'layan testler).
if (havuz && typeof logger?.info === 'function') logger.info('db.havuz', havuz.ozet);

const prisma = havuz ? new PrismaClient({ datasources: { db: { url: havuz.url } } }) : new PrismaClient();

export type Tx = PrismaClient | Prisma.TransactionClient;
export type TxOnly = Prisma.TransactionClient;

export default prisma;
