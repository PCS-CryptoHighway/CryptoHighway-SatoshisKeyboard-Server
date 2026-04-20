"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createUserHandler = createUserHandler;
exports.updateUserHandler = updateUserHandler;
exports.deleteUserHandler = deleteUserHandler;
exports.getUserHandler = getUserHandler;
exports.getUserMemoryCoreHandler = getUserMemoryCoreHandler;
exports.listUsersHandler = listUsersHandler;
exports.getUserActiveSubscriptionHandler = getUserActiveSubscriptionHandler;
exports.getUserSubscriptionsHandler = getUserSubscriptionsHandler;
const user_service_1 = require("./user.service");
const schema_1 = require("../../core/types/schema");
const user_mapper_1 = require("./user.mapper");
const subscription_service_1 = require("../subscription/subscription.service");
const redis_service_1 = require("../../core/services/redis.service");
const firebase_1 = __importDefault(require("../../core/config/firebase"));
const logger_1 = __importDefault(require("../../core/config/logger"));
/** Kimliği doğrulanmış kullanıcıyı oluşturur. */
async function createUserHandler(req, res, next) {
    try {
        const email = req.user.email;
        if (email) {
            try {
                const preVerified = await (0, redis_service_1.getCache)(`pre-verified:${email}`);
                if (preVerified) {
                    await firebase_1.default.auth().updateUser(req.user.uid, { emailVerified: true });
                    await (0, redis_service_1.delCache)(`pre-verified:${email}`);
                }
            }
            catch (error) {
                logger_1.default.warn('user.create.preverify.cache.unavailable', {
                    email,
                    error: String(error?.message ?? error),
                });
            }
        }
        const command = (0, user_mapper_1.toCreateCommand)(req);
        const user = await (0, user_service_1.createUser)(command);
        res.status(201).json(user);
    }
    catch (error) {
        next(error);
    }
}
/** Kimliği doğrulanmış kullanıcıyı günceller. */
async function updateUserHandler(req, res, next) {
    try {
        const command = (0, user_mapper_1.toUpdateCommand)(req);
        const user = await (0, user_service_1.updateUser)(command);
        res.status(201).json(user);
    }
    catch (error) {
        next(error);
    }
}
/** Kimliği doğrulanmış kullanıcıyı siler. */
async function deleteUserHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        await (0, user_service_1.deleteUser)(userId);
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
/** Kimliği doğrulanmış kullanıcıyı getirir. */
async function getUserHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const user = await (0, user_service_1.getUser)(userId);
        res.status(200).json(user);
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcının cüzdanını getirir. */
async function getUserMemoryCoreHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const memoryCore = await (0, user_service_1.getUserMemoryCore)(userId);
        res.status(200).json(memoryCore);
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcıları listeler (paged/list). */
async function listUsersHandler(req, res, next) {
    try {
        const query = schema_1.listItemRequestSchema.parse({ query: req.query });
        const result = await (0, user_service_1.listUsers)(query);
        res.status(200).json(result);
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcının aktif aboneliğini getirir. */
async function getUserActiveSubscriptionHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const subscription = await (0, subscription_service_1.getUserActiveSubscription)(userId);
        res.status(200).json({ data: subscription });
    }
    catch (error) {
        next(error);
    }
}
/** Kullanıcının tüm aboneliklerini getirir. */
async function getUserSubscriptionsHandler(req, res, next) {
    try {
        const { id: userId } = req.params;
        const subscriptions = await (0, subscription_service_1.getUserSubscriptions)(userId);
        res.status(200).json({ data: subscriptions });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=user.controller.js.map