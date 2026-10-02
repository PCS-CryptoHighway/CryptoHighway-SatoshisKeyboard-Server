/**
 * `/sk/agent*` denetleyicileri (S6 · sk-ajan). Karar YOK: kural `ajan.rules.ts`,
 * yazma `ajan.service.ts`; burası yalnız HTTP'ye çevirir.
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import {
  akis,
  duyurular,
  durum,
  izle,
  izlemeyiBirak,
  kosulEkle,
  kosulIptal,
  kosullariTemizle,
  okundu,
  tercih,
  tercihYaz,
} from './ajan.service';

export const izleSchema = z.object({
  body: z.object({ markets: z.array(z.string().min(1)).min(1).max(8) }),
});

export const izlemeyiBirakSchema = z.object({
  body: z.object({ markets: z.array(z.string().min(1)).max(8).optional() }).optional(),
});

export const kosulSchema = z.object({
  body: z.object({
    market: z.string().min(1),
    op: z.enum(['above', 'below']),
    price: z.number().positive().finite(),
    then: z.enum(['long', 'short']).nullable().optional(),
  }),
});

export const sayfaSchema = z.object({
  query: z.object({
    cursor: z.string().min(1).max(64).optional(),
    limit: z.coerce.number().int().min(1).max(60).optional(),
  }),
});

export const tercihSchema = z.object({
  body: z.object({ optIn: z.boolean() }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

const tek = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
const sayi = (v: unknown): number | undefined => (v == null ? undefined : Number(v));

type Isleyici = (req: AuthRequest, res: Response) => Promise<void>;
const sar = (f: Isleyici) => async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await f(req, res);
  } catch (error) {
    next(error);
  }
};

export const durumHandler = sar(async (req, res) => {
  res.json(await durum(uidOf(req)));
});

export const izleHandler = sar(async (req, res) => {
  res.json(await izle(uidOf(req), req.body.markets));
});

export const izlemeyiBirakHandler = sar(async (req, res) => {
  res.json(await izlemeyiBirak(uidOf(req), req.body?.markets));
});

export const kosulEkleHandler = sar(async (req, res) => {
  res.status(201).json(await kosulEkle(uidOf(req), req.body));
});

export const kosulIptalHandler = sar(async (req, res) => {
  res.json(await kosulIptal(uidOf(req), String(req.params.id)));
});

export const kosullariTemizleHandler = sar(async (req, res) => {
  res.json(await kosullariTemizle(uidOf(req)));
});

export const akisHandler = sar(async (req, res) => {
  res.json(await akis(uidOf(req), tek(req.query.cursor), sayi(req.query.limit)));
});

export const akisOkunduHandler = sar(async (req, res) => {
  res.json(await okundu(uidOf(req), false));
});

export const duyurularHandler = sar(async (req, res) => {
  res.json(await duyurular(uidOf(req), tek(req.query.cursor), sayi(req.query.limit)));
});

export const duyurularOkunduHandler = sar(async (req, res) => {
  res.json(await okundu(uidOf(req), true));
});

export const tercihHandler = sar(async (req, res) => {
  res.json(await tercih(uidOf(req)));
});

export const tercihYazHandler = sar(async (req, res) => {
  res.json(await tercihYaz(uidOf(req), req.body.optIn));
});
