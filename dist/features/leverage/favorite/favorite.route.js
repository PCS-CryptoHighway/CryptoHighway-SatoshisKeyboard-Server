"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const favorite_schema_1 = require("./favorite.schema");
const favorite_controller_1 = require("./favorite.controller");
const router = (0, express_1.Router)();
//TODO: TESTLER YAZILACAK
router.post('/', (0, validator_1.validator)(favorite_schema_1.addFavoriteCoinRequestSchema), favorite_controller_1.addFavoriteCoinHandler);
router.get('/', favorite_controller_1.getFavoriteCoinsHandler);
router.delete('/:coin', favorite_controller_1.removeFavoriteCoinHandler);
exports.default = router;
//# sourceMappingURL=favorite.route.js.map