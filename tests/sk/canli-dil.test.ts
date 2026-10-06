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
