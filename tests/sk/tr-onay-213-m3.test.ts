/**
 * SK TR ONAY 213 · m3 kök durum ailesinin dürüst 4xx satırı (2026-11-02; KARAR 81 c — yazan onaylamaz)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: `DENETIM-TR-ONAY-213-2026-11-02.md` — iki `m3:` anahtarı ONAY, bayt aynen. Anahtarlar iOS'ta doğar
 * (554 4xx-3, iOS 9dd01596); Server aynası `i18n-tohum --ref 9dd01596` (a7dc1e8a). Aynı numaranın `train:` iki
 * anahtarı 542'nin dalında `sk-train-etiket`te mühürlenir — bu dosyanın sabitleri ayrı ad (`ONAY_213_M3`).
 *
 *   M1 TR + EN onaylı baytta (sha256[:12]); satır değişirse kırmızı (yeni Onay gerekir)
 *   M2 rol ailesi: `durum` ailesi büyük harf, ayırıcısız. `piyasa.hata` M3-sebep'ten (2026-11-07, 544 bulgusu) beri
 *      ders sebepleriyle aynı rol → cümle biçimi; `piyasa.hata.istekReddi` yeni baytı Onay 230'da mühürlendi (`m3-sebep-rol` R6)
 *   M3 onaysız defterlerde değil (`index.json` + `soz-374.defter`)
 */
import { createHash } from 'crypto';
import fs from 'fs';
import path from 'path';

import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
const sha = (t: string) => createHash('sha256').update(t, 'utf8').digest('hex').slice(0, 12);
const EN: Record<string, string> = oku('i18n/en/m3.json');
const TR: Record<string, string> = oku('i18n/tr/m3.json');

// M3-sebep: `piyasa.hata.istekReddi` («İSTEK · KABUL EDİLMEDİ» 5889cb991157 / b791b5e42f0e) cümle biçimine döndü → Onay 230 ONAY; yeni mühür `m3-sebep-rol` R6.
const ONAY_213_M3: Record<string, string> = { 'durum.istekReddi': '9f245c2a9303' };
const ONAY_213_M3_EN: Record<string, string> = { 'durum.istekReddi': '237370318330' };

describe('SK TR Onay 213 · m3 istekReddi', () => {
  it('M1 TR + EN onaylı baytta', () => {
    expect(Object.fromEntries(Object.keys(ONAY_213_M3).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_213_M3);
    expect(Object.fromEntries(Object.keys(ONAY_213_M3_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_213_M3_EN);
    expect(TR['durum.istekReddi']).toBe('İSTEK KABUL EDİLMEDİ');
  });
  it('M2 rol ailesi: durum büyük harf; piyasa.hata cümle biçimi (ders sebepleriyle aynı rol, M3-sebep)', () => {
    expect([TR['durum.istekReddi'], EN['durum.istekReddi']]).toEqual([TR['durum.istekReddi']!.toLocaleUpperCase('tr'), EN['durum.istekReddi']!.toUpperCase()]);
    expect([TR['piyasa.hata.istekReddi'], EN['piyasa.hata.istekReddi']]).toEqual(['İstek kabul edilmedi.', 'Request not accepted.']);
    expect([TR['piyasa.hata.tickerAlinmis'], EN['piyasa.hata.tickerAlinmis']]).toEqual(['Ticker alınmış.', 'Ticker taken.']);
  });
  it('M3 onaysız defterlerde değil', () => {
    const defter: string[] = oku('index.json').i18n.onaysiz.tr;
    for (const k of Object.keys(ONAY_213_M3)) {
      expect(defter).not.toContain(`m3:${k}`);
      expect(SOZ_374_I18N_ONAYSIZ).not.toContain(`m3:${k}`);
    }
  });
});
