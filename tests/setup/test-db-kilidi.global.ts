/** jest `globalSetup` — worker'lar doğmadan ÖNCE tek kez: hedef test DB değilse koşu hiç başlamaz. */
import * as path from 'path';
import { testDbKilidi } from '../utils/test-db-kilidi';
import { tekNodeModules } from '../utils/tek-node-modules';

export default async function (): Promise<void> {
  // X72: başka ağaca giden `node_modules/node_modules` Prisma'yı ikiye böler (tests/utils/tek-node-modules.ts).
  tekNodeModules(path.resolve(__dirname, '../..'));
  const { host, db } = testDbKilidi();
  // eslint-disable-next-line no-console
  console.log(`[test-db-kilidi] hedef ${db} @ ${host} — test veritabanı ✓`);
}
