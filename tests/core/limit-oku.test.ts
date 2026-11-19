/**
 * #177 — `limitOku(ham, varsayilan, tavan)` birim sözleşmesi (DB yok).
 * `limit=abc` → 400 (eskiden NaN → Prisma → 500); `limit=1e9` → tavan.
 */
import { limitOku } from '../../src/core/http/query';
import { HttpError } from '../../src/core/types/error';

describe('#177 limitOku', () => {
  it('yok / boş → varsayılan', () => {
    expect(limitOku(undefined, 50, 100)).toBe(50);
    expect(limitOku('', 50, 100)).toBe(50);
    expect(limitOku('  ', 50, 100)).toBe(50);
  });

  it('dizi → ilk eleman (firstQuery daraltması)', () => {
    expect(limitOku(['7', '9'], 50, 100)).toBe(7);
  });

  it('sayı değil → HttpError 400', () => {
    for (const ham of ['abc', 'NaN', 'Infinity', '-Infinity', '1e999']) {
      let hata: unknown;
      try {
        limitOku(ham, 50, 100);
      } catch (e) {
        hata = e;
      }
      expect(hata).toBeInstanceOf(HttpError);
      expect((hata as HttpError).statusCode).toBe(400);
    }
  });

  it('alt sınır 1', () => {
    expect(limitOku('0', 50, 100)).toBe(1);
    expect(limitOku('-5', 50, 100)).toBe(1);
  });

  it('üst sınır tavan', () => {
    expect(limitOku('1e9', 50, 100)).toBe(100);
    expect(limitOku('1000000', 100, 500)).toBe(500);
  });

  it('kesir aşağı yuvarlanır, meşru değer aynen', () => {
    expect(limitOku('12.7', 50, 100)).toBe(12);
    expect(limitOku('50', 50, 100)).toBe(50);
  });

  it('nesne / iç içe dizi → varsayılan (daraltılamaz)', () => {
    expect(limitOku({ a: 'b' }, 50, 100)).toBe(50);
    expect(limitOku([['1']], 50, 100)).toBe(50);
  });
});
