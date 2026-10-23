/**
 * Blok 408 · KARAR 124 — Sefer nesnesinin tek adı: teçhizat / gear (2026-10-23)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * DERSLER KARAR 124 (`KARAR-NOTU-124-SEFER-NESNESI-2026-10-23.md` §3): sefer türe bakmaz, her kazanılmış
 * `UserItem`'ı alır (`sefer.service.ts` → `seferEUygunMu`); relic onun yalnız bir türüdür (116 f) ve LFA
 * drop havuzu relic'i dışlar (`lfa.drop.ts` `RELIK_DISLAMA`). Eski EN «a relic dropped in LFA» gerçeğe
 * aykırıydı. Boş hâl iki dilde aynı nesneyi tek sözle anar. Bayt orkestranındır → onay 95 okur.
 *
 *   T1 `bosDurumTr` / `bosDurumEn` = not §3 baytları (sha256[:12] bd509ec9ddc8 / 050ffc249bb3; Blok 417 onay 98 «günlük» düştü)
 *   T2 Sefer oyuncu metninde TR «parça» 0, EN «relic» 0 (yorumlar sayılmaz)
 *   T3 400'ün T2 yolu artık boş hâli de görüyor: EN eşi «gear» → rol taramasına girer
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';

const sha12 = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);

/** Sefer metin nesnesinin bütün `…Tr` / `…En` dizeleri (iç içe yollar dahil). */
function* dizeler(o: unknown, yol = ''): Generator<[string, string]> {
  if (typeof o === 'string') yield [yol, o];
  else if (Array.isArray(o)) for (const [i, v] of o.entries()) yield* dizeler(v, `${yol}[${i}]`);
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) yield* dizeler(v, yol ? `${yol}.${k}` : k);
}

describe('Blok 408 · KARAR 124 — Sefer nesnesi teçhizat', () => {
  it('T1 bosDurumTr / bosDurumEn not §3 baytları', () => {
    const tr = "Sefere yollayacak teçhizat yok. Yol yalnız kazandığını alır: LFA'da düşen ya da tablonun ödediği teçhizat.";
    const en = 'Nothing to send out yet. The road takes only what you won — gear dropped in LFA, or gear the board paid you.';
    expect(SEFER_METINLERI.bosDurumTr).toBe(tr);
    expect(SEFER_METINLERI.bosDurumEn).toBe(en);
    expect(sha12(SEFER_METINLERI.bosDurumTr)).toBe('bd509ec9ddc8');
    expect(sha12(SEFER_METINLERI.bosDurumEn)).toBe('050ffc249bb3');
  });

  it('T2 Sefer oyuncu metninde TR «parça» 0 · EN «relic» 0', () => {
    const isabet: string[] = [];
    const tum = [...dizeler(SEFER_METINLERI)];
    for (const [k, v] of tum) {
      if (/Tr$/.test(k) && /parça/u.test(v.toLocaleLowerCase('tr-TR'))) isabet.push(`${k}: «${v}»`);
      if (/En$/.test(k) && /\brelic/i.test(v)) isabet.push(`${k}: «${v}»`);
    }
    expect(isabet).toEqual([]);
    // Vakum: tarayıcı gerçekten iki dili görüyor.
    expect(tum.filter(([k]) => /Tr$/.test(k)).length).toBeGreaterThan(10);
    expect(tum.filter(([k]) => /En$/.test(k)).length).toBeGreaterThan(10);
  });

  it('T3 boş hâlin EN eşi gear → 400 T2 rol taramasının kapsamında', () => {
    const t = fs.readFileSync(path.resolve(__dirname, '../../src/features/sefer/sefer.icerik.ts'), 'utf8');
    expect(t).toMatch(/bosDurumEn:\s*\n?\s*'[^']*\bgear\b/);
  });
});
