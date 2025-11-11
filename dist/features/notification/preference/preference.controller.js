"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.getUserNotificationPreferenceHandler = exports.createOrUpdateUserNotificationPreferenceHandler = void 0;
const preference_service_1 = require("./preference.service");
const error_1 = require("../../../core/types/error");
//TODO: Testler yazılacak
const createOrUpdateUserNotificationPreferenceHandler = async (req, res, next) => {
    try {
        const result = await (0, preference_service_1.createOrUpdateUserNotificationPreference)({
            ...req.body,
            userId: req.user?.uid,
        });
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.createOrUpdateUserNotificationPreferenceHandler = createOrUpdateUserNotificationPreferenceHandler;
const getUserNotificationPreferenceHandler = async (req, res, next) => {
    try {
        if (!req.user?.uid)
            throw new error_1.HttpError(401, 'Unauthorized');
        const result = await (0, preference_service_1.getUserNotificationPreference)(req.user.uid);
        res.status(200).json({ data: result });
    }
    catch (error) {
        next(error);
    }
};
exports.getUserNotificationPreferenceHandler = getUserNotificationPreferenceHandler;
//# sourceMappingURL=preference.controller.js.map