/**
 * TRAIN · TS-2e — kalıp `zamana-yayma` (P06 alım parçası yürütücü).
 * TRAIN-MIMARI-NOTU §3.6 satırı · §7 · §8.1 TS-2e; DERSLER KARAR 3 · 5 · 10.
 *
 * V · vektörler: `tests/sk/train/vektorler/p06.json` = pilot sayfasının KENDİ
 *     hesap fonksiyonları (window.P06) başsız Chrome'da gerçek Binance
 *     kayıtlarıyla çağrıldı: dolumlar plan saatine eşit/sonraki ilk gerçek
 *     işlemden (aggTrades; ders metni "o anın canlı fiyatı"), yol kapanmış 1m
 *     mumlardan. Kalıp aynı kayıtlarla bellek içi tur motorunda (worker'ın
 *     test ikizi) koşar; kayan nokta alanları `toBe` ile birebir, P1X alanları
 *     pilotun sent sonucu (TS-0 yuvarlaması) ile birebir.
 * J · Json hassasiyeti (DB): `durumVerisi` ham SQL `::jsonb` ile yazılıp
 *     okununca sonuç yine birebir; Prisma Json yazımı haneleri kırpar (ölçüm).
 * S · sabitler: kalıbın referans tablosu = pilot kaynak metni; kaynak izleri kayıtta.
 * D · davranış: karar Zod'u, uç işleyicisi, MARKET_OFFLINE, idemKey, oyuncu
 *     yokken sunucu yürütür (seri planın sonunda bir kez), planı bırakma (VOID),
 *     süre dolunca bırakma yok, 1m besleme kuralı.
 * V/S/D saf; J yalnız `…_test` DB'ye yazar (kendi kullanıcısı, sonunda silinir).
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import type { Mum } from '../../src/features/market/klines.service';
import {
  BellekTurMotoru,
  type BellekTur,
  type CanliFiyat,
  type DersSabitleri,
  TrainHatasi,
  bitenDeneyimMi,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  ARALIK_MS,
  P06_SABITLERI,
  fiyatOrnegi,
  zamanaYaymaSiradakiOlayMs,
  YURUTME_ARALIGI,
  zamanaYaymaAnlik,
  zamanaYaymaKalibi,
  zamanaYaymaKararVer,
  zamanaYaymaTurAc,
  type ZamanaYaymaDurumu,
  type ZamanaYaymaSonucu,
} from '../../src/features/sk-train/kalip/zamana-yayma';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

const KOK = path.resolve(__dirname, '../..');

// ─── vektör dosyası ─────────────────────────────────────────────────────────

interface PilotOzet {
  avg: number; qty: number; final: number; fee: number; fills: number; gross: number; pl: number;
  worst: number; best: number; range: number; vsLow: number;
}
interface PilotFill { t: number; p: number; usd: number; q: number; fee: number; kaynak: string }
interface Ornek { t: number; p: number; kaynak: string; planMs: number }
interface Sent { dolumUcretleri: number[]; brut: number; ucret: number; net: number; pilotNetSent: number; yuvarlamaFarkiP1x: number }
interface AnlikPlan { avg: number; qty: number; cash: number; val: number; fee: number; pl: number; worst: number }
interface Vektor {
  ad: string;
  karar: { sembol: string; tutar: number; parca: number; aralik: string; secim: 'now' | 'spread' };
  baslangic: { zamanMs: number; fiyat: number; kayit: string };
  kaynak: { cikarilanOrnekler: Ornek[] };
  mumlar: Array<[number, number, number, number, number]>;
  ornekler: Ornek[];
  pilot: {
    startAt: number; endAt: number; slice: number;
    A: { qty: number; entry: number; fee: number; fills: PilotFill[] };
    B: { qty: number; spent: number; fee: number; fills: PilotFill[] };
    ozet: { endP: number; low: number; high: number; A: PilotOzet; B: PilotOzet };
    son: { t: number; p: number; kaynak: string };
    basabas: { A: { d: number; p: number }; B: { d: number; p: number } };
    karne: { d: number; tie: number; kaz: 'now' | 'spread' | null; yumusak: boolean; dipTepeYuzde: number };
  };
  anlik: null | { mumOpenTime: number; fiyat: number; parca: number; siradakiParcaMs: number | null; A: AnlikPlan; B: AnlikPlan; fark: number };
  p1x: { now: Sent; spread: Sent };
}
interface VektorDosyasi {
  kalip: string;
  sabitler: { pilot: { FEE: number; AMTS: string; NS: string; IVS: Array<[string, number]>; SYMS: string; TIE: number } };
  vektorler: Vektor[];
}
const DOSYA = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p06.json'), 'utf-8')) as VektorDosyasi;
const VEKTORLER = DOSYA.vektorler;

const mum = ([openTime, open, high, low, close]: [number, number, number, number, number]): Mum => ({
  openTime, open, high, low, close, volume: 0, closeTime: openTime + 59_999,
});
/** Vektörün kayıt akışı: 1m mumlar + fiyat örnekleri, zamana göre (aynı anda örnek önce). */
const kayitlar = (v: Vektor): Mum[] =>
  [...v.mumlar.map(mum), ...v.ornekler.map((o) => fiyatOrnegi(o.t, o.p, o.kaynak))].sort(
    (a, b) => a.openTime - b.openTime || (a.closeTime === a.openTime ? -1 : 0) - (b.closeTime === b.openTime ? -1 : 0),
  );

const SABITLER: DersSabitleri = P06_SABITLERI;

// ─── koşucu: worker'ın yaptığını yapar (kapanmış mumları parça parça verir) ──

function kur(v: Vektor) {
  let simdi = v.baslangic.zamanMs + 1_000;
  const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [zamanaYaymaKalibi] });
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P06', icerikSurumu: 1, baslangicP1x: v.karar.tutar * 100, hedefTur: 1, sabitler: SABITLER });
  const canli: CanliFiyat = { sembol: v.karar.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs };
  const tur = zamanaYaymaTurAc(motor, { seferId: sefer.id, govde: { kalip: 'zamana-yayma', karar: v.karar }, canli, idemKey: `p06:${v.ad.slice(0, 2)}` });
  /** Worker gibi: kayıtları parça parça verir; aynı zamanlı kayıtlar bölünmez (motor süzgeci). `kalici` her adımdan sonra durumu taşır. */
  const besle = async (mumlar: Mum[], parca = 997, kalici?: (d: unknown) => unknown | Promise<unknown>) => {
    let i = 0;
    while (i < mumlar.length) {
      let j = Math.min(i + parca, mumlar.length);
      while (j < mumlar.length && mumlar[j]!.openTime === mumlar[j - 1]!.openTime) j += 1;
      const dilim = mumlar.slice(i, j);
      i = j;
      simdi = Math.max(...dilim.map((m) => m.closeTime)) + 5_001; // worker: sınırdan +5 sn
      motor.mumlariIsle(tur.id, dilim);
      if (kalici) tur.durumVerisi = await kalici(tur.durumVerisi);
      if (tur.durum !== 'ACIK') break;
    }
  };
  return { motor, sefer, tur, besle, saat: (t: number) => (simdi = t) };
}

const pilotPlan = (o: PilotOzet, be: { d: number; p: number }) => ({
  ort: o.avg, adet: o.qty, sonDeger: o.final, brut: o.gross, ucret: o.fee, net: o.pl, enKotu: o.worst, enIyi: o.best,
  genislik: o.range, diptenUzakYuzde: o.vsLow, dolumSayisi: o.fills, basabas: { fark: be.d, yuzde: be.p },
});
const fillListesi = (f: PilotFill[]) => f.map((x) => ({ zamanMs: x.t, fiyat: x.p, usd: x.usd, adet: x.q }));

describe('V · vektörler — pilotun kendi hesabı, gerçek 1m mumlar', () => {
  it('dosya: ≥ 5 vektör; sınır durumları kapsanıyor', () => {
    expect(DOSYA.kalip).toBe('zamana-yayma');
    expect(VEKTORLER.length).toBeGreaterThanOrEqual(5);
    const k = VEKTORLER.map((v) => v.pilot.karne);
    expect(new Set(k.map((x) => x.kaz))).toEqual(new Set(['now', 'spread', null])); // önde: iki yön + berabere
    expect(new Set(k.map((x) => x.yumusak))).toEqual(new Set([true, false]));
    const secimOnde = VEKTORLER.map((v) => (v.pilot.karne.kaz === null ? null : v.pilot.karne.kaz === v.karar.secim));
    expect(new Set(secimOnde)).toEqual(new Set([true, false, null]));
    expect(new Set(VEKTORLER.map((v) => v.karar.aralik))).toEqual(new Set(['1m', '1h', '4h', '1d']));
    expect(VEKTORLER.some((v) => v.baslangic.zamanMs % 60_000 < 1_000)).toBe(true); // START dakika sınırının ilk işlemi
    expect(VEKTORLER.some((v) => v.baslangic.zamanMs % 60_000 > 10_000)).toBe(true); // START dakika ortasında
    expect(VEKTORLER.some((v) => v.kaynak.cikarilanOrnekler.length > 0)).toBe(true); // kayıt aralığı
    expect(VEKTORLER.every((v) => v.ornekler.every((o) => /^aggTrade:\d+$/.test(o.kaynak)))).toBe(true);
    expect(VEKTORLER.some((v) => v.karar.aralik === '1d' && v.karar.parca === 7 && v.karar.tutar === 5000)).toBe(true); // varsayılan plan
    expect(VEKTORLER.some((v) => v.anlik !== null)).toBe(true);
  });

  for (const v of VEKTORLER) {
    it(v.ad, async () => {
      const { motor, sefer, tur, besle } = kur(v);
      // açılış: canlı fiyattan, seçilen planın START dolumu defterde
      expect(tur.durum).toBe('ACIK');
      expect(tur.aralik).toBe(YURUTME_ARALIGI);
      expect(tur.sembol).toBe(v.karar.sembol);
      expect(tur.oyuncuKarari).toBe(true);
      expect(tur.dolumlar).toHaveLength(1);
      expect(tur.dolumlar[0]).toMatchObject({ zamanMs: v.baslangic.zamanMs, fiyat: v.baslangic.fiyat, yon: 'BUY', kaynak: 'canli-1s' });

      // DB'ye yazılıp okunmuş gibi (TS-1 durumVerisi'ni JSON'da taşır; tam hassasiyet — J bloğu)
      await besle(kayitlar(v), 997, (d) => JSON.parse(JSON.stringify(d)));

      expect(tur.durum).toBe('KAPANDI');
      expect(tur.kapatan).toBe('SUNUCU'); // oyuncu yokken sunucu bitirdi
      expect(bitenDeneyimMi(tur)).toBe(true);
      expect(sefer.durum).toBe('BITTI');
      expect(sefer.bitenTur).toBe(1); // plan tamamlanınca BİR kez

      const s = tur.sonuc as unknown as ZamanaYaymaSonucu;
      const p = v.pilot;
      // kayan nokta: pilotla bit bit aynı
      expect(s.baslangicMs).toBe(p.startAt);
      expect(s.planBitisMs).toBe(p.endAt);
      expect(s.bitisMs).toBe(p.son.t);
      expect(s.bitisFiyati).toBe(p.ozet.endP);
      expect(s.bitisKaynagi).toBe(p.son.kaynak);
      expect(s.dip).toBe(p.ozet.low);
      expect(s.tepe).toBe(p.ozet.high);
      expect(s.dipTepeYuzde).toBe(p.karne.dipTepeYuzde);
      expect(s.planlar.now).toMatchObject(pilotPlan(p.ozet.A, p.basabas.A));
      expect(s.planlar.spread).toMatchObject(pilotPlan(p.ozet.B, p.basabas.B));
      expect(s.planlar.now.dolumlar.map(({ zamanMs, fiyat, usd, adet }) => ({ zamanMs, fiyat, usd, adet }))).toEqual(fillListesi(p.A.fills));
      expect(s.planlar.spread.dolumlar.map(({ zamanMs, fiyat, usd, adet }) => ({ zamanMs, fiyat, usd, adet }))).toEqual(fillListesi(p.B.fills));
      expect(s.fark).toBe(p.karne.d);
      expect(s.berabereEsigi).toBe(p.karne.tie);
      expect(s.onde).toBe(p.karne.kaz);
      expect(s.yumusatti).toBe(p.karne.yumusak);
      expect(s.secimOnde).toBe(p.karne.kaz === null ? null : p.karne.kaz === v.karar.secim);
      expect(s.plan).toEqual(v.karar);

      // P1X: pilotun sent sonucu (dolum başına cent; brüt cent; net = brüt − ücret)
      for (const plan of ['now', 'spread'] as const) {
        const e = v.p1x[plan];
        expect(s.planlar[plan].dolumlar.map((d) => d.ucretP1x)).toEqual(e.dolumUcretleri);
        expect(s.planlar[plan].brutP1x).toBe(e.brut);
        expect(s.planlar[plan].ucretP1x).toBe(e.ucret);
        expect(s.planlar[plan].netP1x).toBe(e.net);
        // kayan nokta ücret toplamı ↔ dolum başına cent: fark sınırlı, ayrı alan
        expect(e.net - e.pilotNetSent).toBe(e.yuvarlamaFarkiP1x);
        expect(Math.abs(e.yuvarlamaFarkiP1x)).toBeLessThanOrEqual(Math.ceil((s.planlar[plan].dolumSayisi + 2) / 2));
      }

      // defter = seçilen planın dolumları; net = seçilen planın neti
      const secilen = v.karar.secim;
      const pf = secilen === 'now' ? p.A.fills : p.B.fills;
      expect(tur.dolumlar.map((d) => ({ zamanMs: d.zamanMs, fiyat: d.fiyat, adet: d.adet }))).toEqual(pf.map((f) => ({ zamanMs: f.t, fiyat: f.p, adet: f.q })));
      expect(tur.dolumlar.every((d) => d.yon === 'BUY')).toBe(true); // satış/çıkış dolumu yok
      expect(tur.dolumlar.map((d) => d.ucretP1x)).toEqual(v.p1x[secilen].dolumUcretleri);
      expect(tur.ucretP1x).toBe(v.p1x[secilen].ucret);
      expect(tur.netP1x).toBe(v.p1x[secilen].net);
      expect(s.netP1x).toBe(v.p1x[secilen].net);
      expect(sefer.bakiyeP1x).toBe(v.karar.tutar * 100 + v.p1x[secilen].net);
      // dolum kaynağı: START canlı örnek, sonrakiler o anın gerçek işlemi (kayıttaki kaynak aynen)
      expect(tur.dolumlar.map((d) => d.kaynak)).toEqual(pf.map((f) => f.kaynak));
      expect(s.planlar.spread.dolumlar.map((d) => d.kaynak)).toEqual(p.B.fills.map((f) => f.kaynak));
      // her parça plan saatine eşit/sonraki İLK kayıttan (o anın fiyatı)
      for (const [k, f] of p.B.fills.entries()) {
        if (k === 0) continue;
        const Tk = p.startAt + k * ARALIK_MS[v.karar.aralik]!;
        expect(f.t).toBeGreaterThanOrEqual(Tk);
        expect(v.ornekler.filter((o) => o.t >= Tk && o.t < f.t)).toHaveLength(0);
      }

      // kapanan tur yeni mumla değişmez (terminal no-op)
      const once = JSON.stringify(tur.sonuc);
      motor.mumlariIsle(tur.id, kayitlar(v).slice(-1));
      expect(JSON.stringify(tur.sonuc)).toBe(once);
    });
  }

  it('S5 kayıt aralığı: kaydı olmayan parça sonraki ilk gerçek işlemde, her biri ayrı ücretle', async () => {
    const v = VEKTORLER.find((x) => x.kaynak.cikarilanOrnekler.length > 0)!;
    const t = v.pilot.B.fills.map((f) => f.t);
    expect(new Set(t).size).toBe(t.length - v.kaynak.cikarilanOrnekler.length); // T3 kaydı yok → 3. ve 4. parça T4'ün ilk işleminde
    const { tur, besle } = kur(v);
    await besle(kayitlar(v));
    const s = (tur.sonuc as unknown as ZamanaYaymaSonucu).planlar.spread.dolumlar;
    const ayni = s.filter((d, i) => i > 0 && d.zamanMs === s[i - 1]!.zamanMs);
    expect(ayni.length).toBeGreaterThan(0);
    expect(ayni.every((d) => d.ucretP1x > 0)).toBe(true);
  });

  it('anlık tablo (kare 3) = pilot seferCiz sayıları, plan ortasında', async () => {
    const v = VEKTORLER.find((x) => x.anlik)!;
    const a = v.anlik!;
    const { tur, besle } = kur(v);
    await besle(kayitlar(v).filter((m) => m.openTime <= a.mumOpenTime));
    expect(tur.durum).toBe('ACIK');
    const durum = tur.durumVerisi as ZamanaYaymaDurumu;
    const once = JSON.stringify(durum);
    const z = zamanaYaymaAnlik(durum, a.fiyat);
    expect(JSON.stringify(durum)).toBe(once); // saf
    expect(z.parca).toBe(a.parca);
    expect(z.siradakiParcaMs).toBe(a.siradakiParcaMs);
    expect(z.planBitisMs).toBe(v.pilot.endAt);
    for (const [plan, e] of [['now', a.A], ['spread', a.B]] as const) {
      expect(z.planlar[plan]).toEqual({ ort: e.avg, adet: e.qty, nakit: e.cash, deger: e.val, ucret: e.fee, net: e.pl, enKotu: e.worst });
    }
    expect(z.fark).toBe(a.fark);
  });
});

// ─── S · sabitler ───────────────────────────────────────────────────────────

describe('S · sabitler: pilottan aynen, kaynak izli', () => {
  const ps = DOSYA.sabitler.pilot;
  it('referans tablo = pilot kaynak metni', () => {
    expect(P06_SABITLERI.FEE.deger).toBe(ps.FEE);
    expect(P06_SABITLERI.TUTARLAR.deger).toBe(ps.AMTS);
    expect(P06_SABITLERI.PARCALAR.deger).toBe(ps.NS);
    expect(P06_SABITLERI.ARALIKLAR.deger).toBe(ps.IVS.map(([k]) => k).join(','));
    expect(Object.entries(ARALIK_MS)).toEqual(ps.IVS);
    expect(P06_SABITLERI.SEMBOLLER.deger).toBe(ps.SYMS);
    expect(P06_SABITLERI.BERABERE.deger).toBe(ps.TIE);
  });
  it('her sabitin kaynak izi kodu kayıtta', () => {
    const kayit = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/kaynak-izi/kayit.json'), 'utf-8')) as { kayitlar: Array<{ kod: string }> };
    const kodlar = new Set(kayit.kayitlar.map((k) => k.kod));
    for (const [ad, s] of Object.entries(P06_SABITLERI)) {
      expect([ad, kodlar.has(s.kaynakIzi)]).toEqual([ad, true]);
    }
  });
  it('kalıp sabiti ders sabitlerinden okur; eksikse uydurmaz', () => {
    const { FEE: _fee, ...feesiz } = P06_SABITLERI;
    const k = VEKTORLER[0]!.karar;
    expect(() => zamanaYaymaKalibi.ac(feesiz, k, { sembol: k.sembol, fiyat: 1, zamanMs: 0 })).toThrow(RangeError);
    const { SEMBOLLER: _s, ...sembolsuz } = P06_SABITLERI;
    expect(() => zamanaYaymaKalibi.dogrula(sembolsuz, k)).toThrow(RangeError);
    expect(() => zamanaYaymaKalibi.dogrula({ ...P06_SABITLERI, PARCALAR: { deger: '4,,7', kaynakIzi: 'SZ5ZQNBT' } }, k)).toThrow(RangeError);
  });
});

// ─── D · davranış ───────────────────────────────────────────────────────────

const hataKodu = (f: () => unknown): string | null => {
  try {
    f();
    return null;
  } catch (e) {
    return e instanceof TrainHatasi ? e.kod : `RangeError:${(e as Error).message}`;
  }
};

describe('D · karar, uç işleyicisi, oyuncu yokken, bırakma', () => {
  const v = VEKTORLER.find((x) => x.karar.aralik === '1m' && x.karar.secim === 'spread' && x.kaynak.cikarilanOrnekler.length === 0)!;
  const iyi = v.karar;

  it('karar Zod: yalnız pilotun sunduğu seçenekler; hepsi zorunlu, fazlası yok', () => {
    const d = (k: unknown) => hataKodu(() => zamanaYaymaKalibi.dogrula(SABITLER, k));
    expect(d(iyi)).toBeNull();
    expect(d({ ...iyi, sembol: 'JUPUSDT' })).toBe('INVALID_DECISION');
    expect(d({ ...iyi, tutar: 2000 })).toBe('INVALID_DECISION');
    expect(d({ ...iyi, tutar: '5000' })).toBe('INVALID_DECISION');
    expect(d({ ...iyi, parca: 5 })).toBe('INVALID_DECISION');
    expect(d({ ...iyi, aralik: '15m' })).toBe('INVALID_DECISION');
    const { secim: _secim, ...secimsiz } = iyi;
    expect(d(secimsiz)).toBe('INVALID_DECISION'); // pilot: seçim yoksa START kilitli
    expect(d({ ...iyi, secim: 'both' })).toBe('INVALID_DECISION');
    expect(d({ ...iyi, fazla: 1 })).toBe('INVALID_DECISION');
  });

  it('uç işleyicisi: zarf Zod; yanlış kalıp/biçim → INVALID_DECISION, motor çağrılmaz', () => {
    const { motor, sefer } = kur(v);
    const canli: CanliFiyat = { sembol: iyi.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs };
    const ac = (govde: unknown, idemKey: string) => hataKodu(() => zamanaYaymaTurAc(motor, { seferId: sefer.id, govde, canli, idemKey }));
    expect(ac({ kalip: 'tp-sl-tur', karar: iyi }, 'x1')).toBe('INVALID_DECISION');
    expect(ac({ karar: iyi }, 'x2')).toBe('INVALID_DECISION');
    expect(ac({ kalip: 'zamana-yayma', karar: iyi, fazla: true }, 'x3')).toBe('INVALID_DECISION');
    expect(ac({ kalip: 'zamana-yayma', karar: { ...iyi, parca: 3 } }, 'x4')).toBe('INVALID_DECISION');
    expect(motor.turlar.size).toBe(1); // yalnız kur()'un turu
  });

  it('canlı fiyat bayat/yoksa START yok (MARKET_OFFLINE); sembol uyuşmazlığı hata', () => {
    const { motor, sefer, saat } = kur(v);
    const ac = (canli: CanliFiyat | null, idemKey: string) =>
      hataKodu(() => zamanaYaymaTurAc(motor, { seferId: sefer.id, govde: { kalip: 'zamana-yayma', karar: iyi }, canli, idemKey }));
    saat(v.baslangic.zamanMs + TAZE_MS + 1);
    expect(ac({ sembol: iyi.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs }, 'o1')).toBe('MARKET_OFFLINE');
    expect(ac(null, 'o2')).toBe('MARKET_OFFLINE');
    expect(hataKodu(() => zamanaYaymaKalibi.ac(SABITLER, iyi, null))).toBe('MARKET_OFFLINE');
    expect(hataKodu(() => zamanaYaymaKalibi.ac(SABITLER, iyi, { sembol: 'ETHUSDT', fiyat: 1, zamanMs: 0 }))?.startsWith('RangeError')).toBe(true);
  });

  it('idemKey: aynı istek ikinci kez yeni tur açmaz', () => {
    const { motor, sefer, tur } = kur(v);
    const canli: CanliFiyat = { sembol: iyi.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs };
    const ikinci = zamanaYaymaTurAc(motor, { seferId: sefer.id, govde: { kalip: 'zamana-yayma', karar: iyi }, canli, idemKey: `p06:${v.ad.slice(0, 2)}` });
    expect(ikinci).toBe(tur);
    expect(motor.turlar.size).toBe(1);
  });

  it('oyuncu yokken: parçalar plan saatinin gerçek fiyatından; tur ACIK kalır, seri planın sonunda BİR kez', async () => {
    const { tur, sefer, besle } = kur(v);
    const mumlar = kayitlar(v);
    const bitisOncesi = mumlar.filter((m) => m.openTime < v.pilot.endAt);
    await besle(bitisOncesi, 3);
    expect(tur.durum).toBe('ACIK');
    expect(bitenDeneyimMi(tur)).toBe(false);
    expect(sefer.bitenTur).toBe(0);
    const d = tur.durumVerisi as ZamanaYaymaDurumu;
    expect(d.B.fills).toHaveLength(iyi.parca); // bütün parçalar alındı, bitiş bekleniyor
    for (const [k, f] of d.B.fills.entries()) {
      const Tk = v.pilot.startAt + k * ARALIK_MS[iyi.aralik]!;
      if (k === 0) {
        expect(f.t).toBe(v.pilot.startAt);
      } else {
        // plan saatine eşit/sonraki ilk gerçek işlem (ölçülen gecikme saniyeler)
        expect(f.t - Tk).toBeGreaterThanOrEqual(0);
        expect(f.t - Tk).toBeLessThan(10_000);
      }
    }
    await besle(mumlar.filter((m) => m.openTime >= v.pilot.endAt));
    expect(tur.durum).toBe('KAPANDI');
    expect(sefer.bitenTur).toBe(1);
  });

  it('gelecekteki kayıt karar vermez (motor süzer): bitiş örneği oluşmadan tur kapanmaz', async () => {
    const { motor, tur, besle, saat } = kur(v);
    const mumlar = kayitlar(v);
    await besle(mumlar.filter((m) => m.openTime < v.pilot.son.t));
    const bitis = mumlar.find((m) => m.openTime === v.pilot.son.t && m.closeTime === m.openTime)!;
    saat(bitis.closeTime); // closeTime < şimdi değil
    motor.mumlariIsle(tur.id, [bitis]);
    expect(tur.durum).toBe('ACIK');
    saat(bitis.closeTime + 1);
    motor.mumlariIsle(tur.id, [bitis]);
    expect(tur.durum).toBe('KAPANDI');
  });

  it('plan saatinden ÖNCEKİ örnek dolum yapmaz (yol fiyatı); dolum plan saatine eşit/sonraki ilk işlemden', async () => {
    const w = VEKTORLER.find((x) => x.karar.aralik === '1h')!;
    const T1 = w.pilot.startAt + ARALIK_MS['1h']!;
    const onceki = w.mumlar.map(mum).find((m) => m.closeTime < T1 && m.closeTime + 1 >= T1 - 60_000)!;
    expect(T1 - onceki.closeTime).toBeLessThan(5_000); // plan saatinden < 5 sn önce
    // 1m kapanışı = o ana kadarki son işlem fiyatı (tik örneği anlamı); gerçek kayıt
    const ornek = fiyatOrnegi(onceki.closeTime, onceki.close, `mum-1m-kapanis:${onceki.openTime}`);
    const { tur, besle } = kur(w);
    expect(zamanaYaymaSiradakiOlayMs(tur.durumVerisi as ZamanaYaymaDurumu)).toBe(T1);
    const akis = [...kayitlar(w), ornek].sort((a, b) => a.openTime - b.openTime);
    await besle(akis.filter((m) => m.openTime <= ornek.openTime));
    expect((tur.durumVerisi as ZamanaYaymaDurumu).B.fills).toHaveLength(1); // önceki örnek doldurmadı
    await besle(akis.filter((m) => m.openTime > ornek.openTime && m.openTime <= w.ornekler[0]!.t));
    const d = tur.durumVerisi as ZamanaYaymaDurumu;
    expect(d.B.fills[1]).toMatchObject({ t: w.ornekler[0]!.t, p: w.ornekler[0]!.p, kaynak: w.ornekler[0]!.kaynak });
    expect(zamanaYaymaSiradakiOlayMs(d)).toBe(T1 + ARALIK_MS['1h']!);
  });

  it('plan BİTİŞİNDEN önceki örnek bitirmez; bitiş plan bitişine eşit/sonraki ilk işlemden', async () => {
    const w = VEKTORLER.find((x) => x.karar.aralik === '1h')!;
    const sonMum = w.mumlar.map(mum).find((m) => m.closeTime < w.pilot.endAt && m.closeTime + 1 >= w.pilot.endAt - 60_000)!;
    expect(w.pilot.endAt - sonMum.closeTime).toBeLessThan(5_000);
    const ornek = fiyatOrnegi(sonMum.closeTime, sonMum.close, `mum-1m-kapanis:${sonMum.openTime}`);
    const { tur, besle } = kur(w);
    const akis = [...kayitlar(w), ornek].sort((a, b) => a.openTime - b.openTime);
    await besle(akis.filter((m) => m.openTime <= ornek.openTime));
    expect(tur.durum).toBe('ACIK');
    expect(zamanaYaymaSiradakiOlayMs(tur.durumVerisi as ZamanaYaymaDurumu)).toBe(w.pilot.endAt);
    await besle(akis.filter((m) => m.openTime > ornek.openTime));
    expect(tur.durum).toBe('KAPANDI');
    expect((tur.sonuc as unknown as ZamanaYaymaSonucu).bitisMs).toBe(w.pilot.son.t);
  });

  it('dolum anını içeren 1m mum yola katılmaz; içermeyen bekleyen mum dolumdan önce işlenir', async () => {
    const w = VEKTORLER.find((x) => x.karar.aralik === '1h')!;
    const mumlar = kayitlar(w);
    const T1 = w.pilot.startAt + ARALIK_MS['1h']!;
    const kapsayan = w.mumlar.map(mum).find((m) => m.openTime <= T1 && T1 <= m.closeTime)!;
    const ilk = w.ornekler[0]!;
    // dolumu kapsayan mum bekletilir; örnek onun içine düşer → yola katılmadı
    const { tur, besle } = kur(w);
    await besle(mumlar.filter((m) => m.openTime <= kapsayan.openTime));
    expect((tur.durumVerisi as ZamanaYaymaDurumu).bekleyen?.openTime).toBe(kapsayan.openTime);
    const once = structuredClone(tur.durumVerisi as ZamanaYaymaDurumu);
    await besle(mumlar.filter((m) => m.openTime > kapsayan.openTime && m.openTime <= ilk.t));
    const sonra = tur.durumVerisi as ZamanaYaymaDurumu;
    expect(sonra.B.fills).toHaveLength(2);
    expect(sonra.bekleyen).toBeNull();
    const yalnizDolum = Math.min(once.low, ilk.p);
    expect(sonra.low).toBe(yalnizDolum); // kapsayan mumun dibi katılmadı
    expect(ilk.t).toBeLessThanOrEqual(kapsayan.closeTime);
  });

  it('hepsi-şimdi seçilince defterde tek dolum; parçalar karşılaştırmada', async () => {
    const k = { ...iyi, secim: 'now' as const };
    const w = { ...v, karar: k };
    const { tur, besle } = kur(w);
    await besle(kayitlar(v));
    expect(tur.durum).toBe('KAPANDI');
    expect(tur.dolumlar).toHaveLength(1);
    expect(tur.ucretP1x).toBe(v.p1x.now.ucret);
    expect(tur.netP1x).toBe(v.p1x.now.net);
    expect((tur.sonuc as unknown as ZamanaYaymaSonucu).planlar.spread.dolumSayisi).toBe(iyi.parca);
  });

  it('1m mum ya da kaynaklı tek fiyat örneği dışı kayıt reddedilir (sessiz yanlış takvim yok)', () => {
    const { motor, tur, saat } = kur(v);
    const m = mum(v.mumlar[v.mumlar.length - 1]!);
    const o = v.ornekler[v.ornekler.length - 1]!;
    saat(m.openTime + 900_000 + 1);
    expect(() => motor.mumlariIsle(tur.id, [{ ...m, closeTime: m.openTime + 899_999 }])).toThrow(RangeError);
    expect(() => motor.mumlariIsle(tur.id, [{ ...m, low: Number.NaN }])).toThrow(RangeError);
    const kaynaksiz: Mum = { openTime: o.t, closeTime: o.t, open: o.p, high: o.p, low: o.p, close: o.p, volume: 0 };
    expect(() => motor.mumlariIsle(tur.id, [kaynaksiz])).toThrow(/kaynaksız/);
    expect(() => motor.mumlariIsle(tur.id, [{ ...fiyatOrnegi(o.t, o.p, o.kaynak), high: o.p + 1 }])).toThrow(/tek fiyat/);
  });

  describe('planı bırakma (pilot "SEFERİ BIRAK")', () => {
    it('plan ortasında: VOID, kayıt kalır, net/seri yok, sefer açık → yeni plan kurulur', async () => {
      const { motor, sefer, tur, besle, saat } = kur(v);
      const mumlar = kayitlar(v);
      await besle(mumlar.slice(0, 6));
      const parca = (tur.durumVerisi as ZamanaYaymaDurumu).B.fills.length;
      expect(parca).toBeGreaterThan(1);
      const an = mumlar[5]!.closeTime + 10_000;
      saat(an);
      const canli: CanliFiyat = { sembol: iyi.sembol, fiyat: mumlar[5]!.close, zamanMs: an - 500 };
      zamanaYaymaKararVer(motor, { turId: tur.id, govde: { karar: { eylem: 'birak' } }, canli });
      expect(tur.durum).toBe('VOID');
      expect(tur.kapatan).toBe('OYUNCU');
      expect(tur.sonuc).toEqual({ void: 'BIRAKILDI', birakmaMs: an, parca, toplamParca: iyi.parca });
      expect(tur.netP1x).toBeNull();
      expect(bitenDeneyimMi(tur)).toBe(false);
      expect(sefer.durum).toBe('ACIK');
      expect(sefer.bakiyeP1x).toBe(sefer.baslangicP1x);
      expect(sefer.bitenTur).toBe(0);
      expect(tur.dolumlar.length).toBe(parca); // alınmış parçalar defterde kalır
      // kapalı tura ikinci karar
      expect(hataKodu(() => zamanaYaymaKararVer(motor, { turId: tur.id, govde: { karar: { eylem: 'birak' } }, canli }))).toBe('ROUND_CLOSED');
      // aynı seferde yeni plan
      const yeni = zamanaYaymaTurAc(motor, { seferId: sefer.id, govde: { kalip: 'zamana-yayma', karar: iyi }, canli, idemKey: 'p06:yeni' });
      expect(yeni.sira).toBe(2);
      expect(yeni.durum).toBe('ACIK');
    });

    it('plan süresi dolunca bırakma yok (WINDOW_CLOSED): sonuç belirlendi', async () => {
      const { motor, tur, besle, saat } = kur(v);
      await besle(kayitlar(v).filter((m) => m.openTime < v.pilot.endAt));
      saat(v.pilot.endAt);
      const canli: CanliFiyat = { sembol: iyi.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.pilot.endAt - 100 };
      expect(hataKodu(() => zamanaYaymaKararVer(motor, { turId: tur.id, govde: { karar: { eylem: 'birak' } }, canli }))).toBe('WINDOW_CLOSED');
      expect(tur.durum).toBe('ACIK');
    });

    it('geçersiz karar gövdesi → INVALID_DECISION', () => {
      const { motor, tur, saat } = kur(v);
      saat(v.baslangic.zamanMs + 2_000);
      const canli: CanliFiyat = { sembol: iyi.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs + 1_500 };
      const k = (govde: unknown) => hataKodu(() => zamanaYaymaKararVer(motor, { turId: tur.id, govde, canli }));
      expect(k({ karar: { eylem: 'durdur' } })).toBe('INVALID_DECISION');
      expect(k({ karar: { eylem: 'birak', fazla: 1 } })).toBe('INVALID_DECISION');
      expect(k({ eylem: 'birak' })).toBe('INVALID_DECISION');
      expect((tur as BellekTur).durum).toBe('ACIK');
    });
  });
});

// ─── J · Json hassasiyeti (DB) ──────────────────────────────────────────────

/** Bir durumdaki bütün sayıların yolları (iç içe); karşılaştırma için. */
function sayilar(x: unknown, yol = '$', out: Array<[string, number]> = []): Array<[string, number]> {
  if (typeof x === 'number') out.push([yol, x]);
  else if (Array.isArray(x)) x.forEach((e, i) => sayilar(e, `${yol}[${i}]`, out));
  else if (x && typeof x === 'object') for (const [k, e] of Object.entries(x)) sayilar(e, `${yol}.${k}`, out);
  return out;
}

describe('J · durumVerisi DB taşıması — ham SQL ::jsonb birebir, Prisma Json kırpar', () => {
  const UID = 'sk_train_p06_json_01';
  let turId = '';

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { id: UID } });
    await prisma.user.create({
      data: { id: UID, username: UID.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    });
    const sefer = await prisma.skTrainSefer.create({ data: { userId: UID, dersId: 'P06', icerikSurumu: 1, baslangicP1x: 500_000n, bakiyeP1x: 500_000n, hedefTur: 1 } });
    const tur = await prisma.skTrainTur.create({
      data: { seferId: sefer.id, userId: UID, sira: 1, kalip: 'zamana-yayma', sembol: 'BTCUSDT', aralik: YURUTME_ARALIGI, kararJson: {}, oyuncuKarari: true, idemKey: `${UID}:1` },
    });
    turId = tur.id;
  }, 60_000);

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: UID } }); // sefer/tur cascade
    await prisma.$disconnect();
  });

  const hamYaz = async (d: unknown) => {
    await prisma.$executeRaw`UPDATE "SkTrainTur" SET "sonucJson" = ${JSON.stringify(d)}::jsonb WHERE "id" = ${turId}`;
    return (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson;
  };

  it('ham SQL ::jsonb: her adımda DB gidiş-dönüşü, varsayılan plan pilotla yine bit bit aynı', async () => {
    const v = VEKTORLER.find((x) => x.karar.aralik === '1d')!;
    const { tur, besle } = kur(v);
    await besle(kayitlar(v), 997, hamYaz);
    expect(tur.durum).toBe('KAPANDI');
    const s = tur.sonuc as unknown as ZamanaYaymaSonucu;
    expect(s.planlar.spread).toMatchObject(pilotPlan(v.pilot.ozet.B, v.pilot.basabas.B));
    expect(s.planlar.now).toMatchObject(pilotPlan(v.pilot.ozet.A, v.pilot.basabas.A));
    expect(tur.netP1x).toBe(v.p1x[v.karar.secim].net);
  }, 60_000);

  it('ölçüm: Prisma Json yazımı aynı durumda haneleri kırpar (ham SQL şartının nedeni)', async () => {
    const v = VEKTORLER.find((x) => x.karar.aralik === '1d')!;
    const { tur, besle } = kur(v);
    await besle(kayitlar(v).filter((m) => m.openTime < v.pilot.endAt));
    const d = tur.durumVerisi;
    const ham = await hamYaz(d);
    await prisma.skTrainTur.update({ where: { id: turId }, data: { sonucJson: d as object } });
    const prismaYolu = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson;
    const once = sayilar(d);
    const fark = (okunan: unknown) => {
      const m = new Map(sayilar(okunan)); // jsonb anahtar sırasını değiştirir → yol ile karşılaştır
      return once.filter(([y, x]) => !m.has(y) || !Object.is(m.get(y), x));
    };
    const farkHam = fark(ham);
    const farkPrisma = fark(prismaYolu);
    expect(once.length).toBeGreaterThan(30);
    expect(farkHam).toHaveLength(0);
    // Bu satır kırmızıya dönerse Prisma düzeltmiş demektir: ham SQL şartı yeniden değerlendirilir.
    expect(farkPrisma.length).toBeGreaterThan(0);
  }, 60_000);
});
