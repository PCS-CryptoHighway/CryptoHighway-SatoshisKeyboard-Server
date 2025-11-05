"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getCategoryItemsHandler = exports.listCategoryHandler = exports.getCategoryHandler = exports.deleteCategoryHandler = exports.updateCategoryHandler = exports.createCategoryHandler = void 0;
const category_service_1 = require("./category.service");
const schema_1 = require("../../core/types/schema");
const responseModel_1 = require("../../core/rest/responseModel");
const category_fetchers_1 = require("./category.fetchers");
const builder = new responseModel_1.ResponseModelBuilder(category_fetchers_1.categoryIncludeFetchers);
/**
 * Kategori oluşturur.
 */
const createCategoryHandler = async (req, res, next) => {
    const body = req.body;
    const command = { ...body };
    try {
        const result = await (0, category_service_1.createCategory)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createCategoryHandler = createCategoryHandler;
/**
 * Kategori günceller.
 */
const updateCategoryHandler = async (req, res, next) => {
    const { id } = req.params;
    const body = req.body;
    const command = { ...body, id };
    try {
        const result = await (0, category_service_1.updateCategory)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.updateCategoryHandler = updateCategoryHandler;
/**
 * Kategori siler.
 */
const deleteCategoryHandler = async (req, res, next) => {
    const { id } = req.params;
    try {
        await (0, category_service_1.deleteCategory)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteCategoryHandler = deleteCategoryHandler;
/**
 * Tekil kategori getirir. Includes destekler.
 */
const getCategoryHandler = async (req, res, next) => {
    const { id } = req.params;
    const query = schema_1.requestSchema.parse({ query: req.query });
    try {
        const result = await (0, category_service_1.getCategory)(id);
        const model = await builder.toModel(result, query);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.getCategoryHandler = getCategoryHandler;
/**
 * Kategori listesini sayfalı veya basit liste olarak döner.
 */
const listCategoryHandler = async (req, res, next) => {
    const query = schema_1.listItemRequestSchema.parse({ query: req.query });
    try {
        const pageResult = await (0, category_service_1.listCategory)(query);
        const model = await builder.toCollectionModel(pageResult, query);
        res.status(200).json(model);
    }
    catch (error) {
        next(error);
    }
};
exports.listCategoryHandler = listCategoryHandler;
/**
 * Kategoriye bağlı item'ları döner.
 */
const getCategoryItemsHandler = async (req, res, next) => {
    const { id } = req.params;
    try {
        const items = await (0, category_service_1.getCategoryItems)(id);
        res.status(200).json(items);
    }
    catch (error) {
        next(error);
    }
};
exports.getCategoryItemsHandler = getCategoryItemsHandler;
//# sourceMappingURL=category.controller.js.map