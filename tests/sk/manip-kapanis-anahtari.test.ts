/**
 * MANİP KAPANIŞ SEBEBİ ↔ m3 ANAHTARI (2026-10-08, Blok 87)
 * ════════════════════════════════════════════════════════
 *
 * Neden: manip pozisyonu dört sebeple kapanır (`MANIP_KAPANIS_SEBEPLERI`:
 * manual · liquidation · trial-ended · legend-lost) ama m3 kataloğunda yalnız
 * ilk ikisinin satırı vardı (`piyasa.pozisyon.kapandi` · `.likide`). iOS
 * kapanan satırı `trial-ended` / `legend-lost` için terminalin sebep
 * anahtarından alıp istemcide büyütüyordu (`SKManipBileti.swift`), yani aynı
 * rol (m3 pozisyon kapanış sebebi) iki katalogdan ve iki biçimden geliyordu.
 *
 *   K1 her kapanış sebebinin m3'te EN ve TR anahtarı var (eşleme tam)
 *   K2 m3 sebep satırı kardeşleri gibi büyük harfle saklanır (TR yerel büyütme)
 *   K3 sunucunun koyduğu sebepler (liquidation · trial-ended · legend-lost)
 *      terminal sebep metniyle aynı sözdür — yalnız büyütülmüş hâli
 *   K4 manifest sayımı (`index.json` anahtar + grup m3) JSON'la eşit
 */
import fs from 'fs';
import path from 'path';
import { MANIP_KAPANIS_SEBEPLERI, type ManipKapanisSebebi } from '../../src/features/sk-piyasa/manip-market.rules';

const EV = path.resolve(__dirname, '../../src/content/sk/i18n');
const MANIFEST = path.resolve(__dirname, '../../src/content/sk/index.json');
const DILLER = ['en', 'tr'] as const;
type Dil = (typeof DILLER)[number];
const YEREL: Record<Dil, string> = { en: 'en', tr: 'tr' };

const oku = (dil: Dil, grup: string): Record<string, string> =>
  JSON.parse(fs.readFileSync(path.join(EV, dil, `${grup}.json`), 'utf8'));

/** Kapanış sebebi → m3 anahtarı (istemcilerin okuyacağı tek yer). */
const M3_ANAHTARI = {
  manual: 'piyasa.pozisyon.kapandi',
  liquidation: 'piyasa.pozisyon.likide',
  'trial-ended': 'piyasa.pozisyon.denemeBitti',
  'legend-lost': 'piyasa.pozisyon.klavyeKaybedildi',
} as const satisfies Record<ManipKapanisSebebi, string>;

/** Sunucunun koyduğu sebep → terminalin aynı rol metni. */
const TERMINAL_ANAHTARI: Partial<Record<ManipKapanisSebebi, string>> = {
  liquidation: 'sebep.liquidation',
  'trial-ended': 'sebep.trialEnded',
  'legend-lost': 'sebep.legendLost',
};

describe('manip kapanış sebebi ↔ m3 anahtarı', () => {
  it.each(DILLER)('K1 [%s] her kapanış sebebinin m3 anahtarı var', (dil) => {
    const m3 = oku(dil, 'm3');
    const eksik = MANIP_KAPANIS_SEBEPLERI.filter((s) => typeof m3[M3_ANAHTARI[s]] !== 'string' || !m3[M3_ANAHTARI[s]]);
    expect(eksik).toEqual([]);
  });

  it.each(DILLER)('K2 [%s] m3 sebep satırı büyük harfle saklanır', (dil) => {
    const m3 = oku(dil, 'm3');
    for (const s of MANIP_KAPANIS_SEBEPLERI) {
      const v = m3[M3_ANAHTARI[s]] ?? '';
      expect([s, v]).toEqual([s, v.toLocaleUpperCase(YEREL[dil])]);
    }
  });

  it.each(DILLER)('K3 [%s] sunucu sebebi terminal sözüyle aynı (büyütülmüş)', (dil) => {
    const m3 = oku(dil, 'm3');
    const t = oku(dil, 'terminal');
    for (const [s, tk] of Object.entries(TERMINAL_ANAHTARI) as [ManipKapanisSebebi, string][]) {
      expect(t[tk]).toBeTruthy();
      expect([s, m3[M3_ANAHTARI[s]]]).toEqual([s, t[tk].toLocaleUpperCase(YEREL[dil])]);
    }
  });

  it('K4 manifest sayımı JSON ile eşit (anahtar + grup m3)', () => {
    const man = (JSON.parse(fs.readFileSync(MANIFEST, 'utf8')) as { i18n: { anahtar: number; grup: Record<string, number> } }).i18n;
    const gruplar = fs.readdirSync(path.join(EV, 'en')).filter((f) => f.endsWith('.json'));
    const toplam = gruplar.reduce((n, f) => n + Object.keys(oku('en', f.replace(/\.json$/, ''))).length, 0);
    expect(man.grup.m3).toBe(Object.keys(oku('en', 'm3')).length);
    expect(man.anahtar).toBe(toplam);
  });
});
