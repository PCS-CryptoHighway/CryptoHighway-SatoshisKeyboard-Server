"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const firebase_admin_1 = __importDefault(require("firebase-admin"));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const serviceAccount = require('../../../secrets/firebase-admin-key.json');
const logger_1 = __importDefault(require("./logger"));
/**
 * Firebase Admin SDK başlatma ve paylaşılmış instance.
 * Kimlik doğrulama ve token doğrulama işlemleri için kullanılır.
 */
try {
    if (!firebase_admin_1.default.apps.length) {
        firebase_admin_1.default.initializeApp({
            credential: firebase_admin_1.default.credential.cert(serviceAccount),
            storageBucket: 'cyriptohighway.firebasestorage.app',
        });
        logger_1.default.info('Firebase Admin initialized successfully.');
    }
}
catch (error) {
    logger_1.default.error('Firebase Admin initialization failed!', { error });
}
exports.default = firebase_admin_1.default;
//# sourceMappingURL=firebase.js.map