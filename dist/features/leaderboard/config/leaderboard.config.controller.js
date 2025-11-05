"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.findAllHandler = exports.findByNameHandler = exports.deleteLeaderboardConfigHandler = exports.updateLeaderboardConfigHandler = exports.createLeaderboardConfigHandler = void 0;
const leaderboard_config_service_1 = require("./leaderboard.config.service");
//TODO: TESTLER  YAZILACAK
const createLeaderboardConfigHandler = async (req, res, next) => {
    try {
        const { name, strategy, rewardToken, sourceType, gameId, positionMode } = req.body;
        const command = { name, strategy, rewardToken, sourceType, gameId, positionMode };
        const result = await (0, leaderboard_config_service_1.createLeaderboardConfig)(command);
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createLeaderboardConfigHandler = createLeaderboardConfigHandler;
const updateLeaderboardConfigHandler = async (req, res, next) => {
    try {
        const { strategy, rewardToken, sourceType, gameId, positionMode } = req.body;
        const { name } = req.params;
        const command = { name, strategy, rewardToken, sourceType, gameId, positionMode };
        const result = await (0, leaderboard_config_service_1.updateLeaderboardConfig)(command);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.updateLeaderboardConfigHandler = updateLeaderboardConfigHandler;
const deleteLeaderboardConfigHandler = async (req, res, next) => {
    try {
        const { name } = req.params;
        await (0, leaderboard_config_service_1.deleteLeaderboardConfig)(name);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
};
exports.deleteLeaderboardConfigHandler = deleteLeaderboardConfigHandler;
const findByNameHandler = async (req, res, next) => {
    try {
        const { name } = req.params;
        const result = await (0, leaderboard_config_service_1.findByName)(name);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.findByNameHandler = findByNameHandler;
const findAllHandler = async (req, res, next) => {
    try {
        const result = await (0, leaderboard_config_service_1.findAll)();
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.findAllHandler = findAllHandler;
//# sourceMappingURL=leaderboard.config.controller.js.map