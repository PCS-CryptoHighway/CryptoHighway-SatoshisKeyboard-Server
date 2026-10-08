/**
 * ⓘ manip.* (8) + launch.* (10) bugünün koduna uyar (M3-C · S4-C, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Modül kuruldu: kurgusal piyasa yapıcı, sKEYS kopyaları, dünya tohumundan
 * kalabalık, sniper botu ve rug paniği artık ne kodda ne metinde var (plan
 * §0.3 2026-09-21 KARAR · h.42 · `M3-MIMARI-NOTU.md` §9 D4–D5). Sayılar koddan
 * ölçülür; kurulmamış kalan parçalar (kesim sonrası adlar, board ödülleri,
 * vesting açılışı) "Design, not in the game yet:" ile işaretli (AI Automation
 * S9 L084 · L244 · L086).
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { CURVE } from '../../src/features/sk-piyasa/bonding-curve.rules';
import { ACTIVE_MS, RUG_DROP } from '../../src/features/sk-piyasa/launchpad.rules';
import { DEFTER_KADEME } from '../../src/features/sk-piyasa/manip-defter.rules';
import { MANIP_LEVERAGE_STANDARD } from '../../src/features/sk-piyasa/manip-market.rules';
import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { BALINA_PENCERESI_MS, BALINA_SAYISI } from '../../src/features/sk-piyasa/manip.service';
import { AD_EN_COK, FEED_PENCERESI_MS, LANSMAN_UCRETI_GOLD } from '../../src/features/sk-piyasa/piyasa.service';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[]; urun?: string };
const KOK = join(__dirname, '../../src/content/sk');
const oku = (klasor: string, grup: string, ek = ''): Record<string, Sayfa> =>
  (JSON.parse(readFileSync(join(KOK, klasor, `${grup}.icerik${ek}.json`), 'utf8')) as { sayfalar: Record<string, Sayfa> }).sayfalar;
const EN = { ...oku('info', 'manip'), ...oku('info', 'launch') };
const TR = { ...oku('info-tr', 'manip', '.tr'), ...oku('info-tr', 'launch', '.tr') };
const MANIP = ['manip.page', 'manip.copies', 'manip.market', 'manip.book', 'manip.position', 'manip.whale', 'manip.records', 'manip.board'];
const LAUNCH = ['launch.page', 'launch.feed', 'launch.status', 'launch.bags', 'launch.curve', 'launch.graduation', 'launch.fees', 'launch.sniper', 'launch.vesting', 'launch.rug'];
const HEPSI = [...MANIP, ...LAUNCH];

const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];
const metin = (s: Sayfa) => cizilen(s).join('\n');
const EN_TASARIM = 'Design, not in the game yet:';
const TR_TASARIM = 'Tasarım, henüz oyunda değil:';

describe('P1 — kurgusal piyasa yapıcı ve kalabalık metinden çıktı (EN+TR, 18 sayfa)', () => {
  const EN_YASAK: [RegExp, string][] = [
    [/\bin-game crowd\b/i, 'uydurma kalabalık'],
    [/\bworld seed\b/i, 'dünya tohumu'],
    [/\bmarket makers\b/i, 'kurgusal piyasa yapıcı (çoğul: kalabalığın piyasa yapıcıları)'],
    [/\bbots?\b/i, 'bot'],
    [/\b(this|your) browser\b/i, 'tarayıcı'],
    [/\bsKEYS \$1\.04|1\.04 anchor|sKEYS about/i, 'sKEYS çapası (EKT800A0)'],
    [/35% of their bags|sell 35%/i, 'rug paniği (EP9TJWWG)'],
    [/every six minutes|every 6 minutes/i, 'kalabalık lansman sıklığı (EP9TJWWG)'],
    [/12 levels/i, 'sentetik 12 kademe'],
    [/\bprototype\b/i, '"prototype"'],
  ];
  const TR_YASAK: [RegExp, string][] = [
    [/oyun içi kalabalı[kğ]/i, 'uydurma kalabalık'],
    [/dünya tohumu/i, 'dünya tohumu'],
    [/piyasa yapıcılar/i, 'kurgusal piyasa yapıcı (çoğul)'],
    [/\bbotlar\b|\bbot\b/i, 'bot'],
    [/tarayıcı/i, 'tarayıcı'],
    [/sKEYS \$1,04/i, 'sKEYS çapası'],
    [/%35'ini/i, 'rug paniği'],
    [/altı dakikada bir/i, 'kalabalık lansman sıklığı'],
    [/12 kademe/i, 'sentetik 12 kademe'],
    [/prototip/i, '"prototip"'],
  ];
  it.each(HEPSI)('%s · EN', (k) => {
    expect(EN[k]).toBeDefined();
    expect(EN_YASAK.filter(([re]) => re.test(metin(EN[k]!))).map(([, ad]) => ad)).toEqual([]);
  });
  it.each(HEPSI)('%s · TR', (k) => {
    expect(TR[k]).toBeDefined();
    expect(TR_YASAK.filter(([re]) => re.test(metin(TR[k]!))).map(([, ad]) => ad)).toEqual([]);
  });
  it.each(HEPSI)('%s · prototip alanı "IN THIS GAME": oyun sunucusu / gerçek', (k) => {
    expect(EN[k]!.prototip).toMatch(/game server|real/i);
    expect(TR[k]!.prototip).toMatch(/oyun sunucusu|gerçek/i);
  });
  it('TR parite: aynı dizi boyları', () => {
    for (const k of HEPSI) {
      expect((TR[k]!.nasil ?? []).length).toBe((EN[k]!.nasil ?? []).length);
      expect((TR[k]!.dengeler ?? []).length).toBe((EN[k]!.dengeler ?? []).length);
    }
  });
});

describe('P2 — sayılar koddan', () => {
  it('lansman ücreti, ad uzunluğu, dev alımı ve vesting seçenekleri (launch.page)', () => {
    const m = metin(EN['launch.page']!);
    expect(LANSMAN_UCRETI_GOLD).toBe(20);
    expect(m).toContain(`Launch fee: ${LANSMAN_UCRETI_GOLD} gold`);
    expect(m).toContain(`up to ${AD_EN_COK} characters`);
    for (const d of DEMO.manipulation.devBuys.filter((x) => x > 0)) expect(m).toContain(`$${d.toLocaleString('en-US')}`);
    expect(m).toContain(`${Math.max(...DEMO.manipulation.vestPcts)}%`);
    expect(metin(TR['launch.page']!)).toContain(`Lansman ücreti: ${LANSMAN_UCRETI_GOLD} gold`);
  });
  it('6 saat süre dolumu (launch.page · launch.status · manip.copies)', () => {
    expect(ACTIVE_MS / 3_600_000).toBe(6);
    for (const k of ['launch.page', 'launch.status', 'manip.copies']) {
      expect(metin(EN[k]!)).toMatch(/6 hours/);
      expect(metin(TR[k]!)).toMatch(/6 saat/);
    }
  });
  it('rug = fiyatın en az beşte biri, panik yok (launch.rug)', () => {
    expect(RUG_DROP).toBe(0.8);
    expect(metin(EN['launch.rug']!)).toMatch(/at least a fifth off the price/);
    expect(metin(EN['launch.rug']!)).toMatch(/Nobody sells for you/);
    expect(metin(TR['launch.rug']!)).toMatch(/en az beşte bir/);
    expect(metin(TR['launch.rug']!)).toMatch(/Kimse senin yerine satmaz/);
  });
  it('ücret %1, kurucuya yarısı, günde bir talep (launch.fees)', () => {
    expect(CURVE.feeBps).toBe(100);
    expect(CURVE.creatorShare).toBe(0.5);
    expect(metin(EN['launch.fees']!)).toMatch(/1% of each trade/);
    expect(metin(EN['launch.fees']!)).toMatch(/once a day per token/);
    expect(metin(TR['launch.fees']!)).toMatch(/günde bir kez/);
  });
  it('feed penceresi 90 dakika (launch.feed)', () => {
    expect(FEED_PENCERESI_MS / 60_000).toBe(90);
    expect(metin(EN['launch.feed']!)).toMatch(/90 minutes/);
    expect(metin(TR['launch.feed']!)).toMatch(/90 dakika/);
  });
  it('pozisyon: 1 gold/1x, kuşanılmış klavye (yoksa 1,0×), deneme bitişi, teminat listesi, %90 likidasyon, short yok (manip.position)', () => {
    const m = metin(EN['manip.position']!);
    expect(MANIP_LEVERAGE_STANDARD).toBe(1);
    expect(m).toMatch(/1\.0x \(Standard\)/);
    // KARAR 75 (b): K3 istisnası kapandı — "until keyboards arrive" sözü ödendi.
    expect(m).not.toMatch(/until keyboards arrive/);
    expect(m).toMatch(/keyboard you have equipped, the same rule as the terminal/);
    expect(m).toMatch(/Trial keyboards count too: a position opened with one closes when the trial ends/);
    expect(m).toMatch(/Only the margin leaves your balance/);
    const t = metin(TR['manip.position']!);
    expect(t).not.toMatch(/Klavyeler gelene dek/);
    expect(t).toMatch(/kuşandığın klavyeden gelir/);
    expect(t).toMatch(/deneme bitince kapanır/);
    // KARAR 75 (b) + taht kaybı: kaybedilen Satoshi's Keyboard'la açılan pozisyon `legend-lost` kapanır.
    expect(m).toMatch(/Satoshi’s Keyboard follows the same rule: when the next keeper takes it, a position opened with it closes/);
    expect(t).toMatch(/sonraki koruyucu onu alınca, onunla açılan pozisyon kapanır/);
    for (const x of DEMO.manipulation.margins) expect(m).toContain(`$${x.toLocaleString('en-US')}`);
    expect(m).toContain(`${DEMO.manipulation.liquidationLossPct}% of the margin`);
    expect(m).toMatch(/SHORT_NOT_AVAILABLE/);
    expect(metin(TR['manip.position']!)).toMatch(/SHORT_NOT_AVAILABLE/);
    expect(metin(TR['manip.position']!)).toContain(`%${DEMO.manipulation.liquidationLossPct}`);
  });
  it('defter: gerçek emirler, maker fiyatı, boş defter boş, 8 kademe (manip.book)', () => {
    const m = metin(EN['manip.book']!);
    expect(m).toMatch(/resting order’s price/);
    expect(m).toMatch(/both sides are empty/);
    expect(DEFTER_KADEME).toBe(8);
    expect(m).toMatch(/Eight levels are shown/);
    expect(metin(TR['manip.book']!)).toMatch(/iki taraf da boştur/);
  });
  it('balina: en büyük 5, son 30 dakika, adsız (manip.whale)', () => {
    expect(BALINA_SAYISI).toBe(5);
    expect(BALINA_PENCERESI_MS / 60_000).toBe(30);
    expect(metin(EN['manip.whale']!)).toMatch(/last 30 minutes/);
    expect(metin(EN['manip.whale']!)).toMatch(/up to five/);
    expect(metin(EN['manip.whale']!)).toMatch(/without names/);
    expect(metin(TR['manip.whale']!)).toMatch(/son 30 dakika/);
    expect(metin(TR['manip.whale']!)).toMatch(/adsız/);
  });
});

describe('P3 — kurulmamış parçalar işaretli, kurulu parçalar işaretsiz', () => {
  it('manip.records: nedir tasarım, ilk madde bugünün gerçeği', () => {
    expect(EN['manip.records']!.nedir.startsWith(EN_TASARIM)).toBe(true);
    expect(TR['manip.records']!.nedir.startsWith(TR_TASARIM)).toBe(true);
    expect(EN['manip.records']!.nasil![0]!.startsWith(EN_TASARIM)).toBe(false);
    expect(EN['manip.records']!.nasil!.slice(1).every((s) => s.startsWith(EN_TASARIM))).toBe(true);
    expect(TR['manip.records']!.nasil!.slice(1).every((s) => s.startsWith(TR_TASARIM))).toBe(true);
  });
  it('manip.board: ödül satırı tasarım, sayım satırı gerçek', () => {
    expect(EN['manip.board']!.nasil![2]!.startsWith(EN_TASARIM)).toBe(true);
    expect(TR['manip.board']!.nasil![2]!.startsWith(TR_TASARIM)).toBe(true);
    expect(EN['manip.board']!.nasil![0]!).toMatch(/liquidations/);
  });
  it('launch.vesting: açılma takvimi tasarım; kurulu sayfalar tasarım öneki taşımaz', () => {
    expect(EN['launch.vesting']!.nasil![0]!).toContain(EN_TASARIM);
    expect(TR['launch.vesting']!.nasil![0]!).toContain(TR_TASARIM);
    for (const k of ['manip.page', 'manip.copies', 'manip.market', 'manip.book', 'manip.position', 'manip.whale', 'launch.page', 'launch.feed', 'launch.status', 'launch.bags', 'launch.curve', 'launch.graduation', 'launch.fees', 'launch.sniper', 'launch.rug']) {
      expect(EN[k]!.nedir.startsWith(EN_TASARIM)).toBe(false);
      expect(TR[k]!.nedir.startsWith(TR_TASARIM)).toBe(false);
    }
  });
  it('manip.copies: sKEYS ailesi "oyunda yok" diye yazılı, başlık Instruments', () => {
    expect(EN['manip.copies']!.baslik).toBe('Instruments');
    expect(metin(EN['manip.copies']!)).toMatch(/sKEYS, sH2O, sGOLD, sPAL .* are not in the game/);
    expect(TR['manip.copies']!.baslik).toBe('Enstrümanlar');
    expect(metin(TR['manip.copies']!)).toMatch(/oyunda yok/);
  });
});
