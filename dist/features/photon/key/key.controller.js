"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApiKeyHandler = void 0;
const key_service_1 = require("./key.service");
const key_schema_1 = require("./key.schema");
const createApiKeyHandler = async (req, res, next) => {
    try {
        const { name, scopes, owner, expiresAt, rateLimitPerMin, metadata } = key_schema_1.createApiKeyRequestSchema.parse(req).body;
        const command = { name, scopes, owner, expiresAt, rateLimitPerMin, metadata };
        const result = await (0, key_service_1.createApiKey)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createApiKeyHandler = createApiKeyHandler;
//# sourceMappingURL=key.controller.js.map