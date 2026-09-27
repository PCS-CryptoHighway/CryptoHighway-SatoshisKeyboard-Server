/**
 * PORT ortamdan okunur, varsayılan 3000 (DENETIM-M1D-E2E-2026-09-28 §B2).
 * DB/Redis istemez.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { portOku, VARSAYILAN_PORT } from '../../src/core/config/port';

describe('PORT ortamdan', () => {
  it('yoksa ya da boşsa 3000', () => {
    expect(VARSAYILAN_PORT).toBe(3000);
    expect(portOku(undefined)).toEqual({ port: 3000, gecersiz: false });
    expect(portOku('')).toEqual({ port: 3000, gecersiz: false });
    expect(portOku('  ')).toEqual({ port: 3000, gecersiz: false });
  });

  it('geçerli değer aynen alınır', () => {
    expect(portOku('3001')).toEqual({ port: 3001, gecersiz: false });
    expect(portOku(' 8080 ')).toEqual({ port: 8080, gecersiz: false });
  });

  it('geçersiz değer sessizce başka porta düşmez: varsayılan + işaret', () => {
    for (const ham of ['abc', '0', '65536', '-1', '3000.5', '30O0']) {
      expect(portOku(ham)).toEqual({ port: 3000, gecersiz: true });
    }
  });

  it('server.ts sabit port taşımaz, portOku ile dinler', () => {
    const kod = readFileSync(join(__dirname, '../../src/server.ts'), 'utf8');
    expect(kod).not.toMatch(/const PORT\s*=\s*\d+/);
    expect(kod).toMatch(/portOku\(process\.env\.PORT\)/);
  });
});
