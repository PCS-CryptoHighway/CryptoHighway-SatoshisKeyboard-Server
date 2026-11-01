/**
 * S-P06 (P06-PLAN §3) — kalıp `zamana-yayma` görünür durumu (pilot kare 3) + sonuç cümlesi (pilot `cumle` P06:605-635).
 * KARAR 146: tablo, fark, geri sayım ve parça anları sunucudan (`zamanaYaymaAnlik`); istemci hesaplamaz.
 * Gerçek P06 vektörü (`tests/sk/train/vektorler/p06.json`, pilotun kendi hesabı) bellek motorunda oynatılır;
 * aritmetik ve vektör değişmez (`sk-train-kalip-p06.test.ts` bit bit aynı kalır). DB'siz.
 */
import fs from 'fs';
import path from 'path';

import p06 from '../../src/content/sk/train/dersler/p06.json';
import type { Mum } from '../../src/features/market/klines.service';
import { BellekTurMotoru, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { KOSU_GRAFIGI_ARALIGI, trainKalipKaydi, zamanaYaymaGorunurDurum, zamanaYaymaOlayZilleri } from '../../src/features/sk-train/kalip.kayit';
import { olayZilMetni } from '../../src/features/sk-train/zil.metni';
import { TrainHatasi } from '../../src/features/sk-train/kalip.arayuz';
import {
  ARALIK_MS,
  P06_SABITLERI,
  PLANLAR,
  fiyatOrnegi,
  zamanaYaymaAnlik,
  zamanaYaymaKalibi,
  zamanaYaymaTurAc,
  type ZamanaYaymaDurumu,
  type ZamanaYaymaSonucu,
} from '../../src/features/sk-train/kalip/zamana-yayma';
import {
  CUMLE_DEGER_TURLERI,
  sablonTutuculari,
  zamanaYaymaCumleleri,
  zamanaYaymaDefterFarki,
  zamanaYaymaKarneNotu,
  type CumleSatiri,
  type ZamanaYaymaCumleGirdisi,
} from '../../src/features/sk-train/sonuc.cumlesi';
import { CumleSatiriSemasi, IKI_PLAN, KOSU_GRAFIGI_ARALIKLARI, ZamanaYaymaGorunurDurumSemasi, ZamanaYaymaOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.resolve(__dirname, '../..');
const DOSYA = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p06.json'), 'utf-8'));
const V: Herhangi[] = DOSYA.vektorler;
const SABITLER: DersSabitleri = P06_SABITLERI;
const kayit = () => trainKalipKaydi().find((k) => k.id === 'zamana-yayma')!;

const mum = ([openTime, open, high, low, close]: [number, number, number, number, number]): Mum => ({ openTime, open, high, low, close, volume: 0, closeTime: openTime + 59_999 });
const kayitlar = (v: Herhangi): Mum[] =>
  [...v.mumlar.map(mum), ...v.ornekler.map((o: Herhangi) => fiyatOrnegi(o.t, o.p, o.kaynak))].sort(
    (a, b) => a.openTime - b.openTime || (a.closeTime === a.openTime ? -1 : 0) - (b.closeTime === b.openTime ? -1 : 0),
  );

/** Worker gibi oynat (sk-train-kalip-p06 `kur` ile aynı akış); `sinir` verilirse o ana kadar. */
function oyna(v: Herhangi, sinir = Infinity) {
  let simdi = v.baslangic.zamanMs + 1_000;
  const motor = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [zamanaYaymaKalibi] });
  const sefer = motor.seferAc({ userId: 'u1', dersId: 'P06', icerikSurumu: 1, baslangicP1x: v.karar.tutar * 100, hedefTur: 1, sabitler: SABITLER });
  const canli: CanliFiyat = { sembol: v.karar.sembol, fiyat: v.baslangic.fiyat, zamanMs: v.baslangic.zamanMs };
  const tur = zamanaYaymaTurAc(motor, { seferId: sefer.id, govde: { kalip: 'zamana-yayma', karar: v.karar }, canli, idemKey: `g:${v.ad.slice(0, 2)}` });
  const m = kayitlar(v).filter((x) => x.openTime <= sinir);
  let i = 0;
  while (i < m.length && tur.durum === 'ACIK') {
    let j = Math.min(i + 997, m.length);
    while (j < m.length && m[j]!.openTime === m[j - 1]!.openTime) j += 1;
    const dilim = m.slice(i, j);
    i = j;
    simdi = Math.max(...dilim.map((x) => x.closeTime)) + 5_001;
    motor.mumlariIsle(tur.id, dilim);
    tur.durumVerisi = JSON.parse(JSON.stringify(tur.durumVerisi));
  }
  return tur;
}

type Ders = { metin: Record<'en' | 'tr', { sonucCumleleri: Record<string, string> }> };
const anahtarlar = (c: CumleSatiri[]) => c.map((x) => x.anahtar);
/** Her satır şemaya uyar, iki dilde şablonu var ve tutucular değer anahtarlarıyla birebir. */
function sozlesme(satirlar: CumleSatiri[]) {
  for (const s of satirlar) {
    CumleSatiriSemasi.parse(s);
    for (const dil of ['en', 'tr'] as const) {
      const sablon = (p06 as Ders).metin[dil].sonucCumleleri[s.anahtar];
      expect({ dil, anahtar: s.anahtar, t: typeof sablon === 'string' ? sablonTutuculari(sablon) : 'YOK' }).toEqual({ dil, anahtar: s.anahtar, t: Object.keys(s.degerler).sort() });
    }
  }
}

/** Pilot `cumle` dalının beklenen anahtar sırası (P06:605-635, p06.json anahtarları). */
function pilotDali(kaz: 'now' | 'spread' | null, yumusak: boolean, feeAyni: boolean, pick: 'now' | 'spread'): string[] {
  const out: string[] =
    kaz === 'spread' ? ['parcaliOnde', 'fiyatGeriledi', 'sonrakilerUcuz', 'ortParcali', 'ortHepsi', 'piyasaVerdi', 'duzYukseliste']
      : kaz === 'now' ? ['hepsiOnde', 'fiyatYukseldi', 'sonrakilerPahali', 'ortParcali', 'ortHepsi', 'yontemDegil', yumusak ? 'yineYumusatti' : 'yumusatmadiDa', 'enKotuParcali', 'enKotuHepsi']
        : ['berabere', yumusak ? 'yumusatti' : 'yumusatmadi', 'enKotuParcali', 'enKotuHepsi'];
  out.push('ucretHepsi', 'ucretParcali', ...(feeAyni ? ['ucretAyni', 'ucretBuyumedi'] : []), 'ucretSonrasi', 'secimin');
  out.push(...(kaz === null ? ['netOndeYok', 'dersYol'] : kaz === pick ? ['secimOnde', 'tekSefer'] : ['piyasaLehine', 'hukumDegil']));
  return out;
}

/** S-P06 d1: vektörün defter (P1x) farkı ve önde olanı — karne tablosunun NET satırları, berabere eşiği cent'te. */
function defterFarki(v: Herhangi): { farkP1x: number; onde: 'now' | 'spread' | null } {
  const farkP1x = v.p1x.spread.net - v.p1x.now.net;
  const esik = Math.round(v.pilot.karne.tie * 100);
  return { farkP1x, onde: Math.abs(farkP1x) <= esik ? null : farkP1x > 0 ? 'spread' : 'now' };
}

describe('S-P06 · sonuç cümlesi = pilot cumle() dalları, para sayıları defterden (gerçek P06 vektörü)', () => {
  for (const v of V) {
    it(`${v.ad.slice(0, 2)}: kapanan planın karnesi → pilot dalı + defter (P1x) sayıları`, () => {
      const tur = oyna(v);
      expect(tur.durum).toBe('KAPANDI');
      const s = tur.sonuc as unknown as ZamanaYaymaSonucu;
      const k = kayit().karne!(SABITLER, { dersId: 'P06', durum: 'BITTI', baslangicP1x: 0, turlar: [{ durum: 'KAPANDI', sonuc: tur.sonuc, netP1x: tur.netP1x }], dersTurlari: [] } as Herhangi) as Herhangi;
      expect(k.plan).toBe(tur.sonuc);
      expect(k.not).toEqual(zamanaYaymaKarneNotu());
      const p = v.pilot;
      const df = defterFarki(v);
      expect(df.onde).toBe(p.karne.kaz); // 7 vektörde defter dalı pilot dalıyla aynı (yalnız sayılar cent'e oturur)
      expect(k.defterFarki).toEqual(df);
      const c: CumleSatiri[] = k.cumle;
      expect(anahtarlar(c)).toEqual(pilotDali(df.onde, p.karne.yumusak, v.p1x.now.ucret === v.p1x.spread.ucret, v.karar.secim));
      sozlesme(c);
      const deger = (anahtar: string, ad: string) => c.find((x) => x.anahtar === anahtar)?.degerler[ad];
      const gapAnahtari = df.onde === 'spread' ? 'parcaliOnde' : df.onde === 'now' ? 'hepsiOnde' : 'berabere';
      expect(deger(gapAnahtari, 'gap')).toEqual({ tur: 'tutar', deger: Math.abs(df.farkP1x), ondalik: 2 });
      if (p.karne.kaz) {
        expect(deger('ortParcali', 'aS')).toEqual({ tur: 'fiyat', deger: p.ozet.B.avg, ondalik: 2 });
        expect(deger('ortHepsi', 'aA')).toEqual({ tur: 'fiyat', deger: p.ozet.A.avg, ondalik: 2 });
      } else {
        expect(deger('berabere', 'amt')).toEqual({ tur: 'tutar', deger: v.karar.tutar * 100, ondalik: 0 });
      }
      if (p.karne.kaz !== 'spread') {
        expect(deger('enKotuParcali', 'wS')).toEqual({ tur: 'para', deger: Math.round(p.ozet.B.worst * 100), ondalik: 2 });
        expect(deger('enKotuHepsi', 'wA')).toEqual({ tur: 'para', deger: Math.round(p.ozet.A.worst * 100), ondalik: 2 });
      }
      expect(deger('ucretHepsi', 'fA')).toEqual({ tur: 'para', deger: -v.p1x.now.ucret, ondalik: 2 });
      expect(deger('ucretParcali', 'fS')).toEqual({ tur: 'para', deger: -v.p1x.spread.ucret, ondalik: 2 });
      expect(deger('ucretParcali', 'n')).toEqual({ tur: 'sayi', deger: p.B.fills.length, ondalik: 0 });
      expect(deger('secimin', 'pick')).toEqual({ tur: 'plan', deger: v.karar.secim, ondalik: 0 });
      if (p.karne.kaz && p.karne.kaz !== v.karar.secim) expect(deger('piyasaLehine', 'fav')).toEqual({ tur: 'plan', deger: p.karne.kaz, ondalik: 0 });
      // karnenin plan alanları cümleye birebir giren sayılar (ayrı bir hesap yok)
      expect(s.planlar.spread.dolumSayisi).toBe(p.B.fills.length);
      // D1: aynı kartta tek sayı — cümlenin farkı/ücretleri karne tablosunun NET/FEE satırlarıyla birebir
      expect(Math.abs(df.farkP1x)).toBe(Math.abs(s.planlar.spread.netP1x - s.planlar.now.netP1x));
      expect([deger('ucretHepsi', 'fA')!.deger, deger('ucretParcali', 'fS')!.deger]).toEqual([-s.planlar.now.ucretP1x, -s.planlar.spread.ucretP1x]);
      expect(c.some((x) => x.anahtar === 'ucretAyni')).toBe(s.planlar.now.ucretP1x === s.planlar.spread.ucretP1x);
    });
  }

  it('D1 (DENETIM-INIS-P06b): S3 kartında çelişki yok — fark $14.39 (NET farkı, pilot $14.33 değil) · ücret −$9.94 (aynı ücret satırı yok)', () => {
    const v = V[2];
    const k = kayit().karne!(SABITLER, { dersId: 'P06', durum: 'BITTI', baslangicP1x: 0, turlar: [{ durum: 'KAPANDI', sonuc: oyna(v).sonuc, netP1x: 0 }], dersTurlari: [] } as Herhangi) as Herhangi;
    const s = k.plan as ZamanaYaymaSonucu;
    expect([s.planlar.now.netP1x, s.planlar.spread.netP1x, s.planlar.now.ucretP1x, s.planlar.spread.ucretP1x]).toEqual([-4278, -2839, 1000, 994]);
    expect(Math.round(s.fark * 100)).toBe(1433); // pilot kaydı değişmez (vektör)
    expect(k.defterFarki).toEqual({ farkP1x: 1439, onde: 'spread' });
    const c: CumleSatiri[] = k.cumle;
    expect(c[0]).toEqual({ anahtar: 'parcaliOnde', degerler: { gap: { tur: 'tutar', deger: 1439, ondalik: 2 } } });
    expect(c.find((x) => x.anahtar === 'ucretParcali')!.degerler.fS).toEqual({ tur: 'para', deger: -994, ondalik: 2 });
    expect(anahtarlar(c)).not.toContain('ucretAyni');
  });

  it('vektör dalları: önde iki yön + berabere · seçim önde / öbürü / yok · yumuşattı / yumuşatmadı (berabere)', () => {
    const daliler = V.map((v) => `${v.pilot.karne.kaz}|${v.pilot.karne.kaz === null ? 'yok' : v.pilot.karne.kaz === v.karar.secim}|${v.pilot.karne.yumusak}`);
    expect(new Set(daliler)).toEqual(new Set(['spread|true|true', 'now|true|true', 'spread|false|true', 'now|false|true', 'null|yok|true', 'null|yok|false']));
  });

  // berabere eşiği $1 = 100 cent; fark = spread.netP1x − now.netP1x (now.netP1x = 0)
  const TABAN: ZamanaYaymaCumleGirdisi = {
    plan: { tutar: 1000, secim: 'spread' }, berabereEsigi: 1, yumusatti: false,
    planlar: { now: { ort: 100.5, ucretP1x: 100, netP1x: 0, enKotu: -7.891, dolumSayisi: 1 }, spread: { ort: 101.25, ucretP1x: 100, netP1x: -1235, enKotu: -9.004, dolumSayisi: 4 } },
  };
  const NET: Record<'now' | 'spread' | 'yok', number> = { now: -1235, spread: 300, yok: -40 };
  const farkla = (netP1x: number, g: Partial<ZamanaYaymaCumleGirdisi> = {}): ZamanaYaymaCumleGirdisi => ({ ...TABAN, ...g, planlar: { ...TABAN.planlar, spread: { ...TABAN.planlar.spread, netP1x } } });
  it('hepsi şimdi önde + yumuşatmadı da (gerçek vektörde çıkmayan dal): pilot sırası', () => {
    const c = zamanaYaymaCumleleri(TABAN);
    expect(anahtarlar(c)).toEqual(pilotDali('now', false, true, 'spread'));
    expect(c.find((x) => x.anahtar === 'enKotuParcali')!.degerler.wS).toEqual({ tur: 'para', deger: -900, ondalik: 2 });
    sozlesme(c);
  });
  it('hepsi şimdi önde + yine yumuşattı', () => {
    expect(anahtarlar(zamanaYaymaCumleleri({ ...TABAN, yumusatti: true }))).toEqual(pilotDali('now', true, true, 'spread'));
  });
  it('ücret: «aynı ücret» yalnız iki FEE satırı (cent) birebir eşitse; değerler defter centi', () => {
    const fark = (u: number) => zamanaYaymaCumleleri({ ...TABAN, planlar: { ...TABAN.planlar, spread: { ...TABAN.planlar.spread, ucretP1x: u } } });
    expect(anahtarlar(fark(101))).toEqual(pilotDali('now', false, false, 'spread')); // bir cent fazla
    expect(anahtarlar(fark(99))).toEqual(pilotDali('now', false, false, 'spread')); // bir cent eksik (mutlak)
    expect(anahtarlar(fark(100))).toEqual(pilotDali('now', false, true, 'spread'));
    expect(fark(101).find((x) => x.anahtar === 'ucretParcali')!.degerler.fS).toEqual({ tur: 'para', deger: -101, ondalik: 2 });
    expect(fark(101).find((x) => x.anahtar === 'ucretHepsi')!.degerler.fA).toEqual({ tur: 'para', deger: -100, ondalik: 2 });
  });
  it('defter farkı: NET satırları farkı; berabere eşiği cent\'te dahil (≤), işaret önde olanı seçer', () => {
    const df = (netP1x: number) => zamanaYaymaDefterFarki(farkla(netP1x));
    expect([df(100), df(-100), df(101), df(-101), df(0)]).toEqual([
      { farkP1x: 100, onde: null }, { farkP1x: -100, onde: null }, { farkP1x: 101, onde: 'spread' }, { farkP1x: -101, onde: 'now' }, { farkP1x: 0, onde: null },
    ]);
    // fark iki NET'in farkı (yalnız biri değil); eşik tutardan bağımsız, berabereEsigi'nden
    expect(zamanaYaymaDefterFarki({ berabereEsigi: 0.5, planlar: { now: { ...TABAN.planlar.now, netP1x: 40 }, spread: { ...TABAN.planlar.spread, netP1x: 100 } } })).toEqual({ farkP1x: 60, onde: 'spread' });
    expect(anahtarlar(zamanaYaymaCumleleri(farkla(101)))[0]).toBe('parcaliOnde');
    expect(anahtarlar(zamanaYaymaCumleleri(farkla(100)))[0]).toBe('berabere');
    expect(anahtarlar(zamanaYaymaCumleleri(farkla(-101)))[0]).toBe('hepsiOnde');
  });
  it('parçalı önde: ortalamalar, en kötü an satırı yok; seçim öbürüyse `fav` = önde olan plan', () => {
    const c = zamanaYaymaCumleleri(farkla(NET.spread, { plan: { tutar: 1000, secim: 'now' } }));
    expect(anahtarlar(c)).toEqual(pilotDali('spread', false, true, 'now'));
    expect(c.find((x) => x.anahtar === 'piyasaLehine')!.degerler.fav).toEqual({ tur: 'plan', deger: 'spread', ondalik: 0 });
    expect(c.find((x) => x.anahtar === 'parcaliOnde')!.degerler.gap).toEqual({ tur: 'tutar', deger: 300, ondalik: 2 });
  });
  it('berabere: tutar ondalıksız, fark mutlak değer; yumuşattı dalı', () => {
    const c = zamanaYaymaCumleleri(farkla(NET.yok, { yumusatti: true }));
    expect(anahtarlar(c)).toEqual(pilotDali(null, true, true, 'spread'));
    expect(c[0]!.degerler).toEqual({ gap: { tur: 'tutar', deger: 40, ondalik: 2 }, amt: { tur: 'tutar', deger: 100_000, ondalik: 0 } });
  });
  it('p06.json sonucCumleleri: kurucu + karne notu her anahtarı kullanır (ölü şablon yok)', () => {
    const kullanilan = new Set<string>(zamanaYaymaKarneNotu().map((x) => x.anahtar));
    for (const onde of ['now', 'spread', 'yok'] as const) for (const y of [true, false]) for (const secim of PLANLAR) for (const u of [100, 200]) {
      const g = farkla(NET[onde], { yumusatti: y, plan: { tutar: 1000, secim } });
      const c = zamanaYaymaCumleleri({ ...g, planlar: { ...g.planlar, spread: { ...g.planlar.spread, ucretP1x: u } } });
      sozlesme(c);
      c.forEach((x) => kullanilan.add(x.anahtar));
    }
    sozlesme(zamanaYaymaKarneNotu());
    expect([...kullanilan].sort()).toEqual(Object.keys((p06 as Ders).metin.en.sonucCumleleri).sort());
    expect(Object.keys((p06 as Ders).metin.tr.sonucCumleleri).sort()).toEqual(Object.keys((p06 as Ders).metin.en.sonucCumleleri).sort());
  });
  it('`plan` değer türü: şema dize kabul eder; boş dize ve bilinmeyen tür reddedilir', () => {
    expect(CUMLE_DEGER_TURLERI).toContain('plan');
    expect(CumleSatiriSemasi.safeParse({ anahtar: 'secimin', degerler: { pick: { tur: 'plan', deger: 'now', ondalik: 0 } } }).success).toBe(true);
    expect(CumleSatiriSemasi.safeParse({ anahtar: 'secimin', degerler: { pick: { tur: 'plan', deger: '', ondalik: 0 } } }).success).toBe(false);
    expect(CumleSatiriSemasi.safeParse({ anahtar: 'secimin', degerler: { pick: { tur: 'planx', deger: 'now', ondalik: 0 } } }).success).toBe(false);
  });
  it('açık sefer (kapanan tur yok) → karne null; VOID tur karneye girmez', () => {
    const k = kayit().karne!;
    expect(k(SABITLER, { dersId: 'P06', durum: 'ACIK', baslangicP1x: 0, turlar: [], dersTurlari: [] } as Herhangi)).toBeNull();
    expect(k(SABITLER, { dersId: 'P06', durum: 'ACIK', baslangicP1x: 0, turlar: [{ durum: 'VOID', sonuc: { void: 'BIRAKILDI' }, netP1x: null }], dersTurlari: [] } as Herhangi)).toBeNull();
  });
});

describe('S-P06 · görünür durum = zamanaYaymaAnlik (pilot kare 3; istemci hesaplamaz)', () => {
  const v = V.find((x) => x.anlik)!;
  const a = v.anlik;
  const acikTur = () => oyna(v, a.mumOpenTime);
  const canli = (fiyat: number, sembol = v.karar.sembol): CanliFiyat => ({ sembol, fiyat, zamanMs: a.mumOpenTime + 60_000 });
  const gorunur = (durum: string, d: ZamanaYaymaDurumu, c?: CanliFiyat | null) =>
    kayit().gorunurDurum!(SABITLER, { durum, durumVerisi: d } as Herhangi, c) as Herhangi;

  it('plan ortasında canlı fiyatla: tablo + fark + parça + geri sayım = pilot seferCiz sayıları', () => {
    const tur = acikTur();
    expect(tur.durum).toBe('ACIK');
    const d = tur.durumVerisi as ZamanaYaymaDurumu;
    const once = JSON.stringify(d);
    const g = gorunur('ACIK', d, canli(a.fiyat));
    expect(JSON.stringify(d)).toBe(once); // saf
    for (const [plan, e] of [['now', a.A], ['spread', a.B]] as const) {
      expect(g.planlar[plan]).toEqual({ ort: e.avg, adet: e.qty, nakit: e.cash, deger: e.val, ucret: e.fee, net: e.pl, enKotu: e.worst });
    }
    expect(g.fark).toBe(a.fark);
    expect(g.parca).toBe(a.parca);
    expect(g.toplamParca).toBe(v.karar.parca);
    expect(g.siradakiParcaMs).toBe(a.siradakiParcaMs);
    expect(g.planBitisMs).toBe(v.pilot.endAt);
    expect(g.baslangicMs).toBe(v.pilot.startAt);
    expect(g.plan).toEqual(v.karar);
    expect(g.canli).toEqual({ fiyat: a.fiyat, zamanMs: a.mumOpenTime + 60_000 });
    // parça anları = pilotun ilk `parca` dolumu; hepsi-şimdinin tek dolumu
    const f = (x: Herhangi) => ({ zamanMs: x.t, fiyat: x.p, usd: x.usd, adet: x.q });
    expect(g.dolumlar.spread).toEqual(v.pilot.B.fills.slice(0, a.parca).map(f));
    expect(g.dolumlar.now).toEqual(v.pilot.A.fills.map(f));
    // dip/tepe: işlenmiş yol + canlı fiyat
    expect(g.dip).toBe(Math.min(d.low, a.fiyat));
    expect(g.tepe).toBe(Math.max(d.high, a.fiyat));
    const yeniDip = gorunur('ACIK', d, canli(d.low - 1));
    expect([yeniDip.dip, yeniDip.tepe]).toEqual([d.low - 1, d.high]);
    const yeniTepe = gorunur('ACIK', d, canli(d.high + 1));
    expect([yeniTepe.dip, yeniTepe.tepe]).toEqual([d.low, d.high + 1]);
    expect(ZamanaYaymaGorunurDurumSemasi.parse(g)).toEqual(g);
  });

  it('canlı fiyat yok / başka sembol: fiyat isteyen sayılar null, iskelet ve fiyat istemeyenler aynı', () => {
    const d = acikTur().durumVerisi as ZamanaYaymaDurumu;
    const ref = zamanaYaymaAnlik(d, d.B.fills[d.B.fills.length - 1]!.p);
    for (const c of [null, undefined, canli(a.fiyat, 'ETHUSDT'), canli(0)]) {
      const g = gorunur('ACIK', d, c);
      expect([g.canli, g.fark, g.planlar.now.deger, g.planlar.now.net, g.planlar.spread.deger, g.planlar.spread.net]).toEqual([null, null, null, null, null, null]);
      for (const plan of PLANLAR) {
        const { ort, adet, nakit, ucret, enKotu } = ref.planlar[plan];
        expect(g.planlar[plan]).toEqual({ ort, adet, nakit, ucret, enKotu, deger: null, net: null });
        expect(g.planlar[plan].enKotu).toBe(plan === 'now' ? d.A.worst : d.B.worst); // işlenmiş yolun en kötüsü (canlı işaret yok)
      }
      expect([g.dip, g.tepe, g.parca, g.siradakiParcaMs]).toEqual([d.low, d.high, a.parca, a.siradakiParcaMs]);
    }
  });

  it('bitmiş / VOID tur: canlı fiyat okunmaz; siradakiParcaMs null (hepsi alındı)', () => {
    const tur = oyna(v);
    expect(tur.durum).toBe('KAPANDI');
    const d = tur.durumVerisi as ZamanaYaymaDurumu;
    for (const durum of ['KAPANDI', 'VOID']) {
      const g = gorunur(durum, d, canli(a.fiyat));
      expect([g.canli, g.fark, g.planlar.spread.deger]).toEqual([null, null, null]);
      expect(g.siradakiParcaMs).toBeNull();
      expect(g.parca).toBe(v.karar.parca);
      expect(g.dolumlar.spread).toHaveLength(v.karar.parca);
    }
    expect(zamanaYaymaGorunurDurum(d, canli(a.fiyat))).toEqual(zamanaYaymaGorunurDurum(d, null)); // varsayılan: açık sayılmaz
  });

  it('d2 · turBitisMs: açık turda null (plan saati bitse de); kapanınca turun gerçek kapanış anı ≠ planBitisMs', () => {
    const acik = acikTur();
    const da = acik.durumVerisi as ZamanaYaymaDurumu;
    expect(gorunur('ACIK', da, canli(a.fiyat)).turBitisMs).toBeNull();
    // açık tura kapanış anı verilse de (tutarsız çağrı) null: kapanış yalnız terminal turda
    expect(kayit().gorunurDurum!(SABITLER, { durum: 'ACIK', durumVerisi: da, kapandiMs: 123 } as Herhangi, canli(a.fiyat))).toMatchObject({ turBitisMs: null });
    const tur = oyna(v);
    expect(tur.durum).toBe('KAPANDI');
    expect(tur.kapandiMs).not.toBeNull();
    const d = tur.durumVerisi as ZamanaYaymaDurumu;
    const g = kayit().gorunurDurum!(SABITLER, { durum: 'KAPANDI', durumVerisi: d, kapandiMs: tur.kapandiMs } as Herhangi, null) as Herhangi;
    expect([g.planBitisMs, g.turBitisMs]).toEqual([v.pilot.endAt, tur.kapandiMs]);
    expect(g.turBitisMs).toBeGreaterThan(g.planBitisMs); // tur plan saatinden SONRA kapanır (ilk gerçek fiyat + worker)
    // planBitisMs = son parça + bir aralık (son parça anı değil)
    expect(g.planBitisMs - g.dolumlar.spread[g.dolumlar.spread.length - 1].zamanMs).toBeGreaterThan(0);
    expect(g.planBitisMs).toBe(v.pilot.startAt + v.karar.parca * ARALIK_MS[v.karar.aralik]!);
    // eski çağıran (kapanış anı vermeyen) → null, uydurma an yok
    expect(gorunur('KAPANDI', d, null).turBitisMs).toBeNull();
    expect(ZamanaYaymaGorunurDurumSemasi.safeParse({ ...g, turBitisMs: undefined }).success).toBe(false); // alan zorunlu, null serbest
  });

  it('S1 koşu grafiği: plan aralığından (1m → 1m · 1h → 5m · 4h → 15m · 1d → 1h), başlangıç = START', () => {
    expect(KOSU_GRAFIGI_ARALIGI).toEqual({ '1m': '1m', '1h': '5m', '4h': '15m', '1d': '1h' });
    expect(Object.keys(KOSU_GRAFIGI_ARALIGI).sort()).toEqual(Object.keys(ARALIK_MS).sort());
    expect([...new Set(Object.values(KOSU_GRAFIGI_ARALIGI))].sort()).toEqual([...KOSU_GRAFIGI_ARALIKLARI].sort());
    const gorulen = new Set<string>();
    for (const x of V) {
      const tur = oyna(x);
      const g = gorunur('ACIK', tur.durumVerisi as ZamanaYaymaDurumu, null);
      expect(g.grafik).toEqual({ aralik: KOSU_GRAFIGI_ARALIGI[x.karar.aralik], baslangicMs: x.pilot.startAt });
      gorulen.add(x.karar.aralik);
    }
    expect(gorulen).toEqual(new Set(['1m', '1h', '4h', '1d']));
    const d = acikTur().durumVerisi as ZamanaYaymaDurumu;
    expect(() => zamanaYaymaGorunurDurum({ ...d, iv: '2h' }, null)).toThrow(/koşu grafiği/);
  });

  it('kayıt: canlıGorunur açık (GET /sefer son taze fiyatı verir); şema katı, plan anahtarları kalıbınki', () => {
    expect(kayit().canliGorunur).toBe(true);
    expect([...IKI_PLAN]).toEqual([...PLANLAR]);
    const d = acikTur().durumVerisi as ZamanaYaymaDurumu;
    const g = gorunur('ACIK', d, canli(a.fiyat));
    expect(ZamanaYaymaGorunurDurumSemasi.safeParse({ ...g, fazla: 1 }).success).toBe(false);
    expect(ZamanaYaymaGorunurDurumSemasi.safeParse({ ...g, fark: undefined }).success).toBe(false); // alan zorunlu, null serbest
    expect(ZamanaYaymaGorunurDurumSemasi.safeParse({ ...g, plan: { ...g.plan, secim: 'x' } }).success).toBe(false);
    expect(ZamanaYaymaGorunurDurumSemasi.safeParse({ ...g, grafik: { ...g.grafik, aralik: '4h' } }).success).toBe(false);
  });
});

describe('S-P06 · S4 parça zili (her dolum zile tek kalıcı kayıt; push/toast yok)', () => {
  const v = V.find((x) => x.anlik)!;
  it('yeni dolumlar → olay `parca:<k>`, an = dolum anı, cümle {{p1}} parça · {{p2}} toplam · {{p3}} dolum fiyatı', () => {
    const tam = oyna(v).durumVerisi as ZamanaYaymaDurumu;
    const yarim = { ...tam, B: { ...tam.B, fills: tam.B.fills.slice(0, 2) } };
    const o = kayit().olayZilleri!(SABITLER, yarim, tam);
    expect(o.map((x) => x.olay)).toEqual(tam.B.fills.slice(2).map((_, i) => `parca:${i + 3}`));
    expect(o.map((x) => x.anMs)).toEqual(tam.B.fills.slice(2).map((f) => f.t));
    expect(o[0]).toEqual({
      olay: 'parca:3', anMs: tam.B.fills[2]!.t,
      cumle: { anahtar: 'train:zamanaYayma.olay.parca', degerler: { p1: { tur: 'sayi', deger: 3, ondalik: 0 }, p2: { tur: 'sayi', deger: tam.n, ondalik: 0 }, p3: { tur: 'fiyat', deger: tam.B.fills[2]!.p, ondalik: 2 } } },
      veri: { parca: '3', toplamParca: String(tam.n) },
    });
    o.forEach((x) => CumleSatiriSemasi.parse(x.cumle));
    // plan ortasında da {{p2}} planın toplam parçasıdır, alınan dolum sayısı değil (z04: tam planda ikisi eşit)
    const ucuncu = { ...tam, B: { ...tam.B, fills: tam.B.fills.slice(0, 3) } };
    const orta = kayit().olayZilleri!(SABITLER, yarim, ucuncu);
    expect(orta.map((x) => [x.olay, x.cumle.degerler.p2!.deger, x.veri!.toplamParca])).toEqual([['parca:3', tam.n, String(tam.n)]]);
    expect(tam.n).toBeGreaterThan(3);
    // metin i18n `train:` kataloğundan iki dilde çözülür (uydurma metin yok)
    const m = olayZilMetni(o[0]!.cumle, 'P06', undefined)!;
    expect(m.en.govde).toMatch(new RegExp(`^Slice 3 / ${tam.n} bought at \\$[0-9,.]+\\.$`));
    expect(m.tr.govde).toMatch(new RegExp(`^Parça 3 / ${tam.n} \\$[0-9.,]+ fiyatından alındı\\.$`));
    expect(m.en.baslik).toBe('Train · P06');
  });
  it('değişiklik yoksa olay yok; önceki durum yoksa START parçası da sayılır; bozuk durum boş', () => {
    const d = oyna(v, v.baslangic.zamanMs).durumVerisi as ZamanaYaymaDurumu;
    expect(d.B.fills).toHaveLength(1);
    expect(zamanaYaymaOlayZilleri(d, d)).toEqual([]);
    expect(zamanaYaymaOlayZilleri(null, d).map((x) => x.olay)).toEqual(['parca:1']);
    expect(zamanaYaymaOlayZilleri(d, null)).toEqual([]);
    expect(zamanaYaymaOlayZilleri(d, {})).toEqual([]);
  });
});

describe('S-P06 · kurulum önizlemesi (pilot kare 2 özeti; istemci para/ücret hesaplamaz — KARAR 61)', () => {
  const SAB = (p06 as Herhangi).sabitler as DersSabitleri;
  const SIMDI = 1_800_000_000_000;
  const canlilar: Record<string, CanliFiyat | null> = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: 70_000.5, zamanMs: SIMDI - 900 }, ETHUSDT: null, SOLUSDT: { sembol: 'SOLUSDT', fiyat: 150.25, zamanMs: SIMDI - 100 } };
  // kaynak yanlış sembol dönerse (ör. önbellek karışması) o sembol OFFLINE sayılır — başka coinin fiyatı yazılmaz
  const yanlis: Record<string, CanliFiyat | null> = { ...canlilar, ETHUSDT: { sembol: 'BTCUSDT', fiyat: 1, zamanMs: SIMDI } };
  const onizle = (sorgu: Record<string, unknown>) =>
    kayit().onizleme!({ dersId: 'P06', sabitler: SAB, sorgu, simdiMs: SIMDI, kapanmisMumlar: async () => null, canli: async (x) => canlilar[x] ?? null }) as Promise<Herhangi>;

  it('sorgusuz: ders varsayılanı (CFG_*); seçenekler ders sabitlerinden; sembol başına canlı fiyat (bayat → null)', async () => {
    const o = ZamanaYaymaOnizlemeDtoSemasi.parse(await onizle({}));
    expect(o.plan).toEqual({ sembol: 'BTCUSDT', tutar: 5000, parca: 7, aralik: '1d' });
    expect(o.varsayilan).toEqual(o.plan);
    expect(o.secenekler).toEqual({ semboller: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], tutarlar: [1000, 5000, 10000], parcalar: [4, 7, 10, 14], araliklar: ['1m', '1h', '4h', '1d'] });
    expect([o.hepsiSimdiUsd, o.parcaUsd, o.ucretOrani, o.aralikMs, o.bitisMs]).toEqual([5000, 5000 / 7, 0.001, 864e5, SIMDI + 7 * 864e5]);
    expect(o.ucret).toEqual({ now: 5, spread: 4.97 }); // N6: 7 × 71 cent (kayan nokta 4.999999999999999 değil)
    // dolum başına yuvarlama yukarı da gider: 10000/7 × 0,001 = 1,4286 $ → 143 cent × 7 = 10,01 $ (defter de böyle yazar)
    expect((await onizle({ tutar: '10000', parca: '7' })).ucret).toEqual({ now: 10, spread: 10.01 });
    expect(o.canli).toEqual({ BTCUSDT: { fiyat: 70_000.5, zamanMs: SIMDI - 900 }, ETHUSDT: null, SOLUSDT: { fiyat: 150.25, zamanMs: SIMDI - 100 } });
    const y = ZamanaYaymaOnizlemeDtoSemasi.parse(
      await kayit().onizleme!({ dersId: 'P06', sabitler: SAB, sorgu: {}, simdiMs: SIMDI, kapanmisMumlar: async () => null, canli: async (x) => yanlis[x] ?? null }),
    );
    expect(y.canli.ETHUSDT).toBeNull();
  });

  it('her gerçek vektör planı: ücret = defterin dolum başına cent ücreti (karne FEE satırı), sente yuvarlı; parça = slice', async () => {
    for (const x of V) {
      const { sembol, tutar, parca, aralik } = x.karar;
      const o = await onizle({ sembol, tutar: String(tutar), parca: String(parca), aralik }); // sorgu dizesi (Express)
      expect([x.ad.slice(0, 2), o.ucret.now, o.ucret.spread, o.parcaUsd, o.hepsiSimdiUsd]).toEqual([x.ad.slice(0, 2), x.p1x.now.ucret / 100, x.p1x.spread.ucret / 100, x.pilot.slice, tutar]);
      for (const u of [o.ucret.now, o.ucret.spread]) expect(Math.round(u * 100) / 100).toBe(u);
      expect(o.bitisMs - SIMDI).toBe(x.pilot.endAt - x.pilot.startAt);
    }
  });

  it('seçenek dışı ya da bozuk sorgu → 400 INVALID_DECISION (alan adlarıyla); tur açılmaz', async () => {
    const hata = async (q: Record<string, unknown>) => {
      try {
        await onizle(q);
      } catch (e) {
        expect(e).toBeInstanceOf(TrainHatasi);
        return [(e as TrainHatasi).kod, (e as Herhangi).ayrinti];
      }
      return 'geçti';
    };
    expect(await hata({ tutar: '2000' })).toEqual(['INVALID_DECISION', { hatalar: ['tutar'] }]);
    expect(await hata({ parca: '5', aralik: '2h', sembol: 'DOGEUSDT' })).toEqual(['INVALID_DECISION', { hatalar: ['sembol', 'parca', 'aralik'] }]);
    expect(await hata({ fazla: '1' })).toEqual(['INVALID_DECISION', { alanlar: [''] }]);
    expect(await hata({ tutar: 'abc' })).toEqual(['INVALID_DECISION', { alanlar: ['tutar'] }]);
    expect(await hata({ tutar: ['1000', '5000'] })).toEqual(['INVALID_DECISION', { alanlar: ['tutar'] }]);
    expect(await hata({ tutar: '1000.5' })).toEqual(['INVALID_DECISION', { alanlar: ['tutar'] }]);
  });
});
