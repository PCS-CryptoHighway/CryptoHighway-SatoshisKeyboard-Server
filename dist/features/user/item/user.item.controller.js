"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserItemsHandler = getUserItemsHandler;
exports.getUserItemByIdHandler = getUserItemByIdHandler;
exports.getUserItemByItemIdHandler = getUserItemByItemIdHandler;
exports.getUserGameItemsHandler = getUserGameItemsHandler;
exports.getEquippedGameItemsHandler = getEquippedGameItemsHandler;
exports.equipUserItemHandler = equipUserItemHandler;
exports.unequipUserItemHandler = unequipUserItemHandler;
const schema_1 = require("../../../core/types/schema");
const user_item_service_1 = require("./user.item.service");
const context_1 = require("../../../core/config/context");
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
async function getUserItemByItemIdHandler(req, res, next) {
    try {
        const { itemId } = req.params;
        const userId = req.user?.uid || (0, context_1.getSecureContext)()?.userId;
        const level = req.query.level !== undefined ? Number(req.query.level) : 0;
        if (!userId) {
            return res.status(401).json({ error: 'Unauthorized: userId not found' });
        }
        const result = await (0, user_item_service_1.getUserItemByItemId)(undefined, userId, itemId, level);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function getUserGameItemsHandler(req, res, next) {
    try {
        const { id: userId, gameSlug } = req.params;
        const result = await (0, user_item_service_1.getUserGameItems)(userId, gameSlug);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
// ============== EQUIPMENT HANDLERS ==============
async function getEquippedGameItemsHandler(req, res, next) {
    try {
        const { id: userId, gameSlug } = req.params;
        const result = await (0, user_item_service_1.getEquippedGameItems)(userId, gameSlug);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function equipUserItemHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const { userItemId, gameSlug, slot } = req.body;
        const result = await (0, user_item_service_1.equipUserItem)(userId, userItemId, gameSlug, slot);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function unequipUserItemHandler(req, res, next) {
    try {
        const { id: userId, gameSlug, slot } = req.params;
        const result = await (0, user_item_service_1.unequipUserItem)(userId, gameSlug, Number(slot));
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=user.item.controller.js.map