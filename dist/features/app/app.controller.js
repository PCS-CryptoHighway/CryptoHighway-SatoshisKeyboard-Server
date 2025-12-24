"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAppInfoByPlatformHandler = exports.updateAppInfoHandler = exports.createAppInfoHandler = void 0;
const app_service_1 = require("./app.service");
/** AppInfo oluşturur. */
const createAppInfoHandler = async (req, res, next) => {
    try {
        const { platform, minVersion, currentVersion } = req.body;
        const result = await (0, app_service_1.createAppInfo)({ platform, minVersion, currentVersion });
        res.status(201).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createAppInfoHandler = createAppInfoHandler;
/** AppInfo günceller. */
const updateAppInfoHandler = async (req, res, next) => {
    try {
        const { platform } = req.params;
        const { minVersion, currentVersion } = req.body;
        const result = await (0, app_service_1.updateAppInfo)({
            platform: platform,
            minVersion,
            currentVersion,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.updateAppInfoHandler = updateAppInfoHandler;
/** Platforma göre AppInfo getirir (Public). */
const getAppInfoByPlatformHandler = async (req, res, next) => {
    try {
        const { platform } = req.params;
        const result = await (0, app_service_1.getAppInfoByPlatform)(platform);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getAppInfoByPlatformHandler = getAppInfoByPlatformHandler;
//# sourceMappingURL=app.controller.js.map