import logger from './logger';
import { firebaseAdminMock, isFirebaseAuthMockEnabled } from '../../test-support/firebase-auth.mock';

/**
 * Firebase Admin SDK başlatma ve paylaşılmış instance.
 * Kimlik doğrulama ve token doğrulama işlemleri için kullanılır.
 */
let admin: any;

if (isFirebaseAuthMockEnabled()) {
  admin = firebaseAdminMock;
  logger.warn('Firebase Admin mock mode enabled.');
} else {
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
      logger.info('Firebase Admin initialized successfully.');
    }
  } catch (error) {
    logger.error('Firebase Admin initialization failed!', { error });
  }
  admin = firebaseAdmin;
}

export default admin;
