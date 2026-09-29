/**
 * `ch.*` ⓘ sayfaları — CH ekranlarının kart nesri (M1-E §4 · §9 D3, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kural D3: CH kartında iki satırı geçen nesir (açıklama, "nasıl çalışır",
 * uyarı paragrafı) ⓘ sayfasına taşınır; kimlik `ch.<ekran>.<kart>`, ev Server
 * (`info/ch.icerik.json`, el yazısı: prototipte karşılığı yok). iOS E-2
 * `SKBilgiDugmesi(kimlik:)` ile bağlar.
 *
 *  C1 — grup el yazısı, kimlikler `ch.(pro|terminal|activity).<kart>`, ürün satırı yok.
 *  C2 — EN ve TR aynı kimlikler, TR `onayli`.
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
    const kotu = Object.keys(EN.sayfalar).filter((k) => !/^ch\.(pro|terminal|activity)\.[a-z]+$/.test(k));
    expect(kotu).toEqual([]);
  });
  it('ürün satırı yok (el yazısı bir ürün kararını taklit etmez)', () => {
    expect(Object.entries(EN.sayfalar).filter(([, s]) => 'urun' in s || 'urunKarari' in s).map(([k]) => k)).toEqual([]);
  });
});

describe('C2 — TR eşi', () => {
  it('aynı kimlikler, durum onayli', () => {
    expect(Object.keys(TR.sayfalar).sort()).toEqual(Object.keys(EN.sayfalar).sort());
    expect(TR.durum).toBe('onayli');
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
    expect(tr).toContain(`${eMin} ile ${eMax} Gold arası ${ekipman.length} ekipman`);
    expect(tr).toContain(`${trSayi(dMin)} ile ${trSayi(dMax)} Gold arası ${doktrin.length} doktrin`);
    expect(tr).toContain(`en çok ${RESMI_AZAMI_ADET} adet`);
  });

  it('ch.pro.leverage: seviye + 1 (deployment.service)', () => {
    expect(kaynak('src/features/leverage/deployment/deployment.service.ts')).toMatch(/leverage: cappedLevel \+ 1/);
    expect(metin(EN.sayfalar['ch.pro.leverage'])).toContain('a +0 Keyboard trades at 1x, a +9 at 10x');
  });
});
