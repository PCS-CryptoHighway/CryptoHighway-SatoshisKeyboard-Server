"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFavoriteCoin = exports.getFavoriteCoins = exports.addFavoriteCoin = void 0;
const db_1 = __importDefault(require("../../../core/config/db"));
const error_1 = require("../../../core/types/error");
const problems_1 = require("../../../utils/problems");
const validate_1 = require("../../../utils/validate");
const favorite_schema_1 = require("./favorite.schema");
const addFavoriteCoin = async (data) => {
    try {
        const parsed = (0, validate_1.validate)(favorite_schema_1.addFavoriteCoinCommandSchema, data);
        const { coin, userId } = parsed;
        const favoriteCoin = await db_1.default.favoriteCoin.upsert({
            where: { userId_coin: { userId, coin } },
            update: {
                createdAt: new Date(),
            },
            create: {
                coin,
                userId,
                createdAt: new Date(),
            },
        });
        return favoriteCoin;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FavoriteCoin');
    }
};
exports.addFavoriteCoin = addFavoriteCoin;
const getFavoriteCoins = async (userId) => {
    try {
        const favoriteCoins = await db_1.default.favoriteCoin.findMany({
            where: { userId },
            orderBy: {
                createdAt: 'asc',
            },
        });
        return favoriteCoins;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FavoriteCoin');
    }
};
exports.getFavoriteCoins = getFavoriteCoins;
const removeFavoriteCoin = async (userId, coin) => {
    try {
        const favoriteCoin = await db_1.default.favoriteCoin.delete({
            where: { userId_coin: { userId, coin } },
        });
        return favoriteCoin;
    }
    catch (error) {
        if (error instanceof error_1.HttpError)
            throw error;
        throw (0, problems_1.prismaProblems)(error, 'FavoriteCoin');
    }
};
exports.removeFavoriteCoin = removeFavoriteCoin;
//# sourceMappingURL=favorite.service.js.map