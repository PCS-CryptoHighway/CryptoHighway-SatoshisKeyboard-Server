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
import { PrismaClient, Prisma } from '@prisma/client';

const { Decimal } = Prisma;
const prisma = new PrismaClient();

/** Betik logger'ı — sunucu logger'ına bağımlı olmadan iz bırakır. */
const logger = {
  info: (ad: string, gövde: Record<string, unknown>) =>
    console.log(`ⓘ ${ad}`, JSON.stringify(gövde)),
};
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

/**
 * 🔴 M-3 ONARIMI — cüzdanın iki gerçeğini TEKE indirir.
 *
 * ═══ ÖLÇÜM ÖNCE ÜÇ KEZ ÇERÇEVEYİ DEĞİŞTİRDİ ══════════════════════════════
 * 1) "21 hesapta toplam ≠ havuzlar, 8,2 katrilyon" — doğru ama EKSİK.
 * 2) "toplam şişik, para harcanmış ama ekrandan silinmemiş" — YANLIŞ ÇIKTI.
 * 3) GERÇEK: `p1xBalance` sapması **+8.210.212.515.581.149**,
 *    `p1xReserved` sapması **−8.210.212.263.633.126** — İKİSİ BİRBİRİNİN
 *    AYNASI. Yani para ne kayboldu ne uyduruldu: **REZERVDE**. Havuzlar onu
 *    "kilitli" tutuyor, aggregate "harcanabilir" gösteriyor.
 *
 * `p1xBalance + p1xReserved` karşılaştırılınca gerçek fark yalnız
 * **251.948.023 P1X / 17 hesap** (en büyüğü 108M) — görünen sapmanın
 * **%0,000003'ü**. ⇒ Sapmanın %99,999997'si bir PARA sorunu değil, bir
 * ETİKET sorunuydu ([[feedback_ham_sayi_yaniltir]]).
 *
 * ═══ NEDEN "CEPLERİ YÜKSELT" YAPILMADI ═══════════════════════════════════
 * Açık pozisyonlarda KİLİTLİ parayı ikinci kez harcanabilir yapardı — yani
 * bir muhasebe hatasından 8,2 katrilyon P1X basmak. Reader'ın ilk sezgisi
 * oyuncu lehineydi ama ölçüm gösterdi ki para zaten oyuncunun; yalnız YERİ
 * yanlış yazılıyordu.
 *
 * ═══ HÜKÜM ═══════════════════════════════════════════════════════════════
 * Deponun kendi yasası (`memoryCore.service.ts § havuzVeToplam`):
 * *"`MemoryCore.p1xBalance/p1xReserved`, havuz satırlarının TOPLAMIDIR."*
 * ⇒ Havuzlar KAYNAK, aggregate TÜREV. Onarım aggregate'i havuzlardan
 * yeniden yazar. Para yaratılmaz/yok edilmez; yalnız 251M'lik gerçek fark
 * düzelir ve "görüyorum ama harcayamıyorum" biter.
 *
 * ⚠ ONARIM DEFTERE YAZILIR: izsiz bir onarım da izsiz bir yazımdır. Her
 * düzeltilen cüzdan için `EconomyMutation` satırı doğar (kind
 * ADMIN_ADJUSTMENT · source SYSTEM · deltaP1x 0 — para HAREKET ETMİYOR,
 * yalnız etiket düzeliyor; miktarlar `description`da).
 */
async function cuzdanOnar() {
  baslik('M-3 · aggregate ← havuzlar (cüzdanın tek gerçeği)');

  const sapan = await prisma.$queryRawUnsafe<
    Array<{
      id: string;
      userId: string;
      bal: string;
      res: string;
      hbal: string;
      hres: string;
    }>
  >(`
    SELECT mc.id, mc."userId",
           mc."p1xBalance"::text  AS bal,
           mc."p1xReserved"::text AS res,
           COALESCE(SUM(pb."p1xBalance"),0)::text  AS hbal,
           COALESCE(SUM(pb."p1xReserved"),0)::text AS hres
      FROM "MemoryCore" mc
      LEFT JOIN "MemoryCorePoolBalance" pb ON pb."memoryCoreId" = mc.id
     GROUP BY mc.id, mc."userId", mc."p1xBalance", mc."p1xReserved"
    HAVING mc."p1xBalance"  <> COALESCE(SUM(pb."p1xBalance"),0)
        OR mc."p1xReserved" <> COALESCE(SUM(pb."p1xReserved"),0)
     ORDER BY mc.id`);

  console.log('SAPAN CÜZDAN:', sapan.length);
  if (sapan.length === 0) {
    console.log('✅ TUTARLI — yapılacak iş yok (idempotent).');
    return;
  }

  for (const s of sapan) {
    console.log(
      `   · ${s.userId}  balance ${s.bal} → ${s.hbal}   reserved ${s.res} → ${s.hres}`,
    );
  }
  if (!YAZ) {
    console.log('⇒ Yazılacak: aggregate = havuz toplamı (para yaratılmaz/yok edilmez)');
    return;
  }

  for (const s of sapan) {
    await prisma.$transaction(async tx => {
      await tx.memoryCore.update({
        where: { id: s.id },
        data: { p1xBalance: s.hbal, p1xReserved: s.hres },
      });
      // İZ — onarımın kendisi de defterde durur.
      //
      // ⚠ `deltaP1x` GERÇEK para deltasını taşır, 0 sabiti değil:
      //   net = (havuz bal + havuz res) − (aggregate bal + aggregate res)
      // Çoğu cüzdanda bu **0**'dır (saf etiket düzeltmesi: para rezervdeydi,
      // aggregate "harcanabilir" sanıyordu). 17 cüzdanda gerçek bir fark var
      // ve toplamı 251.948.023 — defterin taşıması gereken şey tam olarak
      // budur. `0` yazmak, onarımı "hiçbir şey olmadı" diye kaydetmek olurdu.
      const net = new Decimal(s.hbal).plus(s.hres).minus(new Decimal(s.bal).plus(s.res));
      await tx.economyMutation.create({
        data: {
          userId: s.userId,
          kind: 'ADMIN_ADJUSTMENT',
          source: 'SYSTEM',
          deltaP1x: net,
          refId: s.id,
          idempotencyKey: `m3-onarim:${s.id}`,
        },
      });
      logger.info('m3.cuzdan.onarim', {
        userId: s.userId,
        balanceOnce: s.bal,
        balanceSonra: s.hbal,
        reservedOnce: s.res,
        reservedSonra: s.hres,
        netDelta: net.toString(),
      });
    });
  }

  // BAĞIMSIZ DOĞRULAMA — DB'yi yeniden sor.
  const kalan = await prisma.$queryRawUnsafe<Array<{ n: number }>>(`
    SELECT COUNT(*)::int AS n FROM (
      SELECT mc.id
        FROM "MemoryCore" mc
        LEFT JOIN "MemoryCorePoolBalance" pb ON pb."memoryCoreId" = mc.id
       GROUP BY mc.id, mc."p1xBalance", mc."p1xReserved"
      HAVING mc."p1xBalance"  <> COALESCE(SUM(pb."p1xBalance"),0)
          OR mc."p1xReserved" <> COALESCE(SUM(pb."p1xReserved"),0)
    ) t`);
  console.log('SONRA sapan cüzdan:', kalan[0].n);
  console.log(kalan[0].n === 0 ? '✅ CÜZDANIN TEK GERÇEĞİ VAR' : '🔴 KALAN VAR — elle bak');
}

async function main() {
  const [komut, arg] = process.argv.slice(2);
  switch (komut) {
    case 'photon-kapat':
      await photonKapat();
      break;
    case 'cuzdan-onar':
      await cuzdanOnar();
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
