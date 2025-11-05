"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createCaravanItemHandler = createCaravanItemHandler;
exports.updateCaravanItemHandler = updateCaravanItemHandler;
exports.getCaravanItemByIdHandler = getCaravanItemByIdHandler;
exports.deleteCaravanItemHandler = deleteCaravanItemHandler;
exports.getActiveCaravanItemsHandler = getActiveCaravanItemsHandler;
exports.getAllCaravanItemsHandler = getAllCaravanItemsHandler;
const caravan_item_service_1 = require("./caravan.item.service");
const schema_1 = require("../../../core/types/schema");
async function createCaravanItemHandler(req, res, next) {
    try {
        const result = await (0, caravan_item_service_1.createCaravanItem)(req.body);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function updateCaravanItemHandler(req, res, next) {
    try {
        const result = await (0, caravan_item_service_1.updateCaravanItem)({ ...req.body, id: req.params.id });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function getCaravanItemByIdHandler(req, res, next) {
    try {
        const { id } = req.params;
        const result = await (0, caravan_item_service_1.getCaravanItem)(id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
}
async function deleteCaravanItemHandler(req, res, next) {
    try {
        const { id } = req.params;
        await (0, caravan_item_service_1.deleteCaravanItem)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
async function getActiveCaravanItemsHandler(req, res, next) {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, caravan_item_service_1.getActiveCaravanItems)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
async function getAllCaravanItemsHandler(req, res, next) {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, caravan_item_service_1.getAllCaravanItems)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=caravan.item.controller.js.map