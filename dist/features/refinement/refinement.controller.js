"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getBlueprintsHandler = exports.getPreviewHandler = exports.refineItemHandler = void 0;
const refinement_service_1 = require("./refinement.service");
const error_1 = require("../../core/types/error");
/** Attempt to refine an item. */
const refineItemHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const payload = req.body;
        const result = await (0, refinement_service_1.refineItem)(userId, payload);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.refineItemHandler = refineItemHandler;
/** Get preview for next refinement level */
const getPreviewHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        const { userItemId } = req.params;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, refinement_service_1.getRefinementPreview)(userId, userItemId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getPreviewHandler = getPreviewHandler;
/** Get all blueprints for items */
const getBlueprintsHandler = async (req, res, next) => {
    try {
        const result = (0, refinement_service_1.getRefinementBlueprints)();
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getBlueprintsHandler = getBlueprintsHandler;
//# sourceMappingURL=refinement.controller.js.map