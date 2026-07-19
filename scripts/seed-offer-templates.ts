/**
 * Dalga 9 (FAZ-1 offer-engine v1) — teklif şablonu seed'i. Idempotent
 * (code üzerinden upsert). TÜM şablonlar active:false doğar (karanlık);
 * ayrıca ray OFFERS_ENABLED flag'inin arkasında — çifte karanlık.
 *
 * Çalıştırma: npx ts-node scripts/seed-offer-templates.ts
 */

import prisma from '../src/core/config/db';

const TEMPLATES = [
  {
    code: 'starter_pack',
    kind: 'PACK',
    title: 'STARTER PACK',
    line: 'Chaos Blade · 3x Boost · 3x Copy',
    priority: 10,
    windowHours: null as number | null,
    payloadJson: {
      appleProductId: 'com.cryptohighway.pack.starter',
      purchaseTab: 'packs',
    },
    segmentJson: { requiresNoPurchase: false },
  },
  {
    code: 'gold_best_rate',
    kind: 'GOLD',
    title: 'GOLD · BEST RATE',
    line: 'Top Gold value — fuel the Forge',
    priority: 20,
    windowHours: null as number | null,
    payloadJson: { purchaseTab: 'gold' },
    segmentJson: {},
  },
  {
    code: 'starter_099',
    kind: 'PACK',
    title: 'FIRST STEP',
    line: '500 Gold + 1 Boost Scroll',
    priority: 5,
    windowHours: 168, // ilk görüşten 7 gün — kişisel, UZATILMAZ
    payloadJson: {
      packKey: 'starter_099',
      appleProductId: 'com.cryptohighway.pack.starter099',
      purchaseTab: 'packs',
    },
    segmentJson: { requiresNoPurchase: true },
  },
];

async function main() {
  for (const t of TEMPLATES) {
    const row = await prisma.offerTemplate.upsert({
      where: { code: t.code },
      create: {
        code: t.code,
        kind: t.kind,
        title: t.title,
        line: t.line,
        priority: t.priority,
        windowHours: t.windowHours,
        payloadJson: t.payloadJson,
        segmentJson: t.segmentJson,
        active: false, // KARANLIK doğar — açılış ayrı, bilinçli karar
      },
      update: {
        kind: t.kind,
        title: t.title,
        line: t.line,
        priority: t.priority,
        windowHours: t.windowHours,
        payloadJson: t.payloadJson,
        segmentJson: t.segmentJson,
        // active'e DOKUNMA — açılış kararı elle verilir, seed ezmez.
      },
    });
    console.log(`✓ ${row.code} (active=${row.active})`);
  }
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err);
    process.exit(1);
  });
