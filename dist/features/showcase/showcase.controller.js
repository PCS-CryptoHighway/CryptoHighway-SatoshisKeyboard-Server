"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.updateShowcaseHandler = exports.getShowcaseHandler = void 0;
const showcase_service_1 = require("./showcase.service");
const getShowcaseHandler = async (req, res) => {
    const userId = req.user?.uid;
    const result = await (0, showcase_service_1.getShowcase)(userId);
    res.status(200).json(result);
};
exports.getShowcaseHandler = getShowcaseHandler;
const updateShowcaseHandler = async (req, res) => {
    const userId = req.user?.uid;
    const { itemIds } = req.body;
    const result = await (0, showcase_service_1.updateShowcase)(userId, itemIds);
    res.status(200).json(result);
};
exports.updateShowcaseHandler = updateShowcaseHandler;
//# sourceMappingURL=showcase.controller.js.map