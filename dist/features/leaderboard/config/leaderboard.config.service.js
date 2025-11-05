"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.findAll = exports.findByPositionMode = exports.findByName = exports.findByGameId = exports.deleteLeaderboardConfig = exports.updateLeaderboardConfig = exports.createLeaderboardConfig = void 0;
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const leaderboard_config_schema_1 = require("./leaderboard.config.schema");
const permission_service_1 = require("../../../core/services/permission.service");
const db_1 = __importDefault(require("../../../core/config/db"));
const client_1 = require("@prisma/client");
const createLeaderboardConfig = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('leaderboardConfig/CREATE', { allowRoles: ['ADMIN'] });
        const payload = (0, validate_1.validate)(leaderboard_config_schema_1.createLeaderboardConfigCommandSchema, data);
        if (payload.sourceType === client_1.LeaderboardSourceType.GAME) {
            if (!payload.gameId || payload.positionMode)
                throw new error_1.HttpError(400, 'GAME source type only requires game ID');
        }
        else {
            if (!payload.positionMode || payload.gameId)
                throw new error_1.HttpError(400, 'POSITION source type only requires position mode');
        }
        const result = await db_1.default.leaderboardConfig.create({
            data: payload,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.createLeaderboardConfig = createLeaderboardConfig;
const updateLeaderboardConfig = async (data) => {
    try {
        (0, permission_service_1.ensurePermission)('leaderboardConfig/UPDATE', { allowRoles: ['ADMIN'] });
        const payload = (0, validate_1.validate)(leaderboard_config_schema_1.updateLeaderboardConfigCommandSchema, data);
        if (payload.sourceType === client_1.LeaderboardSourceType.GAME) {
            if (!payload.gameId || payload.positionMode)
                throw new error_1.HttpError(400, 'GAME source type only requires game ID');
        }
        else {
            if (!payload.positionMode || payload.gameId)
                throw new error_1.HttpError(400, 'POSITION source type only requires position mode');
        }
        const result = await db_1.default.leaderboardConfig.update({
            where: { name: payload.name },
            data: payload,
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.updateLeaderboardConfig = updateLeaderboardConfig;
const deleteLeaderboardConfig = async (name) => {
    try {
        (0, permission_service_1.ensurePermission)('leaderboardConfig/DELETE', { allowRoles: ['ADMIN'] });
        await db_1.default.leaderboardConfig.delete({
            where: { name },
        });
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.deleteLeaderboardConfig = deleteLeaderboardConfig;
const findByGameId = async (gameId, tx = db_1.default) => {
    try {
        const result = await tx.leaderboardConfig.findUnique({
            where: { gameId },
        });
        if (!result)
            throw new error_1.HttpError(404, `Leaderboard config with gameId: ${gameId} not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.findByGameId = findByGameId;
const findByName = async (name, tx = db_1.default) => {
    try {
        const result = await tx.leaderboardConfig.findUnique({
            where: { name },
        });
        if (!result)
            throw new error_1.HttpError(404, `Leaderboard config with name: ${name} not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.findByName = findByName;
const findByPositionMode = async (positionMode, tx = db_1.default) => {
    try {
        const result = await tx.leaderboardConfig.findUnique({
            where: { positionMode },
        });
        if (!result)
            throw new error_1.HttpError(404, `Leaderboard config with positionMode: ${positionMode} not found`);
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.findByPositionMode = findByPositionMode;
const findAll = async (tx = db_1.default) => {
    try {
        const result = await tx.leaderboardConfig.findMany({
            orderBy: { name: 'asc' },
        });
        return result;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'LeaderboardConfig');
    }
};
exports.findAll = findAll;
//# sourceMappingURL=leaderboard.config.service.js.map