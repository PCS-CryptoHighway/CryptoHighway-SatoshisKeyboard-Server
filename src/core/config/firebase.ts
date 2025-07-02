import admin from 'firebase-admin';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const serviceAccount = require('../../../secrets/firebase-admin-key.json');

import logger from './logger';

// export let isInitialized = false;

try {
  if (!admin.apps.length) {
    admin.initializeApp({
      credential: admin.credential.cert(serviceAccount as admin.ServiceAccount),
    });
    logger.info('Firebase Admin initialized successfully.');
    // isInitialized = true;
  }
} catch (error) {
  logger.error('Firebase Admin initialization failed!', { error });
}

export default admin;
