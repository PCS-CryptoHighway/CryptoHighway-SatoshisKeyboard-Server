"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.listGame = exports.getGameBySlug = exports.getGame = exports.deleteGame = exports.updateGame = exports.createGame = void 0;
const db_1 = __importDefault(require("../../core/config/db"));
const validate_1 = require("../../utils/validate");
const game_schema_1 = require("./game.schema");
const error_1 = require("../../core/types/error");
const problems_1 = require("../../utils/problems");
const logger_1 = __importDefault(require("../../core/config/logger"));
const deployment_by_1 = require("../../utils/deployment-by");
const game_config_1 = require("./game.config");
const keyset_where_1 = require("../../utils/keyset-where");
const keyset_helpers_1 = require("../../utils/keyset-helpers");
const keyset_helpers_2 = require("../../utils/keyset-helpers");
const filter_parser_1 = require("../../utils/filter-parser");
const slugify_1 = __importDefault(require("slugify"));
/** Oyun oluşturma use-case'i. */
const createGame = async (data) => {
    try {
        logger_1.default.debug('game.create.start', { name: data.name });
        (0, validate_1.validate)(game_schema_1.createGameCommandSchema, data);
        const result = await db_1.default.game.create({
            data: {
                ...data,
                slug: (0, slugify_1.default)(data.name, { lower: true }),
            },
        });
        logger_1.default.info('game.create.success', { gameId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.createGame = createGame;
/** Oyun güncelleme use-case'i. */
const updateGame = async (data) => {
    try {
        logger_1.default.debug('game.update.start', { id: data.id });
        (0, validate_1.validate)(game_schema_1.updateGameCommandSchema, data);
        const result = await db_1.default.game.update({
            where: { id: data.id },
            data: {
                ...data,
                ...(data.name ? { slug: (0, slugify_1.default)(data.name, { lower: true }) } : {}),
            },
        });
        logger_1.default.info('game.update.success', { gameId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.updateGame = updateGame;
/** Oyun silme use-case'i. */
const deleteGame = async (id) => {
    try {
        logger_1.default.debug('game.delete.start', { id });
        const result = await db_1.default.game.delete({
            where: { id },
        });
        logger_1.default.info('game.delete.success', { gameId: result.id });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.deleteGame = deleteGame;
/** Tekil oyun sorgusu. */
const getGame = async (id) => {
    try {
        logger_1.default.debug('game.get.start', { id });
        const result = await db_1.default.game.findUnique({
            where: { id },
        });
        if (!result)
            throw new error_1.HttpError(404, `Game with id: ${id} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.getGame = getGame;
const getGameBySlug = async (slug) => {
    try {
        logger_1.default.debug('game.getBySlug.start', { slug });
        const result = await db_1.default.game.findUnique({
            where: { slug },
        });
        if (!result)
            throw new error_1.HttpError(404, `Game with slug: ${slug} is not found`, undefined, error_1.ErrorCode.ENTITY_NOT_FOUND);
        logger_1.default.info('game.getBySlug.success', { gameId: result.id });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.getGameBySlug = getGameBySlug;
const listGame = async (req) => {
    const { search, query, cursor, limit, sort } = req.query;
    try {
        logger_1.default.debug('game.list.start', { search, query, cursor, limit, sort });
        const baseWhere = (0, filter_parser_1.buildWhere)({
            search,
            query,
            searchFields: ['name', 'description'],
        });
        const where = {
            ...baseWhere,
        };
        const orderByRaw = (0, deployment_by_1.buildOrderBy)(sort, game_config_1.GAME_SORT_CFG, game_config_1.GAME_CURSOR_DEFAULTS);
        const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
        const result = await listWithCursorKeyset({
            where,
            orderByRaw,
            cursor: cursor ? String(cursor) : undefined,
            limit: take,
        });
        logger_1.default.info('game.list.success', {
            count: result.data.length,
            nextCursor: result.cursor,
            sort,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'Game');
    }
};
exports.listGame = listGame;
async function listWithCursorKeyset(args) {
    // 1) Page-based sort → cursor-friendly spec
    const orderSpec = (0, deployment_by_1.toCursorOrderSpec)(args.orderByRaw, game_config_1.GAME_SORT_CFG, game_config_1.GAME_CURSOR_DEFAULTS);
    // 2) Cursor’ı decode et ve tiplerine çevir
    const rawPayload = (0, keyset_helpers_2.decodeCursor)(args.cursor);
    const after = (0, keyset_where_1.normalizeCursorPayload)(rawPayload, game_config_1.GAME_SORT_CFG);
    // 3) Keyset WHERE (N alanlı lexicographic)
    const keysetWhere = (0, keyset_where_1.buildKeysetWhereGeneric)(after, orderSpec);
    // 4) Prisma orderBy (dot-path)
    const orderBy = orderSpec.map(o => ({ [o.key]: o.dir }));
    const rows = await db_1.default.game.findMany({
        where: { AND: [args.where, keysetWhere] },
        orderBy,
        take: args.limit,
    });
    // 5) Next cursor (satırdan alanları topla → encode)
    const last = rows[rows.length - 1];
    const nextCursor = last ? (0, keyset_helpers_1.encodeCursor)((0, keyset_where_1.pickCursorFromRow)(last, orderSpec)) : undefined;
    return {
        data: rows,
        cursor: nextCursor,
        limit: args.limit,
    };
}
//# sourceMappingURL=game.service.js.map