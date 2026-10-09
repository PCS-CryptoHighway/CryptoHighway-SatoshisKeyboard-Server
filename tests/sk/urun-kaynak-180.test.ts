/**
 * ⓘ ÜRÜN SATIRI OKUNMAYAN KAYNAĞI ADLANDIRMAZ — SOR-J (Blok 180, 2026-10-10 · DERSLER KARAR 22 c · 90)
 *
 * KARAR 22 (c) `dataSource` istisnası yalnız build'in GERÇEKTEN okuduğu canlı kaynak içindir
 * (KARAR 90). Ölçüm (Blok 180, kod): oyun sunucusu yalnız Binance (spot websocket + REST,
 * vadeli REST) ve CoinGecko okur; Jupiter, Pyth ve bir Solana RPC'si için tek bir adres
 * yoktur. ⓘ `urun` satırlarından 11'i ve `terminal.feed` dengesi Jupiter/Pyth'i kaynak diye
 * anıyordu; `terminal.feed.urun` "If the Binance stream drops, prices fall back to Jupiter"
 * diyordu — kod tersini yapar: 5 saniyeden taze tik yoksa 409 `PRICE_OFFLINE`, yedek fiyat YOK.
 *
 *  U1 OKUNAN — sunucu kodu Binance ve CoinGecko adreslerini taşır; Jupiter / Pyth adresi
 *     taşımaz (taşırsa bu nöbet BAYAT: okunan küme değişti, metin yeniden ölçülür).
 *  U2 ÜRÜN SATIRI — bütün EN ⓘ sayfalarının `urun` satırında okunmayan kaynak adı yok;
 *     "fall back"/"fallback" iddiası yok.
 *  U3 KORUMA — `marka/sozluk.json › koru` içindeki her `dataSource` izni yalnız okunan
 *     kaynağı adlandırır (okunmayanı koruyan istisna kalmaz).
 *  U4 TERMINAL.FEED — EN + TR bütün dizelerde Jupiter ve "fall back" yok; ürün satırı ve
 *     denge OFFLINE davranışını söyler (EN "OFFLINE" + "no fallback source" / "no backup
 *     source"; TR "ÇEVRİMDIŞI" + "yedek kaynak yoktur"); metindeki 5 saniye = `TAZE_MS`.
 *  U5 KOD = METİN — `terminal.service` fiyat yoksa `PRICE_OFFLINE` atar; `terminal.fiyat`
 *     yedek fiyat kaynağını (`grid-feed` / `getMidPrice`) içe almaz.
 *  U6 VAKUM — `urun` satırı ≥ 190 · okunan adres ≥ 3 · sayfa ≥ 150.
 *
 * Mutasyon sınavı: `tools/nobet/urun_kaynak_180_mutasyon.py`.
 */
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

import { TAZE_MS } from '../../src/features/sk-terminal/terminal.fiyat';

const KOK = join(__dirname, '../..');
const ICERIK = join(KOK, 'src/content/sk');
type Sayfa = Record<string, unknown>;

const grup = (klasor: string): Record<string, Sayfa> =>
  Object.assign(
    {},
    ...readdirSync(join(ICERIK, klasor))
      .filter((f) => f.endsWith('.icerik.json') || f.endsWith('.icerik.tr.json'))
      .map((f) => JSON.parse(readFileSync(join(ICERIK, klasor, f), 'utf8')).sayfalar),
  );
const dizeler = (s: unknown, yol: string): [string, string][] =>
  typeof s === 'string'
    ? [[yol, s]]
    : Array.isArray(s)
      ? s.flatMap((x, i) => dizeler(x, `${yol}[${i}]`))
      : s && typeof s === 'object'
        ? Object.entries(s).flatMap(([a, v]) => dizeler(v, `${yol}.${a}`))
        : [];

/** Sunucunun OKUMADIĞI üçüncü taraf veri kaynakları (varlık kodu JUP bu desene girmez). */
const OKUNMAYAN = /\b(Jupiter|Pyth|Helius|Birdeye|DexScreener|Raydium|Orca|Meteora|OKX|Bitget|Hyperliquid)\b/;
const OKUNAN_AD = /\b(Binance|CoinGecko)\b/;
const YEDEK_IDDIASI = /fall(s|ing)? back|fallback\b(?! source)/i;

function tsDosyalari(d: string): string[] {
  return readdirSync(d).flatMap((f) => {
    const p = join(d, f);
    if (statSync(p).isDirectory()) return f === 'content' ? [] : tsDosyalari(p);
    return p.endsWith('.ts') ? [p] : [];
  });
}
/** Yorum dışı kod (satır ve blok yorumu atılır). */
const kodsuz = (m: string) => m.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

const en = grup('info');
const tr = grup('info-tr');
const sozluk = JSON.parse(readFileSync(join(ICERIK, 'marka/sozluk.json'), 'utf8'));
const kod = tsDosyalari(join(KOK, 'src')).map((p) => [p, kodsuz(readFileSync(p, 'utf8'))] as const);
const OKUNAN_ADRESLER = [
  'wss://stream.binance.com',
  'https://data-api.binance.vision/api/v3/klines',
  'https://fapi.binance.com',
  'https://api.coingecko.com/api/v3',
];

describe('SOR-J — ⓘ ürün satırı okunmayan kaynağı adlandırmaz', () => {
  it('U1 okunan kaynak koddan ölçülür; Jupiter / Pyth adresi yok', () => {
    const tumKod = kod.map(([, m]) => m).join('\n');
    for (const a of OKUNAN_ADRESLER) expect({ adres: a, var: tumKod.includes(a) }).toEqual({ adres: a, var: true });
    const okunmayanAdres = kod
      .filter(([, m]) => /jup\.ag|jupiter\.(ag|exchange)|pyth\.network|hermes\.pyth/i.test(m))
      .map(([p]) => p.replace(KOK, ''));
    expect(okunmayanAdres).toEqual([]);
  });

  it('U2 hiçbir urun satırı okunmayan kaynağı ya da yedek kaynağa düşüşü anmaz', () => {
    const ihlal = Object.entries(en)
      .filter(([, s]) => typeof s.urun === 'string')
      .filter(([, s]) => OKUNMAYAN.test(s.urun as string) || YEDEK_IDDIASI.test(s.urun as string))
      .map(([k, s]) => `${k}: ${s.urun}`);
    expect(ihlal).toEqual([]);
  });

  it('U3 dataSource koruması yalnız okunan kaynağı korur', () => {
    const ihlal: string[] = [];
    for (const dil of Object.keys(sozluk.koru)) {
      for (const [yol, k] of Object.entries(sozluk.koru[dil] as Record<string, { neden: string; izin: string[] }>)) {
        if (k.neden !== 'dataSource') continue;
        for (const ifade of k.izin) if (OKUNMAYAN.test(ifade) || !OKUNAN_AD.test(ifade)) ihlal.push(`${dil} ${yol}: ${ifade}`);
      }
    }
    expect(ihlal).toEqual([]);
  });

  it('U4 terminal.feed gerçeği söyler: OFFLINE, yedek kaynak yok, 5 s = TAZE_MS', () => {
    const feedEn = dizeler(en['terminal.feed'], 'en');
    const feedTr = dizeler(tr['terminal.feed'], 'tr');
    const ihlal = [...feedEn, ...feedTr].filter(([, s]) => /Jupiter/.test(s) || YEDEK_IDDIASI.test(s)).map(([y, s]) => `${y}: ${s}`);
    expect(ihlal).toEqual([]);

    const urun = en['terminal.feed'].urun as string;
    const dengeEn = (en['terminal.feed'].dengeler as string[])[1];
    const dengeTr = (tr['terminal.feed'].dengeler as string[])[1];
    const saniye = TAZE_MS / 1000;
    expect(TAZE_MS).toBe(5000);
    expect(urun).toContain('OFFLINE');
    expect(urun).toContain('no fallback source');
    expect(urun).toContain(`${saniye} seconds`);
    expect(dengeEn).toContain('OFFLINE');
    expect(dengeEn).toContain('no backup source');
    expect(dengeEn).toContain(`${saniye} seconds`);
    expect(dengeTr).toContain('ÇEVRİMDIŞI');
    expect(dengeTr).toContain('yedek kaynak yoktur');
    expect(dengeTr).toContain(`${saniye} saniye`);
  });

  it('U5 kod = metin: fiyat yoksa PRICE_OFFLINE, yedek fiyat kaynağı içe alınmaz', () => {
    const servis = kodsuz(readFileSync(join(KOK, 'src/features/sk-terminal/terminal.service.ts'), 'utf8'));
    const fiyat = kodsuz(readFileSync(join(KOK, 'src/features/sk-terminal/terminal.fiyat.ts'), 'utf8'));
    expect(servis).toMatch(/istemciHatasi\(409,[^\n]*'PRICE_OFFLINE'\)/);
    expect(fiyat).not.toMatch(/grid-feed|getMidPrice/);
  });

  it('U6 vakum', () => {
    expect(Object.values(en).filter((s) => typeof s.urun === 'string').length).toBeGreaterThanOrEqual(190);
    expect(Object.keys(en).length).toBeGreaterThanOrEqual(150);
    expect(Object.keys(tr).length).toBeGreaterThanOrEqual(150);
    expect(OKUNAN_ADRESLER.length).toBeGreaterThanOrEqual(3);
  });
});
