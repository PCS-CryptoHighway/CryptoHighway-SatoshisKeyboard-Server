/**
 * Sefer ret metinleri onay 96 mührü (Blok 410 · 410c). Defter: `sefer-ret-onay.defter.ts`.
 *
 *  O1 defterdeki her anahtarın baytı mühürle aynı (onaylı bayt değişmedi)
 *  O2 Blok 410/410c'nin ret anahtarlarının hepsi defterde (onaysız ret baytı yok)
 */
import { createHash } from 'crypto';
import { SEFER_METINLERI } from '../../src/features/sefer/sefer.icerik';
import { SEFER_RET_ONAYLI } from './sefer-ret-onay.defter';

const muhur = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex').slice(0, 12);
const METIN = SEFER_METINLERI as unknown as Record<string, string>;
const RET_ANAHTARLARI = ['tuketilirRetEn', 'tuketilirRetTr', 'techizatDegilRetEn', 'techizatDegilRetTr'];

describe('Sefer ret metinleri · onay 96 mührü', () => {
  it('O1 onaylı bayt = mühür', () => {
    const sapan = Object.entries(SEFER_RET_ONAYLI)
      .filter(([k, v]) => muhur(METIN[k] ?? '') !== v.muhur)
      .map(([k, v]) => `${k}: ${muhur(METIN[k] ?? '')} ≠ ${v.muhur}`);
    expect(sapan).toEqual([]);
  });

  it('O2 410/410c ret anahtarlarının hepsi onaylı defterde', () => {
    expect(RET_ANAHTARLARI.filter((k) => !(k in SEFER_RET_ONAYLI))).toEqual([]);
    expect(RET_ANAHTARLARI.every((k) => typeof METIN[k] === 'string')).toBe(true);
  });
});
