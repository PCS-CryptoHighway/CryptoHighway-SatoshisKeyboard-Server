/**
 * Dalga 9 (FAZ-1 offer-engine v1) — teklif şablonu seed'i. Idempotent
 * (code üzerinden upsert). TÜM şablonlar active:false doğar (karanlık);
 * ayrıca ray OFFERS_ENABLED flag'inin arkasında — çifte karanlık.
 *
 * Çalıştırma: npx ts-node scripts/seed-offer-templates.ts
 */

import prisma from '../src/core/config/db';

// ANCHOR HÜKMÜ (2026-08-09, prod verisiyle): à-la-carte Gold gerçeği YOK —
// vendor GOLD satmaz ve bu item'ları listelemez; dolayısıyla "à-la-carte
// value" çıpası YAPISAL olarak doğrulanamaz = aktivasyon günü sahte çıpa
// olurdu (aldatıcı pazarlama §1.5). Çıpalar SÖKÜLDÜ (iOS alan yoksa satırı
// çizmez — CaravanSection guard'ı). Dürüst değer-çerçevesi istenirse tek
// meşru yol GoldContent'in deterministik forge-seviyesi eşdeğeri desenidir.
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
      // HÜKÜM SÜPÜRMESİ (2026-08-09): packKey YOKTU — offer-engine'in
      // "satın alınmış PACK kalıcı gizlenir" koruması yalnız packKey'le
      // çalışır; sahip olunan paket raydan satılmaya devam ediyordu.
      packKey: 'starter_499',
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
    segmentJson: { requiresNoPurchase: true }, // first-purchase hunisi
  },
  {
    // FAZ-1 derinlik — PAYER CROSS-SELL: yalnız en az bir satın alması olan
    // oyuncuya (loyalty). Savunmasız değil (spendVelocityFlag suppress üstte);
    // whale ladder değil, sadık oyuncuya değerli tekrar-teklif.
    code: 'gold_loyalty',
    kind: 'GOLD',
    title: 'LOYALTY GOLD',
    line: 'Extra value for returning travelers', // FOUNDER yalnız ücretsiz hediyenin adı (hüküm 2)
    priority: 25,
    windowHours: null as number | null,
    payloadJson: {
      purchaseTab: 'gold',
          },
    segmentJson: { requiresPurchase: true, minAccountAgeDays: 3 },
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
