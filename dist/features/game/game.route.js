"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const game_controller_1 = require("./game.controller");
const game_schema_1 = require("./game.schema");
const schema_1 = require("../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Game Routes
 * POST   /            -> Oyun oluştur
 * PUT    /:id         -> Oyun güncelle
 * DELETE /:id         -> Oyun sil
 * GET    /:id         -> Oyun getir (includes destekler)
 * GET    /            -> Oyun listele
 */
router.post('/', (0, validator_1.validator)(game_schema_1.createGameRequestSchema), game_controller_1.createGameHandler);
router.put('/:id', (0, validator_1.validator)(game_schema_1.updateGameRequestSchema), game_controller_1.updateGameHander);
router.delete('/:id', (0, validator_1.validator)(game_schema_1.deleteGameRequestSchema), game_controller_1.deleteGameHandler);
router.get('/:id', (0, validator_1.validator)(game_schema_1.getGameRequestSchema), game_controller_1.getGameHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), game_controller_1.listGameHandler);
exports.default = router;
//# sourceMappingURL=game.route.js.map