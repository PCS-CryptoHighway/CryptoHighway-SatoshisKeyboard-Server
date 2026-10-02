/**
 * `/sk/terminal/*` istek şemaları (Zod; M1-D S1-b.2, not §4.2).
 * Biçim hatası 400 (validator). Anlam hatası (tetik yönü) serviste 422
 * `TRIGGER_INVALID {field}` — çünkü o, canlı fiyata göre ölçülür.
 */
import { z } from 'zod';

import { TERMINAL_MODLARI, TERMINAL_PAZARLARI, TERMINAL_TARAFLARI } from './terminal.rules';

const pazar = z.enum(TERMINAL_PAZARLARI as unknown as [string, ...string[]], {
  invalid_type_error: 'marketId must be BTC, ETH, SOL or JUP',
});
const taraf = z.enum(TERMINAL_TARAFLARI, { invalid_type_error: 'side must be long or short' });
const mod = z.enum(TERMINAL_MODLARI, { invalid_type_error: 'mode must be fun or ranked' });
/** Teminat sanal $; en az bir cent, üst sınır bakiye (serviste 402). */
const teminat = z.number().finite().min(0.01).max(1e12);
const seviye = z.number().finite().positive().nullable().optional();
const anahtar = z.string().trim().min(8).max(100);

export const kotasyonSchema = z.object({
  body: z.object({ marketId: pazar, side: taraf, margin: teminat, mode: mod }),
});

export const acilisSchema = z.object({
  body: z.object({
    marketId: pazar,
    side: taraf,
    margin: teminat,
    mode: mod,
    tp: seviye,
    sl: seviye,
    trailPct: z.number().finite().nullable().optional(),
    clientKey: anahtar,
    /** M4 · S5-c: maç pozisyonu (düello / royale / odak) — teminat cüzdandan değil maç bankrolundan. */
    matchId: z.string().min(1).max(64).optional(),
  }),
});

/** `null` = kaldır · alan yok = dokunma. */
export const tetikSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z
    .object({
      tp: z.number().finite().nullable().optional(),
      sl: z.number().finite().nullable().optional(),
      trailPct: z.number().finite().nullable().optional(),
    })
    .refine((b) => b.tp !== undefined || b.sl !== undefined || b.trailPct !== undefined, {
      message: 'at least one of tp, sl, trailPct is required',
    }),
});

export const kapanisSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  body: z.object({ clientKey: anahtar }),
});

export const islemlerSchema = z.object({
  query: z.object({
    cursor: z.string().uuid().optional(),
    limit: z.coerce.number().int().min(1).max(50).optional(),
  }),
});

// ── S2-b' (2026-10-01) ─────────────────────────────────────────────────────
/** Tahta gizliliği: alan yok = dokunma; en az biri gerekli. */
export const gizlilikSchema = z.object({
  body: z
    .object({ hideLive: z.boolean().optional(), blockCopy: z.boolean().optional() })
    .strict()
    .refine((b) => b.hideLive !== undefined || b.blockCopy !== undefined, {
      message: 'at least one of hideLive, blockCopy is required',
    }),
});

/** Tahtadan kopya: hedef oyuncunun kimliği (yol parametresi). */
export const kopyaSchema = z.object({
  params: z.object({ userId: z.string().trim().min(1).max(128) }),
});

export type KotasyonGovdesi = z.infer<typeof kotasyonSchema>['body'];
export type GizlilikGovdesi = z.infer<typeof gizlilikSchema>['body'];
export type AcilisGovdesi = z.infer<typeof acilisSchema>['body'];
export type TetikGovdesi = z.infer<typeof tetikSchema>['body'];
