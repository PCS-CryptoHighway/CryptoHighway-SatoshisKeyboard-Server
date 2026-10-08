/**
 * `/sk/terminal/*` uç işleyicileri (M1-D S1-b; sözleşme `M1D-MIMARI-NOTU.md` §4.2).
 * Kimlik `sk.kimlikli.route` önündeki authenticator'dan; bayrak `SK_TERMINAL_ENABLED`.
 * Burası yalnız HTTP'ye çevirir: kural `terminal.rules`, yazma `terminal.service`,
 * fiyat `terminal.fiyat`.
 */
import { NextFunction, Request, Response } from 'express';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { terminalFiyatKaynagi } from './terminal.fiyat';
import { acikAnahtarGovdesi } from './terminal.imza';
import {
  akis,
  gizlilikOku,
  gizlilikYaz,
  islemler,
  kopyala,
  kotasyon,
  kulvar,
  pazarlar,
  pozisyonAc,
  pozisyonlar,
  pozisyonuKapatUc,
  tahta,
  tetikleriGuncelle,
  tokenKarti,
} from './terminal.service';

const kaynak = terminalFiyatKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

type Isleyici = (req: AuthRequest, res: Response) => Promise<void> | void;

/**
 * Sözleşmenin istemciye AYRINTI taşıyan hataları (not §4.2: `TRIGGER_INVALID
 * {field}` vb.) `terminal.service`te atıldıkları yerde `istemciHatasi` ile
 * işaretlidir; gövdeyi (`status`, `message`, `code` + `details`) merkez katman
 * yazar (DERSLER KARAR 85). İşaretsiz hatanın ayrıntısı yalnız günlüğe gider.
 */
const sar =
  (f: Isleyici) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      await f(req, res);
    } catch (error) {
      next(error);
    }
  };

/** GET /sk/terminal/signing-key → `{ keyId, publicKey(base64, ham 32 bayt), alg: "ed25519" }` · 503 SIGNING_KEY_MISSING */
export function imzaAnahtariHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(acikAnahtarGovdesi());
  } catch (error) {
    next(error);
  }
}

export const pazarlarHandler = sar(async (_req, res) => {
  res.json(await pazarlar(kaynak));
});

export const kotasyonHandler = sar(async (req, res) => {
  res.json(await kotasyon(uidOf(req), req.body, kaynak));
});

export const acilisHandler = sar(async (req, res) => {
  const { yeni, dto } = await pozisyonAc(uidOf(req), req.body, kaynak);
  res.status(yeni ? 201 : 200).json(dto);
});

export const pozisyonlarHandler = sar(async (req, res) => {
  res.json(await pozisyonlar(uidOf(req)));
});

export const tetikHandler = sar(async (req, res) => {
  res.json(await tetikleriGuncelle(uidOf(req), req.params.id, req.body, kaynak));
});

export const kapanisHandler = sar(async (req, res) => {
  res.json(await pozisyonuKapatUc(uidOf(req), req.params.id, req.body.clientKey, kaynak));
});

export const islemlerHandler = sar(async (req, res) => {
  const cursor = typeof req.query.cursor === 'string' ? req.query.cursor : undefined;
  const limit = req.query.limit == null ? undefined : Number(req.query.limit);
  res.json(await islemler(uidOf(req), cursor, limit));
});

export const akisHandler = sar(async (req, res) => {
  uidOf(req);
  res.json(await akis());
});

export const tahtaHandler = sar(async (req, res) => {
  res.json(await tahta(uidOf(req), new Date(), kaynak));
});

// ── S2-b' · kopya + gizlilik ──
export const kopyaHandler = sar(async (req, res) => {
  res.json(await kopyala(uidOf(req), req.params.userId, kaynak));
});

export const gizlilikOkuHandler = sar(async (req, res) => {
  res.json(await gizlilikOku(uidOf(req)));
});

export const gizlilikYazHandler = sar(async (req, res) => {
  res.json(await gizlilikYaz(uidOf(req), req.body));
});

export const kulvarHandler = sar(async (req, res) => {
  res.json(await kulvar(uidOf(req)));
});

export const tokenKartiHandler = sar(() => {
  tokenKarti();
});
