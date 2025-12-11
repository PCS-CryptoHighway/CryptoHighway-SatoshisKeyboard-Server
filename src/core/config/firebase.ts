import admin from 'firebase-admin';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const serviceAccount = require('../../../secrets/firebase-admin-key.json');

import logger from './logger';

/**
 * Firebase Admin SDK başlatma ve paylaşılmış instance.
 * Kimlik doğrulama ve token doğrulama işlemleri için kullanılır.
 */
try {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
      storageBucket: 'cyriptohighway.firebasestorage.app',
    });
    logger.info('Firebase Admin initialized successfully.');
  }
} catch (error) {
  logger.error('Firebase Admin initialization failed!', { error });
}

export default admin;
