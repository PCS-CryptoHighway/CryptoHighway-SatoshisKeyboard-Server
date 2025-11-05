"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCurrentRotationHandler = exports.listRotationHandler = void 0;
exports.createRotationHandler = createRotationHandler;
exports.updateRotationHandler = updateRotationHandler;
exports.deleteRotationHandler = deleteRotationHandler;
exports.getRotationHandler = getRotationHandler;
exports.addRotationItemsHandler = addRotationItemsHandler;
exports.deleteRotationItemsHandler = deleteRotationItemsHandler;
const schema_1 = require("../../../core/types/schema");
const responseModel_1 = require("../../../core/rest/responseModel");
const caravan_rotation_service_1 = require("./caravan.rotation.service");
const caravan_rotation_request_assembler_1 = require("./caravan.rotation.request.assembler");
const builder = new responseModel_1.ResponseModelBuilder();
const caravanRotationBuilder = new responseModel_1.ResponseModelBuilder();
/** Rotation oluşturur. */
async function createRotationHandler(req, res, next) {
    const { type, startsAt } = req.body;
    const command = await (0, caravan_rotation_request_assembler_1.toCreateCommand)({ type, startsAt });
    try {
        const result = await (0, caravan_rotation_service_1.createRotation)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Rotation günceller. */
async function updateRotationHandler(req, res, next) {
    const { id } = req.params;
    const { type, startsAt, endsAt } = req.body;
    const command = { id, type, startsAt, endsAt };
    try {
        const result = await (0, caravan_rotation_service_1.updateRotation)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Rotation siler. */
async function deleteRotationHandler(req, res, next) {
    const { id } = req.params;
    try {
        await (0, caravan_rotation_service_1.deleteRotation)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Tekil rotation getirir. Includes destekler. */
async function getRotationHandler(req, res, next) {
    const { id } = req.params;
    const query = schema_1.requestSchema.parse({ query: req.query });
    try {
        const result = await (0, caravan_rotation_service_1.getRotation)(id);
        const responseModel = await builder.toModel(result, query);
        res.status(200).json(responseModel);
    }
    catch (error) {
        next(error);
    }
}
/** Rotation listesini döner. */
const listRotationHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const pageResult = await (0, caravan_rotation_service_1.listRotation)(query);
        const response = await builder.toCollectionModel(pageResult, query);
        res.status(200).json(response);
    }
    catch (error) {
        next(error);
    }
};
exports.listRotationHandler = listRotationHandler;
/** Aktif rotation'ı ve item'larını döner. */
const getCurrentRotationHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const rotation = await (0, caravan_rotation_service_1.getCurrentRotation)(query);
        const response = await caravanRotationBuilder.toCollectionModel(rotation, query);
        res.status(200).json(response);
    }
    catch (error) {
        next(error);
    }
};
exports.getCurrentRotationHandler = getCurrentRotationHandler;
/** Rotation'a item ekler. */
async function addRotationItemsHandler(req, res, next) {
    const { id } = req.params;
    const { items } = req.body;
    const command = { rotationId: id, items };
    try {
        const result = await (0, caravan_rotation_service_1.addRotationItems)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Rotation'dan item siler. */
async function deleteRotationItemsHandler(req, res, next) {
    const { id } = req.params;
    const { itemIds, all } = req.body;
    const command = { rotationId: id, itemIds, all };
    try {
        await (0, caravan_rotation_service_1.deleteRotationItems)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=caravan.rotation.controller.js.map