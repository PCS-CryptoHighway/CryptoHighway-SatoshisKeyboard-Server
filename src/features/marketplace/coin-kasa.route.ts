/**
 * KASA (VAULT) uçları — `/marketplace/coins/vault/*` (DERSLER KARAR 27 (a)).
 *
 * `marketplace.route.ts` içinde `skModulKapisi(SK_COIN_KASA_ENABLED)` ARKASINA
 * bağlanır: bayrak kapalıyken yüzey yoktur (404). Sistem canlı Binance tikiyle
 * alır/satar; emir defterine girmez. Miktarlar JSON'da METİN ("0.5").
 */
import { NextFunction, Response, Router } from 'express';
import z from 'zod';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { kasaTakasi, kasaTarihcesi } from './coin-kasa';

export const SK_COIN_KASA_BAYRAGI = 'SK_COIN_KASA_ENABLED';

const takasGovdesi = z
  .object({
    coinSymbol: z.string().trim().min(2).max(8),
    side: z.enum(['BUY', 'SELL']),
    // Coin adedi METİN; tamsayı `number` kabul edilmez (D6 tek biçim). Kesin biçim `coin-birimi`de.
    quantity: z.string().trim().min(1).max(32),
    clientKey: z.string().trim().min(8).max(64),
  })
  .strict();

const tarihceSorgusu = z.object({
  cursor: z.string().trim().min(1).max(64).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export async function kasaTakasHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const kullanici = req.user;
    if (!kullanici) throw new HttpError(401, 'Unauthorized');
    const govde = takasGovdesi.safeParse(req.body ?? {});
    if (!govde.success) {
      throw new HttpError(400, 'Invalid vault trade request', govde.error.flatten(), 'INVALID_REQUEST');
    }
    const sonuc = await kasaTakasi(kullanici.uid, govde.data);
    res.status(sonuc.replayed ? 200 : 201).json({ data: sonuc });
  } catch (error) {
    next(error);
  }
}

export async function kasaTarihceHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const kullanici = req.user;
    if (!kullanici) throw new HttpError(401, 'Unauthorized');
    const sorgu = tarihceSorgusu.safeParse(req.query ?? {});
    if (!sorgu.success) {
      throw new HttpError(400, 'Invalid vault history query', sorgu.error.flatten(), 'INVALID_REQUEST');
    }
    res.status(200).json({ data: await kasaTarihcesi(kullanici.uid, sorgu.data) });
  } catch (error) {
    next(error);
  }
}

const router = Router();

/**
 * @openapi
 * /marketplace/coins/vault/trade:
 *   post:
 *     summary: Vault — buy or sell a coin against the live Binance tick (system counterparty, not the order book)
 *     description: >
 *       The Vault is the COINS rail's only entry/exit: the system buys/sells at the
 *       last live tick (≤ 5 s old). It never places orders and never shows depth.
 *       BUY pays quantity × tick + 0.1 % fee (rounded up, against the player, ≤ 1 P1X);
 *       SELL receives quantity × tick − 0.1 % fee (rounded down). The fee is burned.
 *       Idempotent by clientKey — a replay returns the same row and never charges twice.
 *       No fallback price: without a fresh tick the trade is refused (409 PRICE_OFFLINE).
 *     tags: [Marketplace]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [coinSymbol, side, quantity, clientKey]
 *             properties:
 *               coinSymbol:
 *                 type: string
 *                 example: SOL
 *               side:
 *                 type: string
 *                 enum: [BUY, SELL]
 *               quantity:
 *                 type: string
 *                 description: Coin amount as a decimal STRING, at most 8 decimals, multiple of the pair step.
 *                 pattern: '^\d+(\.\d{1,8})?$'
 *                 example: "0.5"
 *               clientKey:
 *                 type: string
 *                 minLength: 8
 *                 maxLength: 64
 *     responses:
 *       201:
 *         description: Trade executed. Amounts are strings (quantity in coins, P1X as integers, exactP1x unrounded).
 *       200:
 *         description: "Replayed — same clientKey, same row, no second charge (`replayed: true`)"
 *       400:
 *         description: INVALID_REQUEST · COIN_AMOUNT_INVALID · COIN_PRECISION · COIN_AMOUNT_BELOW_MINIMUM · COIN_NOTIONAL_BELOW_MINIMUM
 *       404:
 *         description: SK_COIN_KASA_ENABLED kapalı
 *       409:
 *         description: PRICE_OFFLINE · COIN_RAIL_NOT_OPEN · INSUFFICIENT_USD · INSUFFICIENT_QUANTITY · COIN_AMOUNT_EXCEEDS_ROW · CLIENT_KEY_REUSED
 */
router.post('/trade', kasaTakasHandler);

/**
 * @openapi
 * /marketplace/coins/vault/history:
 *   get:
 *     summary: Vault — the caller's own Vault trades, newest first (append-only ledger)
 *     tags: [Marketplace]
 *     parameters:
 *       - in: query
 *         name: cursor
 *         schema: { type: string }
 *         description: "`next` from the previous page (last row id)"
 *       - in: query
 *         name: limit
 *         schema: { type: integer, minimum: 1, maximum: 200, default: 50 }
 *     responses:
 *       200:
 *         description: "{ items: VaultTrade[], next: string | null }"
 *       404:
 *         description: SK_COIN_KASA_ENABLED kapalı
 */
router.get('/history', kasaTarihceHandler);

export default router;
