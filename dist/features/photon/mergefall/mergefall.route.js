"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const mergefall_controller_1 = require("./mergefall.controller");
const express_1 = require("express");
const router = (0, express_1.Router)();
router.post('/', mergefall_controller_1.createMergefallHandler);
router.post('/:id/score', mergefall_controller_1.submitMergefallScoreHandler);
router.post('/:id/finish', mergefall_controller_1.finishMergefallHandler);
exports.default = router;
//# sourceMappingURL=mergefall.route.js.map