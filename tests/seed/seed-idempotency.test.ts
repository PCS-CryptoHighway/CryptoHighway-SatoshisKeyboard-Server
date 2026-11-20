/**
 * SEED İDEMPOTENCY — DOĞAL ANAHTAR EKSENİNDE (2026-08-27)
 *
 * ═══ 🔴 ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════
 * Seed her modeli **`id`** ile upsert ediyordu, ama korunması gereken teklik
 * başka eksende: `Permission(resourceName+action)` · `Role(name)` ·
 * `User(username|email)`. Aynı ADI taşıyan BAŞKA id'li bir satır kaldıysa
 * upsert onu bulamaz, CREATE dalına girer ve unique kısıt PATLAR.
 *
 * ⚠ VE KUSUR SÜİT SIRASINA BAĞLIYDI — yani gizliydi. `subscription-expiry`
 * `USER` rolünü ÜRETİLMİŞ id ile kuruyor; `subscription-monthly-grant-kismi`
 * (bilerek) `resetDatabase()` çağırmıyor ve gerekçesi *"seed'ler upsert/
 * varlık-kontrollü"*. O gerekçe YANLIŞTI. Tam süite YENİ BİR DOSYA eklemek
 * sırayı kaydırdı ve dört test birden düştü — kusur oradaydı, dosya onu
 * yalnız GÖRÜNÜR yaptı ([[feedback_idempotency_kapsami]]).
 *
 * Bu süit o varsayımı ARTIK ÖLÇÜLEBİLİR yapar: seed, artık satır varken de
 * koşabilmeli.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from './seed.start';
import { seedGames } from '../../src/seed/start';

jest.setTimeout(180000);

describe('seed idempotency — doğal anahtar ekseni', () => {
  beforeEach(async () => {
    await resetDatabase();
  });
  // #321 iniş RET (dosyalar arası sızıntı): son test `x321-eski-crypto` (slug 'crypto')
  // satırını bırakıyordu → sonraki dosyada `game-4` upsert'ü `Unique (slug)` ile düşüyordu
  // (game4-aciklama-321-onar O1–O6, sıraya bağlı). Dosya, sonraki dosyaya yalnız TEMİZ
  // tohumlu taban bırakır: sıfırla + seed (öteki testlerin bıraktığı hâlle aynı, artıksız).
  afterAll(async () => {
    await resetDatabase();
    await seed();
  });

  it('🔴 VAKUM: temiz DBde seed koşar ve sabit id ile rol doğar', async () => {
    await seed();
    const r = await prisma.role.findUnique({ where: { id: 'role-user' }, select: { name: true } });
    expect(r?.name).toBe('USER');
  });

  it('🔴 AYNI ADLA YABANCI ID VARKEN SEED PATLAMAZ — ve SABİT id kazanır', async () => {
    // Bir süitin kendi zemini: `USER` rolü, ÜRETİLMİŞ id ile.
    const yabanci = await prisma.role.create({
      data: { name: 'USER', status: 'ACTIVE' } as never,
      select: { id: true },
    });
    expect(yabanci.id).not.toBe('role-user');

    await seed(); // eskiden burada `Unique constraint failed on: (name)` atıyordu

    const sabit = await prisma.role.findUnique({ where: { id: 'role-user' }, select: { name: true } });
    expect(sabit?.name).toBe('USER');
    // Artık satır TEK: yabancı id gitti.
    expect(await prisma.role.count({ where: { name: 'USER' } })).toBe(1);
  });

  it('🔴 SEED İKİ KEZ KOŞAR — reset OLMADAN', async () => {
    await seed();
    await expect(seed()).resolves.not.toThrow();
    expect(await prisma.role.count({ where: { name: 'USER' } })).toBe(1);
  });

  /**
   * 🔴 BU TEST BİR MUTASYONUN YEŞİL KALMASIYLA DOĞDU.
   *
   * `id: { not: role.id }` koşulunu söken mutasyon süiti YEŞİL bıraktı:
   * doğru satırı da silip upsert'in yeniden yaratması SON DURUMU aynı
   * bırakıyor ([[feedback_mutasyon_yesil_kalirsa]] sebep-1 — kural iki
   * yerde: silme + yeniden yaratma aynı sonucu üretiyor).
   *
   * Koşulun GERÇEKTEN ayrıştığı yer ÇOCUK SATIRLARDIR: rol silinince
   * `UserRole`/`RolePermission` CASCADE ile gider. Yani `not` olmadan seed,
   * kendisinden sonra kurulmuş bağları SESSİZCE yok eder.
   */
  it('🔴 SEED KENDİ SATIRINI SİLMEZ — sonradan kurulan BAĞLAR yaşar', async () => {
    await seed();
    // ⚠ SEED'İN SAHİBİ OLMADIĞI bir kullanıcı — ilk yazımda `findFirstOrThrow`
    // ile seedli bir kullanıcı seçtim ve mutasyon YİNE yeşil kaldı: seed o
    // bağı zaten yeniden kuruyordu, yani test seed'in kendi işini ölçüyordu.
    const kullanici = await prisma.user.create({
      data: {
        // ⚠ `id` ZORUNLU (şemada `@default` yok) — Prisma bunu söyledi,
        // ben varsaymıştım.
        id: 'seed-idem-yabanci-id',
        username: 'seed-idem-yabanci',
        provider: 'test',
        platform: 'IOS',
        status: 'ACTIVE',
        identities: {},
      } as never,
      select: { id: true },
    });
    await prisma.userRole.create({
      data: { userId: kullanici.id, roleId: 'role-user' } as never,
    });

    await seed(); // ikinci koşu bağı KORUMALI

    const bag = await prisma.userRole.count({
      where: { userId: kullanici.id, roleId: 'role-user' },
    });
    expect(bag).toBe(1);
  });

  it('🔴 AYNI KAPSAM PERMISSION VE USER İÇİN DE — kapsam elle seçilmedi', async () => {
    await seed();
    const p = await prisma.permission.findFirstOrThrow({
      select: { id: true, resourceName: true, action: true },
    });
    await prisma.permission.deleteMany({ where: { id: p.id } });
    // Aynı doğal anahtar, yabancı id.
    await prisma.permission.create({
      data: { resourceName: p.resourceName, action: p.action } as never,
    });
    await expect(seed()).resolves.not.toThrow();
    expect(
      await prisma.permission.count({ where: { resourceName: p.resourceName, action: p.action } }),
    ).toBe(1);
  });

  // #321 · KARAR 52 / plan § 0.3 «Canlı dil»: slug ile eşleşen eski satırın açıklaması da düzelir.
  it('🔴 SLUG DALI AÇIKLAMAYI DÜZELTİR — «Simulated market» kalıntısı kalmaz', async () => {
    await prisma.game.create({
      data: {
        id: 'x321-eski-crypto',
        name: 'Eski Market',
        slug: 'crypto',
        description: 'Simulated market. Real discipline.',
        status: 'ACTIVE',
        icon: '',
        gameCode: 'X321_ESKI_MARKET',
      },
    });
    await seedGames();
    const satir = await prisma.game.findUniqueOrThrow({
      where: { id: 'x321-eski-crypto' },
      select: { name: true, description: true, gameCode: true },
    });
    expect(satir.description).toBe('Live Data · Virtual Money · Real Discipline');
    expect(satir.name).toBe('Market');
    expect(satir.gameCode).toBe('X321_ESKI_MARKET'); // gameCode bu dalda yazılmaz
  });
});
