import dotenv from 'dotenv';
import path from 'path';
import logger from './logger';

const envPath = path.resolve(__dirname, '../../../.env');

dotenv.config({ path: envPath });

logger.info(`✅ Loaded environment: ${envPath}`);
logger.info(`NODE_ENV: ${process.env.NODE_ENV || 'not set'}`);
