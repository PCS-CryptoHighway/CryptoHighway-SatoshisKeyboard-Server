import fs from 'fs';
import path from 'path';
import { sanalDolarMetni } from '../../src/features/sk-cekirdek/para.rules';
import { kampanyaAciklamasi, tekGunlukOdul } from '../../src/features/reward/campaign/kampanya-metni';
import { KAMPANYA_METINLERI } from '../../src/content/odul-kampanya/odul-kampanya.icerik';
import { odulOzeti, odulOzetiYerel } from '../../src/features/leaderboard/reward/odul-ozeti';
import { engelMetni } from '../../src/features/sk-forge/engel.rules';

/**
 * P1X ADI OYUNCUYA GİDEN DİZEDE YOK (2026-10-02 · iOS K1–K4 bulgusu).
 *
 * ═══ NİYE VAR ════════════════════════════════════════════════════════════
 * Rewards kartı sunucudan *"Ten P1X a day for your first seven days."*
 * okuyordu. Kural (plan §0.3 · h.34 KESİN): 100 P1X = 1 $ ve P1X adı
 * oyuncuya görünmez; para çipleri "virtual $". iOS aynı sınıfı kendi
 * dizelerinde süpürdü (C8-P1X, `tools/i18n/p1x_ad_guard.py`); sunucunun
 * oyuncuya yolladığı dizeler o süpürmenin dışındaydı.
 *
 * ═══ ROL KURALI (iOS C8-P1X ile aynı) ═══════════════════════════════════
 *   R1 ad (cümle) → EN "virtual $" · TR "sanal $"
 *   R2 kısa etiket → "$"
 *   R3 metindeki sayı ÷100, `$` önekli, `sanalDolarMetni(p1x, dil)` — her dil
 *      kendi kuralıyla (KARAR 52; vektörler `sanal-dolar-bicimi.test.ts`)
 *
 * ═══ YASA ════════════════════════════════════════════════════════════════
 * Y1 · İÇERİK JSON — `src/content/sk/{info,info-tr,i18n,train}` değerlerinde P1X yok
 *      (`train` = Train ders JSON'u, metin oyuncuya gider; Server-T 2026-10-02)
 *      (iç alanlar `kararRef`·`kaynak`·`urun` ve ISTISNALAR hariç).
 * Y2 · TS OYUNCU ALANLARI — oyuncuya giden alanların (`enMetin`, `sablonEN`,
 *      `sartEN`, `ornekEN`, …) literal değerlerinde P1X yok; tohum ve içerik
 *      dosyalarında `description` da oyuncu alanıdır (DB'den karta gider).
 * Y3 · HATA MESAJI — `new HttpError(…)` gövdesindeki dizelerde P1X yok
 *      (hata kodu `P1X_PRICE_NOT_INTEGER` bir koddur, dize değil).
 * Y4 · KURULAN METİN — kampanya açıklaması, ödül özeti ve biçimleyici
 *      çıktılarında P1X yok ve sayı ÷100 (uydurma yok).
 * Y5 · İSTİSNA LİSTESİ YALNIZ DARALIR — listedeki her dosya hâlâ P1X taşır;
 *      taşımıyorsa istisna bayattır ve silinir.
 * Y6 · VAKUM (10-02 ölçümü: 818 dosya · 1189 alan · 952 hata · 4991 JSON) — tarama en az `EN_AZ_TS` dosya, `EN_AZ_ALAN` oyuncu alanı,
 *      `EN_AZ_HATA` hata çağrısı ve `EN_AZ_JSON` JSON değeri görmeden yeşil
 *      diyemez.
 *
 * İç dize (defter `description`, log, gerekçe/not alanı, kod adı, enum)
 * oyuncuya gitmez ve bu nöbetin konusu değildir.
 */

const KOK = path.resolve(__dirname, '../..');
const SRC = path.join(KOK, 'src');

/** `P1X` sözcüğü — `p1xBalance`, `P1X_PER_DOLAR`, `P1XEL`, `wealth-p1x-1m` sayılmaz. */
const P1X = /(?<![A-Za-z0-9_-])p1x(?![A-Za-z0-9_-])/i;

const OYUNCU_ALANLARI = [
  'enMetin', 'trMetin', 'sablonEN', 'sablonTR', 'uyuyanEN', 'uyuyanTR',
  'sartEN', 'sartTR', 'kilitEN', 'kilitTR', 'ornekEN', 'ornekTR',
  'tabelaEn', 'tabelaTr', 'title', 'subtitle', 'body', 'label', 'message',
  'aciklama', 'baslik', 'nedir', 'nasil', 'prototip', 'dengeler',
];
/** `description` yalnız bu köklerde oyuncu alanıdır (tohum → DB → ekran). */
const DESCRIPTION_KOKLERI = ['src/seed/', 'src/content/'];

const JSON_KOKLERI = ['src/content/sk/info', 'src/content/sk/info-tr', 'src/content/sk/i18n', 'src/content/sk/train'];
const JSON_IC_ALANLAR = new Set(['kararRef', 'kaynak', 'urun']);

/**
 * Bilinen, kapsam dışı P1X — her biri gerekçeli ve kendiliğinden kapanır.
 * `dosya` P1X taşımayı bırakırsa Y5 kırmızı: satır silinir (liste yalnız daralır).
 */
const ISTISNALAR: ReadonlyArray<{ dosya: string; neden: string; kapanis: string }> = [
  {
    dosya: 'src/features/app/legal.route.ts',
    neden: 'hukuki metin (Kullanım Koşulları EN/TR) — hukuki metin Reader’da',
    kapanis: 'Reader hukuki metni onaylayınca',
  },
  {
    dosya: 'src/features/app/landing.route.ts',
    neden: 'site görseli `p1x.jpg` alt metni; görselin kendisi P1X yazıyor, alt metin görseli anlatır',
    kapanis: 'görsel sanal $ diliyle yeniden üretilince',
  },
  {
    dosya: 'src/content/sk/i18n/en/birim.json',
    // 2026-10-02 ölçüldü: anahtar ÇAĞRILIYOR — iOS `SeferView.swift` toplam satırı
    // `SKParaCipi(birim: .p1x)` ile P1X adedine "P1X" soneki basar (Sefer ekranı,
    // `MainFlowRouter` `.sefer`). RN/web/Server kodu çağırmaz. Değer burada tek
    // başına `$`a çevrilemez: sayı P1X adedidir (÷100 değil) ve `i18n-tohum-ayna`
    // A4 değeri iOS ile bayt bayt eşit ister.
    neden: '`sk.birim.p1x` iOS aynası; iOS Sefer toplam satırı (`SeferView` `SKParaCipi(.p1x)`) hâlâ çağırıyor — sayı P1X adedi, sonek tek başına değişirse yanlış tutar okunur',
    kapanis: 'iOS P1X → sanal $ çipi Sefer satırını `.dolar` + ÷100’e geçirince, iOS anahtarıyla aynı dalgada',
  },
  {
    dosya: 'src/content/sk/i18n/tr/birim.json',
    neden: '`sk.birim.p1x` iOS aynası (TR); EN satırıyla aynı çağıran (iOS Sefer toplam satırı)',
    kapanis: 'iOS P1X → sanal $ çipi Sefer satırını `.dolar` + ÷100’e geçirince, iOS anahtarıyla aynı dalgada',
  },
  {
    dosya: 'src/features/app/disclaimer.config.ts',
    neden: '`currencySymbol`/`currencyName` iOS’ta hiçbir yüzey okumuyor (DisclaimerViewModel notu) ve disclaimer aynası iOS fallback’iyle eşit olmalı',
    kapanis: 'iOS fallback ile aynı dalgada değişince',
  },
];

const EN_AZ_TS = 600;
const EN_AZ_ALAN = 900;
const EN_AZ_HATA = 700;
const EN_AZ_JSON = 4000;

const goreli = (p: string) => path.relative(KOK, p).split(path.sep).join('/');
const istisnaMi = (p: string) => ISTISNALAR.some(i => i.dosya === goreli(p));

function dosyalar(dizin: string, uzanti: string): string[] {
  const out: string[] = [];
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    if (fs.statSync(tam).isDirectory()) out.push(...dosyalar(tam, uzanti));
    else if (ad.endsWith(uzanti)) out.push(tam);
  }
  return out;
}

/** Yorumları siler, satır sayısını korur (yorum kodu taklit eder). */
function yorumsuz(s: string): string {
  let out = '';
  let i = 0;
  let tirnak: string | null = null;
  while (i < s.length) {
    const c = s[i];
    if (tirnak) {
      out += c;
      if (c === '\\') { out += s[i + 1] ?? ''; i += 2; continue; }
      if (c === tirnak) tirnak = null;
      i++;
      continue;
    }
    if (c === '/' && s[i + 1] === '/') {
      while (i < s.length && s[i] !== '\n') i++;
      continue;
    }
    if (c === '/' && s[i + 1] === '*') {
      const son = s.indexOf('*/', i + 2);
      const parca = s.slice(i, son < 0 ? s.length : son + 2);
      out += parca.replace(/[^\n]/g, ' ');
      i += parca.length;
      continue;
    }
    if (c === '"' || c === "'" || c === '`') tirnak = c;
    out += c;
    i++;
  }
  return out;
}

const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;

/** Literalin ait olduğu anahtar: geriye doğru `+`, boşluk ve önceki literaller atlanır. */
function anahtari(kod: string, bas: number): string | null {
  let i = bas - 1;
  for (;;) {
    while (i >= 0 && /[\s+(]/.test(kod[i])) i--;
    const c = kod[i];
    if (c === "'" || c === '"' || c === '`') {
      let j = i - 1;
      while (j >= 0 && !(kod[j] === c && kod[j - 1] !== '\\')) j--;
      i = j - 1;
      continue;
    }
    break;
  }
  if (kod[i] !== ':') return null;
  const m = /([A-Za-z_$][\w$]*)\s*$/.exec(kod.slice(Math.max(0, i - 80), i));
  return m ? m[1] : null;
}

/** `new HttpError(` çağrısının argüman gövdesi (parantez dengesiyle). */
function hataGovdeleri(kod: string): string[] {
  const out: string[] = [];
  let k = kod.indexOf('new HttpError(');
  while (k >= 0) {
    let i = k + 'new HttpError('.length;
    let derinlik = 1;
    let tirnak: string | null = null;
    while (i < kod.length && derinlik > 0) {
      const c = kod[i];
      if (tirnak) {
        if (c === '\\') { i += 2; continue; }
        if (c === tirnak) tirnak = null;
      } else if (c === '"' || c === "'" || c === '`') tirnak = c;
      else if (c === '(') derinlik++;
      else if (c === ')') derinlik--;
      i++;
    }
    out.push(kod.slice(k, i));
    k = kod.indexOf('new HttpError(', i);
  }
  return out;
}

function jsonDegerleri(v: unknown, yol: string, out: Array<[string, string]>): void {
  if (typeof v === 'string') out.push([yol, v]);
  else if (Array.isArray(v)) v.forEach((x, i) => jsonDegerleri(x, `${yol}[${i}]`, out));
  else if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) {
      if (JSON_IC_ALANLAR.has(k)) continue;
      jsonDegerleri(x, `${yol}.${k}`, out);
    }
  }
}

describe('P1X ADI OYUNCUYA GİDEN DİZEDE YOK', () => {
  const tsDosyalari = dosyalar(SRC, '.ts');
  let alanSayisi = 0;
  let hataSayisi = 0;
  let jsonSayisi = 0;
  const ihlal: string[] = [];

  beforeAll(() => {
    for (const dosya of tsDosyalari) {
      if (istisnaMi(dosya)) continue;
      const g = goreli(dosya);
      const kod = yorumsuz(fs.readFileSync(dosya, 'utf-8'));
      const descriptionOyuncu = DESCRIPTION_KOKLERI.some(k => g.startsWith(k));
      for (const m of kod.matchAll(LITERAL)) {
        const anahtar = anahtari(kod, m.index ?? 0);
        if (!anahtar) continue;
        const oyuncu = OYUNCU_ALANLARI.includes(anahtar) || (descriptionOyuncu && anahtar === 'description');
        if (!oyuncu) continue;
        alanSayisi++;
        if (P1X.test(m[0])) {
          const satir = kod.slice(0, m.index).split('\n').length;
          ihlal.push(`Y2 ${g}:${satir} ${anahtar}: ${m[0].slice(0, 100)}`);
        }
      }
      for (const govde of hataGovdeleri(kod)) {
        hataSayisi++;
        for (const m of govde.matchAll(LITERAL)) {
          if (P1X.test(m[0])) ihlal.push(`Y3 ${g} HttpError: ${m[0].slice(0, 100)}`);
        }
      }
    }
    for (const kok of JSON_KOKLERI) {
      for (const dosya of dosyalar(path.join(KOK, kok), '.json')) {
        if (istisnaMi(dosya)) continue;
        const degerler: Array<[string, string]> = [];
        jsonDegerleri(JSON.parse(fs.readFileSync(dosya, 'utf-8')), '', degerler);
        jsonSayisi += degerler.length;
        for (const [yol, v] of degerler) {
          if (P1X.test(v)) ihlal.push(`Y1 ${goreli(dosya)} ${yol}: ${v.slice(0, 100)}`);
        }
      }
    }
  });

  it('Y1–Y3 · oyuncuya giden dizede P1X sıfır', () => {
    expect(ihlal).toEqual([]);
  });

  it('Y6 · VAKUM — tarama gerçekten bir şey gördü', () => {
    expect({ ts: tsDosyalari.length >= EN_AZ_TS, alan: alanSayisi >= EN_AZ_ALAN, hata: hataSayisi >= EN_AZ_HATA, json: jsonSayisi >= EN_AZ_JSON })
      .toEqual({ ts: true, alan: true, hata: true, json: true });
  });

  it('Y5 · istisna listesi yalnız daralır — her istisna hâlâ P1X taşıyor', () => {
    // Yalnız DİZE DEĞERİ sayılır: JSON anahtarı (`"p1x"`) ve yorum dize değildir.
    const dizeler = (tam: string): string[] => {
      const ham = fs.readFileSync(tam, 'utf-8');
      if (tam.endsWith('.json')) {
        const out: Array<[string, string]> = [];
        jsonDegerleri(JSON.parse(ham), '', out);
        return out.map(([, v]) => v);
      }
      return [...yorumsuz(ham).matchAll(LITERAL)].map(m => m[0]);
    };
    const bayat = ISTISNALAR.filter(i => {
      const tam = path.join(KOK, i.dosya);
      return !fs.existsSync(tam) || !dizeler(tam).some(v => P1X.test(v));
    }).map(i => i.dosya);
    expect(bayat).toEqual([]);
  });

  it('Y2 öz-sınav · tarayıcı oyuncu alanını ve birleştirilmiş dizeyi yakalar, yorumu ve iç alanı geçer', () => {
    const ornek = yorumsuz([
      "const a = { enMetin: 'Earn ' +",
      "  'ten P1X', gerekce: 'P1X iç not',",
      "  // sablonEN: 'P1X yorumda',",
      "  description: `defter ${x} P1X` };",
    ].join('\n'));
    const yakalanan: string[] = [];
    for (const m of ornek.matchAll(LITERAL)) {
      const anahtar = anahtari(ornek, m.index ?? 0);
      if (anahtar && OYUNCU_ALANLARI.includes(anahtar) && P1X.test(m[0])) yakalanan.push(anahtar);
    }
    expect(yakalanan).toEqual(['enMetin']);
    expect(hataGovdeleri("throw new HttpError(400, `Min ${f(1)} P1X`, { a: 1 }, 'P1X_KOD');")).toHaveLength(1);
  });
});

describe('Y4 · KURULAN METİN — P1X yok, sayı ÷100', () => {
  it('sanalDolarMetni: EN = iOS SKSanalDolar.metin · TR CLDR (KARAR 52)', () => {
    expect(sanalDolarMetni(10, 'en')).toBe('$0.10');
    expect(sanalDolarMetni(70, 'en')).toBe('$0.70');
    expect(sanalDolarMetni(500, 'en')).toBe('$5.00');
    expect(sanalDolarMetni(1_000_000, 'en')).toBe('$10,000.00');
    expect(sanalDolarMetni(2_000_000_000, 'en')).toBe('$20,000,000.00');
    expect(sanalDolarMetni(-75, 'en')).toBe('-$0.75');
    expect(sanalDolarMetni(0, 'en')).toBe('$0.00');
    expect(sanalDolarMetni(Number.NaN, 'en')).toBe('—');
    expect(sanalDolarMetni(10, 'tr')).toBe('$0,10');
    expect(sanalDolarMetni(1_000_000, 'tr')).toBe('$10.000,00');
    expect(sanalDolarMetni(2_000_000_000, 'tr')).toBe('$20.000.000,00');
    expect(sanalDolarMetni(-75, 'tr')).toBe('-$0,75');
    expect(sanalDolarMetni(0, 'tr')).toBe('$0,00');
    expect(sanalDolarMetni(Number.NaN, 'tr')).toBe('—');
  });

  it('kampanya açıklaması: günlük 10 P1X × 7 gün → "$0.10 … 7 days", P1X yok', () => {
    const en = kampanyaAciklamasi('reward-campaign-new-user-daily', 'en', { gunlukP1x: 10, gun: 7 });
    expect(en).toBe('$0.10 a day in virtual $ for your first 7 days. Earned by coming back — there is nothing to buy here.');
    expect(en).not.toMatch(P1X);
  });

  it('TR onaylı (KARAR 23 · ayrı tur 2026-10-02; KARAR 52 g biçimi): TR okur, "sanal $X", tek $', () => {
    const metin = KAMPANYA_METINLERI['reward-campaign-new-user-daily'];
    expect(metin.tr.durum).toBe('onayli');
    expect(metin.tr.aciklama).not.toMatch(P1X);
    const tr = kampanyaAciklamasi('reward-campaign-new-user-daily', 'tr', { gunlukP1x: 10, gun: 7 });
    expect(tr).toBe('İlk 7 gün boyunca her gün sanal $0,10. Geri gelerek kazanılır — burada satın alınacak bir şey yok.');
    expect(tr?.match(/\$/g)?.length).toBe(1);
  });

  it('her kayıtlı kampanya metninde P1X yok (EN + TR)', () => {
    for (const [id, m] of Object.entries(KAMPANYA_METINLERI)) {
      expect(`${id}:${P1X.test(m.en.aciklama) || P1X.test(m.tr.aciklama)}`).toBe(`${id}:false`);
    }
  });

  it('sayı uydurulmaz: kayıt yok / geçersiz sayı / tek olmayan günlük ödül → null', () => {
    expect(kampanyaAciklamasi('baska-kampanya', 'en', { gunlukP1x: 10, gun: 7 })).toBeNull();
    expect(kampanyaAciklamasi('reward-campaign-new-user-daily', 'en', { gunlukP1x: 0, gun: 7 })).toBeNull();
    expect(kampanyaAciklamasi('reward-campaign-new-user-daily', 'en', { gunlukP1x: 10, gun: 0 })).toBeNull();
    expect(tekGunlukOdul([10, 10, 10])).toBe(10);
    expect(tekGunlukOdul(['10.00', '10'])).toBe(10);
    expect(tekGunlukOdul([10, 20])).toBeNull();
    expect(tekGunlukOdul([])).toBeNull();
  });

  it('ödül özeti (bildirim gövdesi): P1X/PCS tutarı sanal $', () => {
    expect(odulOzeti([{ type: 'P1X', amount: 250 }], 'en')).toBe('$2.50');
    expect(odulOzeti([{ type: 'PCS', amount: 1_000_000 }], 'en')).toBe('$10,000.00');
    expect(odulOzeti([{ type: 'PCS', amount: 1_000_000 }], 'tr')).toBe('$10.000,00');
    expect(odulOzeti([{ type: 'P1X' }], 'en')).toBe('? virtual $');
    expect(odulOzeti([{ type: 'P1X' }], 'tr')).toBe('? sanal $');
    // Bildirim yuvası iki dili taşır; cihaz kendi dilini okur.
    expect(odulOzetiYerel([{ type: 'P1X', amount: 1_000_000 }])).toEqual({ 'tr-TR': '$10.000,00', 'en-US': '$10,000.00' });
  });

  it('forge engeli NO_FUNDS: tutar dilin kuralıyla, TR birim bir kez (KARAR 52 g)', () => {
    const m = engelMetni({ kod: 'NO_FUNDS', usd: 10_000 });
    expect(m.en).toBe('This step needs $10,000.00 in virtual dollars.');
    expect(m.tr).toBe('Bu adım sanal $10.000,00 ister.');
    expect(m.tr.match(/\$/g)?.length).toBe(1);
  });

  it('tohum açıklamayı içerik kaynağından kurar (P1X literali yok)', () => {
    const tohum = fs.readFileSync(path.join(SRC, 'seed/start.ts'), 'utf-8');
    expect(tohum).toMatch(/description:\s*kampanyaAciklamasi\('reward-campaign-new-user-daily', 'en', \{ gunlukP1x: 10, gun: 7 \}\)/);
  });
});
