"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.clickHandler = void 0;
const click_service_1 = require("./click.service");
const clickHandler = async (req, res, next) => {
    (0, click_service_1.click)(req.user.uid).catch(error => next(error));
    res.status(202).json({ message: 'Clicked' });
};
exports.clickHandler = clickHandler;
//# sourceMappingURL=click.controller.js.map