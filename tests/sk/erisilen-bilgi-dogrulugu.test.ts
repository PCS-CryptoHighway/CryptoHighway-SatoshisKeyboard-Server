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
import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { funBataryasi } from '../../src/features/sk-terminal/terminal.rules';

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
  'agent.reading', 'agent.realtx', 'agent.watch',
  'events.contract', 'token.card', 'wallet.session',
];
/** M3 · S4-A (2026-09-28): Arcade modülü kuruldu — `arcade.page` ve `arcade.stocks` zincirden çıktı, bugünü anlatır.
 *  S5-ⓘ (2026-10-02): M4 kuruldu — `arena.duel` (sk-arena) ve `lfa.focus` (sk-lfk) de bugünü anlatır
 *  (sayılar `m4-bilgi-dogrulugu.test.ts`). */
const ZINCIR_KURULMUS = ['arcade.page', 'arcade.stocks', 'arena.duel', 'lfa.focus'];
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
  it('arcade.pool: kazanan tarafta kimse yoksa tur kurulmamıştır — yatırılan iade, gold kalır (M3 D1, sınır yazılı; TR söz KARAR 57 e)', () => {
    expect(metin(EN['arcade.pool'])).toMatch(/no one picked the winning side, no bet was made: every stake comes back/);
    expect(metin(EN['arcade.pool'])).not.toMatch(/paid to no one/);
    expect(metin(TR['arcade.pool'])).toMatch(/kazanan tarafı kimse seçmediyse tur kurulmamıştır: yatırılan her tutar geri gelir/i);
  });
});

// ── E4 ────────────────────────────────────────────────────────────────────
// M2 · S2-a (2026-09-28): h.34 paketinin yanına G4 kiti geldi (`cuzdan.service.ts`
// `kitVer`: SK_STARTER_KIT — gold · H2O · Standard klavye · Master · scroll'lar;
// sayılar `sk.config` `starterPack`/`forge.kit`). Eski "gold/H2O/klavye gelmez"
// cümlesi bayatladı; sayılar KODDAN okunur.
describe('E4 — başlangıç paketi: sanal $ (h.34) + kit (M2 G4), bir kez', () => {
  const enTutar = `$${BASLANGIC_PAKETI_DOLAR.toLocaleString('en-US')}`;
  const trTutar = `$${BASLANGIC_PAKETI_DOLAR.toLocaleString('en-US').replace(/,/g, '.')}`;
  const { gold: KIT_GOLD, h2o: KIT_H2O } = DEMO.starterPack;
  const { copy: KIT_COPY, boost: KIT_BOOST } = DEMO.forge.kit;
  it.each(['bar.usd', 'wallet.connect', 'wallet.starter'])('%s tutar koddan', (k) => {
    expect(metin(EN[k])).toContain(enTutar);
    expect(metin(TR[k])).toContain(trTutar);
  });
  it('wallet.starter: kit kalemleri koddan, eski "gelmez" cümlesi yok (EN+TR)', () => {
    for (const [D, klavye] of [[EN, /Satoshi’s Keyboard Standard \+0 \(equipped\)/], [TR, /Satoshi’s Keyboard Standard \+0'ın \(kuşanılmış\)/]] as const) {
      const m = D['wallet.starter'].prototip ?? '';
      expect(m).toContain(`${KIT_GOLD} gold`);
      expect(m).toContain(`${KIT_H2O} H2O`);
      expect(m).toContain(`${KIT_COPY} Copy Scroll`);
      expect(m).toContain(`${KIT_BOOST} Boost Scroll`);
      expect(m).toMatch(klavye);
      expect(m).toMatch(/Quantum Reforge Master Standard \+0/);
    }
    expect(EN['wallet.starter'].prototip).not.toMatch(/No gold, no H2O|sets your virtual dollars/);
    expect(TR['wallet.starter'].prototip).not.toMatch(/klavye gelmez/);
    // geriye dönük tek seferlik hak yazılı; küçülen paket hâlâ tasarım
    expect(EN['wallet.starter'].prototip).toMatch(/connected before the kit existed gets it once/);
    expect(metin(EN['wallet.starter'])).toMatch(/Design, not in the game yet: generous early on/);
  });
  it('bar.gold: paket gold verir (koddan), arcade girişi gold alır', () => {
    expect(EN['bar.gold'].prototip).toMatch(new RegExp(`Arcade entry costs ${ARCADE_GIRIS_GOLD} gold`));
    expect(EN['bar.gold'].prototip).toContain(`The starter pack adds ${KIT_GOLD} gold, once.`);
    expect(EN['bar.gold'].prototip).not.toMatch(/adds no gold/);
    expect(TR['bar.gold'].prototip).toMatch(new RegExp(`Arcade girişi ${ARCADE_GIRIS_GOLD} gold`));
    expect(TR['bar.gold'].prototip).toContain(`bir kerelik ${KIT_GOLD} gold ekler`);
    expect(TR['bar.gold'].prototip).not.toMatch(/gold vermez/);
  });
  // S5-ⓘ (2026-10-02): H2O paketlerde harcanıyor, kesim/reklam/IAP ile kazanılıyor (m4-bilgi-dogrulugu B5);
  // token hâlâ yok.
  it('bar.h2o: sunucuda bakiye var (kit koddan), paketler harcar; token henüz yok', () => {
    expect(EN['bar.h2o'].prototip).toContain(`the starter pack adds ${KIT_H2O} H2O`);
    expect(EN['bar.h2o'].prototip).not.toMatch(/no H2O balance/);
    expect(EN['bar.h2o'].prototip).toMatch(/packs spend it/);
    expect(EN['bar.h2o'].prototip).toMatch(/token isn’t in the game yet/);
    expect(TR['bar.h2o'].prototip).toContain(`başlangıç paketi ${KIT_H2O} H2O ekler`);
    expect(TR['bar.h2o'].prototip).toMatch(/henüz oyunda değil/);
  });
  it('landing.keyboard · bar.standard: Standard +0 gerçek eşya; seviye/forge henüz yok', () => {
    for (const k of ['landing.keyboard', 'bar.standard']) {
      expect(EN[k].prototip).toMatch(/starter pack/);
      expect(EN[k].prototip).toMatch(/aren’t on the game server yet/);
      expect(EN[k].prototip).not.toMatch(/keyboard items, levels, tiers and the forge aren’t|Shown as Standard \+0 on your account/);
      expect(TR[k].prototip).toMatch(/başlangıç paketi/);
      expect(TR[k].prototip).toMatch(/henüz oyun sunucusunda değil/);
    }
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

// ── E6 ────────────────────────────────────────────────────────────────────
/** Ranked açılışı ⓘ (C-R · DERSLER KARAR 56 (c)(e) · RANKED-ACILIS-MIMARI-NOTU §2.2):
 *  oyunda zincir işlemi yok → ağ ücreti alınmaz, sunucu `networkFeeH2o: 0` yollar;
 *  Ranked kapalı (409 RANKED_NOT_OPEN) → Ranked bataryası bugün ödenmez. Ağ ücreti ve
 *  Ranked bataryası anlatısı tasarım önekini taşır; demo H2O fiyatı hesaba girmez. */
describe('E6 — Ranked bataryası ve ağ ücreti: oyunda zincir işlemi yok', () => {
  const I18N = join(KOK, 'i18n');
  const ui = (dil: string) => JSON.parse(readFileSync(join(I18N, dil, 'terminal.json'), 'utf8')) as Record<string, string>;

  it('sunucu ağ ücretini 0 yollar (sabitler değişirse bu test metni yeniden ölçtürür)', () => {
    for (const lev of [1, 1.5, 2, 10]) expect(funBataryasi(lev).networkFeeH2o).toBe(0);
  });
  it('craft.fee: bütün ücret anlatısı tasarım; "in this game" satırı ücret alınmadığını söyler (EN+TR)', () => {
    for (const [S, T] of [[EN, EN_TASARIM], [TR, TR_TASARIM]] as const) {
      const f = S['craft.fee'];
      for (const s of [f.nedir, ...(f.nasil ?? []), ...(f.dengeler ?? [])]) expect(s.startsWith(T)).toBe(true);
    }
    expect(EN['craft.fee'].prototip).toMatch(/no on-chain step, so no network fee is taken/);
    expect(EN['craft.fee'].prototip).toMatch(/\b0 H2O\b/);
    expect(TR['craft.fee'].prototip).toMatch(/zincir işlemi yok, bu yüzden ağ ücreti alınmaz/);
    expect(TR['craft.fee'].prototip).toMatch(/\b0 H2O\b/);
  });
  it('craft.battery: maliyet ve ücret satırları tasarım; Ranked kapalı, pil ödenmez (EN+TR)', () => {
    for (const s of EN['craft.battery'].nasil ?? []) expect(s.startsWith(EN_TASARIM)).toBe(true);
    for (const s of TR['craft.battery'].nasil ?? []) expect(s.startsWith(TR_TASARIM)).toBe(true);
    expect(EN['craft.battery'].prototip).toMatch(/Ranked isn’t open yet, so no Ranked battery is paid today/);
    expect(EN['craft.battery'].prototip).toMatch(/no on-chain step, so no network fee is taken/);
    expect(TR['craft.battery'].prototip).toMatch(/Ranked henüz açık değil/);
    expect(TR['craft.battery'].prototip).toMatch(/ağ ücreti alınmaz/);
  });
  it('demo H2O fiyatı ve SOL ücret formülü ⓘ craft sayfalarında yok (uydurma sayı)', () => {
    for (const S of [EN, TR]) {
      for (const k of ['craft.fee', 'craft.battery', 'craft.mode']) {
        expect(metin(S[k])).not.toMatch(/\$0[.,]10\b|0[.,]000015 SOL|\$150\b/);
      }
    }
  });
  it('ret cümleleri gerçek sonraki adımı söyler: deneme bitince Ranked açılmaz (EN+TR)', () => {
    const en = ui('en');
    const tr = ui('tr');
    expect(en['hata.deneme']).not.toMatch(/opens after the trial/i);
    expect(tr['hata.deneme']).not.toMatch(/deneme bitince açılır/i);
    expect(en['hata.rankedKapali']).not.toMatch(/H2O/);
    for (const k of ['hata.rankedKapali', 'hata.hesapBagla', 'hata.deneme', 'hata.kendiKlavye', 'hata.macModu']) {
      expect(en[k]).toBeTruthy();
      expect(tr[k]).toBeTruthy();
    }
  });
});
