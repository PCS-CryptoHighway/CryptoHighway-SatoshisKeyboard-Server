"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAvatarsHandler = void 0;
const avatar_service_1 = require("./avatar.service");
const getAvatarsHandler = async (req, res, next) => {
    try {
        const { kind } = req.query;
        const avatars = await (0, avatar_service_1.getAvatars)(kind);
        res.status(200).json({ data: avatars });
    }
    catch (error) {
        next(error);
    }
};
exports.getAvatarsHandler = getAvatarsHandler;
//# sourceMappingURL=avatar.controller.js.map