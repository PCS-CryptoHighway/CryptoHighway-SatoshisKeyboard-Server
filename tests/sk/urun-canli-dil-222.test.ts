/**
 * ⓘ ÜRÜN SATIRI CANLI DİL · Blok 222 (2026-10-15; DERSLER KARAR 52 · web K6)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Süpürme (`cikar.mjs › supur`) `urun`a dokunmaz (İ3: ürün satırı bir karardır).
 * Prototipten taşınan iki `urun` satırı oyunun kendi piyasasını "simulated" diye
 * anıyordu; oyun "live data · virtual $" konuşur (KARAR 52). Karar aynı, söz
 * değişir: `tools/sk-icerik/urun-canli-dil.mjs` (`once`/`sonra`, tutmayan bayat).
 *
 *   C1 hiçbir ⓘ `urun` satırında "simulated/simulation" yok
 *   C2 iki satır bayt bayt (manip.page · launch.graduation; manip.page Blok 251 KARAR 56 c metni)
 */
import fs from 'fs';
import path from 'path';

const INFO = path.resolve(__dirname, '../../src/content/sk/info');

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

describe('Blok 222 · ⓘ urun canlı dil (KARAR 52)', () => {
  it('C1 hiçbir urun satırında "simulated/simulation" yok', () => {
    const tum = urunler();
    expect(tum.length).toBeGreaterThan(150);
    expect(tum.filter(([, u]) => /\bsimulat(ed|ion)\b/i.test(u)).map(([k]) => k)).toEqual([]);
  });

  it('C2 iki satır bayt bayt', () => {
    const m = Object.fromEntries(urunler());
    expect(m['manip.page']).toBe(
      "Game server, off-chain: the in-game order book, its matching engine and the board. Design, not in the game yet: the board's H2O comes on-chain from the H2O program; the reward rule is added before the program is locked.",
    );
    expect(m['launch.graduation']).toBe("Game server, off-chain: Studio's migration to a pool, run in-game with virtual dollars.");
  });
});
