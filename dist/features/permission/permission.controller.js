"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listPermissionHandler = void 0;
exports.createPermissionHandler = createPermissionHandler;
exports.updatePermissionHandler = updatePermissionHandler;
exports.deletePermissionHandler = deletePermissionHandler;
exports.getPermissionHandler = getPermissionHandler;
const permission_service_1 = require("./permission.service");
const schema_1 = require("../../core/types/schema");
async function createPermissionHandler(req, res, next) {
    const { resourceName, action } = req.body;
    try {
        const result = await (0, permission_service_1.createPermission)({ resourceName, action });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Permission günceller. */
async function updatePermissionHandler(req, res, next) {
    const { id } = req.params;
    const { resourceName, action } = req.body;
    try {
        const result = await (0, permission_service_1.updatePermission)({ id, resourceName, action });
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Permission siler. */
async function deletePermissionHandler(req, res, next) {
    const { id } = req.params;
    try {
        await (0, permission_service_1.deletePermission)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Tekil permission getirir. */
async function getPermissionHandler(req, res, next) {
    const { id } = req.params;
    try {
        const result = await (0, permission_service_1.getPermission)(id);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Permission listesini döner. */
const listPermissionHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, permission_service_1.listPermission)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listPermissionHandler = listPermissionHandler;
//# sourceMappingURL=permission.controller.js.map