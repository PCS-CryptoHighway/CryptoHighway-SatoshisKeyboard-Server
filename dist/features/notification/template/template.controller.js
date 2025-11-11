"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getNotificationVariantTemplatesHandler = exports.getNotificationTemplateByIdHandler = exports.getNotificationTemplatesHandler = exports.createNotificationTemplateVariantHandler = exports.createNotificationTemplateHandler = void 0;
const template_service_1 = require("./template.service");
const schema_1 = require("../../../core/types/schema");
//TODO: Testler yazılacak
const createNotificationTemplateHandler = async (req, res, next) => {
    try {
        const result = await (0, template_service_1.createNotificationTemplate)({ ...req.body, createdById: req.user?.uid });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createNotificationTemplateHandler = createNotificationTemplateHandler;
const createNotificationTemplateVariantHandler = async (req, res, next) => {
    try {
        const result = await (0, template_service_1.createNotificationTemplateVariant)({
            ...req.body,
            templateId: req.params.id,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createNotificationTemplateVariantHandler = createNotificationTemplateVariantHandler;
const getNotificationTemplatesHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, template_service_1.getNotificationTemplates)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationTemplatesHandler = getNotificationTemplatesHandler;
const getNotificationTemplateByIdHandler = async (req, res, next) => {
    try {
        const result = await (0, template_service_1.getNotificationTemplateById)(req.params.id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationTemplateByIdHandler = getNotificationTemplateByIdHandler;
const getNotificationVariantTemplatesHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, template_service_1.getNotificationVariantTemplates)(query, req.params.id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getNotificationVariantTemplatesHandler = getNotificationVariantTemplatesHandler;
//# sourceMappingURL=template.controller.js.map