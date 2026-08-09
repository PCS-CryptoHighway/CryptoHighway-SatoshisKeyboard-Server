/**
 * SEZON 1 KİLOMETRE-TAŞI ZENGİNLEŞTİRMESİ (2026-08-10)
 *
 * Görsel tur bulgusu: 100 tier'ın hepsi yalnız Gold — satılan premium
 * şeridin vitrini yoktu ("aynı ikon, farklı sayı"). Karar (The Reader'ın
 * "olması gerekeni yap" delegasyonu; ekonomi korkulukları):
 *  - YALNIZ kilometre taşları (5/10/20/30/40/50) item alır; ara tier'lar
 *    Gold kalır (enflasyon yok, Gold miktarlarına DOKUNULMAZ — additive).
 *  - YALNIZ zaten-satılan sınıf: Boost/Copy scroll (starter pack içeriği)
 *    + tepe ödül ekipman (ITM_001 sınıfı — starter'da satılıyor).
 *  - P1X ASLA · doktrin/kimlik item'ı ASLA ("earned in play — never
 *    bought" kanonu premium şeride sokulmaz) · loot box yok.
 *  - FREE şerit de tadım alır (10'da Boost, 30'da Copy) — dürüst merdiven.
 * Idempotent: itemsJson yalnız BOŞSA yazılır (elle kürasyon ezilmez).
 * Koşum: npx ts-node scripts/enrich-season1-milestones.ts
 */
import prisma from '../src/core/config/db';

const PLAN: Array<{ tier: number; track: 'FREE' | 'PREMIUM'; items: unknown[]; label: string }> = [
  { tier: 5,  track: 'PREMIUM', items: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 2, level: 0 }], label: 'Premium · +600 Gold + 2× Boost Scroll' },
  { tier: 10, track: 'FREE',    items: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 1, level: 0 }], label: 'Free · +300 Gold + Boost Scroll' },
  { tier: 10, track: 'PREMIUM', items: [{ itemCode: 'REFINEMENT_COPY_SCROLL',  quantity: 2, level: 0 }], label: 'Premium · +600 Gold + 2× Copy Scroll' },
  { tier: 20, track: 'PREMIUM', items: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 3, level: 0 }], label: 'Premium · +600 Gold + 3× Boost Scroll' },
  { tier: 30, track: 'FREE',    items: [{ itemCode: 'REFINEMENT_COPY_SCROLL',  quantity: 1, level: 0 }], label: 'Free · +300 Gold + Copy Scroll' },
  { tier: 30, track: 'PREMIUM', items: [{ itemCode: 'REFINEMENT_COPY_SCROLL',  quantity: 3, level: 0 }], label: 'Premium · +600 Gold + 3× Copy Scroll' },
  { tier: 40, track: 'PREMIUM', items: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 3, level: 0 }, { itemCode: 'REFINEMENT_COPY_SCROLL', quantity: 3, level: 0 }], label: 'Premium · +600 Gold + 3× Boost + 3× Copy' },
  { tier: 50, track: 'FREE',    items: [{ itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 2, level: 0 }], label: 'Free · +300 Gold + 2× Boost Scroll' },
  { tier: 50, track: 'PREMIUM', items: [{ itemCode: 'ITM_001', quantity: 1, level: 0 }, { itemCode: 'REFINEMENT_BOOST_SCROLL', quantity: 3, level: 0 }], label: 'Premium · +600 Gold + Chaos Blade + 3× Boost' },
];

async function main() {
  const season = await prisma.seasonDefinition.findFirst({ where: { code: 'season_launch_1' } });
  if (!season) { console.error('sezon yok'); process.exit(1); }
  for (const p2 of PLAN) {
    const row = await prisma.seasonRewardTier.findFirst({
      where: { seasonId: season.id, tier: p2.tier, track: p2.track },
    });
    if (!row) { console.log(`atla: tier ${p2.tier} ${p2.track} yok`); continue; }
    const existing = Array.isArray(row.itemsJson) ? row.itemsJson : [];
    if (existing.length > 0) { console.log(`atla (dolu): ${p2.tier} ${p2.track}`); continue; }
    await prisma.seasonRewardTier.update({
      where: { id: row.id },
      data: { itemsJson: p2.items as never, label: p2.label },
    });
    console.log(`✓ tier ${p2.tier} ${p2.track}: ${p2.label}`);
  }
  await prisma.$disconnect();
}
main();
