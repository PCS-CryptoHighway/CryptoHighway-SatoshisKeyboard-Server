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
    //
    // 🔴 ÖNCE BAĞLAR TAŞINIR — yoksa SİLME DÜŞER (2026-08-31'de ölçüldü).
    //
    // `UserRole.roleId` ve `RolePermission.roleId` **`onDelete: Cascade`**
    // taşıyor ⇒ onlar silmeyi engellemez. Ama `SubscriptionPlan
    // .roleToAssignId` şemada **`onDelete` TAŞIMIYOR** ⇒ varsayılan
    // `Restrict`. Yani başka bir süit aynı ADLA farklı id'li bir rol yaratıp
    // ona bir plan bağladıysa, buradaki `deleteMany`
    // *"Foreign key constraint violated: SubscriptionPlan_roleToAssignId_fkey"*
    // ile PATLAR — ve patlama `seed()` içinde olduğu için çağıran süitin
    // `beforeAll`ı düşer, yani o dosyanın TÜM testleri kırmızı olur.
    //
    // 🪞 Bu, "flaky test" diye geçiştirilebilecek bir şeydi ve bir deploy'u
    // durdurdu: tam süit yeşil · KIRMIZI · yeşil verdi, izolasyonda 4/4
    // yeşildi. Kararsız DEĞİLDİ — **süit sırasına deterministik olarak
    // bağlıydı** ([[feedback_flaky_test_is_signal]]: kararsızlığı erteleme,
    // dağılımını ölç). Kırmızı 15, taban 11 — fark tam **4**, yani bu
    // dosyanın test sayısı.
    //
    // ⇒ Plan, "ADI X olan rol"e bağlanmak ister; kanonik satır `role.id`dir.
    // Bağ oraya TAŞINIR, sonra yabancı satır silinir. (Yeniden yönlendirme
    // güvenli: `SubscriptionPlan.roleToAssignId` üzerinde unique kısıt YOK.)
    // ⚠ SIRA ZORUNLU — ve ilk yazımım YANLIŞTI: `Role.name` **@unique**.
    // Yabancı satır DURURKEN kanonik satırı yaratmak unique ihlali verir.
    // Bu yüzden önce yabancının ADI serbest bırakılır, sonra kanonik doğar,
    // sonra bağlar taşınır, en son yabancı silinir.
    const yabanci = await prisma.role.findMany({
      where: { name: role.name, id: { not: role.id } },
      select: { id: true },
    });
    if (yabanci.length > 0) {
      // 1) Adı serbest bırak (geçici, çakışmaz).
      for (const y of yabanci) {
        await prisma.role.update({
          where: { id: y.id },
          data: { name: `${role.name}__eski_${y.id}` },
        });
      }
      // 2) Kanonik satır doğar — taşımanın hedefi VAR OLMALI.
      await prisma.role.upsert({
        where: { id: role.id },
        update: {},
        create: { id: role.id, name: role.name, status: role.status },
      });
      // 3) Bağları taşı (unique kısıt YOK, güvenli).
      await prisma.subscriptionPlan.updateMany({
        where: { roleToAssignId: { in: yabanci.map(r => r.id) } },
        data: { roleToAssignId: role.id },
      });
    }
    await prisma.role.deleteMany({
      where: { id: { in: yabanci.map(r => r.id) } },
    });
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
