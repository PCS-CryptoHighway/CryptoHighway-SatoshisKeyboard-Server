"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApiKey = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const logger_1 = __importDefault(require("../../../core/config/logger"));
const permission_service_1 = require("../../../core/services/permission.service");
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const key_schema_1 = require("./key.schema");
const crypto_1 = __importDefault(require("crypto"));
const base64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const sha256 = (input) => crypto_1.default.createHash('sha256').update(input).digest();
const createApiKey = async (cmd) => {
    try {
        (0, permission_service_1.ensurePermission)('apikey/CREATE');
        const { name, scopes, owner, expiresAt, rateLimitPerMin, metadata } = (0, validate_1.validate)(key_schema_1.createApiKeyCommandSchema, cmd);
        const rawKey = `v1_${base64url(crypto_1.default.randomBytes(24))}`;
        const salt = base64url(crypto_1.default.randomBytes(16));
        const saltLookup = crypto_1.default.createHash('sha256').update(rawKey).digest('hex').slice(0, 16);
        const keyHash = crypto_1.default
            .createHash('sha256')
            .update(salt + rawKey)
            .digest('hex');
        const fingerprint = base64url(sha256(rawKey).subarray(0, 8));
        const created = await db_1.default.apiKey.create({
            data: {
                name,
                scopes,
                owner,
                salt,
                saltLookup,
                keyHash,
                fingerprint,
                expiresAt,
                rateLimitPerMin,
                metadata,
            },
            select: {
                id: true,
                name: true,
                owner: true,
                fingerprint: true,
                scopes: true,
                expiresAt: true,
                createdAt: true,
            },
        });
        logger_1.default.info('apikey.create.success', {
            apiKeyId: created.id,
            name: created.name,
            owner: created.owner,
            fingerprint: created.fingerprint,
            scopes: created.scopes,
        });
        return { ...created, key: rawKey };
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'ApiKey');
    }
};
exports.createApiKey = createApiKey;
//# sourceMappingURL=key.service.js.map