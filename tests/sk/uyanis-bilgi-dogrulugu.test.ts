/**
 * Uyanışa bağlı ⓘ sayfaları KODA uyar (orkestra denetimi 2 · madde 4, 2026-09-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * iOS uyanışı (`SKUyanisRoot` ve sahneleri) şu ⓘ kimliklerini açar:
 * landing.* · strike.* · bar.gold · bar.standard · bar.usd · bar.h2o ·
 * bar.streak · wallet.connect · wallet.handle · arcade.round · arcade.pool.
 * Kural (AI Automation S9 L238 · L244): oyuncuya yalnız BUGÜN gerçek olan
 * yazılır; kurulmamış tasarım cümlesi "Design, not in the game yet:" ile
 * işaretlenir. `bar.gold` ⓘ'si "Starter pack 300 gold" diyordu; `sk.config.ts
 * starterPack` hiçbir uçta verilmiyor (`cuzdan.service.ts` başlığı).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  U1 — Çizilen alanlarda (baslik · nedir · nasil · prototip · dengeler, EN+TR)
 *       verilmeyen/olmayan şey YOK: başlangıç paketi, tarayıcı, kripto cüzdan
 *       markası, passkey, "prototype" sözcüğü, 30 dk deneme, Web Worker.
 *  U2 — `bar.gold` ve `strike.offer` gold sayıları KODDAN (`STRIKE_GOLD`).
 *  U3 — Kurulmamış tasarım cümleleri işaretli: `landing.ai` · `bar.h2o` ·
 *       `bar.standard` · `landing.keyboard` "IN THIS GAME" satırı bugünkü hâli
 *       söyler ("not in the game yet" / "henüz oyunda değil" ya da "no model").
 *  U4 — `wallet.connect` yalnız bugünkü iki kapıyı anlatır (Apple · Google)
 *       ve ⓘ'nin başlığı iOS sheet başlığıyla aynı ("Connect your account").
 *
 * Saf test: veritabanı ve Redis yok; yalnız katalog dosyaları ve kural sabitleri.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { STRIKE_GOLD } from '../../src/features/sk-onboarding/strike.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../../src/content/sk');
const oku = (yol: string): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(KOK, yol), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;

const GRUPLAR = ['landing', 'strike', 'bar', 'wallet', 'arcade'] as const;
const EN: Record<string, Sayfa> = {};
const TR: Record<string, Sayfa> = {};
for (const g of GRUPLAR) {
  Object.assign(EN, oku(`info/${g}.icerik.json`));
  Object.assign(TR, oku(`info-tr/${g}.icerik.tr.json`));
}

/** iOS uyanışının açtığı kimlikler (SKBilgiDugmesi(kimlik:) çağrıları, 2026-09-26). */
const UYANIS_SAYFALARI = [
  'landing.prototype', 'landing.keyboard', 'landing.price', 'landing.ai',
  'strike.offer', 'strike.trial', 'strike.pnl', 'strike.costs', 'strike.result', 'strike.leaderboard',
  'bar.gold', 'bar.standard', 'bar.usd', 'bar.h2o', 'bar.streak',
  'wallet.connect', 'wallet.handle',
  'arcade.round', 'arcade.pool',
];

function cizilen(s: Sayfa): string[] {
  return [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
}
const metin = (s: Sayfa) => cizilen(s).join('\n');

// ── U1 ────────────────────────────────────────────────────────────────────
const EN_YASAK: [RegExp, string][] = [
  // h.34 (sk-arcade, 2026-09-27): paket sanal $ verir; M2 · S2-a (2026-09-28): G4 kiti
  // gold 300 · H2O 40 · klavye · Master da verir → "300 gold / 40 H2O" artık YASAK DEĞİL,
  // sayıları koddan erisilen-bilgi-dogrulugu E4 ölçer. Verilmeyen şey: küçülen paket.
  [/shrinks gradually over time(?!.*not in the game yet)/i, 'küçülen paket vaadi (tasarım işaretsiz)'],
  [/\bthis browser\b/i, 'tarayıcı prototipi'],
  [/\byour browser\b/i, 'tarayıcı prototipi'],
  [/\bprototype\b/i, '"prototype" sözcüğü (oyun, prototip değil)'],
  [/\b(Phantom|MetaMask|Jupiter Wallet|Jupiter Mobile)\b/, 'kripto cüzdan markası'],
  [/(?<!\bno )\bpasskey\b/i, 'passkey vaadi'],
  [/\bWeb Worker\b/i, 'istemcide üretilen alan'],
  [/\bfirst 30 minutes\b/i, 'kurulmamış 30 dk deneme'],
];
const TR_YASAK: [RegExp, string][] = [
  [/tarayıcı/i, 'tarayıcı prototipi'],
  [/prototip/i, '"prototip" sözcüğü (oyun, prototip değil)'],
  [/\b(Phantom|MetaMask|Jupiter Wallet|Jupiter Mobile)\b/, 'kripto cüzdan markası'],
  [/passkey(?!\s+yok)/i, 'passkey vaadi'],
  [/Web Worker/i, 'istemcide üretilen alan'],
  [/ilk 30 dakika/i, 'kurulmamış 30 dk deneme'],
];

describe('U1 — uyanış ⓘ sayfaları verilmeyen şeyi vaat etmez', () => {
  it.each(UYANIS_SAYFALARI)('%s · EN', (k) => {
    expect(EN[k]).toBeDefined();
    const bulunan = EN_YASAK.filter(([re]) => re.test(metin(EN[k]))).map(([, ad]) => ad);
    expect(bulunan).toEqual([]);
  });
  it.each(UYANIS_SAYFALARI)('%s · TR', (k) => {
    expect(TR[k]).toBeDefined();
    const bulunan = TR_YASAK.filter(([re]) => re.test(metin(TR[k]))).map(([, ad]) => ad);
    expect(bulunan).toEqual([]);
  });
});

// ── U2 ────────────────────────────────────────────────────────────────────
describe('U2 — gold sayıları koddan', () => {
  it.each(['bar.gold', 'strike.offer'])('%s EN: +%d / +%d gold', (k) => {
    const m = metin(EN[k]);
    expect(m).toContain(`+${STRIKE_GOLD.win} gold`);
    expect(m).toContain(`+${STRIKE_GOLD.loss} gold`);
  });
  it.each(['bar.gold', 'strike.offer'])('%s TR', (k) => {
    const m = metin(TR[k]);
    expect(m).toContain(`+${STRIKE_GOLD.win}`);
    expect(m).toContain(`+${STRIKE_GOLD.loss} gold`);
  });
});

// ── U3 ────────────────────────────────────────────────────────────────────
describe('U3 — kurulmamış modülün "IN THIS GAME" satırı bugünü söyler', () => {
  const EN_ISARET = /not in the game yet|no model runs|aren’t on the game server yet|isn’t in the game yet/i;
  const TR_ISARET = /henüz oyunda değil|model çalışmaz|henüz oyun sunucusunda değil/i;
  // arcade.round · arcade.pool 2026-09-27'de KURULDU (sk-arcade) → erisilen-bilgi-dogrulugu E3.
  it.each(['landing.ai', 'bar.h2o', 'bar.standard', 'landing.keyboard'])('%s', (k) => {
    expect(EN[k].prototip ?? '').toMatch(EN_ISARET);
    expect(TR[k].prototip ?? '').toMatch(TR_ISARET);
  });
});

// ── U4 ────────────────────────────────────────────────────────────────────
describe('U4 — wallet.connect bugünkü iki kapı', () => {
  it('EN: Apple + Google, başlık sheet ile aynı', () => {
    const m = metin(EN['wallet.connect']);
    expect(EN['wallet.connect'].baslik).toBe('Connect your account');
    expect(m).toMatch(/Sign in with Apple/);
    expect(m).toMatch(/Continue with Google/);
  });
  it('TR: Apple + Google', () => {
    const m = metin(TR['wallet.connect']);
    expect(TR['wallet.connect'].baslik).toBe('Hesabını bağla');
    expect(m).toMatch(/Apple ile giriş yap/);
    expect(m).toMatch(/Google ile devam et/);
  });
});
