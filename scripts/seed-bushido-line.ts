/**
 * BUSHIDŌ HATTI — Ryu Etkisi ilk kimlik hattı seed'i (kozmetik koleksiyon).
 *
 *   DRY_RUN=1 npx tsx scripts/seed-bushido-line.ts   # plan
 *   npx tsx scripts/seed-bushido-line.ts             # uygula
 *
 * 5 kozmetik-koleksiyon item'ı: HİÇBİR stat/effect config'i YOK (kod-yolu
 * bağlanmadı → yapısal olarak P2W-imkânsız). Lore + mantra description'da
 * (ItemDetailView satın alma öncesi felsefeyi gösterir — B7). Satış
 * CARAVAN · OFFICIAL'da (h.50, 2026-09-28): sabit Gold fiyatı → Gold SINK;
 * fiyatlar deterministik ve önden görünür (sürpriz yok, pencere yok, geri
 * sayım yok). `caravan_trader` hesabı ve emirleri söküldü.
 *
 * Idempotent: yalnız item + ITEM/GOLD pair'ini (oyuncu ilanları için) kurar.
 */

import prisma from '../src/core/config/db';
import { RESMI_ROZET } from '../src/features/caravan/official/caravan-official.katalog';

const DRY_RUN = process.env.DRY_RUN === '1';
// Satış: CARAVAN · OFFICIAL (h.50) — sabit Gold fiyatı, emir defteri yok.
// `priceGold` kanondur; `caravan-official.katalog.ts` DOKTRIN_FIYATLARI onunla
// birebir olmak zorunda (nöbet: tests/caravan/caravan-official.test.ts).

/** Kanon: ContentPacks/bushido-content-pack.md (iOS repo). */
const BUSHIDO_ITEMS: {
  itemCode: string;
  name: string;
  priceGold: number;
  description: string;
}[] = [
  {
    itemCode: 'BUSHIDO_ENSO_BRUSH',
    name: 'Ensō Brush',
    priceGold: 25000,
    description:
      'Ten thousand circles, and not one of them closed. The monk who owned this brush said the gap is where tomorrow’s training enters. The ink pools where the hand moved slowest — that is where it learned the most. “Middle of the cycle. Stay.” — The Reader',
  },
  {
    itemCode: 'BUSHIDO_FUDO_EMBER',
    name: 'Fudō Ember',
    priceGold: 40000,
    description:
      'The fire was told to move the monk, and the monk was told nothing at all. When the flame burned out, it had taken the shape of the one who sat inside it. Heat is not the enemy of training — it is the training. “Track the pain. Ask again: HOW?” — The Reader',
  },
  {
    itemCode: 'BUSHIDO_IKKEN_TAIKO',
    name: 'Ikken Taiko',
    priceGold: 60000,
    description:
      'The drum of the dōjō is struck once at first light, and never again that day. Students counted the echoes; the ones who stayed learned to hear the silence after. One true strike carries further than a hundred nervous ones. “Stop counting. Just attack.” — The Reader',
  },
  {
    itemCode: 'BUSHIDO_ZANSHIN_BLADE',
    name: 'Zanshin Blade',
    priceGold: 90000,
    description:
      'The blade was never seen leaving its sheath, yet every cut was already finished. Its bearer trained one thing only: the moment after the strike, when lesser hands relax. Awareness that outlives the action — that is the whole art. “The still hand strikes first.” — The Reader',
  },
  {
    itemCode: 'BUSHIDO_MUSHIN_KEYS',
    name: 'Mushin Keys',
    priceGold: 120000,
    description:
      'A swordsman who traded his blade for keys kept one habit: he never pressed in anger, and never pressed twice. Among a hundred keys there is always one that matters, and the empty mind finds it before the counting mind has begun. “Stillness is speed.” — The Reader',
  },
];

async function main() {
  console.log(`=== BUSHIDŌ Hattı Seed ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) throw new Error('GOLD item yok');
  const fireMaster = await prisma.item.findUnique({ where: { itemCode: 'FIRE_MASTER' } });
  const gameId = fireMaster?.gameId ?? null;


  for (const def of BUSHIDO_ITEMS) {
    console.log(`${def.itemCode} — ${def.priceGold.toLocaleString()} Gold`);
    if (DRY_RUN) continue;

    // 1) Item (lore description'da; effect config YOK — kozmetik).
    const item = await prisma.item.upsert({
      where: { itemCode: def.itemCode },
      update: { name: def.name, description: def.description },
      create: {
        itemCode: def.itemCode,
        name: def.name,
        imageUrl: '',
        description: def.description,
        status: 'ACTIVE',
        consumable: false,
        gameId: gameId ?? undefined,
      },
    });

    // 2) ITEM/GOLD pair (createStoreItem proxy'sinin auto-create deseni).
    let pair = await prisma.techNetwork.findFirst({
      where: { baseItemId: item.id, quoteAsset: 'ITEM' },
    });
    if (!pair) {
      pair = await prisma.techNetwork.create({
        data: {
          baseItemId: item.id,
          quoteAsset: 'ITEM',
          quoteItemId: gold.id,
          status: 'ACTIVE',
          minQuantity: 1,
          pricePrecision: 2,
          volume24h: 0,
          priceChange24h: 0,
        },
      });
      console.log(`  pair oluşturuldu: ${pair.id}`);
    }

    console.log(`  ${RESMI_ROZET} @ ${def.priceGold} GOLD (sabit fiyat; emir kurulmaz)`);
  }

  console.log('\n=== Bitti ===');
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async e => {
    console.error('SEED HATASI:', e.message);
    await prisma.$disconnect();
    process.exit(1);
  });
