/**
 * Item İçerik Cilası — launch öncesi vitrin kalitesi.
 *
 * İKİ SORUN:
 *  1. 22/25 item `placehold.co` görseliyle duruyordu ("Item 6" yazan gri
 *     kutular) — vitrine/detaya çirkin yansıyor. iOS ItemIcon zaten yerel
 *     pixel-art + item-default fallback'li: placeholder URL'ler BOŞALTILIR
 *     → app temiz pixel ikonu gösterir. (Gerçek/CDN görseli olanlara dokunma.)
 *  2. Açıklamalar taslak/şaka TR metinlerdi ("Bunu da açıklim mi") — App
 *     Review + global oyuncu bunları görür. Tüm açıklamalar profesyonel,
 *     oyun tonunda EN'e çekilir (mevcut EN olanlar korunur/rötuşlanır);
 *     mekanik bilgisi birebir korunur.
 *
 * KULLANIM (prod):
 *   DRY_RUN=1 npx tsx scripts/polish-item-content.ts
 *   npx tsx scripts/polish-item-content.ts
 */

import prisma from '../src/core/config/db';

const DRY_RUN = process.env.DRY_RUN === '1';

/**
 * itemCode → ad. 2026-08-12 SE/envanter turunda görüldü: bu cila turu
 * AÇIKLAMALARI EN'e çekmiş ama `name` alanına HİÇ DOKUNMAMIŞ. Sonuç: prod'da
 * 41 item'ın 7'si TÜRKÇE ADLA duruyor ve her biri İngilizce açıklama +
 * İngilizce RelicLore yazıtıyla eşleşiyor — tek envanter satırında üç dil.
 *
 * Neden hepsi EN: item adları `RelicLore` yazıtlarıyla aynı sınıftır ve o
 * sözlük [K] olarak mühürlendi (çevrilmez; `RelicLore.swift` başlığındaki
 * gerekçe). Ad TR, yazıt EN olsaydı satır kendi içinde çelişirdi.
 *
 * Adlar UYDURULMADI — her biri item'ın KENDİ mevcut EN açıklamasından ve
 * RelicLore satırından türetildi; Türkçe adın anlamı korundu:
 *   ITM_002 "Maymun Kılıcı"   → Monkey Sword   (desc: forged by mischievous monkeys)
 *   ITM_003 "Şiş kebap bıçak" → Skewer Knife   (desc: skewer-sharp steel, grill masters)
 *   ITM_005 "Para Kaldıran"   → Fortune Lifter (desc: rumored to lift fortunes)
 *   ITM_006 "Böcek Temizleyici" → Pest Purger  (desc: keeps your inventory pest-free)
 *   ITM_010 "Kazıklayıcı"     → Spiked Mace    (desc: a spiked classic)
 *   ITM_011 "Şafağın Mızrağı" → Dawnspear      (desc: spear, first light of dawn)
 *   ITM_013 "Ioslayıcı"       → Fruit Tuner    (desc: tuned to a suspiciously fruity frequency)
 *
 * Yalnız bu 7'si yazılır; diğer 34 item'ın adına DOKUNULMAZ.
 */
const NAMES: Record<string, string> = {
  ITM_002: 'Monkey Sword',
  ITM_003: 'Skewer Knife',
  ITM_005: 'Fortune Lifter',
  ITM_006: 'Pest Purger',
  ITM_010: 'Spiked Mace',
  ITM_011: 'Dawnspear',
  ITM_013: 'Fruit Tuner',
};

/** itemCode → yeni açıklama. Mekanik içerenler birebir çeviri; koleksiyon
 *  item'ları (ITM_*) isimlerinin ruhunu koruyan kısa lore cümleleri. */
const DESCRIPTIONS: Record<string, string> = {
  GOLD: 'The universal in-game currency of CryptoHighway.',
  CRITICAL_OVERDRIVE: '5% chance to land a x10 critical hit.',
  MOMENTUM_LENS: 'Grants +1 APS bonus for every 10 manual combos.',
  PRISM_REFRACTOR: 'Omegatsu phase base rises from 10x by +1x per item level.',
  REFINEMENT_BOOST_SCROLL:
    'Increases refinement success chance by +5%. Up to 5 can be used per attempt.',
  REFINEMENT_COPY_SCROLL:
    'Used in place of a sacrifice item. Standard grade only, +0 to +9.',
  REFINE_MASTER:
    'Unlocks refinement levels. Without it, the target level cannot be forged. Exempt from the lock itself.',
  // Koleksiyon silahları — kısa, oyun tonunda lore (isimler korunur).
  ITM_001: 'A jagged blade humming with chaotic energy. A collector favorite.',
  ITM_002: 'A legendary sword said to be forged by mischievous monkeys.',
  ITM_003: 'Skewer-sharp steel, straight from the grill masters of the highway.',
  ITM_004: 'Heavy. Relentless. Flattens everything in its path.',
  ITM_005: 'Rumored to lift fortunes — collectors swear by its golden aura.',
  ITM_006: 'Keeps your inventory pest-free. A must-have for tidy traders.',
  ITM_007: 'They say rare finds are drawn to whoever wields it.',
  ITM_008: 'Forged for order. Heavy-duty protection for serious collectors.',
  ITM_009: 'Handle with care — legend says it can erase almost anything.',
  ITM_010: 'A spiked classic, feared across every Merchant Zone.',
  ITM_011: 'A spear that gleams with the first light of dawn.',
  ITM_013: 'A mysterious device tuned to a suspiciously fruity frequency.',
  ITM_015: 'Its green glow hints at a robotic soul.',
};

async function main() {
  console.log(`=== Item İçerik Cilası ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  const items = await prisma.item.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, itemCode: true, name: true, imageUrl: true, description: true },
    orderBy: { itemCode: 'asc' },
  });

  let updated = 0;
  for (const item of items) {
    const newDesc = DESCRIPTIONS[item.itemCode];
    const newName = NAMES[item.itemCode];
    const clearImage = item.imageUrl.includes('placehold.co');
    if (!newDesc && !newName && !clearImage) continue;

    const data: { name?: string; description?: string; imageUrl?: string } = {};
    if (newName && newName !== item.name) data.name = newName;
    if (newDesc && newDesc !== item.description) data.description = newDesc;
    if (clearImage) data.imageUrl = '';
    if (Object.keys(data).length === 0) continue;

    console.log(
      `${item.itemCode}:` +
        (data.imageUrl !== undefined ? ' [görsel → boş/pixel-art fallback]' : '') +
        (data.name ? `\n  ad:   ${item.name} → ${data.name}` : '') +
        (data.description ? `\n  desc: ${data.description}` : ''),
    );
    if (!DRY_RUN) {
      await prisma.item.update({ where: { id: item.id }, data });
      updated++;
    }
  }

  console.log(`\n=== Bitti: ${DRY_RUN ? 'plan yazıldı' : updated + ' item güncellendi'} ===`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async e => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
