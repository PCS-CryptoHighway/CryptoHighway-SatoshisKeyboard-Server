"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.cancelFightArenaHandler = exports.getFightArenaHandler = exports.listFightArenasHandler = exports.completeFightArenaHandler = exports.runFightArenaHandler = exports.readyToStartParticipantHandler = exports.quitFightArenaHandler = exports.joinFightArenaHandler = exports.createFightArenaHandler = void 0;
const fight_arena_service_1 = require("./fight-arena.service");
const schema_1 = require("../../../core/types/schema");
const createFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.createFightArena)({ ...req.body, hostId: req.user?.uid });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createFightArenaHandler = createFightArenaHandler;
const joinFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.joinFightArena)({
            ...req.body,
            userId: req.user?.uid,
            fightArenaId: req.params.id,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.joinFightArenaHandler = joinFightArenaHandler;
const quitFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.quitFightArena)({
            userId: req.user?.uid,
            fightArenaId: req.params.id,
        });
        if (result)
            res.status(200).json({ data: result });
        else
            res.status(204).json();
    }
    catch (error) {
        next(error);
    }
};
exports.quitFightArenaHandler = quitFightArenaHandler;
const readyToStartParticipantHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.readyToStartParticipant)({
            userId: req.user?.uid,
            fightArenaId: req.params.id,
        });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.readyToStartParticipantHandler = readyToStartParticipantHandler;
const runFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.runFightArena)({ userId: req.user?.uid, fightArenaId: req.params.id });
        res.status(201).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.runFightArenaHandler = runFightArenaHandler;
const completeFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.completeFightArena)({
            ...req.body,
            fightArenaId: req.params.id,
            hostId: req.user?.uid,
        });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.completeFightArenaHandler = completeFightArenaHandler;
const listFightArenasHandler = async (req, res, next) => {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, fight_arena_service_1.listFightArenas)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
};
exports.listFightArenasHandler = listFightArenasHandler;
const getFightArenaHandler = async (req, res, next) => {
    try {
        const result = await (0, fight_arena_service_1.getFightArena)(req.params.id);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getFightArenaHandler = getFightArenaHandler;
const cancelFightArenaHandler = async (req, res, next) => {
    try {
        await (0, fight_arena_service_1.cancelFightArena)({ fightArenaId: req.params.id, hostId: req.user?.uid });
        res.status(204).json();
    }
    catch (error) {
        next(error);
    }
};
exports.cancelFightArenaHandler = cancelFightArenaHandler;
//# sourceMappingURL=fight-arena.controller.js.map