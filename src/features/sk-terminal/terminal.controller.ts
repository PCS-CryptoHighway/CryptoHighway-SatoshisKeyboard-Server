/**
 * `/sk/terminal/*` uç işleyicileri (M1-D S1-b; sözleşme `M1D-MIMARI-NOTU.md` §4.2).
 * Kimlik `sk.kimlikli.route` önündeki authenticator'dan; bayrak `SK_TERMINAL_ENABLED`.
 */
import { NextFunction, Request, Response } from 'express';

import { acikAnahtarGovdesi } from './terminal.imza';

/** GET /sk/terminal/signing-key → `{ keyId, publicKey(base64, ham 32 bayt), alg: "ed25519" }` · 503 SIGNING_KEY_MISSING */
export function imzaAnahtariHandler(_req: Request, res: Response, next: NextFunction) {
  try {
    res.json(acikAnahtarGovdesi());
  } catch (error) {
    next(error);
  }
}
