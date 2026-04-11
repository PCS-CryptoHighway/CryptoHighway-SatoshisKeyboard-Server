"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getPreRegistrationCount = exports.isPreRegisteredEmail = exports.getPreRegistrations = exports.preRegistrationVerify = exports.preRegistrationRequest = void 0;
// src/features/pre-registration/pre-registration.service.ts
const db_1 = __importDefault(require("../../core/config/db"));
const crypto_1 = __importDefault(require("crypto"));
const error_1 = require("../../core/types/error");
const client_1 = require("@prisma/client");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const pre_registration_mailer_1 = require("./pre-registration.mailer");
const permission_service_1 = require("../../core/services/permission.service");
const filter_parser_1 = require("../../utils/filter-parser");
const deployment_by_1 = require("../../utils/deployment-by");
const cursor_helper_1 = require("../../utils/cursor-helper");
const pre_registration_config_1 = require("./pre-registration.config");
const pre_registration_config_2 = require("./pre-registration.config");
const TOKEN_TTL_MS = 1000 * 60 * 30; // 30 dk
const preRegistrationRequest = async (email) => {
    try {
        logger_1.default.info('preRegistrationRequest.start', { email });
        const normEmail = email.trim().toLowerCase();
        const token = crypto_1.default.randomBytes(32).toString('hex'); // 64-char hex
        const tokenHash = crypto_1.default.createHash('sha256').update(token).digest('hex');
        const expiresAt = new Date(Date.now() + TOKEN_TTL_MS);
        await db_1.default.preRegistrationRequest.upsert({
            where: { email: normEmail },
            create: {
                email: normEmail,
                tokenHash,
                expiresAt,
                status: client_1.PreRegistrationRequestStatus.PENDING,
            },
            update: { tokenHash, expiresAt, status: client_1.PreRegistrationRequestStatus.PENDING },
        });
        logger_1.default.info('preRegistrationRequest.upserted', { email: normEmail });
        const info = await (0, pre_registration_mailer_1.sendPreRegistrationEmail)(normEmail, token);
        logger_1.default.info('preRegistrationRequest.success', { email: normEmail, messageId: info.messageId });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'PreRegistrationRequest');
    }
};
exports.preRegistrationRequest = preRegistrationRequest;
const preRegistrationVerify = async (email, token) => {
    try {
        const normEmail = email.trim().toLowerCase();
        const tokenHash = crypto_1.default.createHash('sha256').update(token).digest('hex');
        const req = await db_1.default.preRegistrationRequest.findUnique({ where: { tokenHash } });
        if (!req || req.email.toLowerCase() !== normEmail) {
            throw new error_1.HttpError(400, 'Invalid or expired token');
        }
        // expire olduysa flagle ve hata ver
        if (req.expiresAt < new Date() || req.status === client_1.PreRegistrationRequestStatus.EXPIRED) {
            if (req.status !== client_1.PreRegistrationRequestStatus.EXPIRED) {
                await db_1.default.preRegistrationRequest.update({
                    where: { id: req.id },
                    data: { status: client_1.PreRegistrationRequestStatus.EXPIRED },
                });
            }
            throw new error_1.HttpError(400, 'Pre registration token expired');
        }
        // ✅ Idempotent: COMPLETED ise başarılı say
        if (req.status === client_1.PreRegistrationRequestStatus.COMPLETED) {
            logger_1.default.info('preRegistrationVerify.idempotent', { email: req.email });
            return;
        }
        await db_1.default.$transaction(async (tx) => {
            await tx.preRegistrationRequest.update({
                where: { id: req.id },
                data: { status: client_1.PreRegistrationRequestStatus.COMPLETED },
            });
            await tx.preRegistration.upsert({
                where: { email: req.email },
                create: { email: req.email },
                update: {},
            });
        });
        await (0, pre_registration_mailer_1.sendPreRegistrationSuccessEmail)(req.email);
        logger_1.default.info('preRegistrationVerify.success', { email: req.email });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'PreRegistrationRequest');
    }
};
exports.preRegistrationVerify = preRegistrationVerify;
const getPreRegistrations = async (req) => {
    try {
        (0, permission_service_1.ensurePermission)('preRegistration/QUERY', { allowRoles: ['ADMIN'] });
        const { search, query, cursor, limit, sort } = req.query;
        logger_1.default.debug('preRegistration.list.start', { search, query, cursor, limit, sort });
        const where = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: [],
        });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, pre_registration_config_1.PRE_REGISTRATION_SORT_CFG, pre_registration_config_2.PRE_REGISTRATION_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.preRegistration.findMany,
            sortCfg: pre_registration_config_1.PRE_REGISTRATION_SORT_CFG,
            cursorDefaults: pre_registration_config_2.PRE_REGISTRATION_CURSOR_DEFAULTS,
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('preRegistration.list.success.cursor', { result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'PreRegistrationRequest');
    }
};
exports.getPreRegistrations = getPreRegistrations;
const isPreRegisteredEmail = async (email) => {
    try {
        const normEmail = email.trim().toLowerCase();
        const found = await db_1.default.preRegistration.findUnique({
            where: { email: normEmail },
            select: { id: true },
        });
        return Boolean(found);
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'PreRegistration.isPreRegisteredEmail');
    }
};
exports.isPreRegisteredEmail = isPreRegisteredEmail;
const getPreRegistrationCount = async () => {
    try {
        logger_1.default.debug('preRegistration.count.start');
        const count = await db_1.default.preRegistration.count();
        logger_1.default.info('preRegistration.count.success', { count });
        return count;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'PreRegistration.count');
    }
};
exports.getPreRegistrationCount = getPreRegistrationCount;
//# sourceMappingURL=pre-registration.service.js.map