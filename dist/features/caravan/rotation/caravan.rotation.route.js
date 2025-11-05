"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const schema_1 = require("../../../core/types/schema");
const caravan_rotation_schema_1 = require("./caravan.rotation.schema");
const caravan_rotation_controller_1 = require("./caravan.rotation.controller");
require("./caravan.rotation.rules");
const router = (0, express_1.Router)();
/**
 * Caravan Rotation Routes
 * GET    /current     -> Aktif rotation ve item'ları
 * POST   /            -> Rotation oluştur
 * PUT    /:id         -> Rotation güncelle
 * DELETE /:id         -> Rotation sil
 * GET    /:id         -> Rotation getir
 * GET    /            -> Rotation listele
 * POST   /:id/items   -> Rotation'a item ekle
 * DELETE /:id/items   -> Rotation'dan item sil
 */
router.get('/current', caravan_rotation_controller_1.getCurrentRotationHandler);
router.post('/', (0, validator_1.validator)(caravan_rotation_schema_1.createRotationRequestSchema), caravan_rotation_controller_1.createRotationHandler);
router.put('/:id', (0, validator_1.validator)(caravan_rotation_schema_1.updateRotationRequestSchema), caravan_rotation_controller_1.updateRotationHandler);
router.delete('/:id', (0, validator_1.validator)(caravan_rotation_schema_1.deleteRotationRequestSchema), caravan_rotation_controller_1.deleteRotationHandler);
router.get('/:id', (0, validator_1.validator)(caravan_rotation_schema_1.getRotationRequestSchema), caravan_rotation_controller_1.getRotationHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), caravan_rotation_controller_1.listRotationHandler);
router.post('/:id/items', (0, validator_1.validator)(caravan_rotation_schema_1.addRotationItemsRequestSchema), caravan_rotation_controller_1.addRotationItemsHandler);
router.delete('/:id/items', (0, validator_1.validator)(caravan_rotation_schema_1.deleteRotationItemsRequestSchema), caravan_rotation_controller_1.deleteRotationItemsHandler);
exports.default = router;
//# sourceMappingURL=caravan.rotation.route.js.map