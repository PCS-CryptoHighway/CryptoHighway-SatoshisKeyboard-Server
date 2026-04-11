"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listUiLogs = exports.createUiLog = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const problems_1 = require("../../utils/problems");
const error_1 = require("../../core/types/error");
const validate_1 = require("../../utils/validate");
const ui_log_schema_1 = require("./ui-log.schema");
const logger_1 = __importDefault(require("../../core/config/logger"));
const deployment_by_1 = require("../../utils/deployment-by");
const filter_parser_1 = require("../../utils/filter-parser");
const cursor_helper_1 = require("../../utils/cursor-helper");
const createUiLog = async (data, requestUserId) => {
    try {
        const { message, stack, url, userAgent, appVersion, locale, meta, userId } = (0, validate_1.validate)(ui_log_schema_1.createUiLogRequestSchema, { body: data }).body;
        const finalUserId = requestUserId || userId || null;
        const log = await db_1.default.uiErrorLog.create({
            data: {
                message,
                stack,
                url,
                userAgent,
                appVersion,
                locale,
                meta,
                userId: finalUserId ?? undefined,
            },
        });
        logger_1.default.info('uiErrorLog.created', { id: log.id, userId: finalUserId ?? 'anonymous' });
        return log;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UiErrorLog');
    }
};
exports.createUiLog = createUiLog;
const listUiLogs = async (req) => {
    try {
        logger_1.default.info('uiErrorLog.list.start', { req });
        const { cursor, limit, query, sort } = req.query;
        const where = (0, filter_parser_1.buildWhere)({ query });
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, []);
        const result = await (0, cursor_helper_1.listWithCursorKeyset)({
            prismaFindMany: db_1.default.uiErrorLog.findMany,
            sortCfg: [],
            cursorDefaults: [],
            where,
            orderByRaw,
            cursor,
            limit,
        });
        logger_1.default.info('uiErrorLog.list.success', { result });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'UiErrorLog');
    }
};
exports.listUiLogs = listUiLogs;
//# sourceMappingURL=ui-log.service.js.map