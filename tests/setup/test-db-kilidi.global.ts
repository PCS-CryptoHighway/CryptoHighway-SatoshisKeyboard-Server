/** jest `globalSetup` — worker'lar doğmadan ÖNCE tek kez: hedef test DB değilse koşu hiç başlamaz. */
import { testDbKilidi } from '../utils/test-db-kilidi';

export default async function (): Promise<void> {
  const { host, db } = testDbKilidi();
  // eslint-disable-next-line no-console
  console.log(`[test-db-kilidi] hedef ${db} @ ${host} — test veritabanı ✓`);
}
