import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../../src/core/config/db';
import * as fs from 'fs';
import * as path from 'path';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

export async function seed() {
  const permissions = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'permission.seed.json'), 'utf-8'),
  );
  const roles = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'role.seed.json'), 'utf-8'));
  const users = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'user.seed.json'), 'utf-8'));
  const rolePermissions = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'role-permission.seed.json'), 'utf-8'),
  );
  const userRoles = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'user-role.seed.json'), 'utf-8'),
  );

  // ═══ 🔴 SEED'İN İDEMPOTENCY ANAHTARI YANLIŞ EKSENDEYDİ (2026-08-27) ═══
  //
  // Bu seed her modeli **`id`** ile upsert ediyordu — ama korunması gereken
  // teklik başka bir eksende: `Permission(resourceName+action)` ·
  // `Role(name)` · `User(username|email)`. Aynı ADI taşıyan ama BAŞKA id'li
  // bir satır kaldıysa (bir süitin kendi kurduğu zemin), upsert satırı
  // BULAMAZ, CREATE dalına girer ve unique kısıt patlar.
  //
  // Yaşandı: `subscription-expiry.test.ts` `USER` rolünü ÜRETİLMİŞ id ile
  // kuruyor; `subscription-monthly-grant-kismi.test.ts` ise (bilerek)
  // `resetDatabase()` çağırmıyor ve gerekçesi *"seed'ler upsert/varlık-
  // kontrollü"* diyor. O gerekçe YANLIŞTI ve süit dört testiyle düştü —
  // ama yalnız SÜİT SIRASI değişince, yani gizli bir kırılganlık olarak
  // ([[feedback_idempotency_kapsami]]: anahtar yanlış eksendeyse "tekrar-
  // güvenli" kod tekrarda patlar).
  //
  // ⚠ KAPSAM ELLE SEÇİLMEDİ: seed'in upsert ettiği HER modelin şemadaki
  // diğer unique kısıtları ölçüldü; üçünde de aynı şekil vardı ve üçü de
  // burada uzlaştırılıyor.
  for (const permission of permissions) {
    // Aynı DOĞAL ANAHTARI taşıyan yabancı satır varsa o bir ARTIKTIR.
    await prisma.permission.deleteMany({
      where: {
        resourceName: permission.resourceName,
        action: permission.action,
        id: { not: permission.id },
      },
    });
    await prisma.permission.upsert({
      where: { id: permission.id },
      update: {},
      create: {
        id: permission.id,
        resourceName: permission.resourceName,
        action: permission.action,
      },
    });
  }

  for (const role of roles) {
    // ⚠ SİLİNİR, ADI GÜNCELLENMEZ: alt seed'ler (`rolePermission`/`userRole`)
    // SABİT id'lere bağlı, yani kimlik ID'dir. Yabancı id'li satırı yaşatmak
    // o bağları kıracaktı.
    await prisma.role.deleteMany({ where: { name: role.name, id: { not: role.id } } });
    await prisma.role.upsert({
      where: { id: role.id },
      update: {},
      create: {
        id: role.id,
        name: role.name,
        status: role.status,
      },
    });
  }

  for (const user of users) {
    await prisma.user.deleteMany({
      where: {
        id: { not: user.id },
        OR: [
          { username: user.username },
          ...(user.email ? [{ email: user.email as string }] : []),
        ],
      },
    });
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: {
        id: user.id,
        username: user.username,
        email: user.email,
        identities: user.identities,
        provider: user.provider,
        platform: user.platform,
        avatarUrl: user.avatarUrl,
        isVerified: user.isVerified,
        status: user.status,
      },
    });
  }

  for (const rp of rolePermissions) {
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: {
          roleId: rp.roleId,
          permissionId: rp.permissionId,
        },
      },
      update: {},
      create: {
        roleId: rp.roleId,
        permissionId: rp.permissionId,
      },
    });
  }

  for (const ur of userRoles) {
    await prisma.userRole.upsert({
      where: {
        userId_roleId: {
          userId: ur.userId,
          roleId: ur.roleId,
        },
      },
      update: {},
      create: {
        userId: ur.userId,
        roleId: ur.roleId,
      },
    });
  }
}
