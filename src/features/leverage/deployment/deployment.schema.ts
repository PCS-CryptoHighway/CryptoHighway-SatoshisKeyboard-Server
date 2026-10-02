import { DeploymentSource, DeploymentType, MissionMode, DeploymentSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import z from 'zod';
import { normalizeInboundSide } from '../sanitize-side';

export const createOrderRequestSchema = z
  .object({
    body: z
      .object({
        symbol: z
          .string()
          .min(1, 'Symbol is required')
          .transform(s => s.toUpperCase().trim()),
        // GİRİŞ SINIRI — sözlük TEK kaynaktan (`../sanitize-side.ts`):
        //   'LONG'  → REINFORCE (= current−entry, yükselişten kazanır)
        //   'SHORT' → ATTACK    (= entry−current, düşüşten kazanır)
        //   ham enum ATTACK/REINFORCE → passthrough (bugün sahadaki iOS,
        //   admin script ve mission servisi DB değerini kasten gönderir).
        //
        // Bugün sahadaki hiçbir istemci 'LONG'/'SHORT' GÖNDERMİYOR (gövde
        // `.strict()`, iOS ham enum yolluyor) → bu satır tek başına deploy
        // edilse bugünkü davranış BİT-BİREBİR aynı kalır. Yeni istemci de
        // ham enum gönderir: aynı gövde eski ve yeni backend'de aynı satırı
        // üretir (App Review penceresi kapalı).
        side: z.preprocess(normalizeInboundSide, z.nativeEnum(DeploymentSide)),
        type: z.nativeEnum(DeploymentType),

        // Not: optional, ama boş string gelirse invalid olsun
        price: z.preprocess(v => (v === '' ? undefined : v), z.coerce.string().optional()),

        mode: z.literal(MissionMode.MARKET), // TODO: Add additional mission modes

        baseEnergy: z.coerce.string().refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
          message: 'Margin must be greater than 0',
        }),

        // S1-h30 (2026-10-01) — LongShortSheet trailing alanı, YALNIZ EKLEME.
        // Gönderilmezse bugünkü gövde bit-birebir aynı satırı üretir. Aralık
        // (0, 100) kuralda denetlenir (422 `TRIGGER_INVALID {field:'trailPct'}`);
        // burada yalnız "sayı mı" sorulur. null/'' = trailing yok.
        trailPct: z.preprocess(
          v => (v === '' || v === null ? undefined : v),
          z.coerce.number().finite().optional(),
        ),
      })
      .strict(),
  })
  .superRefine(({ body }, ctx) => {
    const { type, price } = body;

    if (type === 'LIMIT' && (price == null || String(price).trim() === '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price is required for LIMIT orders',
        path: ['body', 'price'],
      });
    }

    if (type === 'MARKET' && price != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price must not be provided for MARKET orders',
        path: ['body', 'price'],
      });
    }
  });

/** ---------- COMMAND ---------- */
export const createOrderCommandSchema = z
  .object({
    symbol: z
      .string()
      .min(1)
      .transform(s => s.toUpperCase().trim()),
    side: z.nativeEnum(DeploymentSide),
    type: z.nativeEnum(DeploymentType),
    mode: z.nativeEnum(MissionMode),

    price: z
      .preprocess(v => (v === '' ? undefined : v), z.string().optional())
      .refine(v => v === undefined || (!Number.isNaN(Number(v)) && Number(v) > 0), {
        message: 'Price must be a positive number',
      })
      .transform(v => (v ? new Decimal(v) : undefined)),

    baseEnergy: z
      .string()
      .refine(v => !Number.isNaN(Number(v)) && Number(v) > 0, {
        message: 'Margin must be a positive number',
      })
      .transform(v => new Decimal(v)),

    powerMultiplier: z.number().int().min(1),

    userId: z.string().min(1),
    source: z.nativeEnum(DeploymentSource),

    // SÖZLÜK İŞARETİ — emri açan istemcinin side dağarcığı. GÖVDEDEN gelmez;
    // controller `X-Side-Semantics` BAŞLIĞINDAN türetip komuta koyar
    // (`sideSemanticsFromHeader`). Buradan doğrudan `Deployment.sideSemantics`
    // kolonuna yazılır ve LIMIT dolum yönünü belirler.
    //
    // Belirtilmezse `undefined` → Prisma alanı hiç yazmaz → kolon NULL → V1.
    // Sunucu-içi çağıranlar (mission.service) bunu hiç göndermez ⇒ davranışları
    // bit-birebir korunur.
    sideSemantics: z.enum(['V1', 'V2']).optional(),

    // S1-h30 — trailing yüzdesi (yalnız SK_1 pazarında; CH_13'te 422).
    trailPct: z.number().finite().nullable().optional(),
  })
  .superRefine((cmd, ctx) => {
    if (cmd.type === 'LIMIT' && !cmd.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price required for LIMIT orders',
        path: ['price'],
      });
    }
    if (cmd.type === 'MARKET' && cmd.price) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Price not allowed for MARKET orders',
        path: ['price'],
      });
    }
  })
  .transform(cmd => ({
    ...cmd,
    energyP1x: cmd.baseEnergy.mul(cmd.powerMultiplier),
  }));

// editOrder schemas removed — SL/TP no longer supported
