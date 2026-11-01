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
import { KOSU_GRAFIGI_ARALIGI, trainKalipKaydi, zamanaYaymaGorunurDurum } from '../../src/features/sk-train/kalip.kayit';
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
  zamanaYaymaKarneNotu,
  type CumleSatiri,
  type ZamanaYaymaCumleGirdisi,
} from '../../src/features/sk-train/sonuc.cumlesi';
import { CumleSatiriSemasi, IKI_PLAN, KOSU_GRAFIGI_ARALIKLARI, ZamanaYaymaGorunurDurumSemasi } from '../../src/features/sk-train/train.schema';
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

describe('S-P06 · sonuç cümlesi = pilot cumle() dalları (gerçek P06 vektörü)', () => {
  for (const v of V) {
    it(`${v.ad.slice(0, 2)}: kapanan planın karnesi → pilot dalı + pilot sayıları`, () => {
      const tur = oyna(v);
      expect(tur.durum).toBe('KAPANDI');
      const s = tur.sonuc as unknown as ZamanaYaymaSonucu;
      const k = kayit().karne!(SABITLER, { dersId: 'P06', durum: 'BITTI', baslangicP1x: 0, turlar: [{ durum: 'KAPANDI', sonuc: tur.sonuc, netP1x: tur.netP1x }], dersTurlari: [] } as Herhangi) as Herhangi;
      expect(k.plan).toBe(tur.sonuc);
      expect(k.not).toEqual(zamanaYaymaKarneNotu());
      const p = v.pilot;
      const c: CumleSatiri[] = k.cumle;
      expect(anahtarlar(c)).toEqual(pilotDali(p.karne.kaz, p.karne.yumusak, Math.abs(p.A.fee - p.B.fee) < 0.005, v.karar.secim));
      sozlesme(c);
      const deger = (anahtar: string, ad: string) => c.find((x) => x.anahtar === anahtar)?.degerler[ad];
      const gapAnahtari = p.karne.kaz === 'spread' ? 'parcaliOnde' : p.karne.kaz === 'now' ? 'hepsiOnde' : 'berabere';
      expect(deger(gapAnahtari, 'gap')).toEqual({ tur: 'tutar', deger: Math.round(Math.abs(p.karne.d) * 100), ondalik: 2 });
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
      expect(deger('ucretHepsi', 'fA')).toEqual({ tur: 'para', deger: -Math.round(p.A.fee * 100), ondalik: 2 });
      expect(deger('ucretParcali', 'fS')).toEqual({ tur: 'para', deger: -Math.round(p.B.fee * 100), ondalik: 2 });
      expect(deger('ucretParcali', 'n')).toEqual({ tur: 'sayi', deger: p.B.fills.length, ondalik: 0 });
      expect(deger('secimin', 'pick')).toEqual({ tur: 'plan', deger: v.karar.secim, ondalik: 0 });
      if (p.karne.kaz && p.karne.kaz !== v.karar.secim) expect(deger('piyasaLehine', 'fav')).toEqual({ tur: 'plan', deger: p.karne.kaz, ondalik: 0 });
      // karnenin plan alanları cümleye birebir giren sayılar (ayrı bir hesap yok)
      expect(s.planlar.spread.dolumSayisi).toBe(p.B.fills.length);
    });
  }

  it('vektör dalları: önde iki yön + berabere · seçim önde / öbürü / yok · yumuşattı / yumuşatmadı (berabere)', () => {
    const daliler = V.map((v) => `${v.pilot.karne.kaz}|${v.pilot.karne.kaz === null ? 'yok' : v.pilot.karne.kaz === v.karar.secim}|${v.pilot.karne.yumusak}`);
    expect(new Set(daliler)).toEqual(new Set(['spread|true|true', 'now|true|true', 'spread|false|true', 'now|false|true', 'null|yok|true', 'null|yok|false']));
  });

  const TABAN: ZamanaYaymaCumleGirdisi = {
    plan: { tutar: 1000, secim: 'spread' }, fark: -12.345, onde: 'now', yumusatti: false,
    planlar: { now: { ort: 100.5, ucret: 1, enKotu: -7.891, dolumSayisi: 1 }, spread: { ort: 101.25, ucret: 1, enKotu: -9.004, dolumSayisi: 4 } },
  };
  it('hepsi şimdi önde + yumuşatmadı da (gerçek vektörde çıkmayan dal): pilot sırası', () => {
    const c = zamanaYaymaCumleleri(TABAN);
    expect(anahtarlar(c)).toEqual(pilotDali('now', false, true, 'spread'));
    expect(c.find((x) => x.anahtar === 'enKotuParcali')!.degerler.wS).toEqual({ tur: 'para', deger: -900, ondalik: 2 });
    sozlesme(c);
  });
  it('hepsi şimdi önde + yine yumuşattı', () => {
    expect(anahtarlar(zamanaYaymaCumleleri({ ...TABAN, yumusatti: true }))).toEqual(pilotDali('now', true, true, 'spread'));
  });
  it('ücret farklı (yarım centten çok): ucretAyni/ucretBuyumedi yok; eşik pilotun < 0,005', () => {
    const fark = (u: number) => zamanaYaymaCumleleri({ ...TABAN, planlar: { ...TABAN.planlar, spread: { ...TABAN.planlar.spread, ucret: u } } });
    expect(anahtarlar(fark(1.006))).toEqual(pilotDali('now', false, false, 'spread'));
    expect(anahtarlar(fark(1.0051))).toEqual(pilotDali('now', false, false, 'spread')); // eşiğin hemen üstü
    expect(anahtarlar(fark(1.0049))).toEqual(pilotDali('now', false, true, 'spread')); // eşiğin hemen altı
    expect(anahtarlar(fark(0.9949))).toEqual(pilotDali('now', false, false, 'spread')); // mutlak fark (aşağı yön)
    expect(anahtarlar(fark(0.9951))).toEqual(pilotDali('now', false, true, 'spread'));
    expect(fark(1.006).find((x) => x.anahtar === 'ucretParcali')!.degerler.fS).toEqual({ tur: 'para', deger: -101, ondalik: 2 });
  });
  it('parçalı önde: ortalamalar, en kötü an satırı yok; seçim öbürüyse `fav` = önde olan plan', () => {
    const c = zamanaYaymaCumleleri({ ...TABAN, onde: 'spread', fark: 3, plan: { tutar: 1000, secim: 'now' } });
    expect(anahtarlar(c)).toEqual(pilotDali('spread', false, true, 'now'));
    expect(c.find((x) => x.anahtar === 'piyasaLehine')!.degerler.fav).toEqual({ tur: 'plan', deger: 'spread', ondalik: 0 });
    expect(c.find((x) => x.anahtar === 'parcaliOnde')!.degerler.gap).toEqual({ tur: 'tutar', deger: 300, ondalik: 2 });
  });
  it('berabere: tutar ondalıksız, fark mutlak değer; yumuşattı dalı', () => {
    const c = zamanaYaymaCumleleri({ ...TABAN, onde: null, fark: -0.4, yumusatti: true });
    expect(anahtarlar(c)).toEqual(pilotDali(null, true, true, 'spread'));
    expect(c[0]!.degerler).toEqual({ gap: { tur: 'tutar', deger: 40, ondalik: 2 }, amt: { tur: 'tutar', deger: 100_000, ondalik: 0 } });
  });
  it('p06.json sonucCumleleri: kurucu + karne notu her anahtarı kullanır (ölü şablon yok)', () => {
    const kullanilan = new Set<string>(zamanaYaymaKarneNotu().map((x) => x.anahtar));
    for (const onde of ['now', 'spread', null] as const) for (const y of [true, false]) for (const secim of PLANLAR) for (const u of [1, 2]) {
      const c = zamanaYaymaCumleleri({ ...TABAN, onde, yumusatti: y, plan: { tutar: 1000, secim }, planlar: { ...TABAN.planlar, spread: { ...TABAN.planlar.spread, ucret: u } } });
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
