import { PrismaClient } from '@prisma/client';

/**
 * Uygulama geneli için tekil Prisma istemcisi.
 * Bağlantı havuzu ve sorgular bu instance üzerinden yönetilir.
 */
const prisma = new PrismaClient();

export default prisma;
