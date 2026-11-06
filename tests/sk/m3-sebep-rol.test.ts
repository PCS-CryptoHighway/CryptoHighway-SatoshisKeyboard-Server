/**
 * SK M3-SEBEP · piyasa kilit/hata sebebi = ders sebebi rolü (2026-11-07, 544 bulgusu, rol kuralı)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Neden: `SKPiyasaBirincilTus` / `SKPiyasaIkincilTus` kapalıyken altına tek satır SEBEP yazar. Ders
 * sebepleri (`train:p09.kilit.*`, `train:p10.kilit.*`, `paket:hata.*`) cümle biçimindeydi; M3 piyasa
 * sebepleri (`SKPiyasaHatasi.metin` → `m3:piyasa.hata.*`, form/emir `eksik`) BÜYÜK harf + « · » —
 * aynı rol iki yazım. 17 söz cümle biçimine döndü; anlam ve sayılar aynı. TR Onay 230'u bekler.
 *
 *   R1 17 sözün her biri EN + TR: büyük harfle başlar, küçük harf taşır (BÜYÜK HARF satır değil),
 *      nokta ile biter, « · » ayırıcısı yok; iki dilde aynı cümle sayısı
 *   R2 `piyasa.hata.*` ailesinin TAMAMI bu listede (yeni hata sözü büyük harfle doğamaz)
 *   R3 sayılar korunur: EN ve TR aynı sayı kümesi (2–24 · 2–8 · 6)
 *   R4 Onay 230 bekleyişi: 17 anahtar `index.json` + `soz-374.defter` onaysız listelerinde, ikisi eşit
 *   R5 `durum.*` (bağlantı durumu rozeti, başka rol) büyük harf kalır
 */
import fs from 'fs';
import path from 'path';

import { SOZ_374_I18N_ONAYSIZ } from './soz-374.defter';

const SK = path.resolve(__dirname, '../../src/content/sk');
const oku = (...p: string[]) => JSON.parse(fs.readFileSync(path.join(SK, ...p), 'utf8'));
const EN: Record<string, string> = oku('i18n/en/m3.json');
const TR: Record<string, string> = oku('i18n/tr/m3.json');

const HATA = [
  'bakiye', 'bitti', 'bulunamadi', 'emirKapali', 'gold', 'istekReddi', 'kurucu', 'pozisyonAcik',
  'pozisyonKapali', 'short', 'talepBugun', 'talepYok', 'ticker', 'tickerAlinmis', 'token',
].map((k) => `piyasa.hata.${k}`);
const SEBEP = [...HATA, 'piyasa.form.eksik', 'piyasa.emir.eksik'];

const cumleSayisi = (s: string) => s.split(/\.(?:\s|$)/).filter(Boolean).length;
const sayilar = (s: string) => (s.match(/\d+/g) ?? []).join(',');

describe('SK M3-sebep · piyasa sebebi cümle biçimi', () => {
  it('R1 17 söz EN + TR cümle biçimi, ayırıcısız, aynı cümle sayısı', () => {
    expect(SEBEP).toHaveLength(17);
    const ihlal: string[] = [];
    for (const k of SEBEP) {
      for (const [dil, v, yerel] of [['en', EN[k], 'en'], ['tr', TR[k], 'tr']] as const) {
        if (typeof v !== 'string' || !v) { ihlal.push(`${dil} ${k} yok`); continue; }
        if (v[0] !== v[0]!.toLocaleUpperCase(yerel)) ihlal.push(`${dil} ${k} küçük harfle başlıyor`);
        if (v === v.toLocaleUpperCase(yerel)) ihlal.push(`${dil} ${k} BÜYÜK harf satır: ${v}`);
        if (!v.endsWith('.')) ihlal.push(`${dil} ${k} noktasız`);
        if (v.includes(' · ')) ihlal.push(`${dil} ${k} « · » ayırıcısı`);
      }
      if (EN[k] && TR[k] && cumleSayisi(EN[k]!) !== cumleSayisi(TR[k]!)) ihlal.push(`${k} cümle sayısı EN≠TR`);
    }
    expect(ihlal).toEqual([]);
  });

  it('R2 piyasa.hata ailesinin tamamı listede', () => {
    expect(Object.keys(EN).filter((k) => k.startsWith('piyasa.hata.')).sort()).toEqual([...HATA].sort());
    expect(Object.keys(TR).filter((k) => k.startsWith('piyasa.hata.')).sort()).toEqual([...HATA].sort());
  });

  it('R3 sayılar korunur (EN = TR; form 2–24 · 2–8, süre 6)', () => {
    for (const k of SEBEP) expect([k, sayilar(TR[k]!)]).toEqual([k, sayilar(EN[k]!)]);
    expect(sayilar(EN['piyasa.form.eksik']!)).toBe('2,24,2,8');
    expect(sayilar(EN['piyasa.hata.ticker']!)).toBe('2,8');
    expect(sayilar(EN['piyasa.hata.bitti']!)).toBe('6');
  });

  it('R4 Onay 230 bekleyişi: iki onaysız defterde, eşit', () => {
    const defter: string[] = oku('index.json').i18n.onaysiz.tr;
    for (const k of SEBEP) {
      expect(defter).toContain(`m3:${k}`);
      expect(SOZ_374_I18N_ONAYSIZ).toContain(`m3:${k}`);
    }
    expect([...SOZ_374_I18N_ONAYSIZ].sort()).toEqual([...defter].sort());
  });

  it('R5 durum ailesi (bağlantı rozeti) büyük harf kalır', () => {
    const durum = Object.keys(EN).filter((k) => k.startsWith('durum.'));
    expect(durum.length).toBeGreaterThan(0);
    for (const k of durum) {
      expect([k, EN[k]]).toEqual([k, EN[k]!.toUpperCase()]);
      expect([k, TR[k]]).toEqual([k, TR[k]!.toLocaleUpperCase('tr')]);
    }
  });
});
