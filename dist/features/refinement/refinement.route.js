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
// Get all item blueprints (Scaling stats)
router.get('/blueprints', refinement_controller_1.getBlueprintsHandler);
// Get preview of next level (Cost, Chance, Materials)
router.get('/preview/:userItemId', refinement_controller_1.getPreviewHandler);
// Attempt to refine item
router.post('/refine', (0, validator_1.validator)(refinement_schema_1.RefineItemRequestSchema), refinement_controller_1.refineItemHandler);
exports.default = router;
//# sourceMappingURL=refinement.route.js.map