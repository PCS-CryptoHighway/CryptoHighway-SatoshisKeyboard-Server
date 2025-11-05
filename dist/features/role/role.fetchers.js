"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.roleIncludeFetchers = void 0;
const role_service_1 = require("./role.service");
exports.roleIncludeFetchers = {
    permissions: async (role) => {
        return await (0, role_service_1.getRolePermissions)(role.id);
    },
    users: async (role) => {
        return await (0, role_service_1.getRoleUsers)(role.id);
    },
};
//# sourceMappingURL=role.fetchers.js.map