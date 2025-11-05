"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listItemHandler = exports.getItemHandler = exports.deleteItemHandler = exports.updateItemHandler = exports.createItemHandler = void 0;
const item_service_1 = require("./item.service");
const schema_1 = require("../../core/types/schema");
const responseModel_1 = require("../../core/rest/responseModel");
const item_fetchers_1 = require("./item.fetchers");
const builder = new responseModel_1.ResponseModelBuilder(item_fetchers_1.itemIncludeFetchers);
/** Item oluşturur. */
const createItemHandler = async (req, res, next) => {
    const body = req.body;
    const command = { ...body };
    try {
        const result = await (0, item_service_1.createItem)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createItemHandler = createItemHandler;
/** Item günceller. */
const updateItemHandler = async (req, res, next) => {
    const { id } = req.params;
    const body = req.body;
    const command = { ...body, id };
    try {
        const result = await (0, item_service_1.updateItem)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.updateItemHandler = updateItemHandler;
/** Item siler. */
const deleteItemHandler = async (req, res, next) => {
    const { id } = req.params;
    try {
        await (0, item_service_1.deleteItem)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteItemHandler = deleteItemHandler;
/** Tekil item getirir. Includes destekler. */
const getItemHandler = async (req, res, next) => {
    const { id } = req.params;
    const query = schema_1.requestSchema.parse({ query: req.query });
    try {
        const result = await (0, item_service_1.getItem)(id);
        const model = await builder.toModel(result, query);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.getItemHandler = getItemHandler;
/** Item listesini sayfalı veya basit liste olarak döner. */
const listItemHandler = async (req, res, next) => {
    const query = schema_1.listItemRequestSchema.parse({ query: req.query });
    try {
        const result = await (0, item_service_1.listItem)(query);
        const model = await builder.toCollectionModel(result, query);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.listItemHandler = listItemHandler;
//# sourceMappingURL=item.controller.js.map