/**
 * `overlay.*` ⓘ sayfaları — törenler ve overlay'ler çekmecede (S5-ⓘ, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Plan §0.3: "Törenler ve overlay'ler de çekmecede listelenir (ⓘ sheet)". M0
 * (`build/parts/overlays.json`) 36 kayıt taşır: 27 CH host + 9 SK sinematik;
 * katalogda hiçbiri yoktu. Ev Server (`info/overlay.icerik.json`, el yazısı:
 * prototipte karşılığı yok), iOS'a aynalanır. Metin iOS ve sunucu kodundan
 * ölçüldü; M0 cümlesi kodla çelişince (ör. "28. gün Primal", "5 yuva") kod kazandı.
 *
 *  O1 — el yazısı grup; kimlikler tam M0'ın 36'sı; ürün satırı yok.
 *  O2 — oyuncu ekranında inşaatçı notu yok (plan §0.3): sınıf adı, dosya yolu,
 *       "CryptoHighway · Host" kaynağı yalnız `kararRef`te.
 *  O3 — iOS'ta olmayan SK sinematiği işaretli; sunucuda olan kısmı bugünü söyler.
 *  O4 — sayılar koddan: geri alım oranı, kesime bağlı tahtalar, presenter kapısı.
 *  O5 — TR: aynı kimlikler, `onayli` (2026-10-02 `sk-tr-onay2` ayrı denetim turu; yazan onaylamadı), tasarım işareti aynı dizede.
 *
 * Saf test: veritabanı ve Redis yok.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import { DEMO } from '../../src/features/sk-cekirdek/sk.config';
import { TRIAL_UNLOCKS } from '../../src/features/sk-ilerleme/trial.rules';
import { BUYBACK_RATE } from '../../src/features/sk-klavye/packs.rules';

type Sayfa = { baslik: string; nedir: string; nasil?: string[]; prototip?: string; dengeler?: string[] } & Record<string, unknown>;
type Dosya = { grup: string; dil: string; durum?: string; kaynak?: string; sayfalar: Record<string, Sayfa> };

const KOK = join(__dirname, '../..');
const oku = (y: string) => JSON.parse(readFileSync(join(KOK, y), 'utf8')) as Dosya;
const kaynak = (y: string) => readFileSync(join(KOK, y), 'utf8');
const EN = oku('src/content/sk/info/overlay.icerik.json');
const TR = oku('src/content/sk/info-tr/overlay.icerik.tr.json');
const cizilen = (s: Sayfa) => [s.baslik, s.nedir, ...(s.nasil ?? []), ...(s.prototip ? [s.prototip] : []), ...(s.dengeler ?? [])];

/** M0 `build/parts/overlays.json` sırası (27 CH host + 9 SK sinematik). */
const CH_HOST = [
  'pnl', 'realize', 'balance', 'drop', 'pack', 'forge', 'achievement', 'dailyreturn', 'welcome',
  'identityclaim', 'identityreveal', 'doctrine', 'setcompletion', 'tier', 'purchase', 'dropmult',
  'omegatsu', 'onegetsu', 'dojohandoff', 'dojoreturn', 'mantra', 'coachmark', 'founderpeak',
  'ordertoast', 'pushdeeplink', 'loading', 'disclaimer',
];
const SK_SINEMATIK = ['cutoff', 'trialunlock', 'trialend', 'throne', 'transform', 'crate', 'tokendetail', 'realtx', 'presenter'];
const KIMLIKLER = [...CH_HOST, ...SK_SINEMATIK].map((k) => `overlay.${k}`);

const EN_TASARIM = 'Design, not in the game yet:';
const TR_TASARIM = 'Tasarım, henüz oyunda değil:';

describe('O1 — el yazısı overlay grubu', () => {
  it('kaynak el, dil en, 27 + 9 kimlik M0 sırasıyla', () => {
    expect(EN.grup).toBe('overlay');
    expect(EN.dil).toBe('en');
    expect(EN.kaynak?.startsWith('el')).toBe(true);
    expect(CH_HOST).toHaveLength(27);
    expect(SK_SINEMATIK).toHaveLength(9);
    expect(Object.keys(EN.sayfalar)).toEqual(KIMLIKLER);
  });
  it('ürün satırı yok, kararRef var', () => {
    for (const [k, s] of Object.entries(EN.sayfalar)) {
      expect([k, 'urun' in s || 'urunKarari' in s]).toEqual([k, false]);
      expect([k, typeof s.kararRef === 'string' && (s.kararRef as string).length > 0]).toEqual([k, true]);
    }
  });
});

describe('O2 — çizilen alanda inşaatçı notu yok', () => {
  const NOT = /\.swift\b|\b[A-Z][a-z]+[A-Z]\w*(Host|Overlay|Watcher|Popup|Engine|Modal|Vault|Cinematic)\b|CryptoHighway ·|Satoshi's Keyboard ·|\bM0\b/;
  it.each(KIMLIKLER)('%s', (k) => {
    expect(cizilen(EN.sayfalar[k]).filter((x) => NOT.test(x))).toEqual([]);
    expect(cizilen(TR.sayfalar[k]).filter((x) => NOT.test(x))).toEqual([]);
  });
});

describe('O3 — iOS\'ta olmayan SK sinematiği işaretli', () => {
  it.each(['cutoff', 'throne', 'realtx'])('overlay.%s: nedir tasarım', (k) => {
    expect(EN.sayfalar[`overlay.${k}`].nedir.startsWith(EN_TASARIM)).toBe(true);
    expect(TR.sayfalar[`overlay.${k}`].nedir.startsWith(TR_TASARIM)).toBe(true);
  });
  it.each(['cutoff', 'trialunlock', 'trialend', 'throne', 'realtx'])('overlay.%s: IN THIS GAME henüz yok der', (k) => {
    expect(EN.sayfalar[`overlay.${k}`].prototip).toMatch(/(isn't|aren't) in the game yet/);
    expect(TR.sayfalar[`overlay.${k}`].prototip).toMatch(/henüz oyunda değil/);
  });
  it('deneme: sunucu saati koddan (TRIAL_UNLOCKS · 30 dk · köz)', () => {
    const ad = (t: string) => t[0]!.toUpperCase() + t.slice(1);
    const saat = TRIAL_UNLOCKS.map((u) => `${ad(u.tier)} at minute ${u.atMs / 60_000}`);
    expect(EN.sayfalar['overlay.trialunlock'].nedir).toContain(`${saat.slice(0, -1).join(', ')}, ${saat[saat.length - 1]}`);
    expect(EN.sayfalar['overlay.trialend'].nedir).toMatch(new RegExp(`^Minute ${DEMO.trial.durationMs / 60_000}:`));
    expect(kaynak('src/features/sk-ilerleme/deneme.service.ts')).toMatch(/`EMBER` olur, SİLİNMEZ/);
    expect(EN.sayfalar['overlay.trialend'].nasil![1]).toMatch(/kept as an ember, not deleted/);
  });
});

describe('O4 — sayılar ve kapılar koddan', () => {
  it('sandık: geri alım oranı (packs.rules BUYBACK_RATE)', () => {
    const yuzde = Math.round(BUYBACK_RATE * 100);
    expect(EN.sayfalar['overlay.crate'].nasil![2]).toContain(`SELL BACK ${yuzde}%`);
    // TR ⓘ, TR düğmenin kendi etiketini anar (i18n `paket.geriSat` · KARAR 52 i: yüzde önde).
    expect(TR.sayfalar['overlay.crate'].nasil![2]).toContain(`%${yuzde} GERİ SAT`);
    const paketTr = JSON.parse(readFileSync(join(__dirname, '../../src/content/sk/i18n/tr/paket.json'), 'utf-8'));
    expect(paketTr.geriSat).toBe(`%${yuzde} GERİ SAT`);
    expect(TR.sayfalar['overlay.crate'].nasil![2]).toContain(paketTr.tut);
  });
  it('kesim: bağlı tahtalar (kesim.kaynak play + arcade)', () => {
    // sk-craft-kulvar: takma yalnız kesim.kaynak.ts'de değil; her `*.kaynak.ts` okunur (kör kalmasın).
  const bagli = ['kesim.kaynak.ts', 'kesim.craft.kaynak.ts'].flatMap((d) => [...kaynak(`src/features/sk-kesim/${d}`).matchAll(/^kaynakTak\((\w+)\)/gm)].map((m) => m[1])).sort();
  const craftKapili = /girisAcik: rankedAcikMi,/.test(kaynak('src/features/sk-kesim/kesim.craft.kaynak.ts'));
    expect(bagli).toEqual(['ACCOUNT_KAYNAGI', 'ARCADE_KAYNAGI', 'PLAY_KAYNAGI', 'TRADE_AVG_KAYNAGI']);
    expect(craftKapili).toBe(true); // Craft kapalı (Ranked K2) → "Fun ve Arcade ödenir" bugün doğru
    expect(EN.sayfalar['overlay.cutoff'].nasil![1]).toMatch(/pays the Fun and Arcade boards in H2O and gold/);
  });
  it('presenter: ADMIN + kendi bayrağı; canlıda saat/zorla yok', () => {
    const s = kaynak('src/features/sk-sunum/sunum.service.ts');
    expect(s).toMatch(/SUNUM_ROLU = 'ADMIN'/);
    expect(s).toMatch(/URETIM_DISI_GUCLER = \['saat', 'zorla'\]/);
    expect(EN.sayfalar['overlay.presenter'].nedir).toMatch(/Admin accounts only; players never see them\./);
    expect(EN.sayfalar['overlay.presenter'].nasil![1]).toMatch(/can't move the clock or force a drop; that works only on a test server/);
  });
});

describe('O5 — TR eşi', () => {
  it('aynı kimlikler, durum onayli (ayrı denetim turu, KARAR 23)', () => {
    expect(TR.grup).toBe('overlay');
    expect(TR.dil).toBe('tr');
    expect(TR.durum).toBe('onayli');
    expect(Object.keys(TR.sayfalar)).toEqual(KIMLIKLER);
  });
  it.each(KIMLIKLER)('%s: tasarım işareti aynı dizede', (k) => {
    const en = cizilen(EN.sayfalar[k]).map((s) => s.split(EN_TASARIM).length - 1);
    const tr = cizilen(TR.sayfalar[k]).map((s) => s.split(TR_TASARIM).length - 1);
    expect(tr).toEqual(en);
  });
});
