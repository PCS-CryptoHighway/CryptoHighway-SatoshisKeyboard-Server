import {
  DeploymentSource,
  ActiveMissionCloseReason,
  MissionMode,
  DeploymentSide,
} from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';
import { normalizeInboundSide } from '../sanitize-side';

export const createPositionCommandSchema = z
  .object({
    orderId: z.string().min(1, 'Order ID is required'),
    symbol: z
      .string()
      .min(1, 'Symbol is required')
      .transform(s => s.toUpperCase().trim()),
    side: z.nativeEnum(DeploymentSide),
    // 2026-05-11 — Cap 1000 → 11011 (Primal Ancient keyboard leverage).
    // Tier sistemiyle lock-step: max keyboard level 11010 → leverage 11011x.
    powerMultiplier: z.number().int().min(1).max(11011),
    // 2026-05-11 — Keyboard snapshot. Cap'lenmemiş gerçek level; display
    // tier/level'i buradan derive eder. Legacy pozisyonlarda null kalır.
    keyboardLevel: z.number().int().min(0).nullable().optional(),
    mode: z.literal(MissionMode.MARKET),
    baseEnergy: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'baseEnergy must be a positive number',
      })
      .transform(v => new Decimal(v)),
    fee: z.number().int().min(0).max(1000),
    deploymentIndex: z
      .string()
      .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
        message: 'deploymentIndex must be a positive number',
      })
      .transform(val => new Decimal(val)),
    userId: z.string().min(1, 'User ID is required'),
    source: z.nativeEnum(DeploymentSource).default(DeploymentSource.MARKETPLACE),
  })
  .strict()
  .transform(cmd => ({
    ...cmd,
    energyP1x: cmd.baseEnergy.mul(cmd.powerMultiplier),
  }));

export const closePositionCommandSchema = z.object({
  positionId: z.string().min(1, 'Position ID is required'),
  closePrice: z
    .string()
    .refine(val => !isNaN(Number(val)) && Number(val) > 0, {
      message: 'closePrice must be a positive number',
    })
    .optional()
    .transform(val => (val ? new Decimal(val) : undefined)),
  closeReason: z.nativeEnum(ActiveMissionCloseReason),
  userId: z.string().min(1, 'User ID is required'),
});

export const closeAllActiveMissionsSchema = z.object({
  // GİRİŞ SINIRI — close-all da her iki dağarcığı kabul eder:
  // 'LONG'/'SHORT' → doğru semantiğe normalize, ham enum passthrough.
  // Önceden çıplak `nativeEnum` idi → 'LONG'/'SHORT' gönderen istemci 400
  // alıyordu; App Review'un çalıştıracağı "yeni iOS + eski backend"
  // penceresini kıran şey buydu. Bugün sahadaki istemci ham enum gönderdiği
  // için passthrough dalı davranışı DEĞİŞTİRMEZ.
  side: z.preprocess(normalizeInboundSide, z.nativeEnum(DeploymentSide).optional()),
});
