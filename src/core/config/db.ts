import { PrismaClient, Prisma } from '@prisma/client';

/**
 * Uygulama geneli için tekil Prisma istemcisi.
 * Bağlantı havuzu ve sorgular bu instance üzerinden yönetilir.
 */
const prisma = new PrismaClient();

export type Tx = PrismaClient | Prisma.TransactionClient;
export type TxOnly = Prisma.TransactionClient;

export default prisma;
