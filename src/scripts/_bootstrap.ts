// src/scripts/_bootstrap.ts
//
// Script-only environment bootstrap. CLI script'ler (`src/scripts/*.ts`)
// `ts-node` ile compile edilmeden direkt çalıştırılıyor. Bu script'lerde
// `import './_bootstrap'` ilk import olarak ekleyince dotenv.config çağrısı
// diğer import'lardan ÖNCE çalışır (ES module import sıralaması source
// order). Aksi takdirde TS hoisting yüzünden Prisma client DATABASE_URL'i
// göremeden init oluyor, silent fail veriyor (2026-06-12 reviewer-setup
// debug edildi).
//
// Kullanım:
//   // src/scripts/foo.ts
//   import './_bootstrap';   // EN ÜST satır
//   import prisma from '../core/config/db';
//   ...

import * as dotenv from 'dotenv';
import * as path from 'path';

const envPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envPath });
