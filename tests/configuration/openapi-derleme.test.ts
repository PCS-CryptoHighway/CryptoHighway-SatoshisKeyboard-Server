/**
 * OpenAPI derlemesi — tam ağaç (M4 · S5-f birleşimi, 2026-09-29)
 *
 * `src/core/config/swagger.ts` ile aynı `apis` kalıbı `failOnErrors` ile
 * derlenir: tek bir bozuk `@openapi` bloğu (ör. tırnaksız `{id}` içeren
 * akış eşlemi — 09-29 `sk-piyasa/piyasa.route.ts`) bütün belgeyi düşürür.
 */
import swaggerJsdoc from 'swagger-jsdoc';

describe('OpenAPI tam ağaç derlemesi', () => {
  it('hatasız derlenir; M4 SK yolları belgede', () => {
    const spec = swaggerJsdoc({
      definition: { openapi: '3.0.0', info: { title: 'derleme', version: '1' } },
      apis: ['./src/features/**/*.ts'],
      failOnErrors: true,
    }) as { paths: Record<string, unknown> };
    const yollar = Object.keys(spec.paths);
    for (const y of ['/sk/lfk/focus/{id}', '/sk/merge-fall/{id}/finish', '/sk/arena/duel/{id}', '/sk/launch/{id}']) expect(yollar).toContain(y);
  });
});
