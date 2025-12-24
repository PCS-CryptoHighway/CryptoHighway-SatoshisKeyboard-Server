"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.appInfoProtectedRouter = exports.appInfoPublicRouter = void 0;
const express_1 = require("express");
const validator_1 = require("../../core/middlewares/validator");
const permission_1 = require("../../core/middlewares/permission");
const app_schema_1 = require("./app.schema");
const app_controller_1 = require("./app.controller");
const publicRouter = (0, express_1.Router)();
exports.appInfoPublicRouter = publicRouter;
publicRouter.get('/:platform', (0, validator_1.validator)(app_schema_1.getAppInfoByPlatformRequestSchema), app_controller_1.getAppInfoByPlatformHandler);
const protectedRouter = (0, express_1.Router)();
exports.appInfoProtectedRouter = protectedRouter;
protectedRouter.post('/', (0, permission_1.requirePermission)('appInfo/CREATE', ['ADMIN']), (0, validator_1.validator)(app_schema_1.createAppInfoRequestSchema), app_controller_1.createAppInfoHandler);
protectedRouter.put('/:platform', (0, permission_1.requirePermission)('appInfo/UPDATE', ['ADMIN']), (0, validator_1.validator)(app_schema_1.updateAppInfoRequestSchema), app_controller_1.updateAppInfoHandler);
//# sourceMappingURL=app.route.js.map