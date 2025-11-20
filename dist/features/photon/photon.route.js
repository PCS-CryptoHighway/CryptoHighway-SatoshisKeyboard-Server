"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const key_route_1 = __importDefault(require("./key/key.route"));
const minerift_route_1 = __importDefault(require("./minerift/minerift.route"));
const photon_middleware_1 = require("./photon.middleware");
const fight_arena_route_1 = __importDefault(require("./fightarena/fight-arena.route"));
const mergefall_route_1 = __importDefault(require("./mergefall/mergefall.route"));
const router = (0, express_1.Router)();
router.use('/key', key_route_1.default);
router.use('/minerift', (0, photon_middleware_1.validateApiKey)(['minerift:room:create', 'minerift:room:join', 'minerift:score:submit'], 'minerift'), minerift_route_1.default);
router.use('/fightarena', (0, photon_middleware_1.validateApiKey)([
    'fightarena:create',
    'fightarena:join',
    'fightarena:quit',
    'fightarena:ready-to-start',
    'fightarena:run',
    'fightarena:complete',
], 'fight-arena'), fight_arena_route_1.default);
router.use('/mergefall', (0, photon_middleware_1.validateApiKey)(['mergefall:create', 'mergefall:score:submit', 'mergefall:finish'], 'mergefall'), mergefall_route_1.default);
exports.default = router;
//# sourceMappingURL=photon.route.js.map