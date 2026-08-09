/**
 * FAZ-5 (VIP) — tier merdiveni seed'i. Idempotent (tier upsert). KARANLIK:
 * active:false + VIP_ENABLED flag arkasında. Perk'ler yalnız COSMETIC
 * (frameMotif/color) + STIPEND (monthlyStipendGold) — POWER YOK (pay-to-win
 * yasağı; şemada power alanı yok). Değerler TEMSİLİ — açılıştan önce
 * ekonomi/ARPPU dengesiyle doğrulanmalı.
 *
 * Çalıştırma: npx ts-node scripts/seed-vip-tiers.ts
 */

import prisma from '../src/core/config/db';

// minPoints ≈ birikimli harcama (Gold proxy). frameMotif TierFrameView motifi.
const TIERS = [
  { tier: 0, name: 'Standard', minPoints: 0, frameMotif: null, color: null, monthlyStipendGold: 0 },
  { tier: 1, name: 'VIP Bronze', minPoints: 5000, frameMotif: 'paragon', color: 'CD7F32', monthlyStipendGold: 200 },
  { tier: 2, name: 'VIP Silver', minPoints: 20000, frameMotif: 'paragon', color: 'C0C0C0', monthlyStipendGold: 500 },
  { tier: 3, name: 'VIP Gold', minPoints: 60000, frameMotif: 'ancient', color: 'FFD700', monthlyStipendGold: 1200 },
  { tier: 4, name: 'Primal VIP', minPoints: 150000, frameMotif: 'primal', color: '8B5CF6', monthlyStipendGold: 3000 }, // 'Quantum' LFA özelliğinin adı — çift-yazım yasak
];

async function main() {
  for (const t of TIERS) {
    const row = await prisma.vipTierConfig.upsert({
      where: { tier: t.tier },
      create: {
        tier: t.tier,
        name: t.name,
        minPoints: t.minPoints,
        frameMotif: t.frameMotif,
        color: t.color,
        monthlyStipendGold: t.monthlyStipendGold,
        active: false, // KARANLIK — açılış ayrı, bilinçli karar
      },
      update: {
        // active'e DOKUNMA (açılış elle); içerik güncellenebilir.
        name: t.name,
        minPoints: t.minPoints,
        frameMotif: t.frameMotif,
        color: t.color,
        monthlyStipendGold: t.monthlyStipendGold,
      },
    });
    console.log(`✓ tier ${row.tier} ${row.name} (active=${row.active}, minPoints=${row.minPoints})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
