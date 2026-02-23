import { resetTestDatabase } from './databaseReset';

export async function resetDatabase() {
  await resetTestDatabase();
}
