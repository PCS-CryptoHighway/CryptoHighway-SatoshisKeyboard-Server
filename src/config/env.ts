// src/config/env.ts
import dotenv from 'dotenv';
import path from 'path';

const nodeEnv = process.env.NODE_ENV || 'development';
const envPath = path.resolve(__dirname, `../../.env.${nodeEnv}`);
dotenv.config({ path: envPath });

console.log(`✅ Loaded environment: ${envPath}`);
