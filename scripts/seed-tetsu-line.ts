/**
 * TETSU HATTI — Ryu Etkisi ikinci kimlik hattı (KURAL #1: IT IS GOING TO HURT MORE (demir/örs)).
 *
 *   DRY_RUN=1 npx tsx scripts/seed-tetsu-line.ts
 *   npx tsx scripts/seed-tetsu-line.ts
 *
 * Bushidō = sükûnet ("Stillness is speed."), TEMPEST = fırtına
 * ("STOP COUNTING / JUST ATTACK" — Omegatsu mantrasının kendisi).
 * Aynı guardrail'ler: kozmetik-only (stat yolu bağlı DEĞİL), fiyat
 * deterministik + önden görünür, kıtlık iddiası yok. Satış CARAVAN · OFFICIAL'da
 * (h.50; sabit Gold = sink). Idempotent: yalnız item + ITEM/GOLD pair'ini kurar.
 */

import prisma from '../src/core/config/db';
import { RESMI_ROZET } from '../src/features/caravan/official/caravan-official.katalog';

const DRY_RUN = process.env.DRY_RUN === '1';
// Satış: CARAVAN · OFFICIAL (h.50) — sabit Gold fiyatı, emir defteri yok.
// `priceGold` kanondur; `caravan-official.katalog.ts` DOKTRIN_FIYATLARI onunla
// birebir olmak zorunda (nöbet: tests/caravan/caravan-official.test.ts).

const TETSU_ITEMS: {
  itemCode: string;
  name: string;
  priceGold: number;
  description: string;
}[] = [
  {
    itemCode: 'TETSU_ANVIL',
    name: 'Tetsu Anvil',
    priceGold: 25000,
    description:
      'The anvil has been struck more times than any blade it shaped, and it has never once moved. It does not endure the hammer — it receives it. Every strike that was supposed to break it made it the center of the forge. “It is going to hurt more.” — The Reader',
  },
  {
    itemCode: 'TETSU_HAMMER',
    name: 'Kaji Hammer',
    priceGold: 40000,
    description:
      'The smith who owned this hammer never counted the strikes, only the mornings. The ones who ran from the burn came back to find their iron cold and their rhythm gone. “Run from the pain, lose the tempo.” — The Reader',
  },
  {
    itemCode: 'TETSU_CHAIN',
    name: 'Kusari Weight',
    priceGold: 60000,
    description:
      'Students asked to put the weight down when it began to hurt. The master added a link instead. Years later they could not remember the pain — only that everything else had become light. “Middle of the cycle. Track the pain.” — The Reader',
  },
  {
    itemCode: 'TETSU_BRAND',
    name: 'Yakiin Brand',
    priceGold: 90000,
    description:
      'The brand does not ask whether you are ready. It asks the only question that matters, and it asks it in fire. The mark it leaves is not a scar — it is a signature. “Ask again: HOW? Then strike.” — The Reader',
  },
  {
    itemCode: 'TETSU_CORE',
    name: 'Tanren Core',
    priceGold: 120000,
    description:
      'Folded a thousand times, cooled a thousand and one. The core remembers every strike as strength and every burn as shape. What is forged cannot unlearn the fire. “It is going to hurt more — and you will hold.” — The Reader',
  },
];

async function main() {
  console.log(`=== TETSU Hattı Seed ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) throw new Error('GOLD item yok');
  const fireMaster = await prisma.item.findUnique({ where: { itemCode: 'FIRE_MASTER' } });
  const gameId = fireMaster?.gameId ?? null;


  for (const def of TETSU_ITEMS) {
    console.log(`${def.itemCode} — ${def.priceGold.toLocaleString()} Gold`);
    if (DRY_RUN) continue;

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
