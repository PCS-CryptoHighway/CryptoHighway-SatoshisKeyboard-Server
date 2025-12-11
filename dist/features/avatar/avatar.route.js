"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const avatar_controller_1 = require("./avatar.controller");
const router = (0, express_1.Router)();
router.get('/', avatar_controller_1.getAvatarsHandler);
exports.default = router;
//# sourceMappingURL=avatar.route.js.map