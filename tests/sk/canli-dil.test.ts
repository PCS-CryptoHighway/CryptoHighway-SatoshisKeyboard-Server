/**
 * CANLI DİL NÖBETİ (Reader 2026-10-06, plan §0.3 "Canlı dil")
 *
 * Reader aynen: *"Live Data - Virtual $ yazacaktı, bayat fiyat ne dostum
 * simülasyondan daha iğrenç bir kelime · canlı ve gerçek dünyada olduklarını
 * hissetmeleri gerekiyor · zaten gerçekte de bayat değiliz ki canlı ve
 * virtual'ız."*
 *
 * Oyuncuya giden Server metninde "simulated / simülasyon / simüle / demo /
 * stale / bayat / replayed price" kalmaz; ne olduğu söylenir: **Live Data ·
 * Virtual $** / TR **Canlı veri · Sanal $**. "asla X değil" inkâr cümlesi de
 * kurulmaz (o kelimeyi yine oyuncuya okutur).
 *
 * Kalan, BİLEREK: oyun mekaniğini anlatan "replayed from your inputs"
 * (sunucu girdiyi yeniden oynatıp doğrular; fiyat inkârı değil) — desen
 * yalnız "replayed price"ı yakalar.
 *
 * İstisnalar (aşağıda tek tek, gerekçeli):
 *  · (2026-10-07: `legal.route.ts` istisnası KALKTI — Terms/Privacy de canlı
 *    dilde; nöbet onu da tarar. Apple'ın yaş kategorisi adı "Simulated
 *    Gambling" cümlede anılırsa Apple'ın adıdır — bugün metinde geçmiyor.)
 *  · `magaza-dili.ts` — mağaza metni DENETÇİSİNİN sözlüğü ("simulat" bir
 *    çerçeve işaretidir), oyuncuya giden metin değil.
 *  · kaynak izi `kayit.json` iç alanları (kanit · olgu · kullanim …) — yük
 *    alan alan kurulur, oyuncuya gitmez; nöbet OYUNCU YÜKÜNÜ tarar.
 *  · ⓘ `urun` · `kararRef` — inşaatçı notu, iOS okumaz (`SKBilgiKatalog.swift`
 *    "İNŞAATÇI NOTLARI OYUNCUYA GÖSTERİLMEZ"); ⓘ dosyaları prototipten
 *    `tools/sk-icerik/cikar.mjs` ile ÜRETİLİR (İ1 TAZELİK kapısı), elle
 *    düzeltilmez — `launch.graduation.urun` · `manip.page.urun` "simulated"
 *    taşır, kaynağı kilitli prototip.
 *  · `marka/sozluk.json` `hakkinda` — motorun kendi açıklaması.
 */
import fs from 'fs';
import path from 'path';

import { NOTIFICATION_TEMPLATES } from '../../src/seed/notification-templates.data';
import { DEFAULT_DISCLAIMERS, DEFAULT_DISCLAIMERS_TR } from '../../src/features/app/disclaimer.config';
import { oyuncuYuku } from '../../src/features/sk/kaynak-izi.service';
import { PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR } from '../../src/features/app/legal.route';

// TR büyük harf ayrıca yazılır: JS `/i` "İ"yi "i"ye katlamaz — `/simüle/i`
// "SİMÜLE"yi KAÇIRIYORDU (2026-10-07, Şartlar TR başlığı "SİMÜLE OYUN" ölçüldü).
const YASAK =
  /simulat|simülasyon|simulasyon|simüle|\bsimule|SİMÜL|SIMÜL|\bdemo\b|\bstale\b|bayat|BAYAT|replayed price|tekrar oynatılmış/i;

const KOK = path.join(__dirname, '../../src');

type Bulgu = [string, string];

function dizeleriTara(o: unknown, yol: string, out: Bulgu[], atla: (yol: string) => boolean): void {
  if (atla(yol)) return;
  if (typeof o === 'string') {
    if (YASAK.test(o)) out.push([yol, o.slice(0, 160)]);
  } else if (Array.isArray(o)) {
    o.forEach((v, i) => dizeleriTara(v, `${yol}[${i}]`, out, atla));
  } else if (o && typeof o === 'object') {
    for (const [k, v] of Object.entries(o)) dizeleriTara(v, `${yol}.${k}`, out, atla);
  }
}

function jsonDosyalari(dizin: string): string[] {
  const out: string[] = [];
  for (const ad of fs.readdirSync(dizin)) {
    const tam = path.join(dizin, ad);
    if (fs.statSync(tam).isDirectory()) out.push(...jsonDosyalari(tam));
    else if (ad.endsWith('.json')) out.push(tam);
  }
  return out;
}

/** Yorumlar ayıklanır: kodun kendi notu oyuncuya gitmez, dize gider. */
const yorumsuz = (metin: string) =>
  metin.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('Canlı dil — oyuncuya giden Server metninde simulated/simülasyon/simüle/demo/stale/bayat yok', () => {
  it('bildirim şablonları: başlık + gövde, iki dil; altı işlem şablonu canlı dille biter', () => {
    const bulgu: Bulgu[] = [];
    for (const t of NOTIFICATION_TEMPLATES) dizeleriTara(t, t.key, bulgu, () => false);
    expect(bulgu).toEqual([]);
    const ISLEM = ['trade_tp_hit', 'trade_sl_hit', 'trade_order_filled', 'trade_position_opened', 'trade_position_closed', 'sk_liquidation_close'];
    const islem = NOTIFICATION_TEMPLATES.filter(t => ISLEM.includes(t.key));
    expect(islem.map(t => t.key).sort()).toEqual([...ISLEM].sort());
    for (const v of islem.flatMap(t => t.variants)) {
      expect(v.body.endsWith(v.locale === 'tr-TR' ? 'Canlı veri · Sanal $.' : 'Live Data · Virtual $.')).toBe(true);
    }
  });

  it('feragat (GET /app-disclaimer varsayılanı): iki dil, inkâr cümlesi yok', () => {
    const bulgu: Bulgu[] = [];
    dizeleriTara(DEFAULT_DISCLAIMERS, 'en', bulgu, () => false);
    dizeleriTara(DEFAULT_DISCLAIMERS_TR, 'tr', bulgu, () => false);
    expect(bulgu).toEqual([]);
    expect(`${DEFAULT_DISCLAIMERS.firstLaunch.body}\n${DEFAULT_DISCLAIMERS_TR.firstLaunch.body}`).not.toMatch(
      /never a simulated|asla simüle/i,
    );
  });

  it('kaynak izi OYUNCU YÜKÜ (GET /sk/kaynak-izi) — balon, ölçüm, gerçek karşılık', () => {
    const bulgu: Bulgu[] = [];
    dizeleriTara(oyuncuYuku(), 'kaynak-izi', bulgu, () => false);
    expect(bulgu).toEqual([]);
  });

  it('içerik + tohum JSON (ⓘ EN/TR, i18n, marka, oyun tohumu) — her dize', () => {
    const IC_KAYIT = path.join(KOK, 'content/sk/kaynak-izi/kayit.json');
    const bulgu: Bulgu[] = [];
    const dosyalar = [...jsonDosyalari(path.join(KOK, 'content')), ...jsonDosyalari(path.join(KOK, 'seed'))];
    expect(dosyalar.length).toBeGreaterThan(50);
    for (const f of dosyalar) {
      if (f === IC_KAYIT) continue; // oyuncu yükü yukarıda taranır
      const ad = path.relative(KOK, f);
      dizeleriTara(JSON.parse(fs.readFileSync(f, 'utf8')), ad, bulgu, yol =>
        /\.(kararRef|urun)$/.test(yol) || (ad === 'content/sk/marka/sozluk.json' && yol.startsWith(`${ad}.hakkinda`)),
      );
    }
    expect(bulgu).toEqual([]);
  });

  it('oyuncu metni taşıyan kaynak dosyalar (landing · site · feragat · Gizlilik/Şartlar · tohum · TP/SL hata cümlesi) — yorumlar hariç', () => {
    const app = path.join(KOK, 'features/app');
    const DISARIDA = new Set(['magaza-dili.ts']);
    const dosyalar = [
      ...fs.readdirSync(app).filter(f => f.endsWith('.ts') && !DISARIDA.has(f)).map(f => path.join(app, f)),
      ...fs.readdirSync(path.join(KOK, 'seed')).filter(f => f.endsWith('.ts')).map(f => path.join(KOK, 'seed', f)),
      path.join(KOK, 'features/leverage/activeMission/tp-sl.band.ts'),
    ];
    const bulgu: Bulgu[] = [];
    for (const f of dosyalar) {
      yorumsuz(fs.readFileSync(f, 'utf8'))
        .split('\n')
        .forEach((satir, i) => {
          if (YASAK.test(satir)) bulgu.push([`${path.relative(KOK, f)}:~${i + 1}`, satir.trim().slice(0, 160)]);
        });
    }
    expect(bulgu).toEqual([]);
  });

  it('Gizlilik + Şartlar (legal.route.ts) dört bölüm dizisi, iki dil — istisnasız', () => {
    const bulgu: Bulgu[] = [];
    for (const [ad, dizi] of Object.entries({ PRIVACY_EN, PRIVACY_TR, TERMS_EN, TERMS_TR })) {
      dizeleriTara(dizi, ad, bulgu, () => false);
    }
    expect(bulgu).toEqual([]);
    expect(PRIVACY_EN.length + PRIVACY_TR.length + TERMS_EN.length + TERMS_TR.length).toBeGreaterThan(40);
  });
});

/* ═══ ROL KURALI: SLOGAN ve "CANLI VERİ · SANAL $" TEK BİÇİM (orkestra 2026-10-06) ═══
 * Plan §0.3 satır 31: logo sloganı "Live Data · Virtual Money · Real Discipline";
 * TR karşılığı depoda yoktu → "Canlı Veri · Sanal Para · Gerçek Disiplin".
 * Slogan parçası ("real discipline" · "virtual money ·" ve TR'leri) geçen her
 * oyuncu dizesi kanonik sloganı BİREBİR taşır. Para çipi rolü EN "Live Data ·
 * Virtual $", TR "Canlı veri · Sanal $" (`info-tr/landing.icerik.tr.json:7`);
 * büyük harfli çip biçimi (LIVE DATA · VIRTUAL $ / CANLI VERİ · SANAL $) dışında
 * başka büyük/küçük harf karışımı yok — feragat başlığı dahil. */
const SLOGAN = { en: 'Live Data · Virtual Money · Real Discipline', tr: 'Canlı Veri · Sanal Para · Gerçek Disiplin' };
const SLOGAN_PARCASI = /real discipline|gerçek disiplin|virtual money ·|sanal para ·/i;
const CIP_EN = /live data · virtual \$/gi;
const CIP_TR = /canl[ıiIİ] ver[iİI] · sanal \$/giu;
const CIP_IZINLI = new Set(['Live Data · Virtual $', 'LIVE DATA · VIRTUAL $', 'Canlı veri · Sanal $', 'CANLI VERİ · SANAL $']);

function hepsiniTopla(o: unknown, yol: string, out: Bulgu[], atla: (yol: string) => boolean): void {
  if (atla(yol)) return;
  if (typeof o === 'string') out.push([yol, o]);
  else if (Array.isArray(o)) o.forEach((v, i) => hepsiniTopla(v, `${yol}[${i}]`, out, atla));
  else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) hepsiniTopla(v, `${yol}.${k}`, out, atla);
}

/** Yukarıdaki tarama ile aynı yüzeyler: şablon · feragat · kaynak izi yükü · JSON · kaynak dizeleri. */
function oyuncuDizeleri(): Bulgu[] {
  const out: Bulgu[] = [];
  const hic = () => false;
  for (const t of NOTIFICATION_TEMPLATES) hepsiniTopla(t, t.key, out, hic);
  hepsiniTopla(DEFAULT_DISCLAIMERS, 'disclaimer.en', out, hic);
  hepsiniTopla(DEFAULT_DISCLAIMERS_TR, 'disclaimer.tr', out, hic);
  hepsiniTopla(oyuncuYuku(), 'kaynak-izi', out, hic);
  const IC_KAYIT = path.join(KOK, 'content/sk/kaynak-izi/kayit.json');
  for (const f of [...jsonDosyalari(path.join(KOK, 'content')), ...jsonDosyalari(path.join(KOK, 'seed'))]) {
    if (f === IC_KAYIT) continue;
    const ad = path.relative(KOK, f);
    hepsiniTopla(JSON.parse(fs.readFileSync(f, 'utf8')), ad, out, yol =>
      /\.(kararRef|urun)$/.test(yol) || (ad === 'content/sk/marka/sozluk.json' && yol.startsWith(`${ad}.hakkinda`)),
    );
  }
  const app = path.join(KOK, 'features/app');
  const DISARIDA = new Set(['magaza-dili.ts']);
  const kaynaklar = [
    ...fs.readdirSync(app).filter(f => f.endsWith('.ts') && !DISARIDA.has(f)).map(f => path.join(app, f)),
    ...fs.readdirSync(path.join(KOK, 'seed')).filter(f => f.endsWith('.ts')).map(f => path.join(KOK, 'seed', f)),
    path.join(KOK, 'features/leverage/activeMission/tp-sl.band.ts'),
  ];
  for (const f of kaynaklar) {
    yorumsuz(fs.readFileSync(f, 'utf8'))
      .split('\n')
      .forEach((satir, i) => out.push([`${path.relative(KOK, f)}:~${i + 1}`, satir]));
  }
  return out;
}

describe('Canlı dil — rol kuralı: slogan kanonik, çip tek biçim', () => {
  const dizeler = oyuncuDizeleri();

  it('slogan parçası geçen her dize kanonik sloganı birebir taşır (EN + TR)', () => {
    const bulgu = dizeler
      .filter(([, s]) => SLOGAN_PARCASI.test(s) && !s.includes(SLOGAN.en) && !s.includes(SLOGAN.tr))
      .map(([y, s]): Bulgu => [y, s.trim().slice(0, 160)]);
    expect(bulgu).toEqual([]);
    // Kanonik slogan gerçekten oyuncuya gidiyor (landing başlığı + konum + MARKET açıklaması).
    expect(dizeler.filter(([, s]) => s.includes(SLOGAN.en)).length).toBeGreaterThanOrEqual(3);
    expect(dizeler.filter(([, s]) => s.includes(SLOGAN.tr)).length).toBeGreaterThanOrEqual(3);
  });

  it('"Live Data · Virtual $" / "Canlı veri · Sanal $" her yerde tek biçim (feragat başlığı dahil)', () => {
    const bulgu: Bulgu[] = [];
    for (const [y, s] of dizeler) {
      for (const m of [...s.matchAll(CIP_EN), ...s.matchAll(CIP_TR)]) {
        if (!CIP_IZINLI.has(m[0])) bulgu.push([y, m[0]]);
      }
    }
    expect(bulgu).toEqual([]);
    expect(DEFAULT_DISCLAIMERS_TR.firstLaunch.title).toBe('Canlı veri · Sanal $');
  });
});

/* ═══ ROL KURALI 2 (orkestra 2026-10-06, iOS dil-rol diliminin Server bulguları) ═══
 *  · Train çipleri TR: LESSONS / YOLLAR → DERSLER / PATİKALAR (KARAR 49; Train
 *    bölümü `train.json` zaten DERSLER · PATİKALAR).
 *  · KARAR 60: Daily Streak rolünün adı iki dilde Daily Streak (kısa STREAK);
 *    bu rolde TR'de "Günlük Seri" / "seri" 0. Başka anlamlar kalır: Arcade
 *    "Tur serileri" (round streaks) · "seri numarası" (serial number).
 *    Rol EN eşinden okunur: EN dizesi "streak" diyorsa (round streak hariç) TR
 *    eşi "seri" demez; EN "Daily Streak" diyorsa TR de "Daily Streak" (ya da büyük harf «DAILY STREAK») der.
 *  · SK eşyalarının TR açıklaması var (ad çevrilmez). */
const SK_KOK = path.join(KOK, 'content/sk');

/** TR harf kuralıyla küçült: JS'in `/i` bayrağı "İ"yi "i" saymaz, "SERİ" kaçardı. */
const trKucuk = (s: string): string => s.toLocaleLowerCase('tr');

function eslesikDizeler(en: unknown, tr: unknown, yol: string, out: Array<[string, string, string]>): void {
  if (typeof en === 'string' && typeof tr === 'string') out.push([yol, en, tr]);
  else if (Array.isArray(en) && Array.isArray(tr)) en.forEach((v, i) => eslesikDizeler(v, tr[i], `${yol}[${i}]`, out));
  else if (en && tr && typeof en === 'object' && typeof tr === 'object') {
    for (const [k, v] of Object.entries(en)) eslesikDizeler(v, (tr as Record<string, unknown>)[k], `${yol}.${k}`, out);
  }
}

function enTrCiftleri(): Array<[string, string, string]> {
  const out: Array<[string, string, string]> = [];
  for (const ad of fs.readdirSync(path.join(SK_KOK, 'info-tr'))) {
    const grup = ad.replace('.icerik.tr.json', '');
    const enYol = path.join(SK_KOK, 'info', `${grup}.icerik.json`);
    if (!fs.existsSync(enYol)) continue;
    eslesikDizeler(
      JSON.parse(fs.readFileSync(enYol, 'utf8')).sayfalar,
      JSON.parse(fs.readFileSync(path.join(SK_KOK, 'info-tr', ad), 'utf8')).sayfalar,
      `info-tr/${grup}`,
      out,
    );
  }
  for (const ad of fs.readdirSync(path.join(SK_KOK, 'i18n/tr'))) {
    const enYol = path.join(SK_KOK, 'i18n/en', ad);
    if (!fs.existsSync(enYol)) continue;
    eslesikDizeler(
      JSON.parse(fs.readFileSync(enYol, 'utf8')),
      JSON.parse(fs.readFileSync(path.join(SK_KOK, 'i18n/tr', ad), 'utf8')),
      `i18n/${ad}`,
      out,
    );
  }
  return out;
}

describe('Canlı dil — rol kuralı 2: Train çipleri TR · Daily Streak (KARAR 60) · SK eşya TR açıklaması', () => {
  const tr = (ad: string) => JSON.parse(fs.readFileSync(path.join(SK_KOK, 'i18n/tr', ad), 'utf8')) as Record<string, string>;

  it('Train çipleri TR: DERSLER · PATİKALAR · TRAIN · DERSLER; TR i18n\'de LESSONS / YOLLAR 0', () => {
    expect([tr('pil.json').lessons, tr('cip.json').lessons, tr('cekmece.json').lessons]).toEqual(['DERSLER', 'DERSLER', 'DERSLER']);
    expect([tr('cip.json').paths, tr('cekmece.json').paths]).toEqual(['PATİKALAR', 'PATİKALAR']);
    expect(tr('bolum.json')['train.lessons']).toBe('TRAIN · DERSLER');
    expect([tr('train.json')['bolum.dersler'], tr('train.json')['bolum.yollar']]).toEqual(['DERSLER', 'PATİKALAR']);
    const bulgu: Bulgu[] = [];
    for (const ad of fs.readdirSync(path.join(SK_KOK, 'i18n/tr'))) {
      for (const [k, v] of Object.entries(tr(ad))) if (/\bLESSONS\b|\bYOLLAR\b/.test(v)) bulgu.push([`${ad}:${k}`, v]);
    }
    expect(bulgu).toEqual([]);
  });

  it('Daily Streak rolü: TR "Günlük Seri" 0; EN "streak" diyen her TR eş "seri" demez; EN "Daily Streak" → TR "Daily Streak"', () => {
    const ciftler = enTrCiftleri();
    expect(ciftler.length).toBeGreaterThan(500);
    const bulgu: Bulgu[] = [];
    for (const [yol, en, trd] of ciftler) {
      if (/günlük seri/.test(trKucuk(trd))) bulgu.push([yol, trd]);
      const rol = /streak/i.test(en) && !/round streak/i.test(en);
      if (rol && /\bseri(?!\s*numara)/.test(trKucuk(trd))) bulgu.push([yol, trd]);
      // 2026-11-02: TR büyük harf biçimi «DAILY STREAK» de aynı ad (iOS TR yerel büyütmesi «DAİLY» yapmasın; kardeş `purchase.path.dayStreak`)
      if (/Daily Streak/.test(en) && !/Daily Streak|DAILY STREAK/.test(trd)) bulgu.push([yol, trd]);
    }
    // SK görev başlığı (quest ⓘ'si ile aynı görev) — TS'te duran TR metin.
    const ilerleme = fs.readFileSync(path.join(KOK, 'features/sk-ilerleme/ilerleme.metin.tr.ts'), 'utf8');
    for (const satir of yorumsuz(ilerleme).split('\n')) if (/günlük seri|\bseriyi\b/.test(trKucuk(satir))) bulgu.push(['ilerleme.metin.tr.ts', satir.trim()]);
    expect(bulgu.map(([y, s]) => [y, s.slice(0, 120)])).toEqual([]);
    // Başka anlamlar kalır (rol kuralı onları yemesin).
    const arcade = JSON.parse(fs.readFileSync(path.join(SK_KOK, 'info-tr/arcade.icerik.tr.json'), 'utf8')).sayfalar;
    expect(arcade['arcade.streak'].baslik).toBe('Tur serileri');
  });

  it('her SK eşyasının TR açıklaması var (content-translation ITEM_TR)', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'seed/sk-items.seed.ts'), 'utf8');
    const kodlar = [...kaynak.matchAll(/itemCode: '([A-Z0-9_]+)'/g)].map(m => m[1]);
    expect(kodlar).toEqual(expect.arrayContaining(['SK_KEYBOARD', 'SK_MASTER', 'SK_COSMETIC', 'H2O']));
    const ceviri = yorumsuz(fs.readFileSync(path.join(KOK, 'seed/content-translation.seed.ts'), 'utf8'));
    expect(kodlar.filter(k => !new RegExp(`\\n\\s+${k}:\\s`).test(ceviri))).toEqual([]);
    expect(kaynak).not.toMatch(/\bCraft\b/);
  });
});

/* ═══ ROL KURALI 3 (orkestra 2026-10-07 · DERSLER KARAR 64 + 65) ═══════════════
 *  · KARAR 64: CH 1.3 içerik defterlerinde Daily Streak sayacını, kesesini,
 *    kalkanını, tablosunu anlatan TR "seri" → Streak. Koşu serisi (CHAINS, EN
 *    "series") "seri" kalır; `neYapar` iç bağ metni oyuncuya çıkmaz, taranmaz.
 *    Kural EN eşinden okunur (aynı nesnede enX ↔ trX / xEn ↔ xTr / x ↔ xTR).
 *  · KARAR 64 (d): YASAK_ERTELEME genişler, eksilmez: "Streak dondur".
 *  · KARAR 65: günün tek LFA hedefi EN Daily Operation (kısa DAILY OP / Daily Op),
 *    TR Günlük Operasyon (GÜNLÜK OP); bu rolde TR "görev" ve EN "Daily Challenge"
 *    / "Daily Ops" 0. Görev şeridi TR GÜNLÜK GÖREVLER kalır ("görev" = quest). */
import * as GUN_DEFTERI from '../../src/content/gun-defteri/gun-defteri.icerik';
import * as PARALEL_KULVAR from '../../src/content/paralel-kulvar/paralel-kulvar.icerik';
import * as ASILI_TABELA from '../../src/content/asili-tabela/asili-tabela.icerik';
import * as DEFTER_KATALOGU from '../../src/features/defter/defter.katalogu';
import * as SEFER_ICERIK from '../../src/features/sefer/sefer.icerik';

const TR_ANAHTAR = /^tr[A-Z]|^tr$|Tr$|TR$/;
function enEsi(o: Record<string, unknown>, k: string): string | undefined {
  const adaylar = [k.replace(/^tr/, 'en'), k.replace(/Tr$/, 'En'), k.replace(/TR$/, 'EN'), k.replace(/Tr$/, ''), k.replace(/TR$/, '')];
  for (const a of adaylar) if (a !== k && typeof o[a] === 'string') return o[a] as string;
  return undefined;
}
function defterCiftleri(o: unknown, yol: string, out: Array<[string, string, string]>, gorulen = new Set<unknown>()): void {
  if (!o || typeof o !== 'object' || gorulen.has(o)) return;
  gorulen.add(o);
  if (Array.isArray(o)) { o.forEach((v, i) => defterCiftleri(v, `${yol}[${i}]`, out, gorulen)); return; }
  const r = o as Record<string, unknown>;
  for (const [k, v] of Object.entries(r)) {
    if (k === 'neYapar') continue; // iç bağ metni — oyuncuya çıkmaz (KARAR 64 d)
    if (typeof v === 'string' && TR_ANAHTAR.test(k)) {
      const en = enEsi(r, k);
      if (en !== undefined) out.push([`${yol}.${k}`, en, v]);
    } else defterCiftleri(v, `${yol}.${k}`, out, gorulen);
  }
}

describe('Canlı dil — rol kuralı 3: CH defterlerinde Streak (KARAR 64) · Daily Operation (KARAR 65)', () => {
  it('CH 1.3 içerik defterleri: EN "streak" diyen TR eş "seri" demez; CHAINS "series" seri kalır', () => {
    const ciftler: Array<[string, string, string]> = [];
    for (const [ad, mod] of Object.entries({ GUN_DEFTERI, PARALEL_KULVAR, ASILI_TABELA, DEFTER_KATALOGU, SEFER_ICERIK })) {
      for (const [ihr, deger] of Object.entries(mod)) defterCiftleri(deger, `${ad}.${ihr}`, ciftler);
    }
    expect(ciftler.length).toBeGreaterThan(100);
    const bulgu = ciftler
      .filter(([, en, tr]) => /streak/i.test(en) && /\bseri(?!\s*numara)/.test(trKucuk(tr)))
      .map(([y, , tr]) => [y, tr.slice(0, 120)]);
    expect(bulgu).toEqual([]);
    // Ayrı rol korunur: koşu serisi (EN series) TR'de "seri" kalır.
    expect(ciftler.some(([, en, tr]) => /\bseries\b/.test(en) && /Seriyi kırmadan/.test(tr))).toBe(true);
    // Sefer slot 1 kanalı STREAK (currentStreak) → TR Streak (KARAR 64 c).
    const slot1 = SEFER_ICERIK.SEFER_SLOTLARI.find(s => s.kod === 'SLOT_1')!;
    expect([slot1.kanal, slot1.acilisTr]).toEqual(['STREAK', "Streak'in ilk gününde açılır."]);
    // Streak kanalının EN cümlesi sayacı "chain" diye anmaz: CH'de chain zincir
    // sayacıdır (SLOT_3, kalibrasyon). Denetim 2026-10-08 (b).
    for (const s of SEFER_ICERIK.SEFER_SLOTLARI.filter(x => x.kanal === 'STREAK')) {
      expect([s.kod, /\bchains?\b/i.test(s.acilisEn), /\bstreak\b/i.test(s.acilisEn)]).toEqual([s.kod, false, true]);
    }
    expect(SEFER_ICERIK.SEFER_SLOTLARI.find(x => x.kod === 'SLOT_1')!.acilisEn).toBe('Open on the first day of your streak.');
    // Kısa ad STREAK iki dilde (KARAR 60): Sefer kırılım etiketi.
    expect([SEFER_ICERIK.SEFER_METINLERI.kirilimSeriEn, SEFER_ICERIK.SEFER_METINLERI.kirilimSeriTr]).toEqual(['STREAK', 'STREAK']);
  });

  it('YASAK_ERTELEME genişledi: "Streak dondur" + "Streak\'i dondur", eski "seri dondur" de kalır', () => {
    expect(GUN_DEFTERI.YASAK_ERTELEME).toEqual(expect.arrayContaining(['seri dondur', 'Streak dondur', "Streak'i dondur", 'streak freeze']));
  });

  it('Daily Operation: EN "Daily Challenge"/"Daily Ops" 0; EN "Daily Op" diyen TR eş Günlük Operasyon der, "görev" demez', () => {
    const ciftler = enTrCiftleri();
    const bulgu: Bulgu[] = [];
    for (const [yol, en, tr] of ciftler) {
      // Büyük/küçük harf bağımsız: çip ve çekmece "DAILY CHALLENGE" yazıyordu ve
      // ilk sürüm yalnız "Daily Challenge"ı arıyordu (2026-10-07, tur 6).
      if (/daily challenge|daily ops\b/i.test(en)) bulgu.push([yol, en]);
      if (/Günlük Görev(?!ler)|GÜNLÜK GÖREV(?!LER)|günlük meydan|GÜNLÜK MEYDAN/i.test(tr)) bulgu.push([yol, tr]);
      if (/Daily Op(eration)?\b|DAILY OP\b/.test(en)) {
        if (!/Günlük Operasyon|GÜNLÜK OP/.test(tr)) bulgu.push([yol, tr]);
        if (/görev/i.test(tr)) bulgu.push([yol, tr]);
      }
    }
    expect(bulgu.map(([y, s]) => [y, s.slice(0, 120)])).toEqual([]);
    const ch = JSON.parse(fs.readFileSync(path.join(SK_KOK, 'info-tr/ch.icerik.tr.json'), 'utf8')).sayfalar;
    expect(ch['ch.activity.dailyop'].baslik).toBe('Günlük Operasyon');
    // Çip kısa ad, çekmece tam ad (RN ca75ed2 ile aynı); anahtar adı (slug) kalır.
    const i18n = (dil: string, ad: string) => JSON.parse(fs.readFileSync(path.join(SK_KOK, 'i18n', dil, ad), 'utf8'));
    expect([i18n('en', 'cip.json')['daily.challenge'], i18n('tr', 'cip.json')['daily.challenge']]).toEqual(['DAILY OP', 'GÜNLÜK OP']);
    expect([i18n('en', 'cekmece.json')['daily.challenge'], i18n('tr', 'cekmece.json')['daily.challenge']]).toEqual(['DAILY OPERATION', 'GÜNLÜK OPERASYON']);
  });
});

/* ═══ ROL KURALI 4 (orkestra 2026-10-07, web bulgusu) — eşya pazarının fiyatı ═══
 * Gösterilen fiyat eşya pazarının son işlemidir (`trade.pair.service` lastPrice;
 * 24 sa işlem yoksa lastPriceStale). iOS aynı rolde "LAST TRADE / SON İŞLEM" +
 * a11y "Last trade over 24 hours ago / Son işlem 24 saatten eski" (sk-dil-rol).
 * "old price / eski fiyat" bu rolde 0 — fiyat eskimez, son işlemin yaşı söylenir. */
describe('Canlı dil — rol kuralı 4: eşya fiyatı = son işlem (LAST TRADE / SON İŞLEM)', () => {
  it('ⓘ + i18n: "old price / marked as old / eski fiyat / eski diye" 0; ch.item.price iOS sözünü taşır', () => {
    const bulgu: Bulgu[] = [];
    for (const [yol, en, tr] of enTrCiftleri()) {
      // Kelime sınırı: "Gold prices" bu rol değil. TR'de canlı akışın tazelik
      // cümlesi ("5 saniyeden eski fiyat hiç kullanılmaz", terminal.feed) başka
      // roldür; yalnız gösterilen fiyatı "eski" diye adlandıran kalıp yakalanır.
      if (/\bold price\b|marked as old/i.test(en)) bulgu.push([yol, en]);
      if (/eski fiyattır|eski diye işaret/i.test(tr)) bulgu.push([yol, tr]);
    }
    expect(bulgu.map(([y, s]) => [y, s.slice(0, 120)])).toEqual([]);
    const en = JSON.parse(fs.readFileSync(path.join(SK_KOK, 'info/ch.icerik.json'), 'utf8')).sayfalar['ch.item.price'].nasil[2];
    const tr = JSON.parse(fs.readFileSync(path.join(SK_KOK, 'info-tr/ch.icerik.tr.json'), 'utf8')).sayfalar['ch.item.price'].nasil[2];
    expect(en).toContain('LAST TRADE');
    expect(en).toContain('over 24 hours ago');
    expect(tr).toContain('SON İŞLEM');
    expect(tr).toContain('24 saatten eski');
  });
});

/* ═══ ROL KURALI 5 (Reader 2026-10-07 "Şartlar §2'yi düzelt") — sanal $ satılmaz ═══
 * Ölçüldü: hiçbir ücretli ürün sanal $ (iç ad P1X) vermez — economy fasadı
 * `P1X_FORBIDDEN_SOURCES` {IAP, TOPUP, CARAVAN} · abonelik `refuseP1xGrant` +
 * `p1x: '0'` · paket/sezon teslimi yalnız Gold + eşya. Ücretsiz kaynaklar: hesap
 * bağlama başlangıç tutarı (sk-cuzdan), oynama ödülleri (streak, Daily Operation,
 * LFA), ödüllü reklam (caravan ad-reward). Bu yüzden:
 *  · "never sold / asla satılmaz" hukuki metinde ve feragatte durur;
 *  · "sanal $ / USD / P1X uygulama içi satın almayla edinilebilir" HİÇBİR yerde
 *    geçemez (RN Şartlar §2 böyle diyordu — ikisi birden yazılamaz);
 *  · "earned only in play / yalnızca oynayarak kazanılır" geçemez (eksik iddia);
 *  · hukuki metinde ve feragatte "P1X" adı görünmez (h.34). */
describe('Canlı dil — rol kuralı 5: sanal $ satılmaz ve ücretsiz kaynakları doğru anlatılır', () => {
  const SATIN_ALINIR = [
    /(virtual \$|virtual dollars?|\bUSD\b|P1X)[^.;]{0,80}\b(can|may) be (acquired|bought|purchased)/i,
    /(sanal \$|sanal dolar|\bUSD\b|P1X)[^.;]{0,80}(satın alınabilir|satın alma ile edinilebilir|satın alınarak edinilebilir)/i,
  ];
  const EKSIK_IDDIA = /earned only in play|only through gameplay|yalnızca oynayarak kazanılır|yalnız oynayarak kazanılır/i;

  it('hukuki metin + feragat: "never sold" iki dilde var; P1X adı 0', () => {
    const terms = JSON.stringify([TERMS_EN, TERMS_TR, PRIVACY_EN, PRIVACY_TR]);
    // currencySymbol/currencyName ('P1X') ekrana basılmaz (tur 2 ölçümü: iOS VM'de
    // okuyan görünüm 0, RN yalnız tip, web 0) — oyuncunun gördüğü alanlar taranır.
    const gorunen = (d: typeof DEFAULT_DISCLAIMERS) => [d.firstLaunch, d.tradingFooter, d.priceTag];
    const feragat = JSON.stringify([gorunen(DEFAULT_DISCLAIMERS), gorunen(DEFAULT_DISCLAIMERS_TR)]);
    expect(terms).toContain('Virtual $ is the primary in-game currency. It is never sold and is not included in any purchase or subscription');
    expect(terms).toContain('Sanal $ birincil oyun-içi para birimidir. Asla satılmaz ve hiçbir satın alma veya aboneliğe dahil değildir');
    expect(feragat).toMatch(/Virtual \$ is never sold/);
    expect(feragat).toMatch(/Sanal \$ asla satılmaz/);
    expect(`${terms}\n${feragat}`).not.toMatch(/P1X/);
  });

  it('hiçbir oyuncu dizesi sanal $\'ın satın alınabildiğini ya da "yalnız oynayarak" kazanıldığını söylemez', () => {
    const bulgu: Bulgu[] = [];
    const tum: Bulgu[] = [...oyuncuDizeleri(), ...enTrCiftleri().flatMap(([y, en, tr]): Bulgu[] => [[y, en], [y, tr]])];
    for (const [y, metin] of tum) {
      if (SATIN_ALINIR.some(r => r.test(metin)) || EKSIK_IDDIA.test(metin)) bulgu.push([y, metin.trim().slice(0, 140)]);
    }
    expect(bulgu).toEqual([]);
  });
});
