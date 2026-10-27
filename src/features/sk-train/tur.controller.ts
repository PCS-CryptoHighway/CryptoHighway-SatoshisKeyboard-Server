/**
 * `/sk/train` ders · sefer · tur denetleyicileri (TS-1, 2026-10-02) —
 * TRAIN-MIMARI-NOTU §3.4. Kural `tur.service.ts`te; burası yalnız HTTP'ye
 * çevirir. Cevap `{ data }` zarfı; dil `Accept-Language` (`req.locale`).
 * `TrainHatasi` istemciye açık bir `HttpError`dir → kendi HTTP'si + `code` +
 * `details` merkez katmandan (DERSLER KARAR 85; istemci tek satır gösterir,
 * hata ekranı yok).
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import type { TrainDil } from './bildirim';
import { TrainHatasi } from './kalip.arayuz';
import { DerslerSorgusuSemasi, OnizlemeSorgusuSemasi } from './train.schema';
import { turServisi } from './tur.service';

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}
const dilOf = (req: AuthRequest): TrainDil => ((req as AuthRequest & { locale?: string }).locale === 'tr' ? 'tr' : 'en');

const KIMLIK = z.string().min(1).max(64);
/** İstemcinin tekrar anahtarı (isteğe bağlı): aynı anahtarla ikinci POST ilk turu döner. */
const IDEM = z.string().regex(/^[A-Za-z0-9_-]{8,64}$/);

type Isleyici = (req: AuthRequest, res: Response) => Promise<void>;
const sar =
  (f: Isleyici) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      await f(req, res);
    } catch (error) {
      next(error);
    }
  };

function kimlik(req: AuthRequest): string {
  const r = KIMLIK.safeParse(req.params.id);
  if (!r.success) throw new HttpError(400, 'id is invalid');
  return r.data;
}

function idemAnahtari(req: AuthRequest): string | undefined {
  const h = req.header('Idempotency-Key');
  if (h === undefined) return undefined;
  const r = IDEM.safeParse(h);
  if (!r.success) throw new HttpError(400, 'Idempotency-Key is 8–64 of [A-Za-z0-9_-]');
  return r.data;
}

/** GET /sk/train/dersler?yol= */
export const derslerHandler = sar(async (req, res) => {
  const q = DerslerSorgusuSemasi.safeParse(req.query);
  if (!q.success) throw new HttpError(400, 'query: yol is a path id');
  res.json({ data: await turServisi().dersler(uidOf(req), dilOf(req), q.data.yol) });
});

/** GET /sk/train/dersler/:id */
export const dersHandler = sar(async (req, res) => {
  res.json({ data: await turServisi().ders(uidOf(req), kimlik(req), dilOf(req)) });
});

/** POST /sk/train/dersler/:id/sefer — 201 yeni, 200 açık sefer (idempotent). */
export const seferAcHandler = sar(async (req, res) => {
  const r = await turServisi().seferAc(uidOf(req), kimlik(req), dilOf(req));
  res.status(r.yeni ? 201 : 200).json({ data: r.sefer });
});

/** GET /sk/train/sefer/:id */
export const seferHandler = sar(async (req, res) => {
  res.json({ data: await turServisi().sefer(uidOf(req), kimlik(req)) });
});

/** POST /sk/train/sefer/:id/tur — 201 yeni, 200 aynı `Idempotency-Key`. */
export const turAcHandler = sar(async (req, res) => {
  const r = await turServisi().turAc(uidOf(req), kimlik(req), req.body, idemAnahtari(req));
  res.status(r.yeni ? 201 : 200).json({ data: r.tur });
});

/** POST /sk/train/tur/:id/karar */
export const kararHandler = sar(async (req, res) => {
  res.json({ data: await turServisi().kararVer(uidOf(req), kimlik(req), req.body) });
});

/** GET /sk/train/sefer/:id/onizleme?tpAtr=&slAtr= (Blok 528 · P01) — sorgu katı; sayı olmayan/fazla alan 400. */
export const onizlemeHandler = sar(async (req, res) => {
  const q = OnizlemeSorgusuSemasi.safeParse(req.query);
  if (!q.success) throw new TrainHatasi('INVALID_DECISION', 'query: tpAtr, slAtr (numbers) only', { alanlar: q.error.issues.map((i) => i.path.join('.')) });
  res.json({ data: await turServisi().onizleme(uidOf(req), kimlik(req), q.data) });
});
