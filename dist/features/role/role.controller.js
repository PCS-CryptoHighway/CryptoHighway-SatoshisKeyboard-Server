"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listRoleHandler = void 0;
exports.createRoleHandler = createRoleHandler;
exports.updateRoleHandler = updateRoleHandler;
exports.deleteRoleHandler = deleteRoleHandler;
exports.getRoleHandler = getRoleHandler;
exports.addRolePermissionsHandler = addRolePermissionsHandler;
exports.assignRoleHandler = assignRoleHandler;
exports.removeRoleHandler = removeRoleHandler;
exports.deleteRolePermissionsHandler = deleteRolePermissionsHandler;
const schema_1 = require("../../core/types/schema");
const role_service_1 = require("./role.service");
const responseModel_1 = require("../../core/rest/responseModel");
const role_fetchers_1 = require("./role.fetchers");
const builder = new responseModel_1.ResponseModelBuilder(role_fetchers_1.roleIncludeFetchers);
/** Rol oluşturur. */
async function createRoleHandler(req, res, next) {
    const { name, status } = req.body;
    const command = { name, status };
    try {
        const result = await (0, role_service_1.createRole)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Rol günceller. */
async function updateRoleHandler(req, res, next) {
    const { id } = req.params;
    const { name, status } = req.body;
    const command = { id, name, status };
    try {
        const result = await (0, role_service_1.updateRole)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Rol siler. */
async function deleteRoleHandler(req, res, next) {
    const { id } = req.params;
    try {
        await (0, role_service_1.deleteRole)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Tekil rol getirir. Includes destekler. */
async function getRoleHandler(req, res, next) {
    const { id } = req.params;
    const query = schema_1.requestSchema.parse({ query: req.query });
    try {
        const result = await (0, role_service_1.getRole)(id);
        const responseModel = await builder.toModel(result, query);
        res.status(200).json(responseModel);
    }
    catch (error) {
        next(error);
    }
}
/** Rol listesini döner. */
const listRoleHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const pageResult = await (0, role_service_1.listRole)(query);
        const response = await builder.toCollectionModel(pageResult, query);
        res.status(200).json(response);
    }
    catch (error) {
        next(error);
    }
};
exports.listRoleHandler = listRoleHandler;
/** Role permission ekler. */
async function addRolePermissionsHandler(req, res, next) {
    const { roleId } = req.params;
    const { permissionIds } = req.body;
    const command = { roleId, permissionIds };
    try {
        const result = await (0, role_service_1.addRolePermissions)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcıya rol atar. */
async function assignRoleHandler(req, res, next) {
    const { roleName, userId } = req.body;
    const assignedBy = req.user.uid;
    try {
        const result = await (0, role_service_1.assignRole)({ roleName, userId, assignedBy });
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcıdan rol kaldırır. */
async function removeRoleHandler(req, res, next) {
    const { roleName, userId } = req.body;
    try {
        await (0, role_service_1.removeRole)({ roleName, userId });
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Role permission siler. */
async function deleteRolePermissionsHandler(req, res, next) {
    const { roleId } = req.params;
    const { permissionIds, all } = req.body;
    const command = { roleId, permissionIds, all };
    try {
        await (0, role_service_1.deleteRolePermissions)(command);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=role.controller.js.map