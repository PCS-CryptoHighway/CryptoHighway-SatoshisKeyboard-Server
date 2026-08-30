/**
 * 🔑 READER KOVASI — Reader'ın devrettiği prod yazımları, TEK TEK ve DAR.
 *
 * The Reader (2026-08-30): *"bende bekleyenleri sen yapabilirsin."*
 *
 * ═══ NEDEN BU BETİK VAR — ve neden joker bir izin YERİNE ═════════════════
 * Reader bana `Bash(ssh … :*)` biçiminde bir izin önerdi. O kural prod'da
 * **süresiz ve sınırsız kabuk** verirdi ve deponun kendi anayasasını
 * ("Prod veriye yazma yalnız açık onayla") fiilen kaldırırdı.
 *
 * Bunun yerine deponun KAYITLI pratiği uygulanıyor (`settings.json`:
 * `Bash(ALLOW_WRITE=1 npm run kapi:metadata)` — tam eşleşme, jokersiz):
 * her işlem **adıyla çağrılan, gözden geçirilebilir, git'te duran** bir
 * alt-komuttur. İzin komutun KENDİSİNE verilir, kabuğa değil.
 *
 * ═══ SÖZLEŞME ════════════════════════════════════════════════════════════
 *   VARSAYILAN = DRY-RUN. Yazmak için `ALLOW_WRITE=1` ŞART.
 *   Her komut ÖNCE mevcut değeri okur ve basar; sonra yazar; sonra
 *   BAĞIMSIZ olarak yeniden okur. "Yazdım" bir kanıt değildir.
 *
 * KULLANIM (sunucuda, çünkü prod DB dışarı açık değil):
 *   npx tsx scripts/reader-kovasi.ts photon-kapat
 *   ALLOW_WRITE=1 npx tsx scripts/reader-kovasi.ts photon-kapat
 *   npx tsx scripts/reader-kovasi.ts admin-rolu <e-posta>
 *   ALLOW_WRITE=1 npx tsx scripts/reader-kovasi.ts admin-rolu <e-posta>
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const YAZ = process.env.ALLOW_WRITE === '1';

function baslik(s: string) {
  console.log(`\n═══ ${s} ═══`);
  console.log(YAZ ? '⚠ YAZMA MODU (ALLOW_WRITE=1)' : 'ⓘ DRY-RUN — hiçbir şey yazılmaz');
}

/**
 * PHOTON_ENABLED → kapalı.
 *
 * GEREKÇE (ölçüldü): `submitMergefallScore` skoru İSTEMCİDEN alıyor ⇒ geçerli
 * jetonu olan biri keyfi P1X üretebilir. Bayrak prod'da `true · %100`.
 * Maliyet SIFIR: iOS `/photon`u çağırmıyor, `Mergefall` koşusu 0, ödenmiş
 * P1X 0. Sunucu-otoriter skorlama inince açılır (deponun kendi kaydı:
 * "re-enable için ÖN KOŞUL").
 *
 * ⚠ Yalnız `enabled` yazılır; `rolloutPercent` KORUNUR ki geri açılış tek
 * alanlık bir işlem kalsın.
 */
async function photonKapat() {
  baslik('PHOTON_ENABLED → kapalı');

  const once = await prisma.featureFlag.findUnique({
    where: { key: 'PHOTON_ENABLED' },
    select: { key: true, enabled: true, rolloutPercent: true },
  });
  if (!once) {
    console.log('🔴 Bayrak satırı YOK — yazma yapılmadı. (Beklenen: satır var ve enabled=true)');
    return;
  }
  console.log('ÖNCE :', JSON.stringify(once));

  if (once.enabled === false) {
    console.log('✅ ZATEN KAPALI — yapılacak iş yok (idempotent).');
    return;
  }
  if (!YAZ) {
    console.log('⇒ Yazılacak: { enabled: false }   (rolloutPercent DOKUNULMAZ)');
    return;
  }

  await prisma.featureFlag.update({
    where: { key: 'PHOTON_ENABLED' },
    data: { enabled: false },
  });

  // BAĞIMSIZ DOĞRULAMA — az önce yazdığımız nesneyi değil, DB'yi yeniden sor.
  const sonra = await prisma.featureFlag.findUnique({
    where: { key: 'PHOTON_ENABLED' },
    select: { key: true, enabled: true, rolloutPercent: true },
  });
  console.log('SONRA:', JSON.stringify(sonra));
  console.log(sonra?.enabled === false ? '✅ KAPANDI' : '🔴 KAPANMADI — elle bak');
  console.log('⏱ Bayraklar Redis`te 60 sn önbellekli; uçtan doğrulamak için bekle.');
}

/**
 * Bir kullanıcıya `ADMIN` rolü verir.
 *
 * GEREKÇE (ölçüldü): prod'da `SUPER_ADMIN` taşıyan **0** kullanıcı var ve
 * `ADMIN` rolü yeni tohumlandı ⇒ **41 yalnız-admin kapısı ulaşılamaz**,
 * içlerinde **iade işleme** var. İade kapısının kapalı olması gerçek
 * para/uyum riskidir.
 *
 * ⚠ `ADMIN` seçildi, `SUPER_ADMIN` DEĞİL: sonuncusu her izni kısa devre
 * yapar (artık iz bırakıyor — K-14b, ama yine de en az yetki ilkesi).
 */
async function adminRolu(eposta: string) {
  baslik(`ADMIN rolü → ${eposta}`);

  const kullanici = await prisma.user.findFirst({
    where: { email: eposta },
    select: { id: true, email: true, username: true },
  });
  if (!kullanici) {
    console.log('🔴 BU E-POSTAYLA HESAP YOK — yazma yapılmadı.');
    console.log('   (Hesabın varlığı VARSAYILAMAZ; yanlış hesaba 41 kapı açmak geri alınamaz.)');
    return;
  }
  console.log('HESAP:', JSON.stringify(kullanici));

  const rol = await prisma.role.findFirst({ where: { name: 'ADMIN' }, select: { id: true } });
  if (!rol) {
    console.log('🔴 ADMIN rolü tohumda YOK — önce `npm run seed` koşulmalı.');
    return;
  }

  const mevcut = await prisma.userRole.findFirst({
    where: { userId: kullanici.id, roleId: rol.id },
    select: { id: true },
  });
  if (mevcut) {
    console.log('✅ ZATEN VAR — yapılacak iş yok (idempotent).');
    return;
  }
  if (!YAZ) {
    console.log(`⇒ Yazılacak: UserRole { userId: ${kullanici.id}, role: ADMIN }`);
    return;
  }

  await prisma.userRole.create({ data: { userId: kullanici.id, roleId: rol.id } });

  // BAĞIMSIZ DOĞRULAMA — rolü ADIYLA geri oku.
  const sonra = await prisma.userRole.findMany({
    where: { userId: kullanici.id },
    select: { role: { select: { name: true } } },
  });
  const adlar = sonra.map(r => r.role?.name).filter(Boolean);
  console.log('SONRA roller:', JSON.stringify(adlar));
  console.log(adlar.includes('ADMIN') ? '✅ VERİLDİ' : '🔴 VERİLMEDİ — elle bak');
}

/**
 * `ADMIN` rolünü prod'da DOĞURUR — yalnız o satırı.
 *
 * GEREKÇE (ölçüldü 2026-08-30): K-14'ün kod yarısı rolü `role.seed.json`a
 * ekledi ama **prod'da `npm run seed` hiç koşmamış** ⇒ `Role` tablosunda
 * `ADMIN` YOK ve rol atanamıyor.
 *
 * ⚠ NEDEN TAM SEED DEĞİL: `npm run seed` onlarca tabloya dokunur. Bir rol
 * satırı için prod'da tam tohum koşturmak, ihtiyaç duyulan yazımın kapsamını
 * gereksizce genişletir. Bu komut TEK satır yazar ve idempotenttir.
 *
 * ⚠ `id` tohumdaki değerle AYNI (`role-admin`): bir gün tam seed koşarsa
 * `upsert` aynı satıra düşer, ikinci bir ADMIN rolü doğmaz.
 */
async function rolTohumu() {
  baslik('ADMIN rolü → tohumla (tek satır)');

  const once = await prisma.role.findFirst({
    where: { name: 'ADMIN' },
    select: { id: true, name: true, status: true },
  });
  console.log('ÖNCE :', once ? JSON.stringify(once) : 'YOK');

  if (once) {
    console.log('✅ ZATEN VAR — yapılacak iş yok (idempotent).');
    return;
  }
  if (!YAZ) {
    console.log("⇒ Yazılacak: Role { id: 'role-admin', name: 'ADMIN', status: 'ACTIVE' }");
    return;
  }

  await prisma.role.create({
    data: { id: 'role-admin', name: 'ADMIN', status: 'ACTIVE' },
  });

  // BAĞIMSIZ DOĞRULAMA — DB'yi yeniden sor.
  const sonra = await prisma.role.findFirst({
    where: { name: 'ADMIN' },
    select: { id: true, name: true, status: true },
  });
  console.log('SONRA:', sonra ? JSON.stringify(sonra) : 'YOK');
  console.log(sonra ? '✅ DOĞDU' : '🔴 DOĞMADI — elle bak');
}

async function main() {
  const [komut, arg] = process.argv.slice(2);
  switch (komut) {
    case 'photon-kapat':
      await photonKapat();
      break;
    case 'rol-tohumu':
      await rolTohumu();
      break;
    case 'admin-rolu':
      if (!arg) {
        console.log('🔴 e-posta gerekli: admin-rolu <e-posta>');
        process.exitCode = 1;
        break;
      }
      await adminRolu(arg);
      break;
    default:
      console.log('Komutlar: photon-kapat | rol-tohumu | admin-rolu <e-posta>');
      process.exitCode = 1;
  }
}

main()
  .catch(e => {
    console.error('HATA:', e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
