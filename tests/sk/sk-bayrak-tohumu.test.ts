/**
 * BAYRAK TOHUMU AÇILIŞTA (DENETIM-M1D-E2E-2026-09-28 §B4)
 *
 * Yeni DB'de `SK_TERMINAL_ENABLED` satırı yoktu: `seedPhaseFlags`in tek
 * çağıranı elle koşan betikti. Artık `server.ts` her açılışta
 * `acilistaBayraklariTohumla` çağırır. Bu süit ölçer:
 *   T1 — boş tabloda her faz bayrağı KAPALI doğar (SK_TERMINAL_ENABLED dâhil).
 *   T2 — var olan satıra dokunulmaz: açık bayrak açık, `allowUserIds` yerinde.
 *   T3 — idempotent: ikinci koşu 0 satır yaratır.
 *   T4 — DB hatasında fırlatmaz, null döner (açılış durmaz).
 *   T5 — `server.ts` tetiği gerçekten çağırıyor.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { acilistaBayraklariTohumla, PHASE_FLAG_SEED } from '../../src/features/configuration/feature-flag.service';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
});

beforeEach(async () => {
  await prisma.featureFlag.deleteMany({});
});

afterAll(async () => {
  await prisma.featureFlag.deleteMany({});
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('bayrak tohumu açılışta', () => {
  it('T1 boş tabloda her faz bayrağı kapalı doğar', async () => {
    const created = await acilistaBayraklariTohumla();
    expect(created).toBe(PHASE_FLAG_SEED.length);
    const rows = await prisma.featureFlag.findMany();
    expect(rows).toHaveLength(PHASE_FLAG_SEED.length);
    expect(rows.every((r) => r.enabled === false)).toBe(true);
    const terminal = rows.find((r) => r.key === SK_TERMINAL_BAYRAGI);
    expect(terminal).toMatchObject({ enabled: false, rolloutPercent: 100, payload: null });
  });

  it('T2 var olan satıra dokunulmaz (açık kalır, allowUserIds yerinde)', async () => {
    await prisma.featureFlag.create({
      data: { key: SK_TERMINAL_BAYRAGI, enabled: true, rolloutPercent: 7, payload: { allowUserIds: ['u1'] }, description: 'elle' },
    });
    await acilistaBayraklariTohumla();
    const row = await prisma.featureFlag.findUnique({ where: { key: SK_TERMINAL_BAYRAGI } });
    expect(row).toMatchObject({ enabled: true, rolloutPercent: 7, payload: { allowUserIds: ['u1'] }, description: 'elle' });
  });

  it('T3 idempotent: ikinci koşu 0', async () => {
    expect(await acilistaBayraklariTohumla()).toBe(PHASE_FLAG_SEED.length);
    expect(await acilistaBayraklariTohumla()).toBe(0);
    expect(await prisma.featureFlag.count()).toBe(PHASE_FLAG_SEED.length);
  });

  it('T4 DB hatasında fırlatmaz, null döner', async () => {
    const casus = jest.spyOn(prisma.featureFlag, 'findUnique').mockRejectedValueOnce(new Error('db down'));
    await expect(acilistaBayraklariTohumla()).resolves.toBeNull();
    casus.mockRestore();
  });

  it('T5 server.ts açılışta tetiği çağırır', () => {
    const kod = readFileSync(join(__dirname, '../../src/server.ts'), 'utf8');
    expect(kod).toMatch(/import\('\.\/features\/configuration\/feature-flag\.service'\)\s*\.then\(m => m\.acilistaBayraklariTohumla\(\)\)/);
  });
});
