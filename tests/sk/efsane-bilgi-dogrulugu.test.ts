/**
 * ⓘ legend · council · vote · hall — metin koda uyar (M3 · S3-B, 2026-09-28)
 *
 * Modül kuruldu (`/sk/legend` · `/sk/council` · `/sk/vote` · `/sk/hall`);
 * 21 sayfanın "IN THIS GAME" satırı (`prototip`) artık prototipi değil bu
 * sunucuyu anlatır. Düzeltmeler `tools/sk-icerik/dogruluk.mjs` başında; TR
 * eşi `src/content/sk/info-tr/` altında elle.
 *
 *  B1 — Prototipin iddiaları geri gelmez (tohumlu dünya, sunum paneli,
 *       uydurma sezonlar/ödüller, "oyun içi" kalabalık), EN ve TR.
 *  B2 — Sayılar KODDAN ölçülür: sezon günü, konsey saati, koltuk sayısı,
 *       devir bedeli, kalkan tavanı, oy kapanış saati.
 *  B3 — "Design, not in the game yet:" ↔ "Tasarım, henüz oyunda değil:"
 *       sayfa sayfa eşit.
 *  B4 — Servisin oyuncuya yazdığı koşul metinleri canlı dille (mod adı
 *       Ranked; "Craft" ve "Play" yok) ve tavsiye dili taşır.
 *  B5 — #531 (KARAR 167): kaynak kurulu değilken (KEYS · PAL) koşul ve gerekçe
 *       kapalı hâlin onaylı baytı: iOS SKKabuk `kabuk.kapi.ipucu` (web
 *       community.json council.noKeyboards · vote.keysNotInGame), EN + TR.
 */
import fs from 'fs';
import path from 'path';

import { DEMO, KEY_PER_KEYS } from '../../src/features/sk-cekirdek/sk.config';
import { COUNCIL_SEATS } from '../../src/features/sk-topluluk/community.rules';
import { LEGEND_PRICE_KEY, PROTECTION_KEY } from '../../src/features/sk-topluluk/legend.rules';
import { KOSUL, sebepMetni } from '../../src/features/sk-efsane/efsane.service';
import type { EfsaneKaynaklari } from '../../src/features/sk-efsane/efsane.kaynaklar';
import { keysMetni } from '../../src/features/sk-forge/engel.rules';

const KOK = process.cwd();
const GRUPLAR = ['legend', 'council', 'vote', 'hall'] as const;

type Sayfa = { nedir: string; nasil: string[]; prototip: string; dengeler?: string[] };
const oku = (dil: 'en' | 'tr'): Record<string, Sayfa> =>
  Object.assign(
    {},
    ...GRUPLAR.map(
      (g) =>
        JSON.parse(
          fs.readFileSync(path.join(KOK, dil === 'en' ? `src/content/sk/info/${g}.icerik.json` : `src/content/sk/info-tr/${g}.icerik.tr.json`), 'utf-8'),
        ).sayfalar,
    ),
  );
const EN = oku('en');
const TR = oku('tr');
const SCHEDULER = fs.readFileSync(path.join(KOK, 'src/jobs/scheduler.ts'), 'utf-8');

describe('ⓘ efsane · konsey · oy · hall', () => {
  it('B1 · 21 sayfa; prototipin iddiaları IN THIS GAME satırında yok (EN + TR)', () => {
    expect(Object.keys(EN)).toHaveLength(21);
    expect(Object.keys(TR).sort()).toEqual(Object.keys(EN).sort());
    const yasakEn = [/in-game/i, /this browser/i, /presenter/i, /47 seeded/i, /Season 3/, /5,000 KEYS/, /17-of-21/, /fixed in-game days/i];
    const yasakTr = [/oyun içi/i, /tarayıcı/i, /sunum paneli/i, /47 tohumlu/i, /Sezon 3/, /5\.000 KEYS/, /21'de 17/];
    for (const [k, s] of Object.entries(EN)) for (const y of yasakEn) expect({ k, satir: s.prototip, eslesme: y.test(s.prototip) }).toMatchObject({ eslesme: false });
    for (const [k, s] of Object.entries(TR)) for (const y of yasakTr) expect({ k, satir: s.prototip, eslesme: y.test(s.prototip) }).toMatchObject({ eslesme: false });
  });

  it('B2 · sayılar koddan: sezon, konsey saati, koltuk, bedel, kalkan, oy kapanışı', () => {
    const gun = DEMO.seasons.lengthDays;
    expect(EN['hall.page']!.prototip).toContain(`Seasons of ${gun} days`);
    expect(TR['hall.page']!.prototip).toContain(`${gun} günlük`);
    expect(EN['hall.season']!.prototip).toContain(`Seasons of ${gun} days`);

    expect(SCHEDULER).toMatch(/cron\.schedule\('5 0 \* \* \*', olcumlu\('sk\.council\.snapshot'/);
    expect(EN['council.seats']!.prototip).toContain('00:05 UTC');
    expect(TR['council.seats']!.prototip).toContain('00:05 UTC');
    expect(EN['council.page']!.prototip).toContain(`all ${COUNCIL_SEATS} seats`);
    expect(TR['council.page']!.prototip).toContain(`${COUNCIL_SEATS} koltuğun`);

    // KARAR 79 (c): kesirli KEYS tutarı ⓘ'de de tek biçimleyicinin 4 hanesiyle (0.2100 · 0,2100)
    expect(EN['legend.handoff']!.prototip).toContain(keysMetni(LEGEND_PRICE_KEY, 'en'));
    expect(TR['legend.handoff']!.prototip).toContain(keysMetni(LEGEND_PRICE_KEY, 'tr'));
    expect(EN['legend.weight']!.prototip).toContain(keysMetni(LEGEND_PRICE_KEY, 'en'));
    expect(EN['legend.shield']!.prototip).toContain(`${PROTECTION_KEY / KEY_PER_KEYS} KEYS, or the whole reward`);

    expect(SCHEDULER).toMatch(/cron\.schedule\('0 0 \* \* 1', olcumlu\('sk\.vote\.settle'/);
    expect(EN['vote.lock']!.prototip).toContain('Monday 00:00 UTC');
    expect(TR['vote.lock']!.prototip).toContain('Pazartesi 00:00 UTC');
  });

  it('B3 · "henüz oyunda değil" işareti EN ve TR\'de sayfa sayfa eşit', () => {
    const say = (s: Sayfa, isaret: string) =>
      [s.nedir, ...s.nasil, s.prototip, ...(s.dengeler ?? [])].filter((x) => x.includes(isaret)).length;
    let toplam = 0;
    for (const k of Object.keys(EN)) {
      const e = say(EN[k]!, 'Design, not in the game yet:');
      expect({ k, tr: say(TR[k]!, 'Tasarım, henüz oyunda değil:') }).toEqual({ k, tr: e });
      toplam += e;
    }
    expect(toplam).toBeGreaterThanOrEqual(12); // vakum: işaret gerçekten var
  });

  it('B4 · servisin koşul metinleri canlı dilde ve tavsiye dilini taşır', () => {
    for (const [ad, metin] of Object.entries(KOSUL)) {
      expect({ ad, craft: /\bCraft\b/.test(metin), play: /\bPlay\b/.test(metin) }).toEqual({ ad, craft: false, play: false });
    }
    expect(KOSUL.advisory).toMatch(/company's call/);
    expect(KOSUL.shield).toMatch(/Ranked reward/);
  });

  it('B5 · kaynaksız koşul/gerekçe = kapalı hâlin baytı (iOS kabuk.kapi.ipucu), EN + TR', () => {
    const KAPALI = { en: 'Closed right now', tr: 'Şu an kapalı' };
    const BOS = { keys: null, klavye: null, sampiyon: null } as unknown as EfsaneKaynaklari;
    expect([KOSUL.noKeys, KOSUL.noKeyboards]).toEqual([KAPALI.en, KAPALI.en]);
    expect(sebepMetni('NO_KEYS', BOS)).toEqual(KAPALI);
    expect(sebepMetni('NOT_PAL_OWNER', BOS)).toEqual(KAPALI);
  });
});
