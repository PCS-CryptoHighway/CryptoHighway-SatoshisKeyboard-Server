/**
 * `/sk/invite*` — davet (M3-E). `sk.kimlikli.route.ts` bunu
 * `SK_INVITES_ENABLED` kapısının ARKASINA bağlar (kapalı → 404).
 */
import { Router } from 'express';

import { validator } from '../../core/middlewares/validator';
import { davetDurumuHandler, davetKabulHandler, davetKabulSchema } from './davet.controller';

const router = Router();

/**
 * @openapi
 * /sk/invite:
 *   get:
 *     summary: Davet kodum, davet ettiklerim ve aşamaları (SENT · JOINED · PLAYING), beni davet eden
 *     description: >
 *       Kod yalnız bağlı hesaba verilir (misafirde code null, linkRequired true).
 *       Aşama gerçek olgudan: JOINED = davetlinin hesabı bağlı; PLAYING = davetli
 *       kabulden sonra gerçek ilk oyununu oynadı (arcade girişi · strike · pozisyon).
 *       Ödül 100/100 gold YALNIZ PLAYING'de, bir kez; ödeme şartı yok.
 *     tags: [SK]
 *     responses:
 *       200: { description: "code · link (cryptohighway://invite/<kod>) · linkRequired · reward · invites · totals · invitedBy" }
 *       404: { description: SK_BOOTSTRAP_ENABLED ya da SK_INVITES_ENABLED kapalı }
 *       409: { description: ACCOUNT_REQUIRED }
 */
router.get('/', davetDurumuHandler);

/**
 * @openapi
 * /sk/invite/accept:
 *   post:
 *     summary: Bir davet kodunu kabul et (hesap ömründe bir kez)
 *     tags: [SK]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [code]
 *             properties:
 *               code: { type: string, example: 7cTqM2kX }
 *     responses:
 *       201: { description: "{id, stage, inviter:{username}}" }
 *       400: { description: INVITE_CODE_INVALID }
 *       404: { description: INVITE_NOT_FOUND · bayrak kapalı }
 *       409: { description: INVITE_SELF · ALREADY_INVITED · ACCOUNT_REQUIRED }
 */
router.post('/accept', validator(davetKabulSchema), davetKabulHandler);

export default router;
