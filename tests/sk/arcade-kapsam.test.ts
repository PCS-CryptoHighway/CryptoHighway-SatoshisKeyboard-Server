/**
 * ARCADE KAPSAMI — havuz ilan edilen coin kümesinin dışına çıkamaz; ⓘ'de şirket adı sızmaz
 * (2026-10-01 · MAGAZA-2.0 §14.9 bulgu 1 / §14.10 R3 · DERSLER KARAR 22)
 *
 * Uygulama içi feragat (hukuki metin; DOKUNULMAZ): "BTC, ETH, SOL, JUP and PAXG
 * appear only as live price references". Ürün ona uyar. Kapsamın tek kaynağı
 * `market/coin-kapsami.ts` › `ILAN_EDILEN_COINLER`.
 *
 *  K1 YAYIN = KAPSAM — yayındaki havuzlar, tasarım tablosundan BAĞIMSIZ hesaplanan
 *     "sembolü ilan edilen coin × USDT olan piyasaların havuzları" kümesine BİREBİR
 *     eşit (fazlası da eksiği de kırmızı) ve bugün 12'dir.
 *  K2 İKİ KAPI AYNI — servisin okuduğu `arcade-tur.rules` › `YAYIN_HAVUZLARI` ile
 *     yayın kapısı `market/arcade-yayini` aynı kümeyi verir.
 *  K3 KAPSAM DIŞI ÇÖZÜLMEZ — tasarım tablosunun kapsam dışı her havuzu için
 *     `havuzBul` null ve saat hizalı tur kimliği null (kontrol: kapsamdakiler çözülür).
 *  K4 ⓘ'DE ŞİRKET ADI YOK — Arcade grubunun bütün dizeleri (EN + TR; `urun` ve
 *     `kararRef` dâhil) hisse/şirket adı taşımaz. Bütün ⓘ gruplarında da taşımaz;
 *     tek istisna giriş yöntemi olarak "Apple" (KARAR 22 c · plan §0.3: Apple ile
 *     giriş), o da yalnız giriş bağlamında. Ad listesi tasarım tablosunun hisse
 *     satırlarından türer + sabit taban (tablo daralırsa liste daralmaz).
 *  K5 ⓘ KODU SÖYLER — Arcade sayfası yayındaki havuz sayısını ve listelenen
 *     coinleri koddan alır (EN + TR); kapsam değişirse metin aynı turda değişir.
 *
 * Marka (Phantom, Jupiter ürün adları…) `sk_marka_guard`ın işidir (KARAR 22 a);
 * veri kaynağı adları (Binance, Jupiter) KARAR 22 (c) istisnasıdır, burada aranmaz.
 * Mutasyon sınavı: `tools/nobet/arcade_kapsam_mutasyon.py`.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

import { ILAN_EDILEN_COINLER } from '../../src/features/market/coin-kapsami';
import { YAYINDAKI_ARCADE_HAVUZLARI } from '../../src/features/market/arcade-yayini';
import { YAYIN_HAVUZLARI, havuzBul, turKimligiCoz } from '../../src/features/sk-arcade/arcade-tur.rules';
import { ARCADE_MARKETS, ARCADE_POOLS } from '../../src/features/sk-cekirdek/sk.config';

const KOK = join(__dirname, '../../src/content/sk');
type Sayfa = Record<string, unknown>;
const grupOku = (klasor: string, grup: string): Record<string, Sayfa> =>
  JSON.parse(readFileSync(join(KOK, klasor, `${grup}.icerik${klasor === 'info-tr' ? '.tr' : ''}.json`), 'utf8')).sayfalar;
const hepsi = (klasor: string): Record<string, Record<string, Sayfa>> =>
  Object.fromEntries(
    readdirSync(join(KOK, klasor))
      .filter((f) => f.endsWith('.json') && f !== 'index.json')
      .map((f) => [f.split('.')[0], JSON.parse(readFileSync(join(KOK, klasor, f), 'utf8')).sayfalar]),
  );
/** Sayfanın bütün dizeleri (iç içe diziler dâhil), `<sayfa>.<alan>` yoluyla. */
const dizeler = (k: string, s: unknown, yol = k): [string, string][] =>
  typeof s === 'string'
    ? [[yol, s]]
    : Array.isArray(s)
      ? s.flatMap((x, i) => dizeler(k, x, `${yol}[${i}]`))
      : s && typeof s === 'object'
        ? Object.entries(s).flatMap(([a, v]) => dizeler(k, v, `${yol}.${a}`))
        : [];

const ilanEdilenSemboller = new Set(ILAN_EDILEN_COINLER.map((c) => `${c}USDT`));
const piyasa = new Map(ARCADE_MARKETS.map((m) => [m.id, m]));
const kimlikler = (havuzlar: readonly { id: string }[]) => havuzlar.map((p) => p.id).sort();

describe('Arcade kapsamı — yalnız ilan edilen coinler', () => {
  it('K1 yayındaki havuzlar = ilan edilen coinlerin havuzları (birebir), bugün 12', () => {
    const beklenen = ARCADE_POOLS.filter((p) => ilanEdilenSemboller.has(piyasa.get(p.market)!.symbol));
    expect(kimlikler(YAYIN_HAVUZLARI)).toEqual(kimlikler(beklenen));
    for (const p of YAYIN_HAVUZLARI) {
      const coin = piyasa.get(p.market)!.symbol.replace(/USDT$/, '');
      expect(ILAN_EDILEN_COINLER as readonly string[]).toContain(coin);
    }
    expect(YAYIN_HAVUZLARI.map((p) => p.id)).toEqual([
      'BTC-1m', 'BTC-5m', 'BTC-15m', 'SOL-1m', 'SOL-5m', 'SOL-15m',
      'ETH-5m', 'ETH-15m', 'JUP-5m', 'JUP-15m', 'GOLD-5m', 'GOLD-15m',
    ]);
    // Tasarım tablosu eksiltilmedi (eksiltme yasak): kapsam dışı satırlar yerinde, yalnız yayına çıkmıyor.
    expect(ARCADE_POOLS).toHaveLength(22);
    expect(ARCADE_MARKETS).toHaveLength(10);
  });

  it('K2 servisin listesi ile yayın kapısı aynı kümeyi verir', () => {
    expect(kimlikler(YAYIN_HAVUZLARI)).toEqual(kimlikler(YAYINDAKI_ARCADE_HAVUZLARI));
  });

  it('K3 kapsam dışı havuz ve tur kimliği çözülmez (kontrol: kapsamdakiler çözülür)', () => {
    const lockAt = 1_790_460_000_000; // 15 dakikaya da hizalı
    const yayinda = new Set(YAYIN_HAVUZLARI.map((p) => p.id));
    const disarida = ARCADE_POOLS.filter((p) => !yayinda.has(p.id));
    expect(disarida.map((p) => p.market).sort()).toEqual(
      ['AAPL', 'AAPL', 'H2O', 'H2O', 'KEYS', 'KEYS', 'NVDA', 'NVDA', 'SPCX', 'SPCX'],
    );
    for (const p of disarida) {
      expect(havuzBul(p.id)).toBeNull();
      expect(turKimligiCoz(`${p.id}-${lockAt}`)).toBeNull();
    }
    for (const p of YAYIN_HAVUZLARI) {
      expect(havuzBul(p.id)).toEqual(p);
      expect(turKimligiCoz(`${p.id}-${lockAt}`)?.pool).toEqual(p);
    }
  });
});

describe('Arcade ⓘ — şirket adı sızmaz (EN + TR)', () => {
  const VERI_KAYNAGI = new Set(['Binance', 'Jupiter']); // KARAR 22 (c) — sk_marka_guard'da
  const TABAN = ['Apple', 'NVIDIA', 'SpaceX', 'bStocks', 'AAPL', 'NVDA', 'SPCX'];
  const tasarimdan = ARCADE_MARKETS.filter((m) => m.stock).flatMap((m) => [
    m.name,
    m.id,
    ...m.source.split('·').map((x) => x.trim()).filter((x) => x && !VERI_KAYNAGI.has(x)),
  ]);
  const ADLAR = [...new Set([...TABAN, ...tasarimdan])];
  const desen = (ad: string) => new RegExp(`\\b${ad}\\b`, 'i');
  /** Giriş yöntemi olarak Apple (KARAR 22 c · plan §0.3): yalnız giriş bağlamında. */
  const GIRIS_BAGLAMI = /Google|Sign in with Apple|Apple ile giriş/;

  const EN = hepsi('info');
  const TR = hepsi('info-tr');

  it('ad listesi boş değil ve tasarım tablosunun hisse satırlarını kapsar', () => {
    expect(tasarimdan.length).toBeGreaterThanOrEqual(6);
    for (const ad of TABAN) expect(ADLAR).toContain(ad);
    expect(Object.keys(EN).length).toBeGreaterThanOrEqual(30);
    expect(Object.keys(TR).length).toBeGreaterThanOrEqual(30);
  });

  it.each(['info', 'info-tr'])('K4a %s · Arcade grubunda hiçbir alanda şirket adı yok', (klasor) => {
    const sayfalar = grupOku(klasor, 'arcade');
    expect(Object.keys(sayfalar).length).toBeGreaterThanOrEqual(10);
    const ihlal = Object.entries(sayfalar)
      .flatMap(([k, s]) => dizeler(k, s))
      .flatMap(([yol, d]) => ADLAR.filter((ad) => desen(ad).test(d)).map((ad) => `${yol}: ${ad}`));
    expect(ihlal).toEqual([]);
  });

  it.each(['info', 'info-tr'])('K4b %s · bütün ⓘ gruplarında şirket adı yok (Apple yalnız giriş yöntemi)', (klasor) => {
    const gruplar = klasor === 'info' ? EN : TR;
    const ihlal = Object.values(gruplar)
      .flatMap((sayfalar) => Object.entries(sayfalar).flatMap(([k, s]) => dizeler(k, s)))
      .flatMap(([yol, d]) =>
        ADLAR.filter((ad) => desen(ad).test(d))
          .filter((ad) => !(ad === 'Apple' && !yol.startsWith('arcade.') && GIRIS_BAGLAMI.test(d)))
          .map((ad) => `${yol}: ${ad}`),
      );
    expect(ihlal).toEqual([]);
  });
});

describe('Arcade ⓘ — kapsamı koddan söyler (EN + TR)', () => {
  const n = YAYIN_HAVUZLARI.length;
  const coinler = ILAN_EDILEN_COINLER.filter((c) =>
    YAYIN_HAVUZLARI.some((p) => piyasa.get(p.market)!.symbol === `${c}USDT`),
  );
  const liste = (ve: string) => `${coinler.slice(0, -1).join(', ')} ${ve} ${coinler[coinler.length - 1]}`;
  const EN = grupOku('info', 'arcade');
  const TR = grupOku('info-tr', 'arcade');

  it('K5 havuz sayısı ve listelenen coinler', () => {
    const enPage = EN['arcade.page'] as { nasil: string[]; prototip: string };
    const trPage = TR['arcade.page'] as { nasil: string[]; prototip: string };
    expect(enPage.nasil[0].startsWith(`Today ${n} pools:`)).toBe(true);
    expect(enPage.nasil[0]).toContain(liste('and'));
    expect(enPage.prototip).toContain(`${n} pools`);
    expect(trPage.nasil[0].startsWith(`Bugün ${n} havuz:`)).toBe(true);
    expect(trPage.nasil[0]).toContain(liste('ve'));
    expect(trPage.prototip).toContain(`${n} havuz`);
    // dengeler de aynı sayıyı söyler (2026-10-02: "More than twenty" tasarım tablosunun 22'siydi).
    expect((EN['arcade.page'] as { dengeler: string[] }).dengeler[0].startsWith(`${n} pools are open at once`)).toBe(true);
    expect((TR['arcade.page'] as { dengeler: string[] }).dengeler[0].startsWith(`Aynı anda ${n} havuz açık`)).toBe(true);
    expect((EN['arcade.stocks'] as { nasil: string[] }).nasil[0]).toContain(liste('and'));
    expect((TR['arcade.stocks'] as { nasil: string[] }).nasil[0]).toContain(liste('ve'));
  });
});
