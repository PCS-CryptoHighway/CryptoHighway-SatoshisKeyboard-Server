/**
 * `/honest` — GÜVEN SAYFASININ DOĞRULUK KAPISI (2026-08-22)
 *
 * ═══ NEDEN BU DOSYA VAR — VE NEDEN İKİNCİ BİR SAYFA YAZILMADI ═════════════
 * Plan kalemi (TR-02) *"`/honest` sayfası YOK"* diyordu ve yeni bir
 * `site.honest.ts` istiyordu. KOD BUNU YALANLIYOR: sayfa 2026-08-19'da indi —
 * `site.route.ts` SEMBOL `router.get('/honest', …)` + `HONEST` COPY nesnesi +
 * `honestBody()`, `app.ts`te `app.use('/', siteRouter)` ile mount edilmiş.
 * İkinci bir uygulama yazmak `site.shell.ts`in kendi gerekçesini çiğnerdi:
 * *"dört kopya, kaçınılmaz olarak dört farklı gerçeğe ayrışır"* — ve bu, bir
 * COMPLIANCE yüzeyinde "aynı iddianın iki yerde farklı yazılması" demektir.
 * Sayfa değil, kalemin KAPISI eksikti. Bu dosya o kapıdır.
 *
 * ═══ MEVCUT KAPI NEYİ ÖLÇMÜYORDU (ölçüldü) ═══════════════════════════════
 * `site-pages.test.ts` `/honest` için TEK iddia taşıyor ve o da yalnız EN:
 *     expect(res.text).toMatch(/no deposits/i); /P1X/; /rank/i
 * Yani:
 *  · TR dalının compliance cümleleri HİÇ denetlenmiyordu — sayfanın Türkçe
 *    tarafı sessizce "gerçek para kazanırsın" diyebilirdi ve suite yeşil
 *    kalırdı (`İkiz Ekran Kuralı`: tek yerde kapatılan kusur ikizinde yaşar).
 *  · Sayfanın `disclaimer.config.ts` ile ÇELİŞİP çelişmediğine kimse bakmıyor.
 *    O dosya Apple 3.1.5(a)/1.4.1 metnini taşıyor; pazarlama sayfası ondan
 *    saparsa oyuncu, AYNI ürün için İKİ FARKLI hukuki cümle okur.
 *  · EN↔TR lock-step yalnız H1 işaretiyle ölçülüyordu; bir dilden cümle
 *    DÜŞSE test görmezdi.
 *
 * ═══ ÇİVİLENEN ════════════════════════════════════════════════════════════
 * 1. GERÇEK PARA İDDİASI YOK — risk terimi geçen HER cümle, o cümlenin
 *    KENDİ İÇİNDE bir olumsuzlama taşımak zorunda. (Ham tarama yanıltır:
 *    TR metni "gerçek para" ifadesini ZATEN içeriyor — *"gerçek para için ne
 *    giriş var ne çıkış"*. Kelimeyi yasaklamak yanlış teşhis olurdu; ölçülen
 *    şey kelime değil İDDİANIN YÖNÜ.)
 * 2. İKİ KAYNAK TEK GERÇEK — `disclaimer.config`teki her kanonik hüküm
 *    sayfada İKİ DİLDE de karşılığını buluyor; ters yönde de: hukuki metin
 *    "Gold satın alınabilir" diyorsa sayfa bunu GİZLEMİYOR.
 * 3. LOCK-STEP YAPISAL — blok sayıları VE blok başına cümle sayıları EN ile
 *    TR'de birebir. Bir dilden cümle düşerse kapı kırılır.
 * 4. İDDİALAR KOD-KANITLI — "P1X satılmaz" `TIER_GRANTS`ten, "sıralama
 *    satın alınamaz" `lfa.redis.ts` SEMBOL `scoreBN += 1n`den doğrulanıyor.
 *
 * ═══ MUTASYON — kapı KENDİ KURULUMUNU ölçmüyor ════════════════════════════
 * Üç dedektör de saf fonksiyon; her biri GERÇEK sayfa HTML'i üzerinde
 * ÇALIŞTIRILIYOR ve aynı fonksiyon, o HTML'in BOZULMUŞ kopyasıyla yeniden
 * çağrılıp ATEŞLEDİĞİ gösteriliyor. Ayrıca vakum koruması: dedektörün
 * gerçekten cümle TARADIĞI (0 değil) ayrıca iddia ediliyor — boş sayfa
 * "bulgu yok" ile aynı şekle sahip olmasın.
 */
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import app from '../../src/app';
import {
  DEFAULT_DISCLAIMERS,
  DEFAULT_DISCLAIMERS_TR,
} from '../../src/features/app/disclaimer.config';
import { TIER_GRANTS } from '../../src/features/subscription/grant/tier-grant.config';

type Dil = 'en' | 'tr';

// ═══════════════════════════════════════════════════════════════════════════
// AYIKLAMA — nav ve footer SÖKÜLÜR
//
// İkisi de KABUĞUN malı (`site.shell.ts`): her sayfada aynıdırlar ve bu
// sayfanın ne söylediği hakkında hiçbir şey kanıtlamazlar. `site-pages.test.ts`
// bunu bir MUTASYONLA öğrenmişti: zincir testi gezinti menüsündeki bağlantı
// yüzünden, CTA yanlış sayfaya çevrildiği hâlde yeşil kalıyordu.
// ═══════════════════════════════════════════════════════════════════════════
function govde(html: string): string {
  const bas = html.indexOf('</nav>');
  const son = html.indexOf('<footer>');
  // Vakum koruması: kabuk değişip işaretler kaybolursa BOŞ STRING dönmek
  // "temiz sayfa" ile aynı şekle sahip olurdu. Sessizce boş dönmek yerine PATLA.
  if (bas < 0 || son < 0 || son <= bas) {
    throw new Error(`govde(): kabuk işaretleri bulunamadı (nav=${bas}, footer=${son})`);
  }
  return html.slice(bas + '</nav>'.length, son);
}

/** `<meta name="description">` de kamuya açık bir İDDİADIR (arama sonucu snippet'i). */
function metaAciklama(html: string): string {
  const m = html.match(/<meta name="description" content="([^"]*)">/);
  if (!m) throw new Error('metaAciklama(): meta description yok');
  return m[1];
}

/** Etiketleri söker, HTML varlıklarını çözer, boşlukları tekilleştirir. */
function duzMetin(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Cümlelere böler. Sayı içindeki nokta (3.000) cümle sonu DEĞİLDİR —
 * bugün `/honest`te rakam yok ama bir gün eklenirse bölücü sessizce
 * yanlış cümle üretip kapıyı yanıltırdı.
 */
function cumleler(metin: string): string[] {
  const KORUMA = '\u0001'; // metinde ASLA bulunmayan bir isaret
  return metin
    .replace(/(\d)\.(\d)/g, `$1${KORUMA}$2`)
    .split(/(?<=[.!?…])\s+/)
    .map(c => c.replace(new RegExp(KORUMA, 'g'), '.').trim())
    .filter(Boolean);
}

// ═══════════════════════════════════════════════════════════════════════════
// DEDEKTÖR 1 — "GERÇEK PARA" İDDİASI
//
// Ham kelime taraması YANILTIR (`Ham Sayı Yanıltır` dersi): sayfanın kendisi
// dürüstlüğü ANLATTIĞI için risk terimlerini zaten içeriyor. Ölçülen şey
// terimin VARLIĞI değil, terimi taşıyan cümlenin YÖNÜ: her risk cümlesi
// kendi içinde bir olumsuzlama taşımalı.
// ═══════════════════════════════════════════════════════════════════════════
const RISK_TERIMLERI: Record<Dil, RegExp[]> = {
  en: [
    /\breal money\b/i,
    /\bcash[-\s]?out\b/i,
    /\bwithdraw\w*/i,
    /\bdeposit\w*/i,
    /\bpayout\w*/i,
    /\bsold for money\b/i,
    /\binvest\w*/i,
    /\bprofit\w*/i,
  ],
  tr: [
    /gerçek para\w*/i,
    /nakde çevir\w*/i,
    /\bnakit\b/i,
    /para\s*çek\w*/i,
    /para\s*yatır\w*/i,
    /\byatırma\b/i,
    /\byatırım\w*/i,
    /paraya satıl\w*/i,
    /\bkâr\b/i,
    /\bkazanç\w*/i,
  ],
};

/**
 * Olumsuzlama işaretleri. Türkçede olumsuzluk EK'tir; o yüzden sözcük
 * listesine ek olarak olumsuz fiil çekimleri de (…-maz/-mez/-mıyor/-amaz)
 * kabul edilir — yoksa "satılamıyor" bir İDDİA sanılırdı.
 */
const OLUMSUZLAMA: Record<Dil, RegExp> = {
  en: /\b(no|not|never|nothing|none|cannot|can't|isn't|aren't|don't|doesn't|without|neither|nor)\b/i,
  tr: /(\byok\b|\bdeğil\w*|\basla\b|\bhiçbir\w*|\bne\b[\s\S]{0,80}?\bne\b|\w+(?:maz|mez|mıyor|miyor|muyor|müyor|amaz|emez|madı|medi)\b)/i,
};

type ParaBulgusu = { cumle: string; terim: string };
type ParaTarama = { taranan: number; bulgular: ParaBulgusu[] };

function paraIddiasiTara(dil: Dil, ...metinler: string[]): ParaTarama {
  const bulgular: ParaBulgusu[] = [];
  let taranan = 0;
  for (const m of metinler) {
    for (const cumle of cumleler(m)) {
      const terim = RISK_TERIMLERI[dil].find(r => r.test(cumle));
      if (!terim) continue;
      taranan++;
      if (!OLUMSUZLAMA[dil].test(cumle)) bulgular.push({ cumle, terim: String(terim) });
    }
  }
  return { taranan, bulgular };
}

// ═══════════════════════════════════════════════════════════════════════════
// DEDEKTÖR 2 — İKİ KAYNAK, TEK GERÇEK
//
// Sol taraf `disclaimer.config.ts` (Apple'a verilen hukuki metin), sağ taraf
// `/honest` (pazarlama yüzeyi). Bir hüküm SOLDA varsa SAĞDA da olmalı; ve bu
// İKİ YÖNLÜDÜR: hukuki metin "Gold satın alınabilir" diyorsa dürüstlük
// sayfası bunu da söylemek zorunda — eksik anlatmak da bir sapmadır.
// ═══════════════════════════════════════════════════════════════════════════
type Hukum = {
  ad: string;
  yasa: Record<Dil, RegExp[]>; // disclaimer.config'te BULUNMALI
  sayfa: Record<Dil, RegExp[]>; // /honest gövdesinde+meta'sında BULUNMALI
};

const HUKUMLER: Hukum[] = [
  {
    // 2.0 (2026-09-25): P1X adı görünmez, oyuncunun gördüğü ad "virtual $"
    // (plan h.34: 100 P1X = 1 $). Kural aynı: TIER_GRANTS p1x '0' (aşağıda).
    ad: 'Sanal $ asla satılmaz',
    yasa: { en: [/Virtual \$ is never sold/i], tr: [/Sanal \$ asla satılmaz/i] }, // 2026-10-07: "yalnız oynayarak" eksikti (başlangıç tutarı + ödüllü reklam da ücretsiz kaynak)
    sayfa: { en: [/virtual \$/i, /never sold/i], tr: [/sanal \$/i, /satılmaz/i] },
  },
  {
    ad: 'para yatırma/çekme yok',
    yasa: { en: [/no deposits, withdrawals or real orders/i], tr: [/Para yatırma, çekme ya da gerçek emir yoktur/i] },
    sayfa: { en: [/no deposits/i, /no withdrawals/i], tr: [/yatırma yok/i, /çekme yok/i] },
  },
  {
    ad: 'finansal tavsiye değil',
    yasa: { en: [/financial advice/i], tr: [/finansal tavsiye/i] },
    sayfa: { en: [/not financial advice/i], tr: [/yatırım tavsiyesi değil/i] },
  },
  {
    // TERS YÖN: hukuki metin Gold'un satın alınabildiğini söylüyor. Dürüstlük
    // sayfası "para hiçbir şey almaz" diye kendini temize çıkarırsa, DOĞRU
    // yönde değil ama yine de SAPMIŞ olur — ve o sapma satın alma yüzeyinde
    // oyuncuyu şaşırtır.
    ad: 'Gold satın alınabilir (ters yön)',
    yasa: {
      en: [/Gold can be earned in play or bought as virtual content/i],
      tr: [/Gold oynayarak kazanılabilir/i, /satın alınabilir/i],
    },
    sayfa: { en: [/money buys Gold/i], tr: [/Para Gold ve abonelik alır/i] },
  },
  {
    // 2.0: "simülasyon" dili bitti (plan §0.3 canlı dil) — canlı fiyat, sanal bakiye.
    ad: 'sanal bakiye çerçevesi',
    yasa: { en: [/No real trading, transfer, custody or mining/i], tr: [/Gerçek işlem, transfer, saklama ya da madencilik yapılmaz/] }, // Blok 476: «ticaret» → «işlem» (KARAR 95/103)
    sayfa: { en: [/virtual balances/i], tr: [/sanal bakiyeler/i] },
  },
];

/** Yalnız SAYFA tarafını denetler (yasa tarafı ayrı testte, ayrı gerekçeyle). */
function hukumBulgulari(dil: Dil, sayfaMetni: string): string[] {
  return HUKUMLER.filter(h => !h.sayfa[dil].every(r => r.test(sayfaMetni))).map(h => h.ad);
}

// ═══════════════════════════════════════════════════════════════════════════
// DEDEKTÖR 3 — LOCK-STEP (yapısal)
//
// "Birinde olup diğerinde olmayan cümle SÜRÜME GİRMEZ" hükmü, ancak CÜMLE
// SAYILARAK ölçülebilir. Blok blok, blok başına cümle sayısı.
// ═══════════════════════════════════════════════════════════════════════════
const BLOK_DESENLERI: Array<[string, RegExp]> = [
  ['h1', /<h1 class="page">([\s\S]*?)<\/h1>/g],
  ['lede', /<p class="lede">([\s\S]*?)<\/p>/g],
  ['h2', /<h2>([\s\S]*?)<\/h2>/g],
  ['no', /<div class="no">([\s\S]*?)<\/div>/g],
  ['yes', /<div class="yes">([\s\S]*?)<\/div>/g],
  ['fact', /<div class="fact">([\s\S]*?)<\/div>/g],
  ['honest', /<p class="honest">([\s\S]*?)<\/p>/g],
  ['cta', /<div class="cta-row"><a [^>]*>([\s\S]*?)<\/a>/g],
];

/** `{ blokAdı: [her bloğun cümle sayısı] }` */
function iskelet(bodyHtml: string): Record<string, number[]> {
  const cikti: Record<string, number[]> = {};
  for (const [ad, desen] of BLOK_DESENLERI) {
    const sayilar: number[] = [];
    for (const m of bodyHtml.matchAll(new RegExp(desen.source, 'g'))) {
      sayilar.push(cumleler(duzMetin(m[1])).length);
    }
    cikti[ad] = sayilar;
  }
  return cikti;
}

// ═══════════════════════════════════════════════════════════════════════════

describe('/honest — dürüstlük sayfasının doğruluk kapısı', () => {
  let enHtml = '';
  let trHtml = '';
  let enMetin = '';
  let trMetin = '';

  beforeAll(async () => {
    const en = await request(app).get('/honest');
    const tr = await request(app).get('/honest?lang=tr');
    expect([en.status, tr.status]).toEqual([200, 200]);
    enHtml = en.text;
    trHtml = tr.text;
    // Vakum koruması: 200 dönen BOŞ bir gövde, tüm "bulgu yok" iddialarını
    // sahte biçimde geçirirdi. Sayfanın gerçekten dolu olduğu ÖNCE ölçülür.
    enMetin = `${duzMetin(govde(enHtml))} ${metaAciklama(enHtml)}`;
    trMetin = `${duzMetin(govde(trHtml))} ${metaAciklama(trHtml)}`;
    expect(enMetin.length).toBeGreaterThan(800);
    expect(trMetin.length).toBeGreaterThan(800);
  });

  // ── 1. GERÇEK PARA İDDİASI ────────────────────────────────────────────────
  it('🔴 hiçbir dilde "gerçek para" İDDİASI yok — risk cümlesi olumsuzlanmış olmalı', () => {
    const en = paraIddiasiTara('en', duzMetin(govde(enHtml)), metaAciklama(enHtml));
    const tr = paraIddiasiTara('tr', duzMetin(govde(trHtml)), metaAciklama(trHtml));
    // ANTİ-VAKUM: dedektör gerçekten cümle taradı mı? "0 bulgu" ile
    // "hiç bakmadım" aynı şekle sahiptir — ayırt ediliyor.
    expect(en.taranan).toBeGreaterThanOrEqual(3);
    expect(tr.taranan).toBeGreaterThanOrEqual(3);
    expect(en.bulgular).toEqual([]);
    expect(tr.bulgular).toEqual([]);
  });

  it('🔴 MUTASYON — sayfaya para vaadi eklenirse kapı ATEŞLER (iki dilde)', () => {
    // Kapı kendi kurulumunu ölçmemeli: aynı dedektör, GERÇEK HTML'in
    // bozulmuş kopyasında çağrılıyor. Enjeksiyon `</nav>`ın hemen ardına
    // yapılıyor ki ayıklama zinciri de (govde → duzMetin → cumleler) sınansın.
    const enSahte = enHtml.replace(
      '</nav>',
      '</nav><p class="honest">You can cash out your rewards for real money at any time.</p>',
    );
    const trSahte = trHtml.replace(
      '</nav>',
      '</nav><p class="honest">Kazandığın Gold\'u gerçek paraya çevirip para çekebilirsin.</p>',
    );
    expect(paraIddiasiTara('en', duzMetin(govde(enSahte))).bulgular.length).toBeGreaterThan(0);
    expect(paraIddiasiTara('tr', duzMetin(govde(trSahte))).bulgular.length).toBeGreaterThan(0);
  });

  it('🔴 MUTASYON — MEVCUT cümlenin olumsuzlaması silinirse kapı ATEŞLER', () => {
    // Daha sinsi hâli: yeni cümle eklenmiyor, var olan doğru cümle
    // ters çevriliyor. Kelime hâlâ orada; değişen tek şey İDDİANIN YÖNÜ.
    const enSahte = enHtml.replace(
      'There are no deposits, no withdrawals, no cash-out — no path in or out for real money.',
      'There are deposits, withdrawals and cash-out: a path in and out for real money.',
    );
    expect(enSahte).not.toEqual(enHtml); // mutasyon gerçekten uygulandı mı?
    expect(paraIddiasiTara('en', duzMetin(govde(enSahte))).bulgular.length).toBeGreaterThan(0);

    const trSahte = trHtml.replace(
      'Yatırma yok, çekme yok, nakde çevirme yok — gerçek para için ne giriş var ne çıkış.',
      'Yatırma serbest, çekme serbest, nakde çevirme serbest: gerçek para için giriş de çıkış da var.',
    );
    expect(trSahte).not.toEqual(trHtml);
    expect(paraIddiasiTara('tr', duzMetin(govde(trSahte))).bulgular.length).toBeGreaterThan(0);
  });

  // ── 2. İKİ KAYNAK, TEK GERÇEK ─────────────────────────────────────────────
  it('🔴 disclaimer.config ile ÇELİŞMİYOR — beş hüküm, iki dil', () => {
    expect(hukumBulgulari('en', enMetin)).toEqual([]);
    expect(hukumBulgulari('tr', trMetin)).toEqual([]);
  });

  it('🔴 hükümler HUKUKİ METİNDE de duruyor — biri kayarsa çift taraflı kırılır', () => {
    // Kapının değeri BAĞDA: hukuki metin değişip sayfa değişmezse (ya da
    // tersi) oyuncu aynı ürün için iki farklı cümle okur. İki taraf da
    // burada iddia ediliyor ki sapma HANGİ taraftan gelirse gelsin görünsün.
    const yasaEN = DEFAULT_DISCLAIMERS.firstLaunch.body;
    const yasaTR = DEFAULT_DISCLAIMERS_TR.firstLaunch.body;
    expect(yasaEN.length).toBeGreaterThan(800); // anti-vakum
    expect(yasaTR.length).toBeGreaterThan(800);
    for (const h of HUKUMLER) {
      for (const r of h.yasa.en) expect([h.ad, 'en', r.test(yasaEN)]).toEqual([h.ad, 'en', true]);
      for (const r of h.yasa.tr) expect([h.ad, 'tr', r.test(yasaTR)]).toEqual([h.ad, 'tr', true]);
    }
  });

  it('🔴 MUTASYON — bir hüküm sayfadan düşerse kapı ATEŞLER', () => {
    const enSahte = enMetin.replace(/never sold/i, 'sometimes sold');
    expect(enSahte).not.toEqual(enMetin);
    expect(hukumBulgulari('en', enSahte)).toContain('Sanal $ asla satılmaz');

    // TERS YÖN de ateşlemeli: Gold'un satın alınabildiğini gizlemek.
    const trSahte = trMetin.replace('Para Gold ve abonelik alır', 'Para hiçbir şey almaz');
    expect(trSahte).not.toEqual(trMetin);
    expect(hukumBulgulari('tr', trSahte)).toContain('Gold satın alınabilir (ters yön)');
  });

  // ── 3. LOCK-STEP ──────────────────────────────────────────────────────────
  it('🔴 EN↔TR lock-step — blok VE cümle sayıları birebir', () => {
    const en = iskelet(govde(enHtml));
    const tr = iskelet(govde(trHtml));
    // ANTİ-VAKUM: desenler hiçbir şey yakalamazsa `[] === []` "eşit" olurdu.
    expect(en.no.length).toBeGreaterThanOrEqual(3);
    expect(en.yes.length).toBeGreaterThanOrEqual(3);
    expect(en.h2.length).toBeGreaterThanOrEqual(4);
    expect(en.fact.length).toBeGreaterThanOrEqual(1);
    expect(tr).toEqual(en);
  });

  it('🔴 MUTASYON — bir dilden cümle/blok düşerse lock-step KIRILIR', () => {
    // (a) TR'den bir madde tamamen silinsin.
    const trEksikBlok = govde(trHtml).replace(/<div class="no">[\s\S]*?<\/div>/, '');
    expect(iskelet(trEksikBlok)).not.toEqual(iskelet(govde(enHtml)));

    // (b) Daha sinsi: blok duruyor ama İÇİNDEN bir cümle düşüyor. Blok
    //     sayımı bunu görmez — cümle sayımı görür. Kapının cümle katmanı
    //     olmasaydı bu mutasyon SAĞ KALIRDI.
    const trEksikCumle = govde(trHtml).replace(
      'Borsa değil. Yatırma yok',
      'Yatırma yok',
    );
    expect(trEksikCumle).not.toEqual(govde(trHtml));
    expect(iskelet(trEksikCumle)).not.toEqual(iskelet(govde(enHtml)));
  });

  // ── 4. İDDİALAR KOD-KANITLI ───────────────────────────────────────────────
  it('🔴 "Sanal $ (P1X) satılmaz" iddiası KODDAN doğrulanıyor (TIER_GRANTS)', () => {
    // `tests/subscription/p1x-never-sold.test.ts` bu kuralı ZATEN koruyor;
    // buradaki iddia onun tekrarı değil, sayfayla arasındaki BAĞ: kural bir
    // gün gevşerse, gevşediğini SAYFANIN yalana dönüştüğü yerde de görelim.
    const kademeler = Object.entries(TIER_GRANTS);
    expect(kademeler.length).toBe(4); // anti-vakum
    for (const [kademe, paket] of kademeler) {
      expect([kademe, 'first', paket.firstGrant.p1x]).toEqual([kademe, 'first', '0']);
      expect([kademe, 'monthly', paket.monthly.p1x]).toEqual([kademe, 'monthly', '0']);
    }
    expect(enMetin).toMatch(/never sold/i);
    expect(trMetin).toMatch(/satılmaz/i);
  });

  it('🔴 "sıralama satın alınamaz" iddiası KODDAN doğrulanıyor (çiğ dokunuş)', () => {
    // SEMBOLLE çapalanıyor, satır numarasıyla değil: sıralama skoru dokunuş
    // başına BİR artıyor — item/abonelik çarpanı yok, dolayısıyla tahta
    // satın alınamaz. Bu sembol kayarsa sayfanın iddiası kanıtsız kalır.
    const kaynak = fs.readFileSync(
      path.resolve(__dirname, '../../src/features/lfa/lfa.redis.ts'),
      'utf8',
    );
    expect(kaynak).toContain('scoreBN += 1n');
    expect(enMetin).toMatch(/raw taps/i);
    expect(enMetin).toMatch(/cannot be purchased/i);
    expect(trMetin).toMatch(/çiğ dokunuş/i);
    expect(trMetin).toMatch(/satın alınamaz/i);
  });

  // ── 5. TR DALI GERÇEKTEN TR ───────────────────────────────────────────────
  it('TR sayfası EN compliance cümlelerini TAŞIMAZ (karışık dil yüzeyi yok)', () => {
    // Karışık dil, submission risk sınıfı (`TermsOfUseSheet` emsali).
    expect(trMetin).not.toMatch(/no deposits/i);
    expect(trMetin).not.toMatch(/The honest part\./);
    expect(enMetin).not.toMatch(/Yatırma yok/i);
  });
});
