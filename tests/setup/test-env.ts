process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.FIREBASE_AUTH_MOCK = process.env.FIREBASE_AUTH_MOCK || 'true';
process.env.TEST_DB_RESET_MODE = process.env.TEST_DB_RESET_MODE || 'light';

// TEST DB KİLİDİ (2026-09-27): her worker'da, ilk test dosyasından önce — hedef `_test` değilse durur.
require('../utils/test-db-kilidi').testDbKilidi();
