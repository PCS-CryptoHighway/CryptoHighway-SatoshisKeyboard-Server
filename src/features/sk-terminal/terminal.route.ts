/**
 * SK terminali uçları — `/sk/terminal/*` (M1-D; sözleşme `M1D-MIMARI-NOTU.md` §4.2).
 *
 * Bu yönlendirici `sk.kimlikli.route` içinde `skModulKapisi(SK_TERMINAL_ENABLED)`
 * ARKASINA bağlanır: bayrak kapalıyken yüzey yoktur (404). Gözcü açık
 * pozisyonları bayraktan bağımsız işler (S1-c).
 */
import { Router } from 'express';

import { imzaAnahtariHandler } from './terminal.controller';

export const SK_TERMINAL_BAYRAGI = 'SK_TERMINAL_ENABLED';

const router = Router();

/**
 * @openapi
 * /sk/terminal/signing-key:
 *   get:
 *     summary: Kapanan işlem kayıtlarını doğrulamak için açık anahtar (Ed25519)
 *     description: >
 *       publicKey = ham 32 bayt Ed25519 açık anahtar, base64 (iOS CryptoKit
 *       Curve25519.Signing.PublicKey rawRepresentation). keyId = sha256(publicKey)
 *       ilk 16 hex; her ClosedTradeDTO signatureKeyId taşır.
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ keyId, publicKey, alg: \"ed25519\" }" }
 *       404: { description: SK_TERMINAL_ENABLED kapalı }
 *       503: { description: SIGNING_KEY_MISSING — sunucuda imza anahtarı yok (uydurma anahtar üretilmez) }
 */
router.get('/signing-key', imzaAnahtariHandler);

export default router;
