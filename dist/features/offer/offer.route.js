"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const schema_1 = require("../../core/types/schema");
const offer_controller_1 = require("./offer.controller");
const offer_schema_1 = require("./offer.schema");
require("./offer.rule");
const router = (0, express_1.Router)();
/**
 * Offer Routes
 * POST   /        -> Teklif oluştur
 * DELETE /:id     -> Teklifi iptal et (CANCELLED)
 * GET    /:id     -> Teklif getir (includes destekler)
 * GET    /        -> Teklif listele
 * POST   /:id/accept -> Teklifi kabul et (trade oluşturur)
 */
router.post('/', (0, validator_1.validator)(offer_schema_1.createOfferRequestSchema), offer_controller_1.createOfferHandler);
router.delete('/:id', (0, validator_1.validator)(offer_schema_1.deleteOfferRequestSchema), offer_controller_1.deleteOfferHandler);
router.get('/:id', (0, validator_1.validator)(offer_schema_1.getOfferRequestSchema), offer_controller_1.getOfferHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), offer_controller_1.listOfferHandler);
router.post('/:id/accept', offer_controller_1.acceptOfferHandler);
exports.default = router;
//# sourceMappingURL=offer.route.js.map