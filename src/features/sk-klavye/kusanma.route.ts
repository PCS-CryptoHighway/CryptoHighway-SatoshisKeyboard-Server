/**
 * `/sk/keyboard/*` — klavye kuşanma (S2-b', 2026-10-01; kural `kusanma.service.ts`).
 *
 * `sk.kimlikli.route` içinde `skModulKapisi(SK_TERMINAL_KLAVYE_ENABLED)`
 * ARKASINA bağlanır: bayrak kapalıyken yüzey yoktur (404) ve terminal
 * varsayılan yuvada (Standard +0, 1,0×) açar.
 */
import { NextFunction, Response, Router } from 'express';
import { z } from 'zod';

import { validator } from '../../core/middlewares/validator';
import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { kusan, kusanmaDurumu } from './kusanma.service';

export const kusanmaSchema = z.object({
  body: z.object({ keyboardId: z.string().uuid({ message: 'keyboardId must be a keyboard id' }) }),
});

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

const sar =
  (f: (req: AuthRequest, res: Response) => Promise<void>) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      await f(req, res);
    } catch (error) {
      next(error);
    }
  };

const router = Router();

/**
 * @openapi
 * /sk/keyboard/equipped:
 *   get:
 *     summary: Kuşanılmış klavye + kuşanılabilir klavyeler (terminal klavye yuvası)
 *     description: >
 *       equipped = SkKeyboardDTO (leverage = leverageOf(tier, plus)) ya da null (varsayılan
 *       yuva: Standard +0, 1,0×). keyboards = kalıcı + süren deneme + bekçideki efsane klavyeler,
 *       her biri openPositionId (o klavyedeki açık Fun pozisyonu; klavye başına tek). Önce
 *       trialIsle koşar (bitmiş deneme EMBER olur, listede yer almaz).
 *     tags: [SK]
 *     responses:
 *       200: { description: "{ equipped: SkKeyboardDTO|null, keyboards: [SkKeyboardDTO & {openPositionId}], openPositionId }" }
 *       404: { description: SK_TERMINAL_KLAVYE_ENABLED kapalı }
 */
router.get(
  '/equipped',
  sar(async (req, res) => {
    res.json(await kusanmaDurumu(uidOf(req)));
  }),
);

/**
 * @openapi
 * /sk/keyboard/equip:
 *   post:
 *     summary: Klavye kuşan — sonraki pozisyonun kaldıracı ve bataryası bu klavyeden
 *     description: >
 *       Açık pozisyonlar açıldıkları klavyede kalır (ⓘ terminal.equip); kuşanma onları
 *       taşımaz, kaldıraçları satırda donmuştur. Aynı klavye tekrar → 200 aynı cevap.
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [keyboardId]
 *             properties:
 *               keyboardId: { type: string, format: uuid }
 *     responses:
 *       200: { description: GET /sk/keyboard/equipped gövdesi (yeni hâl) }
 *       400: { description: MASTER_NOT_EQUIPPABLE · biçim hatası }
 *       404: { description: KEYBOARD_NOT_FOUND (başkasının ya da yok) · bayrak kapalı }
 *       409: { description: TRIAL_ENDED (deneme bitti) · LEGEND_LOST (kaybedilmiş efsane) · EQUIP_BUSY (eşzamanlı kuşanma) }
 */
router.post(
  '/equip',
  validator(kusanmaSchema),
  sar(async (req, res) => {
    res.json(await kusan(uidOf(req), req.body.keyboardId));
  }),
);

export default router;
