/**
 * TEMPEST HATTI — Ryu Etkisi ikinci kimlik hattı (doktrin ikilisinin ÖFKE yüzü).
 *
 *   DRY_RUN=1 npx tsx scripts/seed-tempest-line.ts
 *   npx tsx scripts/seed-tempest-line.ts
 *
 * Bushidō = sükûnet ("Stillness is speed."), TEMPEST = fırtına
 * ("STOP COUNTING / JUST ATTACK" — Omegatsu mantrasının kendisi).
 * Aynı guardrail'ler: kozmetik-only (stat yolu bağlı DEĞİL), fiyat
 * deterministik + önden görünür, kıtlık iddiası yok. Vendor Gold satışı = sink.
 * Idempotent: yalnız kendi pair'lerindeki vendor emirlerini tazeler.
 */

import prisma from '../src/core/config/db';
import { addUserItemByCode } from '../src/features/user/item/user.item.service';
import {
  createMarketDeployment,
  cancelMarketDeploymentBySystem,
} from '../src/features/marketplace/deployment/market.deployment.service';

const DRY_RUN = process.env.DRY_RUN === '1';
const VENDOR_ID = 'system_caravan_trader';
const STOCK_QTY = 3;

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

  const vendor = await prisma.user.findUnique({ where: { id: VENDOR_ID } });
  if (!vendor) throw new Error('Vendor hesabı yok — önce seed-vendor-liquidity');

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

    const stale = await prisma.marketDeployment.findMany({
      where: {
        userId: VENDOR_ID,
        techNetworkId: pair.id,
        status: { in: ['OPEN', 'PARTIAL'] },
      },
      select: { id: true },
    });
    for (const o of stale) await cancelMarketDeploymentBySystem(o.id);

    await prisma.$transaction(tx =>
      addUserItemByCode(tx, VENDOR_ID, def.itemCode, STOCK_QTY, 0, 'EARNED', 'UNKNOWN'),
    );
    await createMarketDeployment({
      userId: VENDOR_ID,
      techNetworkId: pair.id,
      side: 'SELL',
      type: 'LIMIT',
      quantity: STOCK_QTY,
      price: String(def.priceGold),
    });
    console.log(`  SELL ${STOCK_QTY} @ ${def.priceGold} GOLD ✓`);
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
