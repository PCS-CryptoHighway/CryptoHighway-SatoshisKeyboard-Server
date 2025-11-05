"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.listGameHandler = exports.getGameHandler = exports.deleteGameHandler = exports.updateGameHander = exports.createGameHandler = void 0;
const game_service_1 = require("./game.service");
const schema_1 = require("../../core/types/schema");
/** Oyun oluşturur. */
const createGameHandler = async (req, res, next) => {
    const body = req.body;
    const command = { ...body };
    try {
        const result = await (0, game_service_1.createGame)(command);
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.createGameHandler = createGameHandler;
/** Oyun günceller. */
const updateGameHander = async (req, res, next) => {
    const { id } = req.params;
    const body = req.body;
    const command = { ...body, id };
    try {
        const result = await (0, game_service_1.updateGame)(command);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.updateGameHander = updateGameHander;
/** Oyun siler. */
const deleteGameHandler = async (req, res, next) => {
    const { id } = req.params;
    try {
        await (0, game_service_1.deleteGame)(id);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteGameHandler = deleteGameHandler;
/** Tekil oyun getirir. Includes destekler. */
const getGameHandler = async (req, res, next) => {
    const { id } = req.params;
    try {
        const result = await (0, game_service_1.getGame)(id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getGameHandler = getGameHandler;
/** Oyun listesini sayfalı veya basit liste olarak döner. */
const listGameHandler = async (req, res, next) => {
    const query = schema_1.listItemRequestSchema.parse({ query: req.query });
    try {
        const result = await (0, game_service_1.listGame)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listGameHandler = listGameHandler;
//# sourceMappingURL=game.controller.js.map