/**
 * Strike ⓘ sayfaları KODA uyar (2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * iOS ⓘ ekranı katalogdan `baslik · nedir · nasil · prototip · dengeler`
 * alanlarını çizer; `prototip` alanı ekranda "IN THIS GAME" başlığıyla
 * görünür. Yani o alan PROTOTİPİN değil OYUNUN ne yaptığını söylemek zorunda.
 * Prototip ilk strike'ı hediye maliyetle açıyor, alanı Web Worker'da uydurma
 * oyunculardan kuruyor ve "bu dakika" diye ölçüyordu; 2.0 sunucusu ücreti
 * alır (KARAR 3), alanı öteki GERÇEK oyuncuların son 24 saatinden kurar
 * (plan §0.3 "Kurgusal piyasa yapıcı YOK"). Metin koddan ayrılırsa oyuncuya
 * yalan söyler (Strategic Marketing S9 §6 "Yalan söylememek").
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  D1 — Çizilen alanlarda prototipe özgü iddia YOK (EN + TR): bot, hediye/
 *       affedilen maliyet, "bu dakika", Web Worker, "bu tarayıcı", "her kare".
 *  D2 — Ücret sayısı KODDAN: `SK_UCRET_BPS` → "0.1%" / "%0,1"; açılış ücreti
 *       marj × kaldıraç × oran.
 *  D3 — Pencere sayısı KODDAN: `ALAN_PENCERE_MS` → "24 hours" / "24 saat".
 *  D4 — Teklif sayıları KODDAN: süre, marj, kaldıraç, büyüklük, gold.
 *
 * Saf test: veritabanı ve Redis yok; yalnız katalog dosyaları ve kural sabitleri.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  ALAN_PENCERE_MS,
  SK_UCRET_BPS,
  STRIKE_GOLD,
  STRIKE_KALDIRAC,
  STRIKE_MARJ,
  STRIKE_SURE_MS,
} from '../../src/features/sk-onboarding/strike.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../../src/content/sk');
const oku = (yol: string): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(KOK, yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;

const EN = oku('info/strike.icerik.json');
const TR = oku('info-tr/strike.icerik.tr.json');

/** Oyuncunun ⓘ ekranında gördüğü her dize (iOS `SKBilgiSayfa` ile aynı alanlar). */
function cizilen(s: Sayfa): string[] {
  return [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
}
const metin = (s: Sayfa) => cizilen(s).join('\n');

const SAYFALAR = Object.keys(EN);

// ── D1 ────────────────────────────────────────────────────────────────────
const EN_YASAK: [RegExp, string][] = [
  [/\bbots?\b/i, 'bot oyuncu'],
  [/\bgift/i, 'hediye maliyet'],
  [/\bwaiv/i, 'affedilen maliyet'],
  [/\bcosts? (are |is )?on us\b/i, 'maliyet bizden'],
  [/\bthis minute\b/i, '"this minute" penceresi'],
  [/\bWeb Worker\b/i, 'istemcide üretilen alan'],
  [/\bthis browser\b/i, 'tarayıcı prototipi'],
  [/\bevery frame\b/i, 'her kare'],
];
const TR_YASAK: [RegExp, string][] = [
  [/\bbot/i, 'bot oyuncu'],
  [/hediye/i, 'hediye maliyet'],
  [/bizden/i, 'maliyet bizden'],
  [/bu dakika/i, '"bu dakika" penceresi'],
  [/Web Worker/i, 'istemcide üretilen alan'],
  [/tarayıcı/i, 'tarayıcı prototipi'],
  [/her karede/i, 'her kare'],
];

describe('D1 — strike ⓘ prototipe özgü iddia taşımaz', () => {
  it.each(SAYFALAR)('%s · EN', (k) => {
    const bulunan = EN_YASAK.filter(([re]) => re.test(metin(EN[k]))).map(([, ad]) => ad);
    expect(bulunan).toEqual([]);
  });
  it.each(SAYFALAR)('%s · TR', (k) => {
    expect(TR[k]).toBeDefined();
    const bulunan = TR_YASAK.filter(([re]) => re.test(metin(TR[k]))).map(([, ad]) => ad);
    expect(bulunan).toEqual([]);
  });
});

// ── D2 ────────────────────────────────────────────────────────────────────
describe('D2 — ücret sayısı koddan', () => {
  const yuzde = SK_UCRET_BPS / 100; // 10 bps → 0.1
  const acilisUcreti = (STRIKE_MARJ * STRIKE_KALDIRAC * SK_UCRET_BPS) / 10_000;

  it(`strike.costs EN: ${yuzde}% ve açılışta $${acilisUcreti}`, () => {
    const m = metin(EN['strike.costs']);
    expect(m).toContain(`${yuzde}%`);
    expect(m).toMatch(new RegExp(`\\$${acilisUcreti}(?![\\d,.])`));
  });
  it(`strike.costs TR: %${String(yuzde).replace('.', ',')} ve açılışta $${acilisUcreti}`, () => {
    const m = metin(TR['strike.costs']);
    expect(m).toContain(`%${String(yuzde).replace('.', ',')}`);
    expect(m).toMatch(new RegExp(`\\$${acilisUcreti}(?![\\d,.])`));
  });
});

// ── D3 ────────────────────────────────────────────────────────────────────
describe('D3 — alan penceresi koddan', () => {
  const saat = ALAN_PENCERE_MS / 3_600_000;
  it.each(['strike.result', 'strike.leaderboard'])(`%s: ${saat} hours / ${saat} saat`, (k) => {
    expect(metin(EN[k])).toContain(`${saat} hours`);
    expect(metin(TR[k])).toContain(`${saat} saat`);
  });
});

// ── D4 ────────────────────────────────────────────────────────────────────
describe('D4 — teklif sayıları koddan', () => {
  const para = (n: number) => `$${n.toLocaleString('en-US')}`;
  it('strike.offer EN', () => {
    const m = metin(EN['strike.offer']);
    expect(m).toContain(`${STRIKE_SURE_MS / 1000}-second`);
    expect(m).toContain(para(STRIKE_MARJ));
    expect(m).toContain(`${STRIKE_KALDIRAC.toFixed(1)}x`);
    expect(m).toContain(para(STRIKE_MARJ * STRIKE_KALDIRAC));
    expect(m).toContain(`+${STRIKE_GOLD.win} gold`);
    expect(m).toContain(`+${STRIKE_GOLD.loss} gold`);
  });
});
