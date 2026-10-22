/**
 * ⓘ ÜRÜN SATIRI MOD ADI · Blok 228 (2026-10-15; plan §0.3 Canlı dil · KARAR v19)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prototipin mod adı Play/Craft her yerde Fun/Ranked'dir. Süpürme `urun`a
 * dokunmaz (İ3), bu yüzden prototipten taşınan üç `urun` satırı eski adı
 * taşıyordu. Karar aynı, söz değişir: `tools/sk-icerik/urun-canli-dil.mjs`
 * (`once`/`sonra`, tutmayan bayat → `--denetle` fark, yazma reddi).
 *
 *   M1 hiçbir ⓘ `urun` satırında mod adı Play/Craft yok (EN)
 *   M2 üç satır bayt bayt (craft.mode · terminal.markets · terminal.battery; Blok 251 KARAR 56 c metni)
 *   M3 TR ⓘ dosyalarında mod adı Play/Craft yok (TR `urun` taşımaz; aynı rol)
 */
import fs from 'fs';
import path from 'path';

const INFO = path.resolve(__dirname, '../../src/content/sk/info');
const INFO_TR = path.resolve(__dirname, '../../src/content/sk/info-tr');
const MOD_ADI = /\b(Play|Craft|PLAY|CRAFT)\b/;

const urunler = (): Array<[string, string]> =>
  fs
    .readdirSync(INFO)
    .filter((f) => f.endsWith('.icerik.json'))
    .flatMap((f) => {
      const d = JSON.parse(fs.readFileSync(path.join(INFO, f), 'utf8'));
      return Object.entries(d.sayfalar ?? {})
        .filter(([, s]) => typeof (s as { urun?: unknown }).urun === 'string')
        .map(([k, s]) => [k, (s as { urun: string }).urun] as [string, string]);
    });

describe('Blok 228 · ⓘ urun mod adı Fun/Ranked', () => {
  it('M1 hiçbir urun satırında mod adı Play/Craft yok', () => {
    const tum = urunler();
    expect(tum.length).toBeGreaterThan(150);
    expect(tum.filter(([, u]) => MOD_ADI.test(u)).map(([k]) => k)).toEqual([]);
  });

  it('M2 üç satır bayt bayt', () => {
    const m = Object.fromEntries(urunler());
    expect(m['craft.mode']).toBe(
      "Game server: when Ranked opens, its battery's H2O comes off the H2O balance the game server keeps; there is no on-chain step.",
    );
    expect(m['terminal.markets']).toBe(
      'Binance stream for BTC, ETH, SOL, JUP and PAXG; the rest are planned from a swap router and not read by the game server today. Design, not in the game yet: the weekly Ranked set follows an on-chain KEYS vote lock.',
    );
    expect(m['terminal.battery']).toBe(
      "Fun batteries are gold and stay off-chain. When Ranked opens, a Ranked battery's H2O comes off the H2O balance the game server keeps, in the same step as its gold; there is no on-chain step.",
    );
  });

  it('M3 TR ⓘ dosyalarında mod adı Play/Craft yok', () => {
    const dosyalar = fs.readdirSync(INFO_TR).filter((f) => f.endsWith('.json'));
    expect(dosyalar.length).toBeGreaterThan(20);
    const isabet = dosyalar.filter((f) => MOD_ADI.test(fs.readFileSync(path.join(INFO_TR, f), 'utf8')));
    expect(isabet).toEqual([]);
  });
});
