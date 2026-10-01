/**
 * Experiment servisi — FAZ-0 A/B altyapısı.
 *
 * Atama DETERMİNİSTİK: hash(userId + salt) % 100 → ağırlık aralığına düşen
 * varyant. Aynı kullanıcı + aynı deney = her zaman aynı varyant (cihazlar
 * arası tutarlı, flap yok). Atama ilk okumada UserExperiment'e persist
 * edilir → deney durdurulsa bile tarihsel atama kaydı kalır (analiz).
 *
 * Governance (master plan §6): deney DRAFT doğar; RUNNING'e geçiş admin
 * onayı. Varyant ağırlıkları toplamı 100 olmalı.
 */

import { createHash } from 'crypto';
import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { ensurePermission } from '../../core/services/permission.service';

export function assignmentBucket(userId: string, salt: string): number {
  const digest = createHash('sha256').update(`${userId}:${salt}`).digest();
  return digest.readUInt32BE(0) % 100;
}

/** RUNNING deneyler için kullanıcının varyant atamaları (persist'li). */
export async function getAssignmentsForUser(
  userId: string,
): Promise<Record<string, string>> {
  const experiments = await prisma.experiment.findMany({
    where: { status: 'RUNNING' },
    include: { variants: { orderBy: { key: 'asc' } } },
  });
  if (experiments.length === 0) return {};

  const existing = await prisma.userExperiment.findMany({
    where: { userId, experimentId: { in: experiments.map(e => e.id) } },
  });
  const byExperiment = new Map(existing.map(a => [a.experimentId, a.variantKey]));

  const out: Record<string, string> = {};
  for (const exp of experiments) {
    let variantKey = byExperiment.get(exp.id);
    if (!variantKey) {
      variantKey = pickVariant(userId, exp.salt, exp.variants);
      if (!variantKey) continue; // varyantsız deney — atla
      try {
        await prisma.userExperiment.create({
          data: { userId, experimentId: exp.id, variantKey },
        });
      } catch {
        // @@unique yarışı: eş zamanlı iki istek — mevcut kaydı oku
        const raced = await prisma.userExperiment.findUnique({
          where: { userId_experimentId: { userId, experimentId: exp.id } },
        });
        variantKey = raced?.variantKey ?? variantKey;
      }
    }
    out[exp.key] = variantKey;
  }
  return out;
}

function pickVariant(
  userId: string,
  salt: string,
  variants: Array<{ key: string; weight: number }>,
): string | undefined {
  if (variants.length === 0) return undefined;
  const bucket = assignmentBucket(userId, salt);
  let cumulative = 0;
  for (const v of variants) {
    cumulative += v.weight;
    if (bucket < cumulative) return v.key;
  }
  return variants[variants.length - 1].key;
}

// ── Admin ───────────────────────────────────────────────────────────────────

export async function upsertExperiment(cmd: {
  key: string;
  variants: Array<{ key: string; weight: number }>;
}) {
  ensurePermission('experiment/WRITE', { allowRoles: ['ADMIN'] });
  const total = cmd.variants.reduce((s, v) => s + v.weight, 0);
  if (total !== 100) {
    throw new HttpError(400, `Variant weights must sum to 100 (got ${total})`);
  }
  // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
  await prisma.experiment.createMany({ data: { key: cmd.key }, skipDuplicates: true });
  const experiment = await prisma.experiment.findUniqueOrThrow({ where: { key: cmd.key } });
  // Varyant setini senkronla (DRAFT'ta serbest; RUNNING'de değişiklik yasak)
  if (experiment.status !== 'DRAFT') {
    throw new HttpError(409, 'Variants can only be edited while experiment is DRAFT');
  }
  await prisma.experimentVariant.deleteMany({ where: { experimentId: experiment.id } });
  await prisma.experimentVariant.createMany({
    data: cmd.variants.map(v => ({ experimentId: experiment.id, key: v.key, weight: v.weight })),
  });
  logger.info('experiment.upserted', { key: cmd.key, variants: cmd.variants.length });
  return prisma.experiment.findUnique({
    where: { id: experiment.id },
    include: { variants: true },
  });
}

export async function setExperimentStatus(key: string, status: 'RUNNING' | 'STOPPED') {
  ensurePermission('experiment/WRITE', { allowRoles: ['ADMIN'] });
  const experiment = await prisma.experiment.findUnique({
    where: { key },
    include: { variants: true },
  });
  if (!experiment) throw new HttpError(404, 'Experiment not found');
  if (status === 'RUNNING' && experiment.variants.length === 0) {
    throw new HttpError(409, 'Cannot start an experiment without variants');
  }
  const updated = await prisma.experiment.update({ where: { key }, data: { status } });
  logger.info('experiment.status', { key, status });
  return updated;
}
