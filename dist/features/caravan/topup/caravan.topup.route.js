"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const caravan_topup_schema_1 = require("./caravan.topup.schema");
const caravan_topup_controller_1 = require("./caravan.topup.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
/**
 * Caravan TopUp Routes
 * POST   /      -> TopUp oluştur
 * PUT    /:id   -> TopUp güncelle
 * DELETE /:id   -> TopUp sil
 * GET    /:id   -> TopUp getir
 * GET    /      -> TopUp listele
 */
router.post('/', (0, validator_1.validator)(caravan_topup_schema_1.createTopUpRequestSchema), caravan_topup_controller_1.createTopUpHandler);
router.put('/:id', (0, validator_1.validator)(caravan_topup_schema_1.updateTopUpRequestSchema), caravan_topup_controller_1.updateTopUpHandler);
router.delete('/:id', (0, validator_1.validator)(caravan_topup_schema_1.deleteTopUpRequestSchema), caravan_topup_controller_1.deleteTopUpHandler);
router.get('/:id', (0, validator_1.validator)(caravan_topup_schema_1.getTopUpRequestSchema), caravan_topup_controller_1.getTopUpHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_topup_controller_1.listTopUpHandler);
exports.default = router;
//# sourceMappingURL=caravan.topup.route.js.map