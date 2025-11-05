"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listConfigurationHandler = exports.getConfigurationHandler = exports.deleteConfigurationHandler = exports.updateConfigurationHandler = exports.createConfigurationHandler = void 0;
const responseModel_1 = require("../../core/rest/responseModel");
const schema_1 = require("../../core/types/schema");
const configuration_service_1 = require("./configuration.service");
const builder = new responseModel_1.ResponseModelBuilder();
/** Konfigürasyon oluşturur. */
const createConfigurationHandler = async (req, res, next) => {
    try {
        const { key, data } = req.body;
        const command = { key, data };
        const result = await (0, configuration_service_1.createConfiguration)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createConfigurationHandler = createConfigurationHandler;
/** Konfigürasyon günceller. */
const updateConfigurationHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { data } = req.body;
        const command = { data, id };
        const result = await (0, configuration_service_1.updateConfiguration)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.updateConfigurationHandler = updateConfigurationHandler;
/** Konfigürasyon siler. */
const deleteConfigurationHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        await (0, configuration_service_1.deleteConfiguration)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteConfigurationHandler = deleteConfigurationHandler;
/** Tekil konfigürasyon getirir. */
const getConfigurationHandler = async (req, res, next) => {
    try {
        const { id } = req.params;
        const result = await (0, configuration_service_1.getConfiguration)(id);
        const model = await builder.toModel(result);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.getConfigurationHandler = getConfigurationHandler;
/** Konfigürasyon listesini döner. */
const listConfigurationHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const pageResult = await (0, configuration_service_1.listConfiguration)(query);
        const response = await builder.toCollectionModel(pageResult, query);
        res.status(200).json(response);
    }
    catch (error) {
        next(error);
    }
};
exports.listConfigurationHandler = listConfigurationHandler;
//# sourceMappingURL=configuration.controller.js.map