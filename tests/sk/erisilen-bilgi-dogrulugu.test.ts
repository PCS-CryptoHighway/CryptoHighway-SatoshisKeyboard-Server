/**
 * Oyuncunun ULAŞTIĞI ⓘ sayfaları bugünün koduna uyar (plan §0.6 ⏸ M1-B4 · 1, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `uyanis-bilgi-dogrulugu` (2026-09-26) uyanışın açtığı sayfaları o günün
 * koduna uydurdu. Sonra `sk-arcade` birleşti (arcade uçları + h.34 başlangıç
 * paketi) ve o günün doğru cümleleri YANLIŞA döndü: "Arcade rounds aren’t on
 * the game server yet", "No starter pack is granted". Ayrıca bir ⓘ sayfası
 * KAYNAK İZİ balonundan başka sayfalara açılır (`SKKaynakIziSayfalari`,
 * aynı iz kodunu taşıyan sayfalar) — o zincirle açılan, modülü kurulmamış
 * sayfalar "IN THIS GAME" altında prototipin tarayıcısını, botunu, sunum
 * modunu anlatıyordu.
 *
 * Ulaşılan sayfa kümesi ÖLÇÜLDÜ (2026-09-28, iOS `sk` @ 589d92b8):
 *   · doğrudan: `SKBilgiDugmesi(kimlik:)` + `bilgiKimligi:` çağrıları (18)
 *   · zincir: o 18'in iz kodlarından `SKKaynakIziSayfalari.tablo` ile açılan (17)
 * `terminal.*` (6) bu testte YOK: terminal oturumunun dalı (`sk-terminal`)
 * onları kendi `terminal-bilgi-dogrulugu` testiyle koda uyduruyor.
 *
 * Kural (KARAR 16 · AI Automation S9, `icerik/ders-kararlari/ai-automation.md`):
 * "Kurulmamış bir şey kurulmuş gibi gösterilmez" (L084) · "henüz çalışmıyor"
 * diye işaretlenir (L244) · "Kapsam ve sınırlar yazılır" (L086) · "Maliyet en
 * başta" (L287).
 *
 * Saf test: veritabanı ve Redis yok; yalnız katalog dosyaları ve kural sabitleri.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import {
  ARCADE_CAGRI_MS,
  ARCADE_GIRIS_GOLD,
  ARCADE_MIKTARLAR,
  ARCADE_TUR_MS,
} from '../../src/features/sk-onboarding/arcade-tur.rules';
import { BASLANGIC_PAKETI_DOLAR } from '../../src/features/sk-cekirdek/para.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] };

const KOK = join(__dirname, '../../src/content/sk');
function hepsi(klasor: string): Record<string, Sayfa> {
  const s: Record<string, Sayfa> = {};
  for (const f of readdirSync(join(KOK, klasor)).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
    Object.assign(s, (JSON.parse(readFileSync(join(KOK, klasor, f), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar);
  }
  return s;
}
const EN = hepsi('info');
const TR = hepsi('info-tr');

const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
const metin = (s: Sayfa) => cizilen(s).join('\n');

const DOGRUDAN = [
  'arcade.pool', 'arcade.round', 'bar.gold', 'bar.standard', 'bar.streak', 'craft.mode',
  'landing.ai', 'landing.keyboard', 'landing.price', 'landing.prototype',
  'strike.costs', 'strike.leaderboard', 'strike.offer', 'strike.pnl', 'strike.result', 'strike.trial',
  'wallet.connect', 'wallet.handle',
];
/** Kurulmamış modülün sayfası, iz zinciriyle açılıyor. */
const ZINCIR_KURULMAMIS = [
  'agent.reading', 'agent.realtx', 'agent.watch', 'arena.duel',
  'events.contract', 'lfa.focus', 'token.card', 'wallet.session',
];
/** M3 · S4-A (2026-09-28): Arcade modülü kuruldu — `arcade.page` ve `arcade.stocks` zincirden çıktı, bugünü anlatır. */
const ZINCIR_KURULMUS = ['arcade.page', 'arcade.stocks'];
const ULASILAN = [...DOGRUDAN, ...ZINCIR_KURULMAMIS, ...ZINCIR_KURULMUS, 'bar.usd'];

const EN_TASARIM = 'Design, not in the game yet:';
const TR_TASARIM = 'Tasarım, henüz oyunda değil:';
const EN_HENUZ = /not in the game yet|aren’t in the game yet|isn’t in the game yet/i;
const TR_HENUZ = /henüz oyunda (değil|yok)/i;

// ── E1 ────────────────────────────────────────────────────────────────────
describe('E1 — ulaşılan sayfada prototipin iddiası yok (EN+TR)', () => {
  const EN_YASAK: [RegExp, string][] = [
    [/\b(this|your) browser\b/i, 'tarayıcı'],
    [/\bpresenter\b/i, 'sunum modu'],
    [/\bbots?\b(?! farms| trades)/i, 'bot'],
    [/\bin-game crowd\b/i, 'uydurma kalabalık'],
    [/\bworld seed\b/i, 'dünya tohumu'],
    [/\bHMAC\b/, 'imza yerine sır'],
    [/\bprototype\b/i, '"prototype"'],
    [/No starter pack is granted|no starter pack\b/i, 'bayat: paket VERİLİYOR (h.34)'],
    [/Arcade rounds aren’t on the game server yet/i, 'bayat: arcade turu sunucuda'],
  ];
  const TR_YASAK: [RegExp, string][] = [
    [/tarayıcı/i, 'tarayıcı'],
    [/sunum modu/i, 'sunum modu'],
    [/\bbot\b(?! çiftlik| işlem)/i, 'bot'],
    [/kalabalık bahis/i, 'uydurma kalabalık'],
    [/HMAC/, 'imza yerine sır'],
    [/prototip/i, '"prototip"'],
    [/başlangıç paketi (verilmez|yok)/i, 'bayat: paket VERİLİYOR (h.34)'],
    [/Arcade turları henüz oyun sunucusunda değil/i, 'bayat: arcade turu sunucuda'],
  ];
  it.each(ULASILAN)('%s · EN', (k) => {
    expect(EN[k]).toBeDefined();
    expect(EN_YASAK.filter(([re]) => re.test(metin(EN[k]))).map(([, ad]) => ad)).toEqual([]);
  });
  it.each(ULASILAN)('%s · TR', (k) => {
    expect(TR[k]).toBeDefined();
    expect(TR_YASAK.filter(([re]) => re.test(metin(TR[k]))).map(([, ad]) => ad)).toEqual([]);
  });
});

// ── E2 ────────────────────────────────────────────────────────────────────
describe('E2 — zincirle açılan kurulmamış modül işaretli', () => {
  it.each(ZINCIR_KURULMAMIS)('%s', (k) => {
    expect(EN[k].nedir.startsWith(EN_TASARIM)).toBe(true);
    expect(TR[k].nedir.startsWith(TR_TASARIM)).toBe(true);
    expect(EN[k].prototip ?? '').toMatch(EN_HENUZ);
    expect(TR[k].prototip ?? '').toMatch(TR_HENUZ);
  });
  it('craft.mode: pil var, maliyet/ödül tasarım', () => {
    for (const s of EN['craft.mode'].nasil ?? []) expect(s.startsWith(EN_TASARIM)).toBe(true);
    for (const s of TR['craft.mode'].nasil ?? []) expect(s.startsWith(TR_TASARIM)).toBe(true);
    expect(EN['craft.mode'].prototip).toMatch(/FUN \| RANKED/);
    expect(TR['craft.mode'].prototip).toMatch(/FUN \| RANKED/);
  });
});

// ── E3 ────────────────────────────────────────────────────────────────────
describe('E3 — arcade turu kuruldu: sayılar koddan', () => {
  const dakika = ARCADE_TUR_MS / 60_000;
  it('tur 1 dakika, BTC; sabitler değişirse bu test metni yeniden ölçtürür', () => {
    expect(dakika).toBe(1);
  });
  it.each(['arcade.round', 'arcade.pool', ...ZINCIR_KURULMUS])('%s kurulmuş anlatılır (EN+TR)', (k) => {
    expect(EN[k].nedir.startsWith(EN_TASARIM)).toBe(false);
    expect(TR[k].nedir.startsWith(TR_TASARIM)).toBe(false);
    expect(EN[k].prototip).toMatch(/game server/);
    expect(TR[k].prototip).toMatch(/oyun sunucusu/i);
  });
  it('arcade.round EN: giriş gold · miktarlar · çağrı eşiği · VOID iadesi', () => {
    const m = metin(EN['arcade.round']);
    expect(m).toContain(`Entry: ${ARCADE_GIRIS_GOLD} gold`);
    for (const x of ARCADE_MIKTARLAR) expect(m).toContain(`$${x}`);
    expect(m).toContain(`${ARCADE_CAGRI_MS / 1000} seconds`);
    expect(m).toMatch(/one-minute rounds on BTC and SOL/); // M3 · S4-A: 22 havuz tek servisten
    expect(m).toMatch(/void/i);
  });
  it('arcade.round TR: aynı sayılar', () => {
    const m = metin(TR['arcade.round']);
    expect(m).toContain(`Giriş: ${ARCADE_GIRIS_GOLD} gold`);
    for (const x of ARCADE_MIKTARLAR) expect(m).toContain(`$${x}`);
    expect(m).toContain(`${ARCADE_CAGRI_MS / 1000} saniye`);
    expect(m).toMatch(/BTC ve SOL'de bir dakikalık turlar/);
    expect(m).toMatch(/geçersiz/i);
  });
  it('arcade.pool: kazanan tarafta kimse yoksa bahis kurulmamıştır — stake iade, gold kalır (M3 D1, sınır yazılı)', () => {
    expect(metin(EN['arcade.pool'])).toMatch(/no one picked the winning side, no bet was made: every stake comes back/);
    expect(metin(EN['arcade.pool'])).not.toMatch(/paid to no one/);
    expect(metin(TR['arcade.pool'])).toMatch(/kazanan tarafı kimse seçmediyse bahis kurulmamıştır/i);
  });
});

// ── E4 ────────────────────────────────────────────────────────────────────
describe('E4 — h.34 başlangıç paketi: yalnız sanal $, bir kez', () => {
  const enTutar = `$${BASLANGIC_PAKETI_DOLAR.toLocaleString('en-US')}`;
  const trTutar = `$${BASLANGIC_PAKETI_DOLAR.toLocaleString('en-US').replace(/,/g, '.')}`;
  it.each(['bar.usd', 'wallet.connect', 'wallet.starter'])('%s tutar koddan', (k) => {
    expect(metin(EN[k])).toContain(enTutar);
    expect(metin(TR[k])).toContain(trTutar);
  });
  it('wallet.starter: prototipin gold/H2O/klavye paketi VERİLMİYOR', () => {
    expect(EN['wallet.starter'].prototip).not.toMatch(/300 gold|40 H2O|sets your virtual dollars|Standard \+0/);
    expect(EN['wallet.starter'].prototip).toMatch(/No gold, no H2O and no keyboards/);
    expect(TR['wallet.starter'].prototip).toMatch(/gold, H2O ve klavye gelmez/);
  });
  it('bar.gold: paket gold vermez, arcade girişi gold alır', () => {
    expect(EN['bar.gold'].prototip).toMatch(new RegExp(`Arcade entry costs ${ARCADE_GIRIS_GOLD} gold`));
    expect(TR['bar.gold'].prototip).toMatch(new RegExp(`Arcade girişi ${ARCADE_GIRIS_GOLD} gold`));
  });
});

// ── E5 ────────────────────────────────────────────────────────────────────
describe('E5 — Arcade girişi seriyi sürdürür (recordActivity EXECUTE)', () => {
  it('bar.streak: Arcade bugün, tasarım listesinde değil', () => {
    const en = EN['bar.streak'].prototip ?? '';
    const tr = TR['bar.streak'].prototip ?? '';
    expect(en).toMatch(/an Arcade entry keeps it/);
    expect(en.split(EN_TASARIM)[1] ?? '').not.toMatch(/Arcade/);
    expect(tr).toMatch(/Arcade girişi/);
    expect(tr.split(TR_TASARIM)[1] ?? '').not.toMatch(/Arcade/);
  });
  it('bar.usd: Arcade bugün paylaşıyor', () => {
    const en = EN['bar.usd'].nedir;
    expect(en.split(EN_TASARIM)[0]).toMatch(/Arcade/);
    expect(TR['bar.usd'].nedir.split(TR_TASARIM)[0]).toMatch(/Arcade/);
  });
});
