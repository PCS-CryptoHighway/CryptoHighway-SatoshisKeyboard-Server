/**
 * SK TR ONAY 219 · m3 kök durum ailesinin 429 satırı `durum.sinirli` (2026-11-05; KARAR 81 c — yazan onaylamaz)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: orkestra Onay 219 sonucu (denetim «ÇOK İSTEK» → «ÇOK FAZLA İSTEK» DÜZELT). Yön: EL-KITABI «i18n yönü»
 * (2026-11-05) — `m3` dahil her `sk.*` metni önce Server kataloğunda doğar, iOS `ayna.py --i18n` ile çeker; iOS satırı
 * (543, c7878af5) anahtar gelene dek kapılı. Sabitler ayrı ad (`ONAY_219_M3`, Onay 213 kalıbı).
 *
 *   M1 TR + EN onaylı baytta (sha256[:12]); durum ailesinde büyük harf + « · » (iki dilde aynı ayırıcı sayısı)
 *   M2 onaysız defterlerde değil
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

const ONAY_219_M3: Record<string, string> = { 'durum.sinirli': '6f921633655e' };
const ONAY_219_M3_EN: Record<string, string> = { 'durum.sinirli': 'e4e8bf49e281' };

describe('SK TR Onay 219 · m3 durum.sinirli', () => {
  it('M1 TR + EN onaylı baytta; büyük harf + « · » iki dilde aynı', () => {
    expect(Object.fromEntries(Object.keys(ONAY_219_M3).map((k) => [k, sha(TR[k] ?? '')]))).toEqual(ONAY_219_M3);
    expect(Object.fromEntries(Object.keys(ONAY_219_M3_EN).map((k) => [k, sha(EN[k] ?? '')]))).toEqual(ONAY_219_M3_EN);
    expect([EN['durum.sinirli'], TR['durum.sinirli']]).toEqual(['TOO MANY REQUESTS · WAIT A MINUTE', 'ÇOK FAZLA İSTEK · BİR DAKİKA BEKLE']);
    expect([TR['durum.sinirli'], EN['durum.sinirli']]).toEqual([TR['durum.sinirli']!.toLocaleUpperCase('tr'), EN['durum.sinirli']!.toUpperCase()]);
    expect(TR['durum.sinirli']!.split(' · ').length).toBe(EN['durum.sinirli']!.split(' · ').length);
  });
  it('M2 onaysız defterlerde değil', () => {
    expect(oku('index.json').i18n.onaysiz.tr).not.toContain('m3:durum.sinirli');
    expect(SOZ_374_I18N_ONAYSIZ).not.toContain('m3:durum.sinirli');
  });
});
