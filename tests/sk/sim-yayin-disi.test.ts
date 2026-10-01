/**
 * `SIM:` YAYIN DIŞI — M1E-MIMARI-NOTU §5.4 / G15 (E-S · 2026-09-28).
 *
 *  S1 Yayındaki arcade piyasalarının hepsi ilan edilen coin (× USDT, sunucunun canlı
 *     Binance akışı); `SIM:` sembollü hiçbir piyasa yayında değil (SPCX · KEYS · H2O).
 *  S2 Hisse piyasaları da yayında değil (AAPL · NVDA) ve OFFLINE diye de gösterilmez:
 *     kapsam dışı listesinde, tasarım tablosunda durur (KAPSAM 2026-10-01 ·
 *     `tests/sk/arcade-kapsam.test.ts`).
 *  S3 Tasarım tablosu (ARCADE_MARKETS / ARCADE_POOLS) sk-cekirdek ve yayın kapısı
 *     dışında OKUNMAZ — yeni bir uç onu doğrudan yayınlayamaz.
 *  S4 `src/` kodunda (içerik hariç) "SIM:" dizesi yalnız tasarım tablosunda ve kapıda.
 */
import fs from 'fs';
import path from 'path';
import { ARCADE_MARKETS, ARCADE_POOLS } from '../../src/features/sk-cekirdek/sk.config';
import {
  KAPSAM_DISI_ARCADE_PIYASALARI,
  YAYINDAKI_ARCADE_HAVUZLARI,
  YAYINDAKI_ARCADE_PIYASALARI,
} from '../../src/features/market/arcade-yayini';

const KOK = path.resolve(__dirname, '../..');
const tara = (kok: string): string[] =>
  fs.readdirSync(kok, { withFileTypes: true }).flatMap(g =>
    g.isDirectory() ? tara(path.join(kok, g.name)) : /\.ts$/.test(g.name) ? [path.join(kok, g.name)] : [],
  );
const yorumsuz = (m: string) =>
  m
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('\n')
    .filter(l => !l.trim().startsWith('//'))
    .join('\n');

describe('SIM: yayın dışı', () => {
  it('S1 yayındakiler canlı akışta; SIM: yok', () => {
    expect(YAYINDAKI_ARCADE_PIYASALARI.map(m => m.id)).toEqual(['BTC', 'SOL', 'ETH', 'JUP', 'GOLD']);
    for (const m of YAYINDAKI_ARCADE_PIYASALARI) expect(m.symbol.startsWith('SIM:')).toBe(false);
    for (const p of YAYINDAKI_ARCADE_HAVUZLARI) {
      expect(['SPCX', 'KEYS', 'H2O', 'AAPL', 'NVDA']).not.toContain(p.market);
    }
  });

  it('S2 kapsam dışı = SIM: üçlü + iki hisse; tasarım tablosunda durur, yayına çıkmaz', () => {
    expect(KAPSAM_DISI_ARCADE_PIYASALARI.map(m => m.id).sort()).toEqual(['AAPL', 'H2O', 'KEYS', 'NVDA', 'SPCX']);
    expect(YAYINDAKI_ARCADE_PIYASALARI.length + KAPSAM_DISI_ARCADE_PIYASALARI.length).toBe(ARCADE_MARKETS.length);
    // Tasarım tablosu eksiltilmedi (eksiltme yasak): 10 piyasa · 22 havuz yerinde.
    expect(ARCADE_MARKETS).toHaveLength(10);
    expect(ARCADE_POOLS).toHaveLength(22);
  });

  it('S3 tasarım tablosunu doğrudan okuyan uç yok', () => {
    const izinli = new Set([
      path.join(KOK, 'src/features/sk-cekirdek/sk.config.ts'),
      path.join(KOK, 'src/features/market/arcade-yayini.ts'),
    ]);
    const ihlal = tara(path.join(KOK, 'src'))
      .filter(d => !izinli.has(d))
      .filter(d => /\bARCADE_(MARKETS|POOLS|MARKET_BY_ID|POOL_BY_ID)\b/.test(yorumsuz(fs.readFileSync(d, 'utf8'))))
      .map(d => path.relative(KOK, d));
    expect(ihlal).toEqual([]);
  });

  it('S4 kodda "SIM:" dizesi yalnız tasarım tablosu ve yayın kapısında', () => {
    const ihlal = tara(path.join(KOK, 'src'))
      .filter(d => !d.includes(`${path.sep}content${path.sep}`))
      .filter(d => yorumsuz(fs.readFileSync(d, 'utf8')).includes("'SIM:"))
      .map(d => path.relative(KOK, d))
      .filter(d => !['src/features/sk-cekirdek/sk.config.ts', 'src/features/market/arcade-yayini.ts'].includes(d));
    expect(ihlal).toEqual([]);
  });
});
