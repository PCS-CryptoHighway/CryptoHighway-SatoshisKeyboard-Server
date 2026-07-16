import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import {
  rolloutBucket,
  evaluateFlagsForUser,
} from '../../src/features/configuration/feature-flag.service';
import {
  assignmentBucket,
  getAssignmentsForUser,
} from '../../src/features/experiment/experiment.service';

/**
 * FAZ-0 flag rollout + experiment atama determinizmi.
 * Aynı kullanıcı → her çağrıda aynı sonuç (cihazlar arası tutarlılık, flap yok).
 */

const USER_A = 'faz0ExpUserAAAA0001';
const USER_IDS = Array.from({ length: 200 }, (_, i) => `faz0BulkUser${String(i).padStart(4, '0')}`);

beforeAll(async () => {
  await resetDatabase();
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('FAZ-0 rollout/assignment determinism', () => {
  it('rolloutBucket is deterministic and well-spread', () => {
    const first = rolloutBucket(USER_A, 'OFFERS_ENABLED');
    for (let i = 0; i < 10; i++) {
      expect(rolloutBucket(USER_A, 'OFFERS_ENABLED')).toBe(first);
    }
    // 200 kullanıcıda %50 rollout kabaca yarıyı seçmeli (30-70 bandı yeterli)
    const hits = USER_IDS.filter(u => rolloutBucket(u, 'OFFERS_ENABLED') < 50).length;
    expect(hits).toBeGreaterThan(60);
    expect(hits).toBeLessThan(140);
  });

  it('evaluateFlagsForUser honors enabled + rolloutPercent', async () => {
    await prisma.featureFlag.create({
      data: { key: 'TEST_FLAG_OFF', enabled: false, rolloutPercent: 100 },
    });
    await prisma.featureFlag.create({
      data: { key: 'TEST_FLAG_ON', enabled: true, rolloutPercent: 100 },
    });

    const flags = await evaluateFlagsForUser(USER_A);
    expect(flags.TEST_FLAG_OFF.enabled).toBe(false);
    expect(flags.TEST_FLAG_ON.enabled).toBe(true);
  });

  it('experiment assignment is deterministic and persisted', async () => {
    const exp = await prisma.experiment.create({
      data: {
        key: 'test_exp',
        status: 'RUNNING',
        salt: 'fixed-salt-for-test',
        variants: {
          create: [
            { key: 'control', weight: 50 },
            { key: 'treatment', weight: 50 },
          ],
        },
      },
    });

    const first = await getAssignmentsForUser(USER_A);
    expect(['control', 'treatment']).toContain(first.test_exp);

    // Tekrar çağrı: aynı varyant (persist edilmiş atamadan)
    const second = await getAssignmentsForUser(USER_A);
    expect(second.test_exp).toBe(first.test_exp);

    const persisted = await prisma.userExperiment.findUnique({
      where: { userId_experimentId: { userId: USER_A, experimentId: exp.id } },
    });
    expect(persisted?.variantKey).toBe(first.test_exp);

    // Hash bucket ile tutarlılık: bucket<50 → control
    const bucket = assignmentBucket(USER_A, 'fixed-salt-for-test');
    expect(first.test_exp).toBe(bucket < 50 ? 'control' : 'treatment');
  });
});
