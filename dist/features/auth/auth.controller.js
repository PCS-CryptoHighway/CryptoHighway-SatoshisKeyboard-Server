"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendVerificationCodeHandler = sendVerificationCodeHandler;
exports.confirmVerificationHandler = confirmVerificationHandler;
exports.resetPasswordHandler = resetPasswordHandler;
exports.checkEmailHandler = checkEmailHandler;
exports.checkUsernameHandler = checkUsernameHandler;
exports.checkUserExistenceHandler = checkUserExistenceHandler;
exports.loginHandler = loginHandler;
const crypto_1 = __importStar(require("crypto"));
const getVerificationHtml_1 = require("../../utils/getVerificationHtml");
const redisKey_1 = require("../../utils/redisKey");
const error_1 = require("../../core/types/error");
const db_1 = __importDefault(require("../../core/config/db"));
const logger_1 = __importDefault(require("../../core/config/logger"));
const redis_service_1 = require("../../core/services/redis.service");
const nodemailer_1 = __importDefault(require("nodemailer"));
const auth_schema_1 = require("./auth.schema");
const auth_schema_2 = require("./auth.schema");
const firebase_1 = __importDefault(require("../../core/config/firebase"));
const user_service_1 = require("../user/user.service");
const firebaseRestApi_1 = require("../../utils/firebaseRestApi");
/**
 * Kullanıcıya doğrulama kodu gönderir.
 * - 4 haneli kod üretir ve kısa süreliğine Redis'te saklar.
 * - SMTP üzerinden e-posta ile gönderir.
 */
async function sendVerificationCodeHandler(req, res, next) {
    try {
        logger_1.default.info('auth.verification.code.start');
        const { email } = req.body;
        const code = (0, crypto_1.randomInt)(1000, 9999).toString();
        logger_1.default.debug('auth.verification.code.cached', { code });
        await (0, redis_service_1.setCache)((0, redisKey_1.getVerificationKey)(email), code, 60 * 1000);
        const transporter = nodemailer_1.default.createTransport({
            host: process.env.SMTP_HOST,
            port: 465,
            secure: true,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS,
            },
        });
        const subject = 'CryptoHighway Doğrulama Kodu';
        const text = `Doğrulama kodunuz: ${code}`;
        const info = await transporter.sendMail({
            from: 'CryptoHighway <noreply@cryptohighway.app>',
            to: email,
            subject,
            text,
            html: (0, getVerificationHtml_1.getHtmlTemplate)(code),
        });
        if (info.rejected?.length) {
            logger_1.default.warn('Mail rejected by SMTP server', { rejected: info.rejected });
            throw new error_1.HttpError(500, 'Failed to deliver email', undefined, error_1.ErrorCode.INTERNAL_ERROR);
        }
        logger_1.default.info('Verification code is sended', { email, info });
        res.status(200).json({ message: 'Verification code is sended to ' + email });
    }
    catch (error) {
        next(error);
    }
}
const RESET_TOKEN_TTL_SECONDS = 15 * 60;
/**
 * Kullanıcının doğrulama kodunu onaylar.
 * - Redis'teki kod ile eşleşmesini kontrol eder.
 * - Kullanıcıyı `isVerified=true` olarak günceller.
 */
async function confirmVerificationHandler(req, res, next) {
    try {
        const { email, code, type } = auth_schema_1.confirmVerificationSchema.parse(req).body;
        const redisCode = await (0, redis_service_1.getCache)((0, redisKey_1.getVerificationKey)(email));
        logger_1.default.debug('auth.confirm.verification.start', {
            email,
            type,
            code,
            redisCode,
        });
        if (!redisCode || redisCode !== code) {
            throw new error_1.HttpError(400, 'Invalid or expired verification code', undefined, error_1.ErrorCode.EXPIRED_TOKEN);
        }
        if (type === 'pre-verify') {
            await (0, redis_service_1.delCache)((0, redisKey_1.getVerificationKey)(email));
            await (0, redis_service_1.setCache)(`pre-verified:${email}`, 'true', 1800);
            logger_1.default.info('auth.verify.pre-verify.success', { email });
            res.status(200).json({ message: 'Email pre-verified' });
            return;
        }
        if (type === 'signup') {
            try {
                const user = await firebase_1.default.auth().getUserByEmail(email);
                const uid = user.uid;
                await firebase_1.default.auth().updateUser(uid, { emailVerified: true });
                await (0, redis_service_1.delCache)((0, redisKey_1.getVerificationKey)(email));
                logger_1.default.info('auth.verify.signup.success', { email });
                res.status(200).json({
                    message: 'verification is successfull',
                });
            }
            catch (err) {
                throw err;
            }
        }
        // reset-password flow: allow firebase-only users too
        let uid = null;
        const user = await db_1.default.user.findUnique({ where: { email } });
        if (user) {
            uid = user.id;
        }
        else {
            try {
                const fbUser = await firebase_1.default.auth().getUserByEmail(email);
                uid = fbUser.uid;
            }
            catch {
                await (0, redis_service_1.delCache)((0, redisKey_1.getVerificationKey)(email));
                logger_1.default.warn('auth.verify.reset.user_not_found', { email });
                throw new error_1.HttpError(400, 'Invalid or expired verification code');
            }
        }
        const resetToken = crypto_1.default.randomBytes(32).toString('base64url');
        await (0, redis_service_1.setCache)((0, redisKey_1.getResetTokenKey)(email), JSON.stringify({
            userId: uid,
            email,
            createdAt: Date.now(),
            used: false,
            resetToken: resetToken,
        }), RESET_TOKEN_TTL_SECONDS);
        await (0, redis_service_1.delCache)((0, redisKey_1.getVerificationKey)(email));
        logger_1.default.info('auth.verify.reset.success', {
            email: email,
            userId: uid,
            ttl: RESET_TOKEN_TTL_SECONDS,
        });
        res.status(200).json({
            resetToken,
            expiresIn: RESET_TOKEN_TTL_SECONDS,
            message: 'verification is successful',
        });
    }
    catch (error) {
        next(error);
    }
}
async function resetPasswordHandler(req, res, next) {
    try {
        const { email, password, resetToken } = auth_schema_1.resetPasswordSchema.parse(req).body;
        const cacheVal = await (0, redis_service_1.getCache)((0, redisKey_1.getResetTokenKey)(email));
        logger_1.default.info('auth.reset-password.start', { email, password, resetToken });
        if (!cacheVal) {
            throw new error_1.HttpError(404, 'Reset token not found or expired');
        }
        const tokenData = JSON.parse(cacheVal);
        if (tokenData.used) {
            throw new error_1.HttpError(410, 'Reset token already used');
        }
        if (tokenData.resetToken !== resetToken) {
            throw new error_1.HttpError(400, 'Invalid reset token');
        }
        const uid = tokenData.userId;
        try {
            await firebase_1.default.auth().updateUser(uid, { password });
            await firebase_1.default.auth().revokeRefreshTokens(uid);
        }
        catch (e) {
            await (0, redis_service_1.delCache)((0, redisKey_1.getResetTokenKey)(email));
            throw e;
        }
        await (0, redis_service_1.delCache)((0, redisKey_1.getResetTokenKey)(email));
        res.status(204).send();
    }
    catch (error) {
        next(error);
    }
}
async function checkEmailHandler(req, res, next) {
    try {
        logger_1.default.info('auth.verification.code.start');
        const { email } = auth_schema_1.checkEmailSchema.parse(req).body;
        const user = await firebase_1.default.auth().getUserByEmail(email);
        res.status(200).json({ data: { exists: true } });
    }
    catch (error) {
        if (error?.code === 'auth/user-not-found') {
            res.status(200).json({ data: { exists: false } });
        }
        next(error);
    }
}
async function checkUsernameHandler(req, res, next) {
    try {
        const { username } = req.body;
        const exists = await (0, user_service_1.existsByUsername)(username);
        res.status(200).json({ data: { exists } });
    }
    catch (error) {
        next(error);
    }
}
async function checkUserExistenceHandler(req, res, next) {
    try {
        const { email } = req.body;
        const exists = await (0, user_service_1.existsByEmail)(email);
        res.status(200).json({ data: { exists } });
    }
    catch (error) {
        next(error);
    }
}
async function loginHandler(req, res, next) {
    try {
        const { email, password } = auth_schema_2.loginSchema.parse(req).body;
        const { idToken, localId } = await (0, firebaseRestApi_1.signInTestUser)(email, password);
        res.status(200).json({
            data: {
                token: idToken,
                userId: localId,
            },
        });
    }
    catch (error) {
        next(error);
    }
}
//# sourceMappingURL=auth.controller.js.map