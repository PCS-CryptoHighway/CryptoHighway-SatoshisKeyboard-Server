"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const logger_1 = __importDefault(require("./logger"));
const firebase_auth_mock_1 = require("../../test-support/firebase-auth.mock");
/**
 * Firebase Admin SDK başlatma ve paylaşılmış instance.
 * Kimlik doğrulama ve token doğrulama işlemleri için kullanılır.
 */
let admin;
if ((0, firebase_auth_mock_1.isFirebaseAuthMockEnabled)()) {
    admin = firebase_auth_mock_1.firebaseAdminMock;
    logger_1.default.warn('Firebase Admin mock mode enabled.');
}
else {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const firebaseAdmin = require('firebase-admin');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const serviceAccount = require('../../../secrets/firebase-admin-key.json');
    try {
        if (!firebaseAdmin.apps.length) {
            firebaseAdmin.initializeApp({
                credential: firebaseAdmin.credential.cert(serviceAccount),
                storageBucket: 'cyriptohighway.firebasestorage.app',
            });
            logger_1.default.info('Firebase Admin initialized successfully.');
        }
    }
    catch (error) {
        logger_1.default.error('Firebase Admin initialization failed!', { error });
    }
    admin = firebaseAdmin;
}
exports.default = admin;
//# sourceMappingURL=firebase.js.map