import { Router } from 'express';
import {
  getBadgeStatusHandler,
  getLfaDebugHandler,
} from './lfa.controller';

const router = Router();

/**
 * @openapi
 * /lfa/badge:
 *   get:
 *     summary: LFA badge durumu — set tamamlanma + aktif pasifler
 *     description: >-
 *       Set tamam değilse `activeBadge` null. `activeBadge.passiveName` pasif
 *       eşyanın katalog adı, DB `Item.name` (KARAR 105, Blok 304, add-only);
 *       uyuyan (DORMANT) pasifte de dolu, katalogda yoksa null.
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: Badge durumu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   required: [setComplete, equippedCount, requiredCount, setItems, activeBadge]
 *                   properties:
 *                     setComplete: { type: boolean }
 *                     equippedCount: { type: integer }
 *                     requiredCount: { type: integer }
 *                     setItems:
 *                       type: array
 *                       items:
 *                         type: object
 *                         properties:
 *                           itemCode: { type: string }
 *                           equipped: { type: boolean }
 *                     activeBadge:
 *                       type: object
 *                       nullable: true
 *                       required: [setId, itemCode, displayName, description, passives, passiveLevel, passiveState, passiveName]
 *                       properties:
 *                         setId: { type: string }
 *                         itemCode: { type: string, description: 'Pasif eşyanın kodu (selectedPassive)' }
 *                         displayName: { type: string, description: '"<katalog adı> Badge"; katalogda yoksa "<kod> Badge"' }
 *                         description: { type: string }
 *                         passives:
 *                           type: array
 *                           items:
 *                             type: object
 *                             properties:
 *                               key: { type: string }
 *                               value: { type: number }
 *                         passiveLevel: { type: integer, nullable: true }
 *                         passiveState: { type: string, enum: [ACTIVE, DORMANT] }
 *                         passiveName: { type: string, nullable: true, description: 'Pasif eşyanın katalog adı (Item.name); yoksa null' }
 */
router.get('/badge', getBadgeStatusHandler);

/**
 * @openapi
 * /lfa/debug:
 *   get:
 *     summary: Debug — Tüm kullanıcı LFA verileri (memoryCore, items, badge)
 *     tags: [LFA]
 *     responses:
 *       200:
 *         description: Debug verileri
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
router.get('/debug', getLfaDebugHandler);

export default router;
