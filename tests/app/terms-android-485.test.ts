/**
 * ŞARTLAR §5 ANDROID EŞİ + FERAGAT «PAZAR» (Blok 485 · onay 126 Y-1 + Y-2 · 2026-10-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçüldü (onay 126 §C Y-1): 482'den sonra Android çıktısında tek Apple-only
 * kaçak §5'ti — «Payment is charged to your Apple Account», App Store fiyatı,
 * Apple Account yenileme tahsilatı, Settings → Apple Account. Android oyuncuya
 * yanlış ödeme hesabı. Y-2: feragat Gold maddesi «the player marketplace» /
 * «oyuncu pazarı» (KARAR 78). Tek kaynak her platformda doğru söyler (KARAR 16).
 *
 * Sözleşme:
 *  K1 `?platform=android` (EN+TR): §5'te Apple-only söz 0; Google Play yenileme
 *     maddesi + Google Play ödeme/iptal maddesi var; süre (24 saat) iddiası 0.
 *     Bütün sayfada Apple-only söz yalnız §3'ün «Apple or Google» cümlesi.
 *  K2 Platform yok · ios · web: sayfa taban 055db3e3 ile bayt bayt aynı.
 *  K3 Feragat EN/TR (varsayılan + Android): «player marketplace» / «oyuncu
 *     pazarı» 0; Gold maddesi «the Marketplace» / «Pazar».
 */
import { createHash } from 'crypto';
import request from 'supertest';
import app from '../../src/app';
import { DEFAULT_DISCLAIMERS, DEFAULT_DISCLAIMERS_TR, platformaGore } from '../../src/features/app/disclaimer.config';

const sha12 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);
// alfa 11-27 (policy v7, sk-orkestra #382 C3): «Last Updated» tarihi taban baytındaki değere (2026-10-26) çekilir —
// sabitlenen taban sayfası o tarihi taşıyordu; tarihin doğruluğu `politika-surumu.test.ts` nöbetinin işi, bu nöbet
// yalnız gövde baytını korur. Kanıt: tarih eşlenince eski hash aynen tuttu (7/7), yani gövdede başka fark 0.
const yilsiz = (html: string) =>
  html.replace(/© \d{4}/, '© YYYY').replace(/(Last Updated|Son Güncelleme): \d{4}-\d{2}-\d{2}/g, '$1: 2026-10-26');
const APPLE_ONLY = /Apple|App Store|StoreKit|reportaproblem|EULA/;

function bolum(html: string, no: string): string[] {
  const parca = html.split('<section class="section">').find((p) => p.includes(`<span class="num">${no}</span>`))!;
  return parca
    .match(/<p>([\s\S]*?)<\/p>/)![1]
    .split('<br>')
    .map((s) => s.replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').trim());
}

const sayfa = async (q: string) => (await request(app).get(`/terms${q ? `?${q}` : ''}`)).text;

describe('/terms §5 Android eşi + feragat «Pazar» (Blok 485)', () => {
  it('K1 android §5: Apple-only 0, Google Play yenileme + ödeme maddeleri, süre iddiası 0 (EN+TR)', async () => {
    const yenileme = {
      en: '• On Android, the subscription automatically renews at the price and interval shown on Google Play unless you cancel it.',
      tr: "• Android'de abonelik, iptal etmedikçe Google Play'de gösterilen fiyat ve dönemde otomatik yenilenir.",
    };
    for (const [dil, q] of [['en', 'platform=android'], ['tr', 'lang=tr&platform=android']] as const) {
      const html = await sayfa(q);
      const bes = bolum(html, '5.');
      expect(`${dil} ${bes.join('\n').match(APPLE_ONLY)?.[0] ?? 'temiz'}`).toBe(`${dil} temiz`);
      expect(bes).toContain(yenileme[dil]);
      expect(bes.filter((s) => /Google Play (account|hesabına)/.test(s))).toHaveLength(1);
      expect(bes.join('\n')).not.toMatch(/24 (hours|saat)/);
      // Bütün sayfada Apple yalnız §3'ün iki platformlu cümlesinde.
      const vurus = html.replace(/<[^>]+>/g, '\n').split('\n').filter((s) => APPLE_ONLY.test(s));
      expect(vurus).toHaveLength(1);
      expect(vurus[0]).toMatch(/Apple (or|veya) Google/);
    }
  });

  it('K2 platform yok · ios · web → taban 055db3e3 baytı', async () => {
    for (const p of ['', 'platform=ios', 'platform=web', 'platform=beos']) {
      expect(`${p}:${sha12(yilsiz(await sayfa(p)))}`).toBe(`${p}:e22fbd7aa708`);
      expect(`${p}:${sha12(yilsiz(await sayfa(['lang=tr', p].filter(Boolean).join('&'))))}`).toBe(`${p}:c88619f70f5a`);
    }
  });

  it('K3 feragat Gold maddesi «the Marketplace» / «Pazar» (KARAR 78), her platformda', () => {
    for (const platform of [undefined, 'android'] as const) {
      const en = platformaGore(DEFAULT_DISCLAIMERS, 'en', platform).firstLaunch.body;
      const tr = platformaGore(DEFAULT_DISCLAIMERS_TR, 'tr', platform).firstLaunch.body;
      expect(en).not.toMatch(/player marketplace/i);
      expect(tr).not.toMatch(/oyuncu pazar|pazar yeri/i);
      expect(en).toContain('(Quantum Reforge upgrades and the Marketplace)');
      expect(tr).toContain('(Quantum Reforge yükseltmeleri ve Pazar)');
    }
  });
});
