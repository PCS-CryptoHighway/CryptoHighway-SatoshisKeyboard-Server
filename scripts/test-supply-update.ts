import { updateItemSupply } from '../src/jobs/update-item-supply.job';
import prisma from '../src/core/config/db';
import logger from '../src/core/config/logger';

async function main() {
  console.log('🔄 Starting Supply Update Test...');
  try {
    const result = await updateItemSupply(true);
    console.log('✅ Supply Update Success:', result);

    // safe verification
    const items = await prisma.item.findMany({
      select: { itemCode: true, circulatingSupply: true, lastSupplyUpdateAt: true },
      take: 5,
    });
    console.table(
      items.map(i => ({
        ...i,
        circulatingSupply: i.circulatingSupply?.toString(), // Handle BigInt
      })),
    );
  } catch (e) {
    console.error('❌ Supply Update Failed:', e);
  } finally {
    await prisma.$disconnect();
  }
}

main();
