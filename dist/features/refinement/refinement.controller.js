"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.refineItemHandler = void 0;
const refinement_service_1 = require("./refinement.service");
const error_1 = require("../../core/types/error");
/** Attempt to refine an item. */
const refineItemHandler = async (req, res, next) => {
    try {
        const userId = req.user?.id;
        if (!userId)
            throw new error_1.HttpError(401, 'Unauthorized');
        // Validation is handled by middleware
        const payload = req.body;
        const result = await (0, refinement_service_1.refineItem)(userId, payload);
        res.status(200).json({
            status: 'success',
            data: result,
        });
    }
    catch (error) {
        next(error);
    }
};
exports.refineItemHandler = refineItemHandler;
//# sourceMappingURL=refinement.controller.js.map