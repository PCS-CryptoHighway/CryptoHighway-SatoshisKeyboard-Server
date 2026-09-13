/**
 * ⚠️ MÜHÜRLÜ DOSYA — KARAR NOTU (T0-7, 2026-08-08)
 *
 * Bu dosya HİÇBİR npm script'ine bağlı değildi ve hiçbir hattan çağrılmıyordu.
 * İçindeki ULTIMATE_MASTER + refinement scroll tanımları bu yüzden yeni
 * ortamlarda DOĞMUYORDU — canlıda elle onarılan "ULTIMATE_MASTER not found"
 * grant hatasının kök nedeni buydu.
 *
 * İçerik `src/seed/start.ts#seedMasterItems`e (kanonik hat, `seed:single`)
 * TAŞINDI; sözleşme `tests/seed/grant-catalog.test.ts` ile kilitli. Bu dosya
 * BİLGİ olarak korunur (transform-don't-delete): buradaki genişletilmiş
 * açıklama metinleri (APS/OMEGATSU formül detayları) ileride item detay
 * copy'sine kaynaklık edebilir. YENİ item buraya EKLENMEZ — kanonik hat
 * start.ts'tir; buraya eklenen her şey yine doğmaz.
 */
import { PrismaClient } from '@prisma/client';
import sharedPrisma from '../core/config/db';

// 🔴 KENDİ İSTEMCİSİ YOK — PAYLAŞILAN SINGLETON (2026-08-29).
// Kapatılmayan her `new PrismaClient()` süit boyunca bir Postgres
// bağlantısı tutar; `max_connections=100` tavanına varınca SUÇSUZ
// testler `too many clients` ile kırmızıya döner (ölçüldü: iki koşumda
// 18 ve 86 kırmızı, KURBANLAR FARKLI). Teardown zaten singleton'ı
// `$disconnect` ediyor — ikinci bir kapatma kapısı açılmaz.
const prisma = sharedPrisma;

async function main() {
  console.log('🌱 Seeding Master Items and Refinement Essentials...');

  // 1. Ensure LFA Game exists
  const lfaGame = await prisma.game.upsert({
    where: { gameCode: 'LFA' },
    update: {},
    create: {
      name: 'Laser Focus Again',
      slug: 'lfa',
      gameCode: 'LFA',
      description: 'The fast-paced clicking challenge!',
      status: 'ACTIVE',
      icon: 'https://cdn-icons-png.flaticon.com/512/595/595305.png', // Placeholder
    },
  });

  // 2. Refinement Essentials (Gold, Boost, Copy)
  const essentials = [
    {
      itemCode: 'GOLD',
      name: 'Gold',
      description: 'The standard currency for refinement and trades.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/248/248927.png',
      status: 'ACTIVE',
      consumable: false,
    },
    {
      itemCode: 'REFINEMENT_BOOST_SCROLL',
      name: 'Refinement Boost Scroll',
      description: 'Increases the success chance of your next refinement attempt. Use up to 5 per try.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/3306/3306631.png',
      status: 'ACTIVE',
      consumable: true,
      metadata: { boostChance: 5.0 }, // Each scroll adds 5% chance
    },
    {
      itemCode: 'REFINEMENT_COPY_SCROLL',
      name: 'Refinement Copy Scroll',
      description: 'A special scroll that acts as a duplicate of the item you are refining. Required for Paragon levels.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/3306/3306640.png',
      status: 'ACTIVE',
      consumable: true,
    },
  ];

  for (const item of essentials) {
    await prisma.item.upsert({
      where: { itemCode: item.itemCode },
      update: item,
      create: { ...item, gameId: lfaGame.id },
    });
  }

  // 3. Master Items for LFA
  const masterItems = [
    {
      itemCode: 'ULTIMATE_MASTER',
      name: 'Ultimate Master',
      description: 'The supreme artifact for LFA. Massive USD multiplier on every claim.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433048.png',
      status: 'ACTIVE',
      consumable: false,
    },
    {
      itemCode: 'APS_MASTER',
      name: 'APS Master',
      description: 'Multiplies combo damage by your live APS (taps in last second). Effective at 5+ APS — slow tapping shows minimal effect; rapid bursts compound. Item level caps the bonus.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433055.png',
      status: 'ACTIVE',
      consumable: false,
    },
    {
      itemCode: 'OMEGATSU_MASTER',
      name: 'Omegatsu Master',
      description: 'Multiplies all Omegatsu phase damage by your item level. Stacks multiplicatively with the Prism Refractor base bonus and your daily streak multiplier — final phase damage = (10 + Prism level) × streak days × Omegatsu Master level.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/10433/10433060.png',
      status: 'ACTIVE',
      consumable: false,
    },
    {
      // 2026-08-12 — GÖRÜNEN AD DÜZELTİLDİ: 'AtackMaster' → 'Attack Master'.
      // Mağaza sayfası çekimi sırasında Terminal karesinde yakalandı; oyuncu
      // bunu envanterde, Terminal'de ve teklif kartlarında okuyor.
      // `itemCode` KİMLİKTİR ve DEĞİŞMEDİ — 16 yerde referanslı (grant
      // config, blueprint, seed hattı); yazım hatasını kimliğe taşımak,
      // tek karakterlik bir cila için canlı bir grant zincirini kırardı.
      // Kod yanlış yazılmış olarak KALIR, ad doğru okunur.
      itemCode: 'ATACK_MASTER',
      name: 'Attack Master',
      description: 'Amplifies all combo damage by its enhancement level.',
      imageUrl: 'https://cdn-icons-png.flaticon.com/512/6941/6941697.png',
      status: 'ACTIVE',
      consumable: false,
      metadata: { type: 'Controller', stat: 'comboDamageBonus' },
    },
  ];

  for (const item of masterItems) {
    await prisma.item.upsert({
      where: { itemCode: item.itemCode },
      update: item,
      create: { ...item, gameId: lfaGame.id },
    });
  }

  console.log('✅ All items seeded successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
