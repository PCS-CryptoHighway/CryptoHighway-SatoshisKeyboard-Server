/**
 * TEMPEST HATTI — Ryu Etkisi ikinci kimlik hattı (doktrin ikilisinin ÖFKE yüzü).
 *
 *   DRY_RUN=1 npx tsx scripts/seed-tempest-line.ts
 *   npx tsx scripts/seed-tempest-line.ts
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

const TEMPEST_ITEMS: {
  itemCode: string;
  name: string;
  priceGold: number;
  description: string;
}[] = [
  {
    itemCode: 'TEMPEST_DENKO_COIL',
    name: 'Denkō Coil',
    priceGold: 25000,
    description:
      'The coil does not store the lightning — it refuses to let it leave. Every loop is one more refusal, and the current grows angrier and cleaner with each turn. Momentum is not found; it is wound. “Don’t measure the storm. Be the storm.” — The Reader',
  },
  {
    itemCode: 'TEMPEST_SUSANOO_BANNER',
    name: 'Susanoo Banner',
    priceGold: 40000,
    description:
      'The banner was planted in the eye of the storm by someone who refused to describe the weather. It has never stopped moving, and it has never come down. Courage is a flag that does not check the forecast. “Counting builds walls. Fury breaks them.” — The Reader',
  },
  {
    itemCode: 'TEMPEST_KAMINARI_DRUM',
    name: 'Kaminari Drum',
    priceGold: 60000,
    description:
      'Where the dōjō drum is struck once, the thunder drum answers by itself — again and again, for as long as the storm insists. Do not count the strikes. Become the rhythm that makes counting impossible. “Stop counting. Just attack.” — The Reader',
  },
  {
    itemCode: 'TEMPEST_RAIKO_FANG',
    name: 'Raikō Fang',
    priceGold: 90000,
    description:
      'A blade broken and reforged by lightning keeps the fracture as its edge. It does not cut in straight lines, because limits are never broken in straight lines. Strike where the wall believes it is thickest. “Numbers are limits. You are not a number.” — The Reader',
  },
  {
    itemCode: 'TEMPEST_ARASHI_KEYS',
    name: 'Arashi Keys',
    priceGold: 120000,
    description:
      'A hundred keys under a storm-dark deck, and one struck purple with fury. Its bearer typed through the thunder without once looking up — the storm outside was never louder than the focus inside. “If you count, you can’t break your limits.” — The Reader',
  },
];

async function main() {
  console.log(`=== TEMPEST Hattı Seed ${DRY_RUN ? '(DRY RUN)' : ''} ===\n`);

  const gold = await prisma.item.findUnique({ where: { itemCode: 'GOLD' } });
  if (!gold) throw new Error('GOLD item yok');
  const fireMaster = await prisma.item.findUnique({ where: { itemCode: 'FIRE_MASTER' } });
  const gameId = fireMaster?.gameId ?? null;


  for (const def of TEMPEST_ITEMS) {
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
