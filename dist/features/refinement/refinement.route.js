"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const refinement_controller_1 = require("./refinement.controller");
const validator_1 = require("../../core/middlewares/validator");
const refinement_schema_1 = require("./refinement.schema");
const router = (0, express_1.Router)();
/**
 * Refinement Routes
 */
/**
 * @openapi
 * /refinement/blueprints:
 *   get:
 *     summary: Item blueprint'lerini getir
 *     tags: [Refinement]
 *     responses:
 *       200:
 *         description: Blueprint listesi
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/DataResponse'
 */
// Get all item blueprints (Scaling stats)
router.get('/blueprints', refinement_controller_1.getBlueprintsHandler);
/**
 * @openapi
 * /refinement/preview/{userItemId}:
 *   get:
 *     summary: Refinement önizlemesi
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema:
 *           type: string
 *     responses:
 *       200:
 *         description: Önizleme (maliyet, şans, malzeme)
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     cost:
 *                       type: number
 *                     chance:
 *                       type: number
 *                     materials:
 *                       type: array
 *                       items:
 *                         type: object
 */
// Get preview of next level (Cost, Chance, Materials)
router.get('/preview/:userItemId', refinement_controller_1.getPreviewHandler);
/**
 * @openapi
 * /refinement/refine:
 *   post:
 *     summary: Item refine et
 *     tags: [Refinement]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [userItemId]
 *             properties:
 *               userItemId:
 *                 type: string
 *     responses:
 *       200:
 *         description: Refinement sonucu
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   type: object
 *                   properties:
 *                     success:
 *                       type: boolean
 *                     newLevel:
 *                       type: integer
 */
// Attempt to refine item
router.post('/refine', (0, validator_1.validator)(refinement_schema_1.RefineItemRequestSchema), refinement_controller_1.refineItemHandler);
/**
 * @openapi
 * /refinement/refinable-items:
 *   get:
 *     summary: User'ın refine edilebilir itemleri (ITEM_BLUEPRINTS'te olan)
 *     tags: [Refinement]
 */
router.get('/refinable-items', refinement_controller_1.getRefinableInventoryHandler);
/**
 * @openapi
 * /refinement/sacrifice-candidates/{userItemId}:
 *   get:
 *     summary: Verilen target için sacrifice adayları
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema: { type: string }
 */
router.get('/sacrifice-candidates/:userItemId', refinement_controller_1.getSacrificeCandidatesHandler);
/**
 * @openapi
 * /refinement/scrolls:
 *   get:
 *     summary: Copy + Boost scroll inventory
 *     tags: [Refinement]
 */
router.get('/scrolls', refinement_controller_1.getScrollInventoryHandler);
/**
 * @openapi
 * /refinement/refine-master-check/{userItemId}:
 *   get:
 *     summary: RefineMaster level pre-submit kontrol
 *     tags: [Refinement]
 *     parameters:
 *       - in: path
 *         name: userItemId
 *         required: true
 *         schema: { type: string }
 */
router.get('/refine-master-check/:userItemId', refinement_controller_1.refineMasterCheckHandler);
exports.default = router;
//# sourceMappingURL=refinement.route.js.map