"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const fight_arena_schema_1 = require("./fight-arena.schema");
const express_1 = require("express");
const validator_1 = require("../../../core/middlewares/validator");
const fight_arena_controller_1 = require("./fight-arena.controller");
const schema_1 = require("../../../core/types/schema");
const router = (0, express_1.Router)();
router.post('/', (0, validator_1.validator)(fight_arena_schema_1.createFightArenaRequestSchema), fight_arena_controller_1.createFightArenaHandler);
router.post('/:id/join', (0, validator_1.validator)(fight_arena_schema_1.joinFightArenaRequestSchema), fight_arena_controller_1.joinFightArenaHandler);
router.post('/:id/quit', fight_arena_controller_1.quitFightArenaHandler);
router.post('/:id/ready', fight_arena_controller_1.readyToStartParticipantHandler);
router.delete('/:id', fight_arena_controller_1.cancelFightArenaHandler);
router.post('/:id/run', fight_arena_controller_1.runFightArenaHandler);
router.post('/:id/complete', (0, validator_1.validator)(fight_arena_schema_1.completeFightArenaRequestSchema), fight_arena_controller_1.completeFightArenaHandler);
router.get('/', (0, validator_1.validator)(schema_1.listItemRequestSchema), fight_arena_controller_1.listFightArenasHandler);
router.get('/:id', fight_arena_controller_1.getFightArenaHandler);
exports.default = router;
//# sourceMappingURL=fight-arena.route.js.map