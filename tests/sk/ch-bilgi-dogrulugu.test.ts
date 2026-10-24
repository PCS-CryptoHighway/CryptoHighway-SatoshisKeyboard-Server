/**
 * `ch.*` ⓘ sayfaları — CH ekranlarının kart nesri (M1-E §4 · §9 D3, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kural D3: CH kartında iki satırı geçen nesir (açıklama, "nasıl çalışır",
 * uyarı paragrafı) ⓘ sayfasına taşınır; kimlik `ch.<ekran>.<kart>`, ev Server
 * (`info/ch.icerik.json`, el yazısı: prototipte karşılığı yok). iOS E-2
 * `SKBilgiDugmesi(kimlik:)` ile bağlar.
 *
 *  C1 — grup el yazısı, kimlikler `ch.(pro|terminal|item|activity).<kart>`, ürün satırı yok.
 *  C2 — EN ve TR aynı kimlikler, TR `onayli` ya da `pending` (S5-ⓘ 2026-10-02: 12 yeni
 *       sayfa eklendi, yazan onaylamaz → dosya `pending`, onay M5 S6-b' TR denetiminde).
 *  C4 — S5-ⓘ'nin 12 sayfası (M0 ch-sk-m0.html CH ekran ⓘ'leri: pro.actions/edge/equipment ·
 *       item.item/price/offers · activity.dailyop/dojo/loadout/modules/setbonus/streak):
 *       sayılar koddan; M0 taslağının kodla çelişen cümleleri ("+1 · 1.1×", "5 yuva",
 *       "×2 reward", "Bronze/Silver/Gold") yok.
 *  C3 — sayılar koddan: LFA taban ihtimalleri ve vuruş kombosu, Barbell %10,
 *       TRUE MIND lig sayısı ve uç adları, Pro coin listesi, CARAVAN · OFFICIAL
 *       katalogu (GOLD_PRICES · DOKTRIN_FIYATLARI · RESMI_AZAMI_ADET).
 *
 * Saf test: veritabanı ve Redis yok. Sabitler DB'siz modüllerden içe alınır;
 * DB'ye bağlanan modüllerin sabiti kaynak metninden okunur.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import {
  DOKTRIN_FIYATLARI,
  RESMI_AZAMI_ADET,
  RESMI_ROZET,
} from '../../src/features/caravan/official/caravan-official.katalog';
import { LFA_CONFIG } from '../../src/features/lfa/lfa.config';
import { GOLD_PRICES } from '../../src/features/marketplace/vendor/vendor-liquidity.config';
import { PRO_COINLER } from '../../src/features/market/coin-kapsami';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] } & Record<string, unknown>;
type Dosya = { grup: string; dil: string; durum?: string; kaynak?: string; sayfalar: Record<string, Sayfa> };

const KOK = join(__dirname, '../..');
const oku = (y: string) => JSON.parse(readFileSync(join(KOK, y), 'utf8')) as Dosya;
const EN = oku('src/content/sk/info/ch.icerik.json');
const TR = oku('src/content/sk/info-tr/ch.icerik.tr.json');
const metin = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), s.prototip ?? '', ...(s.dengeler ?? [])].join('\n');
const kaynak = (y: string) => readFileSync(join(KOK, y), 'utf8');

describe('C1 — el yazısı ch grubu', () => {
  it('kaynak el, dil en, kimlikler ch.<ekran>.<kart>', () => {
    expect(EN.grup).toBe('ch');
    expect(EN.dil).toBe('en');
    expect(EN.kaynak?.startsWith('el')).toBe(true);
    const kotu = Object.keys(EN.sayfalar).filter((k) => !/^ch\.(pro|terminal|item|activity)\.[a-z]+$/.test(k));
    expect(kotu).toEqual([]);
  });
  it('ürün satırı yok (el yazısı bir ürün kararını taklit etmez)', () => {
    expect(Object.entries(EN.sayfalar).filter(([, s]) => 'urun' in s || 'urunKarari' in s).map(([k]) => k)).toEqual([]);
  });
});

describe('C2 — TR eşi', () => {
  it('aynı kimlikler, durum onayli | pending', () => {
    expect(Object.keys(TR.sayfalar).sort()).toEqual(Object.keys(EN.sayfalar).sort());
    expect(['onayli', 'pending']).toContain(TR.durum);
    expect(TR.dil).toBe('tr');
  });
});

describe('C3 — sayılar koddan', () => {
  const yuzde = (x: number) => `${x}%`;
  const trYuzde = (x: number) => `%${String(x).replace('.', ',')}`;

  it('ch.activity.lfa: taban ihtimaller ve vuruş kombosu (lfa.config)', () => {
    const en = metin(EN.sayfalar['ch.activity.lfa']);
    const tr = metin(TR.sayfalar['ch.activity.lfa']);
    const r = LFA_CONFIG.BASE_DROP_RATES;
    for (const [ad, v] of Object.entries(r)) {
      expect(en).toContain(`${ad}${ad === 'Basic' ? ' (Gold or a scroll)' : ''} ${yuzde(v)}`);
      expect(tr).toContain(trYuzde(v));
    }
    const a = LFA_CONFIG.ACTIONS;
    expect(en).toContain(`a tap ${a.Normal.combo}, a Dash ${a.Dash.combo}, an Onegetsu ${a.Onegetsu.combo}`);
    // 1.9 sn "penalty window" sunucuda ÇAĞRILMIYOR (DECAY_WINDOW_MS) → metinde olamaz.
    expect(en).not.toMatch(/1\.9/);
  });

  it('ch.activity.lfa: kombo çarpanı lfa.waterfall formülüyle (combo × 0.0001)', () => {
    const w = kaynak('src/features/lfa/lfa.waterfall.ts');
    expect(w).toMatch(/base \* cappedCombo \* 0\.0001 \+ base/);
    expect(metin(EN.sayfalar['ch.activity.lfa'])).toContain('a 10,000 combo doubles them');
  });

  it('ch.pro.barbell + ch.activity.market: %10 (memoryCore.strategy)', () => {
    const m = kaynak('src/features/memoryCore/memoryCore.strategy.ts').match(/BARBELL_RISK_PERCENT = new Decimal\(([\d.]+)\)/);
    expect(m).not.toBeNull();
    const p = Math.round(Number(m![1]) * 100);
    expect(metin(EN.sayfalar['ch.pro.barbell'])).toContain(`${p}%`);
    expect(metin(EN.sayfalar['ch.pro.barbell'])).toContain(`${100 - p}%`);
    expect(metin(TR.sayfalar['ch.pro.barbell'])).toContain(`%${p}`);
    expect(metin(EN.sayfalar['ch.activity.market'])).toContain(`${p}%`);
  });

  it('ch.activity.market: Pro coin listesi (coin-kapsami.PRO_COINLER)', () => {
    const liste = `${PRO_COINLER.slice(0, -1).join(', ')} and ${PRO_COINLER[PRO_COINLER.length - 1]}`;
    expect(EN.sayfalar['ch.activity.market'].nedir).toContain(liste);
  });

  it('ch.activity.truemind: lig sayısı ve uç adları (tme.service MIND_LEAGUES)', () => {
    const adlar = [...kaynak('src/features/tme/tme.service.ts').matchAll(/\{ index: \d+, name: '([A-Z ]+)'/g)].map((x) => x[1]);
    expect(adlar.length).toBe(9);
    const en = metin(EN.sayfalar['ch.activity.truemind']);
    expect(en).toContain(`Nine leagues, from ${adlar[0]} to ${adlar[adlar.length - 1]}`);
    expect(metin(TR.sayfalar['ch.activity.truemind'])).toContain('Dokuz lig');
  });

  it('ch.terminal.caravan: katalog sayıları (caravan-official.katalog · vendor-liquidity.config)', () => {
    const en = metin(EN.sayfalar['ch.terminal.caravan']);
    const tr = metin(TR.sayfalar['ch.terminal.caravan']);
    const enSayi = (x: number) => x.toLocaleString('en-US');
    const trSayi = (x: number) => x.toLocaleString('en-US').replace(/,/g, '.');
    const ekipman = Object.values(GOLD_PRICES);
    const doktrin = Object.values(DOKTRIN_FIYATLARI);
    const [eMin, eMax, dMin, dMax] = [Math.min(...ekipman), Math.max(...ekipman), Math.min(...doktrin), Math.max(...doktrin)];
    expect(EN.sayfalar['ch.terminal.caravan'].baslik).toBe(RESMI_ROZET);
    expect(en).toContain(`${ekipman.length} pieces of equipment from ${eMin} to ${eMax} Gold`);
    expect(en).toContain(`${doktrin.length} doctrine items from ${enSayi(dMin)} to ${enSayi(dMax)} Gold`);
    expect(en).toContain(`At most ${RESMI_AZAMI_ADET} at a time`);
    // KARAR 118 (a) equipment = teçhizat (Blok 374; not 118 §3 S1 baytı «24 teçhizat eşyası»)
    expect(tr).toContain(`${eMin} ile ${eMax} Gold arası ${ekipman.length} teçhizat eşyası`);
    expect(tr).toContain(`${trSayi(dMin)} ile ${trSayi(dMax)} Gold arası ${doktrin.length} doktrin`);
    expect(tr).toContain(`en çok ${RESMI_AZAMI_ADET} adet`);
  });

  it('ch.pro.leverage: seviye + 1 (deployment.service)', () => {
    expect(kaynak('src/features/leverage/deployment/deployment.service.ts')).toMatch(/leverage: cappedLevel \+ 1/);
    expect(metin(EN.sayfalar['ch.pro.leverage'])).toContain('a +0 Keyboard trades at 1x, a +9 at 10x');
  });
});

// ── C4 · S5-ⓘ (2026-10-02) ───────────────────────────────────────────────────
describe('C4 — CH ekran ⓘ sayfaları (S5-ⓘ): sayılar koddan', () => {
  const YENI = [
    'ch.pro.actions', 'ch.pro.edge', 'ch.pro.equipment',
    'ch.item.item', 'ch.item.price', 'ch.item.offers',
    'ch.activity.dailyop', 'ch.activity.dojo', 'ch.activity.loadout',
    'ch.activity.modules', 'ch.activity.setbonus', 'ch.activity.streak',
  ];
  const en = (k: string) => metin(EN.sayfalar[k]);
  const tr = (k: string) => metin(TR.sayfalar[k]);

  it('12 sayfa EN + TR', () => {
    for (const k of YENI) {
      expect([k, k in EN.sayfalar, k in TR.sayfalar]).toEqual([k, true, true]);
    }
  });
  it('M0 taslağının kodla çelişen cümleleri yok', () => {
    const hepsi = YENI.map(en).join('\n');
    expect(hepsi).not.toMatch(/1\.1×|five slots|5 slots|×2 reward|Bronze|Silver|Silkroad merchants: the market/i);
  });
  it('ch.pro.actions: REINFORCE = long · ATTACK = short; işlem ücreti 0; toplu kapanış teminatla sınırlı', () => {
    expect(kaynak('src/features/leverage/sanitize-side.ts')).toMatch(/DB_TO_DIRECTION = \{ ATTACK: 'SHORT', REINFORCE: 'LONG' \}/);
    expect(kaynak('src/features/leverage/deployment/deployment.service.ts')).toMatch(/const calculateFee = \([^)]*\) => 0;/);
    expect(en('ch.pro.actions')).toMatch(/Reinforce opens a long[^.]*\. Attack opens a short/);
    expect(en('ch.pro.actions')).toMatch(/Pro takes no trading fee/);
    expect(en('ch.pro.actions')).toMatch(/a loss never takes more than the position's margin/);
  });
  it('ch.pro.edge: seviye + 1 ve reforge bedeli (refinement.service)', () => {
    const r = kaynak('src/features/refinement/refinement.service.ts');
    expect(r).toMatch(/calcP1xCost = \(targetLevel: number\): number => targetLevel \* 1_000_000_000/);
    expect(r).toMatch(/calcGoldCost = \(targetLevel: number\): number => targetLevel;/);
    expect(r).toMatch(/BOOST_CHANCE_PER_SCROLL = 5;/);
    expect(r).toMatch(/MAX_BOOST_SCROLLS = 5;/);
    expect(r).toMatch(/Math\.max\(chance, 25\)/);
    expect(en('ch.pro.edge')).toContain('a +1 Keyboard trades at 2x');
    // P1X adı görünmez (h.34): bedel sanal $ (÷100) — 2 × 1_000_000_000 P1X = $20,000,000.
    expect(en('ch.pro.edge')).toContain('going to +2 costs 2 gold and $20,000,000');
    expect(tr('ch.pro.edge')).toContain('2 gold ve $20.000.000'); // TR binlik ayıracı (katalogun TR biçimi; tr-denetim sayı kayması 0)
    expect(en('ch.pro.edge')).toMatch(/floor of 25%; Boost Scrolls add 5% each, up to five/);
  });
  it('ch.pro.equipment + ch.activity.loadout: üç yuva (user.item.service)', () => {
    expect(kaynak('src/features/user/item/user.item.service.ts')).toMatch(/if \(slot < 1 \|\| slot > 3\)/);
    expect(en('ch.pro.equipment')).toContain('one of the three Crypto slots');
    expect(en('ch.activity.loadout')).toContain('Each game has three equipment slots.');
  });
  it('ch.item.offers: takas 30 dk (barter.service)', () => {
    expect(kaynak('src/features/barter/barter.service.ts')).toMatch(/BARTER_OMUR_DK = 30;/);
    expect(en('ch.item.offers')).toContain('30 minutes to agree');
    expect(tr('ch.item.offers')).toContain('anlaşmak için 30 dakika');
  });
  it('ch.activity.dailyop: hedef ve çarpan aralığı (DAILY_CHALLENGE_MODIFIERS)', () => {
    const c = kaynak('src/features/daily-challenge/daily-challenge.config.ts');
    const hedef = [...c.matchAll(/targetScore: (\d+)/g)].map((m) => +m[1]);
    const carpan = [...c.matchAll(/bonusMultiplier: ([\d.]+)/g)].map((m) => +m[1]);
    expect(hedef).toHaveLength(7);
    expect(kaynak('src/features/daily-challenge/daily-challenge.service.ts')).toMatch(/DAILY_REWARD_BASE_P1X = 100;/);
    expect(en('ch.activity.dailyop')).toContain(`Seven ops rotate with the UTC day. Each sets a chain target from ${Math.min(...hedef)} to ${Math.max(...hedef)} and a purse of $1 × its multiplier, from ${Math.min(...carpan)}x to ${Math.max(...carpan)}x.`);
  });
  it('ch.activity.setbonus: üç eşya ve çerçeve eşikleri (v3-badge)', () => {
    const b = kaynak('src/features/v3-badge/badge.service.ts');
    expect(b).toMatch(/REQUIRED_ITEMS = 3;/);
    const esik = [...b.matchAll(/if \(paragon >= (\d+)\) return \d;/g)].map((m) => +m[1]).sort((x, y) => x - y);
    expect(esik).toEqual([1000, 1100, 2000, 3000, 4000]);
    expect(en('ch.activity.setbonus')).toContain('Any three items equipped');
    expect(en('ch.activity.setbonus')).toContain('its frame grows at 1,100, 2,000, 3,000 and 4,000');
  });
  it('ch.activity.streak: P1X bonusu, SK gold talebi ve tetikleyiciler koddan', () => {
    const m = kaynak('src/features/mission/mission.progress.service.ts');
    expect(m).toMatch(/DAILY_STREAK_P1X_PER_DAY = 1000;/);
    expect(m).toMatch(/isFirstChainOfDay = type === 'EXECUTE';/);
    expect(en('ch.activity.streak')).toContain('streak days × $10'); // 1000 P1X ÷ 100
    const g = kaynak('src/features/sk-cekirdek/sk.config.ts').match(/streak: \{ baseGold: (\d+), stepGold: (\d+), capGold: (\d+) \}/)!;
    expect(en('ch.activity.streak')).toContain(`${g[1]} gold on day 1, ${g[2]} more each day, up to ${g[3]}`);
    // Server-3 dalgası: terminal açılışı (S2-b′, maç dışı), LASER bitişi + odak başlangıcı (S5-a′),
    // düello/royale ödemesi + Merge Fall + BTC Fall (S5-c′ `m4.seri`) seriyi işler.
    expect(kaynak('src/features/sk-terminal/terminal.service.ts')).toMatch(/if \(!mac\) await seriyiIsle\(uid, id\);/);
    expect(kaynak('src/features/sk-lfk/lfk.service.ts')).toMatch(/seriIsle\(uid, 'laser\.finish'/);
    expect(kaynak('src/features/sk-lfk/lfk.service.ts')).toMatch(/seriIsle\(uid, 'focus\.start'/);
    expect(kaynak('src/features/sk-arena/mac.service.ts')).toMatch(/seriyiCommitSonrasinaBirak\(tx, uid/);
    expect(kaynak('src/features/sk-merge-fall/merge-fall.service.ts')).toMatch(/await seriIlerlet\(/);
    expect(kaynak('src/features/photon/mergefall/v2.service.ts')).toMatch(/await seriIlerlet\(/);
    expect(kaynak('src/features/sk-arena/m4.seri.ts')).toMatch(/recordActivity\(uid, 'EXECUTE'\)/);
    expect(en('ch.activity.streak')).toContain('a terminal position you open, an Arcade round');
    expect(en('ch.activity.streak')).toContain('a finished LASER run, a focus session\'s start, a finished duel or royale and a finished Merge Fall or BTC Fall game count. A position inside a match doesn\'t count again.');
    expect(en('ch.activity.streak')).not.toContain('Design, not in the game yet: LFA runs');
    expect(tr('ch.activity.streak')).toContain('biten bir LASER koşusu, bir odak seansının başlaması, biten bir düello ya da Royale maçı'); // Blok 438-S (KARAR 121 c)
    expect(tr('ch.activity.streak')).toContain('Maç içindeki pozisyon ayrıca sayılmaz.');
  });
});
