"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listTopUpHandler = void 0;
exports.createTopUpHandler = createTopUpHandler;
exports.updateTopUpHandler = updateTopUpHandler;
exports.deleteTopUpHandler = deleteTopUpHandler;
exports.getTopUpHandler = getTopUpHandler;
const caravan_topup_service_1 = require("./caravan.topup.service");
const schema_1 = require("../../../core/types/schema");
async function createTopUpHandler(req, res, next) {
    try {
        const result = await (0, caravan_topup_service_1.createTopUp)(req.body);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** TopUp günceller. */
async function updateTopUpHandler(req, res, next) {
    const { id } = req.params;
    try {
        const result = await (0, caravan_topup_service_1.updateTopUp)({ id, ...req.body });
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** TopUp siler. */
async function deleteTopUpHandler(req, res, next) {
    const { id } = req.params;
    try {
        await (0, caravan_topup_service_1.deleteTopUp)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Tekil TopUp getirir. */
async function getTopUpHandler(req, res, next) {
    const { id } = req.params;
    try {
        const result = await (0, caravan_topup_service_1.getTopUp)(id);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** TopUp listesini döner. */
const listTopUpHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, caravan_topup_service_1.listTopUp)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listTopUpHandler = listTopUpHandler;
//# sourceMappingURL=caravan.topup.controller.js.map