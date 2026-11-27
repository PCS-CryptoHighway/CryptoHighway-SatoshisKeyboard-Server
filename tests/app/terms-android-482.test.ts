/**
 * ŞARTLAR §4/§6/§7 ANDROID EŞİ + §3 «PAZAR» (Blok 482 · onay 125 Y-1 + Y-2 · 2026-10-26)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Ölçüldü (onay 125 §C): `?platform=android` çıktısı yalnız §5'e Android eşi
 * ekliyordu; §4 «Apple … StoreKit», §6 «Apple-branded devices» + Apple EULA,
 * §7 «solely by Apple … reportaproblem.apple.com» Android oyuncuya da gidiyordu.
 * Tek kaynak her platformda doğru söyler (KARAR 16; AI Agents [990–1020 sn]).
 * §5 kalıbı: Android satırı kaynakta Apple satırının hemen altında durur; Apple
 * çıktısı onu çıkarır, Android çıktısı onun eşi olan Apple satırını çıkarır.
 *
 * Sözleşme:
 *  H1 `?platform=android` (EN+TR): §4/§6/§7'de Apple-only söz 0 (Apple · App
 *     Store · StoreKit · reportaproblem · EULA); Google Play Billing · Android
 *     cihaz · Google Play iade politikası var; §6 başlığı Apple'sız.
 *  H2 Platform yok · ios · web: sayfa taban 3a8aca31 ile bayt bayt aynı —
 *     yalnız Y-2 sözleri (§3 «Pazar»/"Marketplace", TR belge adı) farklı.
 *  H3 Kaynak: her Android eşi kendi bölümünde tam bir kez, eşi olan Apple
 *     satırının hemen altında; Android ile Apple çıktısının farkı yalnız eşler.
 *  H4 Y-2: TR «pazar yeri» / «oyuncu pazar» 0, §3 başlığı «Pazar.»; EN
 *     "Player marketplace" 0, "Marketplace."; TR sayfa başlığı tek ad
 *     «Kullanım Şartları» («ve Koşulları» 0).
 */
import { createHash } from 'crypto';
import request from 'supertest';
import app from '../../src/app';
import { TERMS_EN, TERMS_TR, TERMS_ANDROID_ESLERI } from '../../src/features/app/legal.route';

const sha12 = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 12);
// alfa 11-27 (policy v7, sk-orkestra #382 C3): «Last Updated» tarihi taban baytındaki değere (2026-10-26) çekilir —
// sabitlenen taban sayfası o tarihi taşıyordu; tarihin doğruluğu `politika-surumu.test.ts` nöbetinin işi, bu nöbet
// yalnız gövde baytını korur. Kanıt: tarih eşlenince eski hash aynen tuttu (7/7), yani gövdede başka fark 0.
const yilsiz = (html: string) =>
  html.replace(/© \d{4}/, '© YYYY').replace(/(Last Updated|Son Güncelleme): \d{4}-\d{2}-\d{2}/g, '$1: 2026-10-26');
const APPLE_ONLY = /Apple|App Store|StoreKit|reportaproblem|EULA/;

/** Sayfadaki bölümler: numara → { başlık, satırlar } (HTML kaçışı çözülür). */
function bolumler(html: string): Map<string, { baslik: string; satirlar: string[] }> {
  const coz = (s: string) =>
    s.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&gt;/g, '>').replace(/&lt;/g, '<').replace(/&amp;/g, '&').trim();
  const m = new Map<string, { baslik: string; satirlar: string[] }>();
  for (const parca of html.split('<section class="section">').slice(1)) {
    const no = coz(parca.match(/<span class="num">([^<]*)<\/span>/)![1]);
    const baslik = coz(parca.match(/<\/span>([^<]*)<\/h2>/)![1]);
    const govde = parca.match(/<p>([\s\S]*?)<\/p>/)![1];
    m.set(no, { baslik, satirlar: govde.split('<br>').map(coz) });
  }
  return m;
}

const sayfa = async (q: string) => (await request(app).get(`/terms${q ? `?${q}` : ''}`)).text;

describe('/terms — §4/§6/§7 Android eşi (Blok 482)', () => {
  it('H1 android çıktısında §4/§6/§7 Apple-only söz 0, Google Play eşleri var (EN+TR)', async () => {
    const beklenen = {
      en: { '4.': /Google Play Billing/, '6.': /Android devices/, '7.': /Google Play's refund policy/ },
      tr: { '4.': /Google Play Billing/, '6.': /Android cihazlarda/, '7.': /Google Play'in iade politikasına/ },
    } as const;
    for (const [dil, q] of [['en', 'platform=android'], ['tr', 'lang=tr&platform=android']] as const) {
      const b = bolumler(await sayfa(q));
      for (const no of ['4.', '6.', '7.'] as const) {
        const { baslik, satirlar } = b.get(no)!;
        const metin = [baslik, ...satirlar].join('\n');
        expect(`${dil} §${no} ${metin.match(APPLE_ONLY)?.[0] ?? 'temiz'}`).toBe(`${dil} §${no} temiz`);
        expect(metin).toMatch(beklenen[dil][no]);
      }
      // Header da aynı yoldan: X-Client-Platform.
      const h = bolumler((await request(app).get(`/terms${dil === 'tr' ? '?lang=tr' : ''}`).set('X-Client-Platform', 'android')).text);
      expect(h.get('7.')!.satirlar.join('\n')).not.toMatch(APPLE_ONLY);
    }
  });

  it('H2 platform yok · ios · web → taban 3a8aca31 baytı (yalnız Y-2 sözleri farklı)', async () => {
    // Y-2'yi geri çevirince sayfa taban sha'sına eşit olmalı: başka hiçbir bayt değişmedi.
    const geriEn = (s: string) =>
      s.replace('• Marketplace. The App includes', '• Player marketplace. The App includes');
    const geriTr = (s: string) =>
      s
        .replace('• Pazar. Uygulama,', '• Oyuncu pazar yeri. Uygulama,')
        .replace('alıp satabildiği bir oyun-içi pazar içerir.', 'alıp satabildiği bir oyun-içi pazar yeri içerir.')
        .replace('<h1>Kullanım Şartları</h1>', '<h1>Kullanım Şartları ve Koşulları</h1>');
    for (const p of ['', 'platform=ios', 'platform=web', 'platform=beos']) {
      const en = yilsiz(await sayfa(p));
      const tr = yilsiz(await sayfa(['lang=tr', p].filter(Boolean).join('&')));
      expect(`${p}:${sha12(geriEn(en))}`).toBe(`${p}:0a281a0e0b8e`);
      expect(`${p}:${sha12(geriTr(tr))}`).toBe(`${p}:e0242ed073cf`);
      expect(en).not.toMatch(/Google Play|Android/);
      expect(tr).not.toMatch(/Google Play|Android/);
    }
  });

  it('H3 kaynak: her eş kendi bölümünde bir kez, Apple satırının hemen altında; çıktı farkı yalnız eşler', async () => {
    for (const [dil, secs, q] of [['en', TERMS_EN, ''], ['tr', TERMS_TR, 'lang=tr&']] as const) {
      const esler = TERMS_ANDROID_ESLERI[dil];
      expect(esler.map((e) => e.bolum)).toEqual(['4.', '5.', '5.', '5.', '5.', '6.', '6.', '7.']);
      // Blok 485: §5'te iki eşli madde (yenileme · ödeme/iptal) + iki eşsiz Apple düşüşü.
      expect(esler.map((e) => e.android === null)).toEqual([false, false, false, true, true, false, false, false]);
      for (const e of esler) {
        const satirlar = secs.find((s) => s.number === e.bolum)!.content.split('\n');
        expect(satirlar.filter((l) => l === e.apple)).toHaveLength(1);
        if (e.android === null) continue;
        expect(satirlar.filter((l) => l === e.android)).toHaveLength(1);
        expect(JSON.stringify(secs).split(JSON.stringify(e.android).slice(1, -1)).length - 1).toBe(1);
        expect(satirlar[satirlar.indexOf(e.android) - 1]).toBe(e.apple);
      }
      const android = bolumler(await sayfa(`${q}platform=android`));
      const apple = bolumler(await sayfa(`${q}platform=ios`));
      const tum = (b: typeof android) => [...b.values()].flatMap((x) => [x.baslik, ...x.satirlar]);
      const altiA = secs.find((s) => s.number === '6.')!;
      expect(tum(android).filter((s) => !tum(apple).includes(s)).sort()).toEqual(
        [...esler.flatMap((e) => (e.android === null ? [] : [e.android])), altiA.androidTitle!].sort(),
      );
      expect(tum(apple).filter((s) => !tum(android).includes(s)).sort()).toEqual(
        [...esler.map((e) => e.apple), altiA.title].sort(),
      );
    }
  });

  it('H4 Y-2: «Pazar» / "Marketplace" (KARAR 78) ve TR belge adı tek biçim', async () => {
    const tr3 = TERMS_TR.find((s) => s.number === '3.')!.content;
    const en3 = TERMS_EN.find((s) => s.number === '3.')!.content;
    expect(JSON.stringify(TERMS_TR)).not.toMatch(/pazar yeri|oyuncu pazar/i);
    expect(tr3).toContain('• Pazar. Uygulama,');
    expect(JSON.stringify(TERMS_EN)).not.toMatch(/Player marketplace|MarketPlace/);
    expect(en3).toContain('• Marketplace. The App includes');
    const tr = await sayfa('lang=tr');
    expect(tr).toContain('<h1>Kullanım Şartları</h1>');
    expect(tr).not.toContain('ve Koşulları');
  });
});
