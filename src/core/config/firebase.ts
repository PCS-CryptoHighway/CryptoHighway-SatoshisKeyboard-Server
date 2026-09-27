import logger from './logger';
import { firebaseAnahtarYolu } from './firebase-anahtar-yolu';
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
  // Yol `FIREBASE_ADMIN_KEY_FILE` ile değişebilir; varsayılan `secrets/firebase-admin-key.json`.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const serviceAccount = require(firebaseAnahtarYolu());

  try {
    if (!firebaseAdmin.apps.length) {
      firebaseAdmin.initializeApp({
        credential: firebaseAdmin.credential.cert(serviceAccount),
        storageBucket: 'cyriptohighway.firebasestorage.app',
      });
      logger.info('Firebase Admin initialized successfully.');
    }
  } catch (error) {
    // FIX (audit LOW): init hatası yutuluyordu → bozuk credential ile sunucu yine de ayağa
    // kalkıp auth/FCM/storage runtime'da sessizce çöküyordu. Fail-fast: yeniden fırlat ki
    // pm2 ESKİ process'i çalışır tutsun (bozuk deploy boot-smoke / /health'te yakalanır).
    logger.error('Firebase Admin initialization failed!', { error });
    throw error;
  }
  admin = firebaseAdmin;
}

export default admin;
