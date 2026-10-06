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
 *  · `legal.route.ts` — Terms/Privacy hukuki metindir, Reader onaylar
 *    (öneri DURUM'da); nöbet onu TARAMAZ, kapsam dışı olduğu burada yazılı.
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

const YASAK =
  /simulat|simülasyon|simulasyon|simüle|\bsimule|\bdemo\b|\bstale\b|bayat|replayed price|tekrar oynatılmış/i;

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

  it('oyuncu metni taşıyan kaynak dosyalar (landing · site · feragat · tohum · TP/SL hata cümlesi) — yorumlar hariç', () => {
    const app = path.join(KOK, 'features/app');
    const DISARIDA = new Set(['legal.route.ts', 'magaza-dili.ts']);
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

  it('istisna listesi yaşıyor: legal.route.ts bugün hâlâ eski dili taşıyor (Reader onayı bekliyor)', () => {
    // Bu test KIRMIZIYA düştüğünde hukuki metin canlı dile geçmiş demektir:
    // DISARIDA'dan legal.route.ts çıkarılır ve bu test silinir.
    const legal = fs.readFileSync(path.join(KOK, 'features/app/legal.route.ts'), 'utf8');
    expect(YASAK.test(yorumsuz(legal))).toBe(true);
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
  const DISARIDA = new Set(['legal.route.ts', 'magaza-dili.ts']);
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
