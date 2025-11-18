"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const key_route_1 = __importDefault(require("./key/key.route"));
const minerift_route_1 = __importDefault(require("./minerift/minerift.route"));
const photon_middleware_1 = require("./photon.middleware");
const router = (0, express_1.Router)();
router.use('/key', key_route_1.default);
router.use('/minerift', (0, photon_middleware_1.validateApiKey)(['room:create', 'room:join', 'score:submit']), minerift_route_1.default);
exports.default = router;
//# sourceMappingURL=photon.route.js.map