import { execSync } from 'child_process';
import prisma from '../../src/core/config/db';

const FULL_RESET_COMMAND = 'npm run test:prepare';
let hasRunFullReset = false;

const getResetMode = () => {
  // Default to light reset for speed; full reset can be enabled explicitly via env.
  const mode = (process.env.TEST_DB_RESET_MODE || 'light').toLowerCase();
  if (mode === 'full' || mode === 'light' || mode === 'hybrid') return mode;
  return 'hybrid';
};

const runFullReset = async () => {
  await prisma.$disconnect().catch(() => undefined);
  execSync(FULL_RESET_COMMAND, { stdio: 'inherit' });
  hasRunFullReset = true;
};

export const truncatePublicTables = async () => {
  const tableRows = await prisma.$queryRaw<Array<{ tablename: string }>>`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename <> '_prisma_migrations'
  `;

  if (!tableRows.length) return;

  const qualifiedTables = tableRows
    .map(row => `"public"."${row.tablename.replace(/"/g, '""')}"`)
    .join(', ');
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${qualifiedTables} RESTART IDENTITY CASCADE`);
};

export const resetTestDatabase = async () => {
  const mode = getResetMode();

  if (mode === 'full') {
    await runFullReset();
    return;
  }

  if (mode === 'hybrid' && !hasRunFullReset) {
    await runFullReset();
    return;
  }

  try {
    await truncatePublicTables();
  } catch {
    // If light reset fails (e.g. schema drift), recover with full reset.
    await runFullReset();
  }
};
