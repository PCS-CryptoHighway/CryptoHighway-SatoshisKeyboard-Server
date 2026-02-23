import prisma from '../../src/core/config/db';
import { truncatePublicTables } from './databaseReset';

async function main() {
  await truncatePublicTables();
  await prisma.$disconnect();
}

main().catch(async error => {
  // eslint-disable-next-line no-console
  console.error(error);
  await prisma.$disconnect().catch(() => undefined);
  process.exit(1);
});
