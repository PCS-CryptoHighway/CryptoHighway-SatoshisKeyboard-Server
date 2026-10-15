/**
 * cryptohighway.app — DERİN SAYFALAR: /how · /honest · /founders (2026-08-19)
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * Site tek sayfaydı. Landing kancayı atıyordu ama üç soruyu cevaplayacak yer
 * yoktu ve üçü FARKLI eşik oynatıyor (skill `referans/24 §5 ADIM 5`):
 * `/how` → KESİNLİK · `/honest` → GÜVEN · `/founders` → ARZU.
 *
 * ═══ ÇİVİLENEN — üçü de kaybolduğunda oyuncunun gördüğü şey değişir ══════
 * 1. ÜÇ SAYFA DA YAŞIYOR ve İKİ DİLDE — biri TR'de düşerse karışık dil
 *    yüzeyi doğar (submission risk sınıfı, `TermsOfUseSheet` emsali).
 * 2. ZİNCİR KAPALI: her sayfa SONRAKİ adımı adıyla tetikliyor
 *    (`§3.1`: *"sonraki adımı tetikleyen somut öğe ne? Adlandıramıyorsan
 *    o adım gerçekleşmez"*). Landing → how → honest → founders → form.
 * 3. UYDURMA SAYI YOK: kontenjan sayacı ucu OLMADIĞI için hiçbir sayfa
 *    "kalan koltuk" rakamı basmaz. Bir gün canlı sayaç eklenirse bu test
 *    BİLEREK kırılır ve kararın yeniden verilmesini zorlar.
 * 4. LANDING BOZULMADI: kabuk göçünden sonra kancası ve formu yerinde.
 */
import app from '../../src/app';
import request from 'supertest';
import { EARLY_USER_REWARD_ITEMS } from '../../src/features/reward/early-user-reward.service';

const SAYFALAR = ['/how', '/honest', '/founders'] as const;

/**
 * 🔴 GEZİNTİ SÖKÜLÜR — yoksa zincir testi SAHTE olur.
 *
 * İlk yazımda zincir testi ham `res.text` üzerinde `href="/founders"` arıyordu
 * ve GEÇİYORDU — çünkü gezinti menüsü zaten o bağlantıyı taşıyor. MUTASYON
 * bunu ortaya çıkardı: `/honest`in CTA'sını `/how`a çevirdim, test yine yeşil
 * kaldı. Yani kapı iddiasını doğrulamıyordu.
 *
 * Zincir bir MENÜ değildir: `§3.1` *"sonraki adımı tetikleyen SOMUT ÖĞE"*
 * diyor — gövdedeki yönlendirici bağlantı. Menü her sayfada aynıdır ve
 * hiçbir şey kanıtlamaz. Bu yüzden denetim gövde üzerinde yapılır.
 */
const govde = (html: string): string => html.replace(/<nav class="site">[\s\S]*?<\/nav>/, '');

/** Sayfanın TR dalını ayırt eden, o sayfaya özgü işaretler. */
const TR_ISARET: Record<string, string> = {
  '/how': 'Tek döngü. Dört dönüş.',
  '/honest': 'Dürüst kısım.',
  '/founders': 'İlk on bin.',
};
const EN_ISARET: Record<string, string> = {
  '/how': 'One loop. Four turns.',
  '/honest': 'The honest part.',
  '/founders': 'The first ten thousand.',
};

describe('site — derin sayfalar', () => {
  it.each(SAYFALAR)('%s → 200 ve EN varsayılan', async yol => {
    const res = await request(app).get(yol);
    expect(res.status).toBe(200);
    expect(res.text).toContain(EN_ISARET[yol]);
  });

  it.each(SAYFALAR)('%s?lang=tr → TR dalı (lock-step)', async yol => {
    const res = await request(app).get(`${yol}?lang=tr`);
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_ISARET[yol]);
    // Karışık dil yüzeyi submission risk sınıfı: TR sayfasında EN başlığı olamaz.
    expect(res.text).not.toContain(EN_ISARET[yol]);
  });

  it('?lang= başlıktaki dili YENER (legal.route ile aynı sözleşme)', async () => {
    const res = await request(app).get('/how?lang=en').set('Accept-Language', 'tr-TR');
    expect(res.text).toContain(EN_ISARET['/how']);
    expect(res.text).not.toContain(TR_ISARET['/how']);
  });

  it('🔴 ZİNCİR KAPALI — her sayfa SONRAKİ adımı adıyla tetikliyor', async () => {
    // §3.1: tetikleyicisi olmayan adım gerçekleşmez. Zincir:
    // landing → /how → /honest → /founders → landing (form)
    const landing = govde((await request(app).get('/')).text);
    expect(landing).toContain('href="/how"');
    expect(landing).toContain('href="/honest"');

    const how = govde((await request(app).get('/how')).text);
    expect(how).toContain('href="/honest"');

    const honest = govde((await request(app).get('/honest')).text);
    expect(honest).toContain('href="/founders"');

    // Zincirin son halkası forma döner — ve o bağlantı GÖVDEDE olmalı.
    const founders = govde((await request(app).get('/founders')).text);
    expect(founders).toMatch(/class="cta-row"><a href="\/"/);
  });

  it('🔴 UYDURMA SAYI YOK — hiçbir sayfa "kalan koltuk" rakamı basmaz', async () => {
    // Canlı sayaç ucu YOK. Kanıtlayamadığımız sayı basılmaz (landing'in
    // kendi kuralı). Bir gün sayaç eklenirse bu test BİLEREK kırılır.
    for (const yol of [...SAYFALAR, '/']) {
      const res = await request(app).get(yol);
      expect(res.text).not.toMatch(/\b\d{1,3}(\.\d{3})*\s*(seat|koltuk)\s*(left|kaldı|remaining)/i);
      expect(res.text).not.toMatch(/(only|sadece|yalnız)\s+\d+\s+(seat|koltuk)/i);
    }
  });

  it('/founders ödül içeriğini KOD-KANITLI sayılarla veriyor', async () => {
    const res = await request(app).get('/founders');
    // early-user-reward.service: 3.000 Gold · üç master · 10.000 kontenjan
    expect(res.text).toContain('3,000 Gold');
    // Blok 289 eki 3 (orkestra KARARI, KARAR 105 ruhu): sayfa eşya KODU değil katalog ADI basar
    // ("Fire Master" · "Keyboard" · "Refine Master", boşluklu ad 105 e). Kanıt hâlâ koda bağlı:
    // servisin listesindeki her kod, adı (kod → boşluklu ad) ile sayfada; kodun kendisi sayfada yok.
    expect(EARLY_USER_REWARD_ITEMS).toHaveLength(3);
    for (const kod of EARLY_USER_REWARD_ITEMS) {
      const ad = kod.split('_').map((p) => p[0] + p.slice(1).toLowerCase()).join(' ');
      expect(res.text).toContain(ad);
      if (kod.includes('_')) expect(res.text).not.toContain(kod);
    }
    // WIIFM ilk ekranda: değer lede'de geçmeli, yalnız listede değil.
    const lede = res.text.slice(res.text.indexOf('class="lede"'), res.text.indexOf('</p>', res.text.indexOf('class="lede"')));
    expect(lede).toMatch(/Gold/);
  });

  it('/honest üç savunma iddiasını da taşıyor (compliance yüzeyi)', async () => {
    const res = await request(app).get('/honest');
    expect(res.text).toMatch(/no deposits/i);
    expect(res.text).toMatch(/virtual \$/); // 2.0: P1X adı görünmez (h.34)
    expect(res.text).toMatch(/rank/i);
  });

  it('LANDING BOZULMADI — kabuk göçünden sonra kanca ve form yerinde', async () => {
    const res = await request(app).get('/');
    expect(res.status).toBe(200);
    expect(res.text).toContain('It is going to hurt more.');
    expect(res.text).toContain('Live Data · Virtual Money · Real Discipline');
    expect(res.text).toContain('/pre-registrations/request');
  });

  it('🔴 robots.txt 200 döner — 401 "siteyi tarama" diye okunabilir', async () => {
    // Eşleşmeyen her yol auth katmanına düşüyordu → robots.txt 401'di.
    // 401, 404'ten KÖTÜDÜR: en iyi ihtimalle yok sayılır, en kötü ihtimalle
    // tüm site taranmaz. Ve bu, App Store dışındaki TEK organik keşif yüzeyi.
    const res = await request(app).get('/robots.txt');
    expect(res.status).toBe(200);
    expect(res.text).toContain('User-agent: *');
    expect(res.text).toContain('Sitemap: https://cryptohighway.app/sitemap.xml');
    // API uçları içerik değil.
    expect(res.text).toContain('Disallow: /pre-registrations/');
  });

  it('sitemap dört sayfayı İKİ DİLDE bildiriyor', async () => {
    const res = await request(app).get('/sitemap.xml');
    expect(res.status).toBe(200);
    for (const yol of ['/', '/how', '/honest', '/founders']) {
      const en = `https://cryptohighway.app${yol}`;
      expect(res.text).toContain(`<loc>${en}</loc>`);
      expect(res.text).toContain(`<loc>${en}${yol === '/' ? '?' : '?'}lang=tr</loc>`);
    }
  });

  it('🔴 canonical DİLE GÖRE değişir — yoksa TR içerik indekslenmez', async () => {
    // İlk yazımda iki dil AYNI canonical'ı gösteriyordu: arama motoru ikisini
    // tek sayfa sayar ve Türkçe metin keşfedilemez olurdu.
    const en = await request(app).get('/how');
    const tr = await request(app).get('/how?lang=tr');
    expect(en.text).toContain('<link rel="canonical" href="https://cryptohighway.app/how">');
    expect(tr.text).toContain('<link rel="canonical" href="https://cryptohighway.app/how?lang=tr">');
  });

  it('hreflang üçlüsü her sayfada (en · tr · x-default)', async () => {
    for (const yol of SAYFALAR) {
      const res = await request(app).get(yol);
      expect(res.text).toContain('hreflang="en"');
      expect(res.text).toContain('hreflang="tr"');
      expect(res.text).toContain('hreflang="x-default"');
    }
  });

  it('gezinti geçerli sayfayı işaretliyor (aria-current)', async () => {
    const res = await request(app).get('/how');
    expect(res.text).toMatch(/href="\/how"\s+aria-current="page"/);
  });
  // ── GUIDELINE 1.5 · DESTEK ADRESİ (2026-08-19) ──────────────────────────
  //
  // `cryptohighway.app` ASC formunda **Support URL** olarak verildi ama bu
  // alan adının servis ettiği hiçbir sayfada iletişim bilgisi YOKTU
  // (üç dosyada `support@|mailto|contact` taraması: 0 isabet). Adres yalnız
  // /privacy ve /terms GÖVDESİNDE yaşıyordu.
  //
  // Apple 1.5: *"Apps must include a support URL with up-to-date contact
  // information."* Reviewer o linke tıkladığında bir ön-kayıt pazarlama
  // sayfası buluyordu — destek adresi, form, SSS yok.
  it('🔴 HER genel sayfa destek adresini TAŞIR (Guideline 1.5) — iki dilde', async () => {
    for (const yol of ['/', ...SAYFALAR]) {
      for (const q of ['', '?lang=tr']) {
        const res = await request(app).get(`${yol}${q}`);
        expect(res.status).toBe(200);
        expect(res.text).toContain('support@cryptohighway.app');
        // Tıklanabilir olmalı — düz metin bir iletişim yolu değildir.
        expect(res.text).toContain('mailto:support@cryptohighway.app');
      }
    }
  });
  // ── TEKRARLI `?lang=` (2026-08-19) — CANLIDA 500'DÜ ─────────────────────
  //
  // `?lang=tr&lang=en` geldiğinde Express `['tr','en']` üretir. Kod onu
  // `(req.query.lang as string)` diye cast edip `.toLowerCase()` çağırıyordu:
  // dizide o metot yok → TypeError → 500. Prod'da ölçüldü, ALTI genel URL de
  // 500 döndü — `/privacy` ve `/terms` DAHİL, yani ASC formunda Apple'a
  // verilen adresler. Cast bir kontrol değil, bir İDDİADIR.
  //
  // Tekrarlı parametre uydurma bir vaka değil: paylaşım araçları, reklam
  // yönlendiricileri ve elle düzenlenen linkler bunu rutin üretir.
  it('🔴 tekrarlı ?lang= 500 ÜRETMEZ — altı genel URL, iki varyant', async () => {
    const yollar = ['/', ...SAYFALAR, '/privacy', '/terms'];
    for (const yol of yollar) {
      for (const q of ['?lang=tr&lang=en', '?lang=tr&lang=tr']) {
        const res = await request(app).get(`${yol}${q}`);
        expect([yol, q, res.status]).toEqual([yol, q, 200]);
      }
    }
  });

  it('tekrarlı ?lang=de SON değer kazanır (strings_doctor tekilleştirme kuralı)', async () => {
    const res = await request(app).get('/how?lang=en&lang=tr');
    expect(res.status).toBe(200);
    expect(res.text).toContain(TR_ISARET['/how']);
  });
});
