"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserItemsHandler = getUserItemsHandler;
exports.getUserItemByIdHandler = getUserItemByIdHandler;
exports.getUserGameItemsHandler = getUserGameItemsHandler;
const schema_1 = require("../../../core/types/schema");
const user_item_service_1 = require("./user.item.service");
/** Kullanıcının item'larını listeler (paged/list). */
async function getUserItemsHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_item_service_1.getUserItems)(query, userId);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
async function getUserItemByIdHandler(req, res, next) {
    try {
        const { userItemId } = req.params;
        const result = await (0, user_item_service_1.getUserItemById)(undefined, userItemId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function getUserGameItemsHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const { game } = req.query;
        const result = await (0, user_item_service_1.getUserGameItems)(userId, game);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=user.item.controller.js.map