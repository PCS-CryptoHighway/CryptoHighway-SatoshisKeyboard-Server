"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const offer_controller_1 = require("./offer.controller");
const offer_schema_1 = require("./offer.schema");
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const permission_1 = require("../../../core/middlewares/permission");
const router = (0, express_1.Router)();
router.post('/', (0, permission_1.requirePermission)('offer/CREATE', ['USER']), (0, validator_1.validator)(offer_schema_1.createP2POfferRequestSchema), offer_controller_1.createP2POfferHandler);
router.delete('/:id', (0, permission_1.requirePermission)('offer/DELETE', ['USER']), offer_controller_1.cancelP2POfferHandler);
router.get('/', (0, permission_1.requirePermission)('offer/READ', ['USER', 'ADMIN']), (0, validator_1.validator)(schema_1.listItemRequestSchema), offer_controller_1.listP2POffersHandler);
exports.default = router;
//# sourceMappingURL=offer.route.js.map