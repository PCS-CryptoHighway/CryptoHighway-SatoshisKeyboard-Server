"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.removeFavoriteCoinHandler = exports.getFavoriteCoinsHandler = exports.addFavoriteCoinHandler = void 0;
const error_1 = require("../../../core/types/error");
const error_2 = require("../../../core/types/error");
const favorite_service_1 = require("./favorite.service");
const addFavoriteCoinHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_2.ErrorCode.INVALID_CREDENTIAL);
        }
        const { coin } = req.body;
        const command = {
            coin,
            userId,
        };
        const result = await (0, favorite_service_1.addFavoriteCoin)(command);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.addFavoriteCoinHandler = addFavoriteCoinHandler;
const getFavoriteCoinsHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_2.ErrorCode.INVALID_CREDENTIAL);
        }
        const result = await (0, favorite_service_1.getFavoriteCoins)(userId);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getFavoriteCoinsHandler = getFavoriteCoinsHandler;
const removeFavoriteCoinHandler = async (req, res, next) => {
    try {
        const userId = req.user?.uid;
        if (!userId) {
            throw new error_1.HttpError(403, 'Unauthorized request', undefined, error_2.ErrorCode.INVALID_CREDENTIAL);
        }
        const { coin } = req.params;
        const result = await (0, favorite_service_1.removeFavoriteCoin)(userId, coin);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.removeFavoriteCoinHandler = removeFavoriteCoinHandler;
//# sourceMappingURL=favorite.controller.js.map