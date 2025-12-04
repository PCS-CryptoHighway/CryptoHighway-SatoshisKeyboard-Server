"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const click_controller_1 = require("./click.controller");
const router = (0, express_1.Router)();
router.post('/', click_controller_1.clickHandler);
exports.default = router;
//# sourceMappingURL=click.route.js.map