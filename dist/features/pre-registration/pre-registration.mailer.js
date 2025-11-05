"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.sendPreRegistrationEmail = sendPreRegistrationEmail;
exports.sendPreRegistrationSuccessEmail = sendPreRegistrationSuccessEmail;
// src/features/pre-registration/pre-registration.mailer.ts
const transporter_1 = __importDefault(require("../../core/config/transporter")); // senin transporter yolu
const pre_registration_utils_1 = require("./pre-registration.utils");
const VERIFY_BASE_URL = process.env.PREREG_VERIFY_URL;
// Örn: "https://api.cryptohighway.app/pre-registrations/verify" (GET endpoint)
const MAIL_FROM = process.env.MAIL_FROM || '"CryptoHighway" <no-reply@cryptohighway.app>';
const BRAND_NAME = process.env.BRAND_NAME || 'CryptoHighway';
const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'support@cryptohighway.app';
async function sendPreRegistrationEmail(email, token) {
    // Linki GET olarak üret: /verify?email=...&token=...
    const verifyUrl = `${VERIFY_BASE_URL}?email=${encodeURIComponent(email)}&token=${encodeURIComponent(token)}`;
    const { subject, html, text } = (0, pre_registration_utils_1.getPreRegistrationHtml)({
        email,
        verifyUrl,
        brandName: BRAND_NAME,
        supportEmail: SUPPORT_EMAIL,
    });
    const info = await transporter_1.default.sendMail({
        from: MAIL_FROM,
        to: email,
        subject,
        html,
        text,
    });
    return info; // messageId vb. loglayabilirsin
}
async function sendPreRegistrationSuccessEmail(email) {
    const { subject, html, text } = (0, pre_registration_utils_1.getPreRegistrationSuccessHtml)({
        email,
        siteUrl: process.env.SITE_URL || 'https://cryptohighway.app',
        brandName: 'CryptoHighway',
        // unsubscribeUrl: 'https://cryptohighway.app/unsubscribe?...', // varsa
    });
    const info = transporter_1.default.sendMail({
        to: email,
        subject,
        html,
        text,
        from: process.env.MAIL_FROM || 'Crypto Highway <no-reply@cryptohighway.app>',
    });
    return info;
}
//# sourceMappingURL=pre-registration.mailer.js.map