/**
 * UZANTISIZ İTHAL ÇÖZÜCÜSÜ — prototipin `from '../core/format'` yazımı için.
 *
 * Prototip Vite ile koşuyor ve Vite uzantısız ithalleri kendi çözüyor. Node'un
 * ESM çözücüsü çözmez ve "Cannot find module" der. Bu kanca yalnız ŞU işi
 * yapar: çözülemeyen göreli bir yola sırayla `.ts` · `.tsx` · `/index.ts`
 * ekleyip dener. Kaynağa DOKUNMAZ.
 */
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

export async function resolve(specifier, context, next) {
  try {
    return await next(specifier, context);
  } catch (err) {
    if (!specifier.startsWith('.') && !specifier.startsWith('/')) throw err;
    const taban = new URL(specifier, context.parentURL ?? pathToFileURL(process.cwd() + '/'));
    for (const ek of ['.ts', '.tsx', '/index.ts', '/index.tsx']) {
      const aday = new URL(taban.href + ek);
      if (existsSync(fileURLToPath(aday))) return { url: aday.href, shortCircuit: true, format: 'module-typescript' };
    }
    throw err;
  }
}
