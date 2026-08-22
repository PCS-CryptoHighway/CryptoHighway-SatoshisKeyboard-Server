/**
 * `/how` — EN ↔ TR YAPI KİLİDİ (lock-step) · 2026-08-22
 *
 * ═══ KUSUR NEYDİ ═══════════════════════════════════════════════════════════
 * Sitenin kendi yasası şu: *"EN+TR lock-step: her cümle iki dilde; birinde
 * olup diğerinde olmayan cümle SÜRÜME GİRMEZ."* Bugün bu yasayı ÖLÇEN
 * hiçbir kapı yoktu.
 *
 * NASIL GÖRÜNÜYORDU — `tests/app/site-pages.test.ts` (2026-08-19, 20 test,
 * yeşil) üç derin sayfayı çiviliyor; ama iddialarının tamamı VARLIK
 * düzeyinde: "EN dalında EN başlığı var", "TR dalında EN başlığı yok",
 * canonical/hreflang/destek adresi/tekrarlı `?lang=`. YAPI hiç ölçülmüyor.
 * ÖLÇÜLDÜ: o süitte `class="step"` sayan tek satır yok, iki dilin cümle
 * sayısını karşılaştıran tek satır yok. Sonuç: biri EN'e 5. adımı eklerse,
 * ya da TR'den bir cümle düşerse, SÜİT YEŞİL KALIR — sayfa sessizce iki
 * farklı gerçeğe ayrışır. Bu depoda "iki kopya iki gerçeğe ayrışır" sınıfı
 * birden çok kez ısırdı; `site.shell.ts` zaten tam o dersle doğdu.
 *
 * ═══ NEDEN BU ÇÖZÜM ════════════════════════════════════════════════════════
 * Kapı METNİ değil İSKELETİ kilitler: çeviri özgür, yapı değil. Aynı sayıda
 * adım, slot başına aynı sayıda cümle. Böylece copywriter'ın kelime seçimine
 * hiç karışmadan "bir dilde olup diğerinde olmayan cümle" yakalanır. Metni
 * birebir eşlemek (kelime/karakter) YANLIŞ olurdu — Türkçe ile İngilizce
 * aynı cümleyi aynı uzunlukta yazmaz; ölçülmesi gereken şey CÜMLE SAYISI.
 *
 * ═══ ÖRTÜŞME YOK ═══════════════════════════════════════════════════════════
 * `site-pages.test.ts` "sayfa yaşıyor mu, doğru dil dalı mı, keşfedilebilir
 * mi" sorusunu ölçer. BU dosya tek bir başka soruyu ölçer: "iki dil AYNI
 * iskelete mi sahip". Aynı iddia ikinci kez yazılmaz — iki nöbet varmış
 * yanılsaması, tek nöbet olmasından kötüdür.
 */
import app from '../../src/app';
import request from 'supertest';

/**
 * 🔴 VAKUM TUZAĞI — RAKAMDAN SONRAKİ NOKTA CÜMLE BİTİRMEZ.
 *
 * Naif `split(/[.!?]/)` bu sayfada YANLIŞ sayar ve yanlış tarafa yanılır:
 * TR metninde `1. Kural` (doktrin adı) ve site genelinde `3.000 Gold`
 * (binlik ayıracı) geçiyor. Naif bölücü TR'yi EN'den bir cümle FAZLA
 * görürdü — yani kapı, hiçbir kusur yokken kırmızı yanar; iki tur sonra
 * "bu test zaten hep kırıyor" diye susturulurdu. Bölücü bu yüzden rakamdan
 * sonra gelen noktayı cümle sonu SAYMAZ.
 */
function cumleler(ham: string): string[] {
  const norm = ham.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  if (!norm) return [];
  const parcalar: string[] = [];
  let tampon = '';
  for (let i = 0; i < norm.length; i++) {
    const ch = norm[i];
    tampon += ch;
    if (ch !== '.' && ch !== '!' && ch !== '?') continue;
    if (ch === '.' && /\d/.test(norm[i - 1] ?? '')) continue; // "1. Kural" · "3.000"
    const sonraki = norm[i + 1] ?? '';
    if (sonraki === '' || /\s/.test(sonraki)) {
      parcalar.push(tampon.trim());
      tampon = '';
    }
  }
  if (tampon.trim()) parcalar.push(tampon.trim());
  return parcalar;
}

/**
 * Gezinti ve footer SÖKÜLÜR. İkisi de kabuktan gelir, her sayfada aynıdır ve
 * sayfanın kendi içeriği hakkında hiçbir şey kanıtlamaz — `site-pages.test.ts`
 * zincir testinde tam bu yüzden gezintiyi söküyor (orada mutasyonla ölçülmüş:
 * gezinti sökülmeden test SAHTE yeşil veriyordu).
 */
function govde(html: string): string {
  const sonrasi = html.split('</nav>')[1] ?? '';
  return sonrasi.split('<footer')[0] ?? '';
}

/** `class="x"` tam eşleşir: `class="step"` sayımı `class="step-key"`i YUTMAZ. */
function slotSayisi(html: string, cls: string): number {
  return (html.match(new RegExp(`class="${cls}"`, 'g')) ?? []).length;
}

/**
 * Yaprak elemanın iç metni. Kapanış etiketi `</b>` DEĞİL blok etiketi olmalı:
 * `.fact` gövdesi `<b>…</b>` taşıyor ve ilk `</` ile durulsaydı metin
 * cümlenin ortasında kesilir, cümle sayımı iki dilde de eksik ama "eşit"
 * çıkardı — sessizce yeşil kalan bir kapı.
 */
function slotMetinleri(html: string, cls: string): string[] {
  const re = new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)<\\/(?:div|p|h1|h2)>`, 'g');
  const cikti: string[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) cikti.push(m[1]);
  return cikti;
}

/** İskelet slotları — sayıları iki dilde AYNI olmak zorunda. */
const YAPI_SINIFLARI = [
  'page', 'lede', 'step', 'step-key', 'step-head', 'step-body', 'fact', 'honest', 'cta-row',
] as const;

/** Düzyazı slotları — ayrıca CÜMLE SAYILARI slot slot eşlenir. */
const PROZA_SINIFLARI = ['page', 'lede', 'step-body', 'fact', 'honest'] as const;

/**
 * İhlalleri DÖNDÜRÜR, atmaz: hem gerçek sayfada "boş olmalı", hem mutasyonda
 * "dolu olmalı" diye iki yönde de koşulabilsin. Kapı yalnız kırmızı yanmayı
 * değil, YANABİLDİĞİNİ de kanıtlamak zorunda.
 */
function kilitIhlalleri(enHtml: string, trHtml: string): string[] {
  const en = govde(enHtml);
  const tr = govde(trHtml);
  const ihlaller: string[] = [];

  for (const cls of YAPI_SINIFLARI) {
    const a = slotSayisi(en, cls);
    const b = slotSayisi(tr, cls);
    if (a !== b) ihlaller.push(`slot:${cls} en=${a} tr=${b}`);
  }

  for (const cls of PROZA_SINIFLARI) {
    const a = slotMetinleri(en, cls);
    const b = slotMetinleri(tr, cls);
    if (a.length !== b.length) {
      ihlaller.push(`proza:${cls} en=${a.length} tr=${b.length}`);
      continue;
    }
    a.forEach((metin, i) => {
      const ca = cumleler(metin).length;
      const cb = cumleler(b[i]).length;
      if (ca !== cb) ihlaller.push(`cumle:${cls}[${i}] en=${ca} tr=${cb}`);
    });
  }
  return ihlaller;
}

describe('/how — EN ↔ TR yapı kilidi', () => {
  let enHtml = '';
  let trHtml = '';

  beforeAll(async () => {
    const en = await request(app).get('/how');
    const tr = await request(app).get('/how?lang=tr');
    expect(en.status).toBe(200);
    expect(tr.status).toBe(200);
    enHtml = en.text;
    trHtml = tr.text;
  });

  /**
   * 🔴 VAKUM KORUMASI — "kusur yok" ile "ayrıştırıcı bozuk" AYNI ŞEKLE SAHİP.
   *
   * Sınıf adları değişirse (ya da regex kırılırsa) her slot 0 döner, 0 === 0
   * olur ve kilit testi SESSİZCE yeşil kalır. Bu yüzden karşılaştırmadan
   * ÖNCE mutlak taban ölçülür: dört adım GERÇEKTEN sayılabiliyor mu.
   * Sayılar `site.route.ts` SEMBOL `HOW.steps` (bugün 4 kayıt) ile çapalı.
   */
  it('VAKUM: ayrıştırıcı gerçekten okuyor — dört adım, lede, fact, CTA sayılıyor', () => {
    const en = govde(enHtml);
    const tr = govde(trHtml);
    expect(en.length).toBeGreaterThan(800);
    expect(tr.length).toBeGreaterThan(800);
    expect(slotSayisi(en, 'step')).toBe(4);
    expect(slotSayisi(tr, 'step')).toBe(4);
    expect(slotSayisi(en, 'lede')).toBe(1);
    expect(slotSayisi(en, 'fact')).toBe(1);
    expect(slotSayisi(en, 'cta-row')).toBe(1);
    // Metin çıkarıcı da ayrıca kanıtlanır: boş dizi "eşit" sayılmasın.
    expect(slotMetinleri(en, 'step-body')).toHaveLength(4);
    expect(slotMetinleri(tr, 'step-body')).toHaveLength(4);
    expect(slotMetinleri(en, 'fact')[0]).toMatch(/raw tap count/);
  });

  /**
   * 🔴 VAKUM KORUMASI — bölücü de ölçülür.
   *
   * Bölücü bozulup her metne "1 cümle" derse tüm karşılaştırmalar eşit çıkar
   * ve kapı yine sessizce yeşil kalır. Üç bilinen tuzak burada çivilenir;
   * ikisi bu sayfanın GERÇEK metninden geliyor.
   */
  it('VAKUM: cümle bölücü rakam-noktasına kanmıyor (1. Kural · 3.000)', () => {
    expect(cumleler('Bir. İki. Üç.')).toHaveLength(3);
    expect(cumleler('1. Kural bir slogan değil — bir öngörü, ve zamanı gelince tutuyor.')).toHaveLength(1);
    expect(cumleler('3.000 Gold hesaba geçer. Sonra biter.')).toHaveLength(2);
    expect(cumleler('Hâlâ şüpheli mi? İyi. Dürüst kısmı oku.')).toHaveLength(3);
    expect(cumleler('Rank is <b>raw tap count</b>. Not a formula.')).toHaveLength(2);
    expect(cumleler('   ')).toHaveLength(0);
  });

  it('🔴 KİLİT: /how iki dilde AYNI iskelete sahip — ihlal listesi BOŞ', () => {
    const ihlaller = kilitIhlalleri(enHtml, trHtml);
    // Liste ADIYLA basılır: kırıldığında hangi slotun kaydığı doğrudan okunur.
    expect(ihlaller).toEqual([]);
  });

  /**
   * 🔴 MUTASYON 1 — "EN'e bir adım eklendi, TR'ye eklenmedi".
   *
   * Mutasyon KAYNAKTA değil, kaynağın ÜRETTİĞİ HTML üzerinde yapılıyor.
   * Sebep: `site.route.ts` bu dalgada başka ajanların dosya listesinde;
   * geçici düzenleyip geri almak onların yazdığını ezme riski taşır
   * (bu turun demir kuralı). Kapı zaten TAM O ÇIKTIYI tüketiyor — kaynağa
   * 5. adım eklemek burada elle üretilen HTML'in aynısını doğurur, yani
   * kanıt zayıflamıyor, yalnız ezme riski ortadan kalkıyor.
   */
  it('🔴 MUTASYON: EN dalına fazladan adım → kilit KIRMIZI', () => {
    // Mutasyon çapası GERÇEKTEN var mı? Yoksa mutasyon hiç uygulanmaz ve
    // "kırmızı olmalı" iddiası sessizce anlamsızlaşırdı.
    expect(govde(enHtml)).toContain('<h2>');
    const mutant = enHtml.replace(
      '<h2>',
      '<div class="step"><div class="step-key">05</div>' +
        '<div class="step-head">EXTRA</div>' +
        '<p class="step-body">Only English got this. Nothing matches it in Turkish.</p>' +
        '</div><h2>',
    );
    expect(mutant).not.toBe(enHtml);
    const ihlaller = kilitIhlalleri(mutant, trHtml);
    expect(ihlaller.length).toBeGreaterThan(0);
    expect(ihlaller.join(' | ')).toContain('slot:step');
  });

  /**
   * 🔴 MUTASYON 2 — "TR'den bir cümle düştü" (slot sayıları AYNI kalır).
   *
   * Bu, yalnız cümle sayımıyla yakalanabilen sınıf: iskelet bozulmuyor,
   * yalnız bir dil bir cümle eksik kalıyor. Sitenin yasağının tam merkezi.
   */
  it('🔴 MUTASYON: TR dalından bir cümle düşer → kilit KIRMIZI', () => {
    // SEMBOL çapası: `HOW.tr.steps[2]` içindeki cümle. Metin değişirse bu
    // iddia LOUD kırılır — mutasyonun sessizce uygulanmaması engellenir.
    const HEDEF = 'O irkilme dersin kendisi. ';
    expect(trHtml).toContain(HEDEF);
    const mutant = trHtml.replace(HEDEF, '');
    expect(mutant).not.toBe(trHtml);
    // İskelet BOZULMADI — yani ihlal yalnız cümle sayımından gelebilir.
    expect(slotSayisi(govde(mutant), 'step')).toBe(slotSayisi(govde(trHtml), 'step'));
    const ihlaller = kilitIhlalleri(enHtml, mutant);
    expect(ihlaller.length).toBeGreaterThan(0);
    expect(ihlaller.join(' | ')).toContain('cumle:step-body');
  });

  /**
   * [K] KANONİK AD ÇEVRİLMEZ — `LFA` iki dilde de aynı sayıda geçmeli.
   *
   * `site.shell.ts` [K] yasası: `LFA · Terminal · Gold · P1X · dōjō · FOUNDER`
   * çevrilmez. Bir çevirmen `LFA`yı Türkçeleştirirse mekanizma sayfası ile
   * oyunun içindeki ad AYRIŞIR — oyuncu aynı şeyin iki adını görür.
   */
  it('[K] LFA adı iki dilde de korunuyor ve eşit sayıda geçiyor', () => {
    const say = (h: string) => (govde(h).match(/LFA/g) ?? []).length;
    expect(say(enHtml)).toBeGreaterThan(0);
    expect(say(trHtml)).toBe(say(enHtml));
  });

  /**
   * ── ÖLÇÜLDÜ AMA BU DOSYADAN DÜZELTİLEMEZ (2026-08-22) ───────────────────
   * `/how` mekanizma zincirinin İKİ halkasını ADIYLA anmıyor:
   *   · `Terminal` — `site.route.ts` içinde TEK isabet var, o da dosya
   *     başlığındaki [K] terim listesi YORUMU; sayfa gövdesinde 0.
   *     (Landing'de 3 isabet, yani ad sitede yaşıyor ama mekanizma
   *     sayfasında değil: oyuncu "the market" okuyup uygulamada
   *     `Terminal` görüyor.)
   *   · `CryptoMarket` — iki dosyanın ikisinde de 0 isabet.
   * Düzeltme `site.route.ts` SEMBOL `HOW.en.steps[1]` / `HOW.tr.steps[1]`
   * içinde; o dosya bu dalgada BAŞKA ajanların listesinde, bu yüzden
   * buradan yazılmadı. Assert olarak da çivilenmedi: istenen ama var
   * olmayan bir şeyi "yok" diye çivilemek kusuru KALICILAŞTIRIR.
   */
});
