/**
 * AÇILIŞ SAYFASI — ÜÇ ODA GÖRSELİ + DOĞRULANMIŞ KURUCU SAYACI
 * (indeks 11.2 · D1 + D5, 2026-09-10)
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════
 * D1 · cryptohighway.app ana sayfasında TEK BİR ekran görüntüsü yoktu — oyun
 *      "anlatılıyor", gösterilmiyordu. ASC 6.9" seti (EN + TR) hazırdı ve
 *      hiçbir yerde kullanılmıyordu.
 * D5 · Sunucuda gerçek sayaç vardı (`prisma.preRegistration.count`), sayfa
 *      "server-counted" diyor ama sayıyı basmıyordu — ölçülebilir gerçeği
 *      SÖYLEMEMEK de bir sessizliktir.
 *
 * ═══ YASALAR ═══════════════════════════════════════════════════════════
 *  G1 EN ve TR render üçer <img> taşır; alt boş değil; src `/site-assets/<dil>/`.
 *  G2 alt metinleri iki dilde FARKLI (lock-step çeviri, kopya değil); dil içinde
 *     üç alt birbirinden farklı (her oda kendi görselini anlatır).
 *  G3 width/height öznitelikleri dosyanın GERÇEK SOF boyutuyla aynı (meta yalan söylemez).
 *  G4 altı statik dosya diskte VAR ve her biri < 250 KB.
 *  G5 GET /site-assets/… → 200 · image/jpeg · Cache-Control public, max-age=86400;
 *     olmayan dosya 404 (401 değil — "yetkisiz" ile "yok" aynı şekil olamaz).
 *  G6 dist kopyası: tsc .jpg taşımaz; `npm run build` statik klasörü dist'e kopyalar.
 *  S1 sayac=1234 → EN "1,234 of 10,000" · TR "1.234 / 10.000"; satır founder-line
 *     ile form ARASINDA.
 *  S2 sayac=null → sayaç satırı YOK ve kurucu kartında tek başına "0" YOK.
 *  S3 sayac=0 → ölçülmüş sıfır BASILIR — "ölçülemedi" (null) ile aynı şekil değil.
 *  S4 sayı DAİMA tam (kısaltma yok); kontenjan early-user-reward ile AYNI (10.000).
 *  S5 kıtlık/aciliyet dili YOK (kalan · son · hemen · only · left · countdown).
 *  S6 önbellek: kaynak 5 dk'da bir okunur · eşzamanlı N okuma tek uçuş ·
 *     reddeden kaynak → null (0 DEĞİL) · asılan kaynak → zaman aşımında null ·
 *     sifirla() sonrası yeniden okunur.
 *  S7 üretim sayacı DOĞRULANMIŞ tabloyu (PreRegistration) sayar; PENDING istek sayılmaz.
 *  O1 og:image MUTLAK URL (`koku`dan) + width/height + twitter:image aynı URL.
 *  V1 VAKUM: render boş dönerse kırmızı.
 *
 * Mutasyon koşusu: tools/plan/kanit/mutasyon_acilis_gorsel.py
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../../src/app';
import prisma from '../../src/core/config/db';
import { renderLanding, koltukSatiri } from '../../src/features/app/landing.route';
import { OG_VARSAYILAN } from '../../src/features/app/site.shell';
import {
  kurucuSayaciKur,
  kurucuSayaci,
  okuDogrulanmisKurucuSayisi,
  KURUCU_KONTENJANI,
} from '../../src/features/app/kurucu-sayaci';

const KOK = path.resolve(__dirname, '../..');
const STATIK = path.join(KOK, 'src/features/app/static');
const DOSYALAR = ['en/lfa.jpg', 'en/terminal.jpg', 'en/p1x.jpg', 'tr/lfa.jpg', 'tr/terminal.jpg', 'tr/p1x.jpg'];

const imgler = (html: string) => html.match(/<img\b[^>]*>/g) ?? [];
const oznitelik = (tag: string, ad: string) => new RegExp(`\\b${ad}="([^"]*)"`).exec(tag)?.[1];
// Kart ELEMENTİNDEN kartın formuna kadar — `</form>` KARTTAN SONRA aranır;
// ilk yazım `indexOf('</form>')`i baştan arıyordu ve dilim kabuğun <style>
// bloğuna taşıp CSS'teki `left:0`ı "0" diye yakalıyordu (yanlış parça).
const kurucuKarti = (html: string) => {
  const bas = html.indexOf('<div class="card">');
  const son = html.indexOf('</form>', bas);
  if (bas < 0 || son < 0) throw new Error('[acilis] ÇAPA YOK: kurucu kartı ya da formu bulunamadı');
  return html.slice(bas, son);
};

/** JPEG SOFn başlığından gerçek piksel boyutu — kütüphanesiz, 20 satır. */
const jpegBoyut = (buf: Buffer): { w: number; h: number } => {
  let i = 2;
  while (i + 4 <= buf.length) {
    if (buf[i] !== 0xff) throw new Error(`JPEG işareti bekleniyordu @${i}`);
    const m = buf[i + 1];
    if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) { i += 2; continue; }
    const len = buf.readUInt16BE(i + 2);
    const sof = m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc;
    if (sof) return { h: buf.readUInt16BE(i + 5), w: buf.readUInt16BE(i + 7) };
    i += 2 + len;
  }
  throw new Error('SOF bulunamadı');
};

describe('11.2 D1 — üç oda görseli', () => {
  const en = renderLanding('en');
  const tr = renderLanding('tr');

  it('V1 VAKUM: render boş dönmez, oda başlığı iki dilde var', () => {
    expect(en.length).toBeGreaterThan(3000);
    expect(tr.length).toBeGreaterThan(3000);
    expect(en).toContain('ONE GAME. THREE ROOMS.');
    expect(tr).toContain('TEK OYUN. ÜÇ ODA.');
  });

  it('G1 EN ve TR üçer <img>: alt dolu, src /site-assets/<dil>/, lazy', () => {
    for (const [dil, html] of [['en', en], ['tr', tr]] as const) {
      const tags = imgler(html);
      expect({ dil, img: tags.length }).toEqual({ dil, img: 3 });
      for (const t of tags) {
        expect((oznitelik(t, 'alt') ?? '').trim().length).toBeGreaterThan(20);
        expect(oznitelik(t, 'src')).toMatch(new RegExp(`^/site-assets/${dil}/[a-z0-9-]+\\.jpg$`));
        expect(oznitelik(t, 'loading')).toBe('lazy');
      }
    }
  });

  it('G1b her görsel KENDİ odasının içinde (3 oda, oda başına 1 img)', () => {
    for (const html of [en, tr]) {
      const odalar = html.split('<div class="room">').slice(1);
      expect(odalar.length).toBe(3);
      for (const oda of odalar) expect(imgler(oda).length).toBe(1);
    }
  });

  it('G2 alt metinleri iki dilde FARKLI ve dil içinde birbirinden farklı', () => {
    const altEn = imgler(en).map(t => oznitelik(t, 'alt'));
    const altTr = imgler(tr).map(t => oznitelik(t, 'alt'));
    for (let i = 0; i < 3; i++) expect({ oda: i, ayni: altEn[i] === altTr[i] }).toEqual({ oda: i, ayni: false });
    expect(new Set(altEn).size).toBe(3);
    expect(new Set(altTr).size).toBe(3);
  });

  it('G3 width/height öznitelikleri dosyanın GERÇEK SOF boyutuyla aynı', () => {
    for (const html of [en, tr]) {
      for (const t of imgler(html)) {
        const src = oznitelik(t, 'src') as string;
        const dosya = path.join(STATIK, src.replace('/site-assets/', ''));
        const gercek = jpegBoyut(fs.readFileSync(dosya));
        expect({ src, w: Number(oznitelik(t, 'width')), h: Number(oznitelik(t, 'height')) }).toEqual({ src, ...gercek });
      }
    }
  });

  it('G4 altı statik dosya diskte VAR ve her biri < 250 KB', () => {
    for (const d of DOSYALAR) {
      const p = path.join(STATIK, d);
      expect({ d, var: fs.existsSync(p) }).toEqual({ d, var: true });
      const bayt = fs.statSync(p).size;
      expect({ d, bayt, altinda: bayt < 250 * 1024 }).toEqual({ d, bayt, altinda: true });
      expect(bayt).toBeGreaterThan(10 * 1024); // boş/bozuk dosya da "var"dır — vakum
    }
  });

  it('G5 GET /site-assets/en/lfa.jpg → 200 image/jpeg + Cache-Control public, max-age=86400', async () => {
    const res = await request(app).get('/site-assets/en/lfa.jpg');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/^image\/jpeg/);
    expect(res.headers['cache-control']).toBe('public, max-age=86400');
    expect(Number(res.headers['content-length'])).toBe(fs.statSync(path.join(STATIK, 'en/lfa.jpg')).size);
  });

  it('G5b olmayan görsel 404 (401 DEĞİL — "yok" ile "yetkisiz" aynı şekil olamaz)', async () => {
    const res = await request(app).get('/site-assets/en/yok.jpg');
    expect(res.status).toBe(404);
  });

  it('G6 dist kopyası: `npm run build` statik klasörü dist/features/app/static altına taşır', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(KOK, 'package.json'), 'utf8'));
    expect(pkg.scripts.build).toMatch(/cp -R src\/features\/app\/static dist\/features\/app\/static/);
  });
});

describe('11.2 D5 — doğrulanmış kurucu sayacı', () => {
  it('S1 sayac=1234 → EN "1,234 of 10,000" · TR "1.234 / 10.000"; founder-line ile form ARASINDA', () => {
    const en = renderLanding('en', 1234);
    const tr = renderLanding('tr', 1234);
    expect(en).toContain('Seats counted on the server so far: 1,234 of 10,000');
    expect(tr).toContain('Sunucuda şimdiye dek sayılan koltuk: 1.234 / 10.000');
    for (const html of [en, tr]) {
      const satir = html.indexOf('class="founder-count"');
      expect(satir).toBeGreaterThan(html.indexOf('class="founder-line"'));
      expect(satir).toBeLessThan(html.indexOf('<form id="prereg"'));
    }
  });

  it('S2 sayac=null → sayaç satırı YOK ve kurucu kartında tek başına "0" YOK', () => {
    for (const lang of ['en', 'tr'] as const) {
      const html = renderLanding(lang, null);
      expect(html).not.toContain('class="founder-count"');
      expect(html).not.toMatch(/Seats counted|sayılan koltuk/);
      expect(kurucuKarti(html)).not.toMatch(/\b0\b/);
    }
    // Varsayılan da null'dır (mevcut çağrı biçimi `renderLanding('en')`).
    expect(renderLanding('en')).not.toContain('class="founder-count"');
  });

  it('S3 sayac=0 → ölçülmüş sıfır BASILIR (null ile aynı şekil değil)', () => {
    expect(renderLanding('en', 0)).toContain('Seats counted on the server so far: 0 of 10,000');
    expect(renderLanding('tr', 0)).toContain('Sunucuda şimdiye dek sayılan koltuk: 0 / 10.000');
  });

  it('S4 sayı DAİMA tam, kısaltma yok; kontenjan early-user-reward ile AYNI', () => {
    expect(koltukSatiri('en', 9876)).toContain('9,876 of 10,000');
    expect(koltukSatiri('tr', 9876)).toContain('9.876 / 10.000');
    expect(koltukSatiri('en', 10000)).toContain('10,000 of 10,000');
    expect(koltukSatiri('en', 7)).toContain(': 7 of 10,000');
    expect(koltukSatiri('en', 1234)).not.toMatch(/\d\s*[kK]\b|bin\b/);
    // Ölçülemedi sınıfı: negatif / kesirli / NaN → satır yok (0'a yuvarlanmaz).
    for (const bozuk of [-1, 1.5, NaN]) expect(koltukSatiri('en', bozuk)).toBe('');
    // Parite: aynı sayı iki yerde farklı yazılmasın (import edilmiyor — public sınır).
    const kaynak = fs.readFileSync(path.join(KOK, 'src/features/reward/early-user-reward.service.ts'), 'utf8');
    const m = /export const EARLY_USER_TOTAL_SLOTS = ([\d_]+);/.exec(kaynak);
    expect(m).not.toBeNull();
    expect(Number((m as RegExpExecArray)[1].replace(/_/g, ''))).toBe(KURUCU_KONTENJANI);
  });

  it('S5 kıtlık / aciliyet dili YOK', () => {
    for (const lang of ['en', 'tr'] as const) {
      const satir = koltukSatiri(lang, 1234);
      expect(satir).not.toMatch(/\b(left|remaining|only|hurry|last chance|kaldı|kalan|sadece|yalnız|hemen|son şans|acele)\b/i);
      expect(satir).not.toMatch(/\d+\s*:\s*\d+/); // geri sayım biçimi
    }
  });

  it('S6a önbellek: kaynak BİR kez okunur, ikinci okuma DB\'ye gitmez', async () => {
    let cagri = 0;
    const s = kurucuSayaciKur(async () => { cagri++; return 42; });
    expect(await s.oku()).toBe(42);
    expect(await s.oku()).toBe(42);
    expect(cagri).toBe(1);
  });

  it('S6b eşzamanlı 5 okuma → TEK uçuş', async () => {
    let cagri = 0;
    const s = kurucuSayaciKur(() => new Promise<number>(r => { cagri++; setTimeout(() => r(3), 15); }));
    const sonuc = await Promise.all([s.oku(), s.oku(), s.oku(), s.oku(), s.oku()]);
    expect(sonuc).toEqual([3, 3, 3, 3, 3]);
    expect(cagri).toBe(1);
  });

  it('S6c reddeden kaynak → null (0 DEĞİL); hata kısa süre önbellekte', async () => {
    let cagri = 0;
    const s = kurucuSayaciKur(async () => { cagri++; throw new Error('db down'); }, { hataTtlMs: 60_000 });
    expect(await s.oku()).toBeNull();
    expect(await s.oku()).toBeNull();
    expect(cagri).toBe(1);
  });

  it('S6d asılan kaynak → zaman aşımında null; geç cevap yok sayılır', async () => {
    const s = kurucuSayaciKur(() => new Promise<number>(() => { /* asılı */ }), { zamanAsimiMs: 20 });
    const t0 = Date.now();
    expect(await s.oku()).toBeNull();
    expect(Date.now() - t0).toBeLessThan(1000);
  });

  it('S6e sifirla() sonrası yeniden okunur; TTL dolunca da', async () => {
    let deger = 1;
    const s = kurucuSayaciKur(async () => deger, { ttlMs: 30 });
    expect(await s.oku()).toBe(1);
    deger = 2;
    expect(await s.oku()).toBe(1); // hâlâ önbellek
    s.sifirla();
    expect(await s.oku()).toBe(2);
    deger = 3;
    await new Promise(r => setTimeout(r, 45));
    expect(await s.oku()).toBe(3); // TTL doldu
  });

  it('S7 üretim sayacı DOĞRULANMIŞ tabloyu sayar — PENDING istek sayılmaz', async () => {
    const damga = `sayac-nobet-${Date.now()}`;
    const istek = `${damga}-istek@example.com`;
    const dogru = `${damga}-dogru@example.com`;
    try {
      kurucuSayaci.sifirla();
      const taban = await okuDogrulanmisKurucuSayisi();
      expect(typeof taban).toBe('number');

      await prisma.preRegistrationRequest.create({
        data: { email: istek, tokenHash: `${damga}-hash`, expiresAt: new Date(Date.now() + 60_000) },
      });
      kurucuSayaci.sifirla();
      expect(await okuDogrulanmisKurucuSayisi()).toBe(taban); // istek koltuk DEĞİL

      await prisma.preRegistration.create({ data: { email: dogru } });
      expect(await okuDogrulanmisKurucuSayisi()).toBe(taban); // önbellek: henüz görmez
      kurucuSayaci.sifirla();
      expect(await okuDogrulanmisKurucuSayisi()).toBe((taban as number) + 1);
    } finally {
      await prisma.preRegistration.deleteMany({ where: { email: dogru } });
      await prisma.preRegistrationRequest.deleteMany({ where: { email: istek } });
      kurucuSayaci.sifirla();
    }
  });

  it('S8 GET / sayfada sayaç satırı SUNUCU sayısıyla basılır (SSR, JS\'siz)', async () => {
    kurucuSayaci.sifirla();
    const sayi = await okuDogrulanmisKurucuSayisi();
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    if (sayi === null) {
      expect(res.text).not.toContain('class="founder-count"'); // ölçülemedi → satır yok
    } else {
      expect(res.text).toContain(`Seats counted on the server so far: ${sayi.toLocaleString('en-US')} of 10,000`);
    }
  });
});

describe('11.2 — og:image', () => {
  it('O1 ana sayfa og:image MUTLAK URL (koku) + width/height + twitter:image aynı', () => {
    for (const lang of ['en', 'tr'] as const) {
      const html = renderLanding(lang, 5);
      const og = /<meta property="og:image" content="([^"]+)">/.exec(html)?.[1];
      expect(og).toMatch(/^https:\/\/cryptohighway\.app\/[^"\s]+$/);
      expect(og).toBe(`https://cryptohighway.app${OG_VARSAYILAN.path}`);
      expect(html).toContain(`<meta property="og:image:width" content="${OG_VARSAYILAN.width}">`);
      expect(html).toContain(`<meta property="og:image:height" content="${OG_VARSAYILAN.height}">`);
      expect(/<meta name="twitter:image" content="([^"]+)">/.exec(html)?.[1]).toBe(og);
    }
  });
});
