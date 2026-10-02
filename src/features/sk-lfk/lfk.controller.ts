/**
 * sk-lfk denetleyicileri (M4 · S5-a). Kural `laser-replay.rules.ts` +
 * `focus.rules.ts` (+ `sk-arena/lfa.rules.ts`), yazma `lfk.service.ts`,
 * terminal köprüsü `lfk.odak-koprusu.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { terminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { LASER_LEDGER_LIMITS } from './laser-replay.rules';
import { FOCUS_DURATIONS_S } from './focus.rules';
import { varsayilanKopru } from './lfk.odak-koprusu';
import {
  DENEME_DESENI,
  ben,
  esyaDemirci,
  esyaDemirciDefteri,
  esyaTak,
  laserBasla,
  laserBitir,
  odakBasla,
  odakDurumu,
  odakErkenBitir,
  odakGucu,
} from './lfk.service';

const zaman = z.number({ invalid_type_error: 'times must be numbers' }).finite().nonnegative();

export const laserBitisSchema = z.object({
  body: z.object({
    runId: z.string().min(1, 'runId is required'),
    hits: z.array(z.object({ i: z.number().int().nonnegative(), tMs: zaman })).max(LASER_LEDGER_LIMITS.hits),
    misses: z.array(zaman).max(LASER_LEDGER_LIMITS.misses),
    powers: z.array(z.object({ itemId: z.string().min(1), tMs: zaman })).max(LASER_LEDGER_LIMITS.powers).optional(),
    endedMs: zaman,
  }),
});

export const odakBaslatSchema = z.object({
  body: z.object({
    durationS: z.number().refine((d) => FOCUS_DURATIONS_S.includes(d), { message: `durationS must be one of ${FOCUS_DURATIONS_S.join(', ')}` }),
    market: z.enum(['BTC', 'ETH', 'SOL', 'JUP'], { invalid_type_error: 'market must be BTC, ETH, SOL or JUP' }),
    clientKey: z.string().min(8).max(64).optional(),
  }),
});

export const odakGucuSchema = z.object({ body: z.object({ itemId: z.string().min(1, 'itemId is required') }) });

export const esyaTakSchema = z.object({ body: z.object({ equipped: z.boolean().optional() }) });

/** S5-a′: `+` / reforge — `attemptId` isteğe bağlı (verilirse ağ tekrarı ikinci bedel kesmez). */
export const esyaDemirciSchema = z.object({
  body: z
    .object({ attemptId: z.string().regex(DENEME_DESENI, 'attemptId must be 8 to 64 letters, digits, - or _').optional() })
    .optional(),
});

const kaynak = terminalFiyatKaynagi();
const kopru = varsayilanKopru(kaynak);

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/**
 * Merkezi hata katmanı `details`ı gövdeye koymaz (iç ayrıntı sızmasın diye).
 * Terminal emsali (`terminal.controller.ts` ACIK_AYRINTILI): yalnız bu
 * modülün kendi ürettiği, iç bilgi taşımayan kodların ayrıntısı eklenir —
 * VOID nedeni (istemci "koşu doğrulanamadı" satırını yazar) ve demirci
 * kilidinin koşulu/fiyatı (ekranda kilit + koşul yazılı).
 */
const ACIK_AYRINTILI = new Set([
  'LASER_REPLAY_MISMATCH',
  'RUN_EXPIRED',
  'LOADOUT_FULL',
  'NO_BATTERY',
  'NO_FUNDS',
  'MARKET_OFFLINE',
  'FOCUS_OPEN',
  // S5-a′ demirci: bedel / tavan / kimlik çakışması (iç bilgi yok).
  'NO_GOLD',
  'MAX_PLUS',
  'ATTEMPT_ID_REUSED',
]);

type Isleyici = (req: AuthRequest, res: Response) => Promise<void>;
const sar = (f: Isleyici) => async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await f(req, res);
  } catch (error) {
    if (error instanceof HttpError && error.code && ACIK_AYRINTILI.has(error.code) && error.details) {
      res.status(error.statusCode).json({ status: 'error', message: error.message, code: error.code, details: error.details });
      return;
    }
    next(error);
  }
};

export const lfkBenHandler = sar(async (req, res) => {
  res.json({ data: await ben(uidOf(req)) });
});

export const laserBaslaHandler = sar(async (req, res) => {
  const r = await laserBasla(uidOf(req));
  res.status(r.resumed ? 200 : 201).json({ data: r });
});

export const laserBitirHandler = sar(async (req, res) => {
  res.json({ data: await laserBitir(uidOf(req), req.body) });
});

export const odakBaslaHandler = sar(async (req, res) => {
  const r = await odakBasla(uidOf(req), req.body, kaynak);
  // S5-a′ (ekleme): `streak` yalnız yeni seansta dolu (tek Daily Streak; prototip `startFocus` → `markStreak`).
  res.status(r.yeni ? 201 : 200).json({ data: { ...r.dto, streak: r.streak } });
});

export const odakDurumHandler = sar(async (req, res) => {
  res.json({ data: await odakDurumu(uidOf(req), req.params.id, kopru) });
});

export const odakErkenBitirHandler = sar(async (req, res) => {
  res.json({ data: await odakErkenBitir(uidOf(req), req.params.id, kopru) });
});

export const odakGucuHandler = sar(async (req, res) => {
  res.json({ data: await odakGucu(uidOf(req), req.params.id, req.body.itemId) });
});

export const esyaTakHandler = sar(async (req, res) => {
  res.json({ data: await esyaTak(uidOf(req), req.params.id, req.body?.equipped ?? true) });
});

export const esyaPlusHandler = sar(async (req, res) => {
  const r = await esyaDemirci(uidOf(req), req.params.id, 'plus', { attemptId: req.body?.attemptId });
  res.status(r.yeni ? 201 : 200).json({ data: r.sonuc });
});

export const esyaReforgeHandler = sar(async (req, res) => {
  const r = await esyaDemirci(uidOf(req), req.params.id, 'reforge', { attemptId: req.body?.attemptId });
  res.status(r.yeni ? 201 : 200).json({ data: r.sonuc });
});

export const esyaDemirciDefteriHandler = sar(async (req, res) => {
  res.json({ data: await esyaDemirciDefteri(uidOf(req), req.params.id) });
});
