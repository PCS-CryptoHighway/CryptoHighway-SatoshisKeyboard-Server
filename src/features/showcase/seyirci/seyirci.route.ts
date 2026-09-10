import { Router } from 'express';
import { authenticator } from '../../../core/middlewares/auth';
import { validator } from '../../../core/middlewares/validator';
import { seyirciVitriniHandler } from './seyirci.controller';
import { seyirciRequestSchema } from './seyirci.schema';

const router = Router();

/**
 * ⚠ AUTH İLK SATIRDIR — rota tanımlarından ÖNCE. PK-güvenlik-28 nöbeti bu
 *   sırayı `showcase.route.ts` için çiviliyor; kardeş uç aynı sırayı taşır.
 *   Bu uç app.ts'te GLOBAL `app.use(authenticator)` SINIRININ ALTINA mount
 *   edilir; üstüne taşınırsa aynı nöbet alan kısıtını dayatır.
 */
router.use(authenticator);

/**
 * @openapi
 * /showcases/{username}:
 *   get:
 *     summary: Bir oyuncunun vitrini (seyirci ucu) — görünürlük KAZANILIR
 *     description: >
 *       Vitrin, sahibi canlı bir LFA dönem tahtasında (DAILY/WEEKLY/MONTHLY)
 *       sıralı yüzün içinde duruyorsa izleyiciye açılır. Görünürlük hiçbir para
 *       birimiyle satılmaz; skor satın alınamadığı için kapı da satın alınamaz.
 *       Kapalı vitrin 404 DEĞİL 200 döner: durum ve kuralın kendisi zarfta
 *       yazılıdır (`state: UNWITNESSED`), geri sayım YOKTUR.
 *     tags: [Showcase]
 *     parameters:
 *       - in: path
 *         name: username
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Vitrin zarfı (witnessed | unwitnessed)
 *       404:
 *         description: Böyle bir oyuncu yok
 */
router.get('/:username', validator(seyirciRequestSchema), seyirciVitriniHandler);

export default router;
