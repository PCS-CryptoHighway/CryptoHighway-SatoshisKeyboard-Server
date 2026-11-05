/**
 * SK TRAIN · KALIP `ikili` (P10) — saf kural · S-P10-2 (2026-11-05)
 * `P10-PLAN-2026-11-05.md` §3 Sözleşme · kabul (b) pencere · (c) kapı sırası · (d) kaçan seri · (e) normalleştirme ·
 * (g) karne. Pilot vektörü (gerçek Binance 1d, C-P10) gelince V bölümü birebir eşitliği ekler; bu bölüm kuralın
 * sınırlarını yapay serilerle sınar (sınır değerleri gerçek veride denk gelmez).
 */
import fs from 'fs';
import path from 'path';

import type { Mum } from '../../src/features/market/klines.service';
import { TrainHatasi } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import {
  IKILI_SABITLERI,
  adimSiniri,
  bolgeOf,
  denemeUygula,
  denemeZamani,
  eksikSeri,
  ikiliDenemeAdimi,
  ikiliKalibi,
  ikiliKapisi,
  ikiliReddi,
  ikiliSabitleri,
  ikiliTablosu,
  ikiliTurKarnesi,
  ikiliTurSonu,
  normalize,
  olc,
  pearson,
  pencereMumlari,
  seridenOlc,
  tahminDegeri,
  turKararAni,
  yeniTahmin,
  type IkiliIcKarari,
  type IkiliKarari,
  type IkiliTahmin,
} from '../../src/features/sk-train/kalip/ikili';

const S = ikiliSabitleri(Object.fromEntries(Object.entries(IKILI_SABITLERI).map(([k, v]) => [k, { deger: v, kaynakIzi: 'TEST' }])));
const GUN = S.IVMS;
const SINIR = 1_793_836_800_000; // 2026-11-05 00:00 UTC (plan §0 ölçüm sınırı)

/** `n` günlük mum, son açılış = sınır − 1 gün (+ istenirse bugünün açık mumu). */
function seri(kapanis: (i: number) => number, n = S.NMAX, sinir = SINIR, bugunAcik = false): Mum[] {
  const m: Mum[] = [];
  for (let i = 0; i < n; i++) {
    const o = sinir - (n - i) * GUN;
    const c = kapanis(i);
    m.push({ openTime: o, open: c, high: c, low: c, close: c, volume: 1, closeTime: o + GUN - 1 });
  }
  if (bugunAcik) m.push({ openTime: sinir, open: 1, high: 1, low: 1, close: 999, volume: 1, closeTime: sinir + GUN - 1 });
  return m;
}
const artan = seri((i) => 100 + i);
const dalga = seri((i) => 100 + 10 * Math.sin(i / 3) + i * 0.1);
const K = (p: Partial<IkiliKarari> = {}): IkiliKarari => ({ a: 'BTC', b: 'PAXG', pencereMs: SINIR, tahminAdim: 10, ...p });
const SIMDI = SINIR + 3_600_000;
const olculmus = (id: string, n: number, ort: number, adim: number, r15 = ort): IkiliTahmin => ({
  ...yeniTahmin(S, id, n, K({ tahminAdim: adim }), SIMDI + n, { olcum: { r15, r30: ort, r90: ort, r120: ort, ort }, eksik: null }),
});
const bekleyen = (id = 'b1', n = 1): IkiliTahmin => yeniTahmin(S, id, n, K(), SIMDI, { olcum: null, eksik: 'b' });

describe('P10 ikili · sabitler', () => {
  it('ders sabitleri okunur; eksik/bozuk sabit hata (uydurulmaz)', () => {
    expect(S).toMatchObject({ IVMS: 86_400_000, NMAX: 120, PENCERELER: [15, 30, 90, 120], ROUND: 5, A_SYMS: ['BTC', 'ETH', 'SOL'], B_SYMS: ['ETH', 'SOL', 'JUP', 'PAXG'] });
    expect(adimSiniri(S)).toBe(20);
    const bozuk = (ad: string, deger: unknown) =>
      () => ikiliSabitleri(Object.fromEntries(Object.entries({ ...IKILI_SABITLERI, [ad]: deger }).map(([k, v]) => [k, { deger: v as never, kaynakIzi: 'T' }])));
    expect(bozuk('NMAX', 150)).toThrow(/NMAX en uzun/);
    expect(bozuk('NMAX', 100)).toThrow(/PENCERELER/);
    expect(bozuk('PENCERELER', '15,30,90')).toThrow();
    expect(bozuk('B_SYMS', 'ETHUSDT')).toThrow(/coin kodu/);
    expect(bozuk('STEP', 0.03)).toThrow(/STEP/);
    expect(() => ikiliSabitleri({})).toThrow(/sabiti? yok/);
  });
});

describe('P10 ikili · ölçü (b)', () => {
  it('Pearson: tam doğru +1, ters −1, sabit seri null, boy farkı null', () => {
    expect(pearson([1, 2, 3], [2, 4, 6])).toBeCloseTo(1, 12);
    expect(pearson([1, 2, 3], [3, 2, 1])).toBeCloseTo(-1, 12);
    expect(pearson([1, 1, 1], [1, 2, 3])).toBeNull();
    expect(pearson([1, 2], [1, 2, 3])).toBeNull();
    expect(pearson([1], [1])).toBeNull();
  });
  it('pencere: bugünün açık mumu girmez; son NMAX kapanmış mum', () => {
    const ham = seri((i) => 100 + i, 130, SINIR, true);
    const p = pencereMumlari(S, ham, SINIR);
    expect(p.length).toBe(120);
    expect(p[p.length - 1]!.openTime).toBe(SINIR - GUN);
    expect(p.some((m) => m.close === 999)).toBe(false);
  });
  it('hizalama: 120/120 + son açılış = sınır − 1 gün; eksik/kısa/kayık seri adlanır', () => {
    expect(eksikSeri(S, artan, dalga, SINIR)).toBeNull();
    expect(eksikSeri(S, null, dalga, SINIR)).toBe('a');
    expect(eksikSeri(S, artan, dalga.slice(1), SINIR)).toBe('b');
    expect(eksikSeri(S, null, null, SINIR)).toBe('ikisi');
    expect(eksikSeri(S, artan, seri((i) => i + 1, 120, SINIR - GUN), SINIR)).toBe('b'); // dünkü pencere
    const delikli = [...dalga];
    delikli[50] = { ...delikli[50]!, openTime: delikli[50]!.openTime + 1 };
    expect(eksikSeri(S, artan, delikli, SINIR)).toBe('b');
  });
  it('ölçüm: r_N son N kapanış, ort dördünün ortalaması; sabit seri ölçülemez', () => {
    const o = olc(S, artan, dalga)!;
    const r = (n: number) => pearson(artan.slice(-n).map((m) => m.close), dalga.slice(-n).map((m) => m.close))!;
    expect(o).toEqual({ r15: r(15), r30: r(30), r90: r(90), r120: r(120), ort: (r(15) + r(30) + r(90) + r(120)) / 4 });
    expect(olc(S, artan, artan)!.ort).toBeCloseTo(1, 12);
    expect(seridenOlc(S, artan, seri(() => 5), SINIR)).toEqual({ olcum: null, eksik: 'ikisi' });
  });
  it('bölge: > +0,5 BİRLİKTE · < −0,5 TERS · sınır dahil GEVŞEK; tahmin = adım × 0,05 sınırda tam', () => {
    expect([bolgeOf(S, 0.51), bolgeOf(S, 0.5), bolgeOf(S, -0.5), bolgeOf(S, -0.51), bolgeOf(S, 0)]).toEqual(['BIRLIKTE', 'GEVSEK', 'GEVSEK', 'TERS', 'GEVSEK']);
    expect([tahminDegeri(S, 10), tahminDegeri(S, -10), tahminDegeri(S, 11), tahminDegeri(S, 20), tahminDegeri(S, -20)]).toEqual([0.5, -0.5, 0.55, 1, -1]);
    expect(bolgeOf(S, tahminDegeri(S, 10))).toBe('GEVSEK');
    expect(bolgeOf(S, tahminDegeri(S, 11))).toBe('BIRLIKTE');
    // Pilot `setGuess` :517 `+(adım × STEP).toFixed(2)`: kayan nokta artığı tahmine girmez (3 × 0,05 = 0,15000000000000002 değil).
    for (let k = -20; k <= 20; k++) expect([k, tahminDegeri(S, k)]).toEqual([k, +(k * 0.05).toFixed(2)]);
    expect([tahminDegeri(S, 3), tahminDegeri(S, -7)]).toEqual([0.15, -0.35]);
  });
  it('(e) normalleştirme: seri başına ilk kapanış = 100', () => {
    const n = normalize(dalga);
    expect(n[0]).toBe(100);
    expect(n[10]).toBeCloseTo((dalga[10]!.close / dalga[0]!.close) * 100, 12);
  });
});

describe('P10 ikili · kilit kapıları (c) — sıra: LISTE_DISI → AYNI_COIN → ADIM → BEKLEYEN_VAR → PENCERE_ESKI → TUR_DOLU', () => {
  const bes = [1, 2, 3, 4, 5].map((n) => olculmus(`o${n}`, n, 0.8, 12));
  const kapi = (t: IkiliTahmin[], k: IkiliKarari) => ikiliKapisi(S, t, k, SIMDI);
  it('her kapı öncekiler geçerken tek başına', () => {
    expect(kapi([], K())).toEqual({ tamam: true });
    expect(kapi([], K({ a: 'PAXG' }))).toEqual({ tamam: false, neden: 'LISTE_DISI' }); // A listesinde yok
    expect(kapi([], K({ b: 'XRP' }))).toEqual({ tamam: false, neden: 'LISTE_DISI' });
    expect(kapi([], K({ a: 'ETH', b: 'ETH' }))).toEqual({ tamam: false, neden: 'AYNI_COIN' });
    expect(kapi([], K({ tahminAdim: 21 }))).toEqual({ tamam: false, neden: 'ADIM' });
    expect([kapi([], K({ tahminAdim: 20 })), kapi([], K({ tahminAdim: -20 }))]).toEqual([{ tamam: true }, { tamam: true }]); // uçlar −1 · +1 dahil
    expect(kapi([], K({ tahminAdim: 0.5 }))).toEqual({ tamam: false, neden: 'ADIM' });
    expect(kapi([bekleyen()], K())).toEqual({ tamam: false, neden: 'BEKLEYEN_VAR' });
    expect(kapi([], K({ pencereMs: SINIR + GUN }))).toEqual({ tamam: false, neden: 'PENCERE_ESKI' });
    expect(kapi(bes, K())).toEqual({ tamam: false, neden: 'TUR_DOLU' });
  });
  it('sıra: ilk tutan döner', () => {
    expect(kapi(bes, K({ a: 'XRP', b: 'XRP', tahminAdim: 99, pencereMs: 1 }))).toEqual({ tamam: false, neden: 'LISTE_DISI' });
    expect(kapi(bes, K({ a: 'ETH', b: 'ETH', tahminAdim: 99, pencereMs: 1 }))).toEqual({ tamam: false, neden: 'AYNI_COIN' });
    expect(kapi([...bes, bekleyen()], K({ tahminAdim: 99, pencereMs: 1 }))).toEqual({ tamam: false, neden: 'ADIM' });
    expect(kapi([...bes, bekleyen()], K({ pencereMs: 1 }))).toEqual({ tamam: false, neden: 'BEKLEYEN_VAR' });
    expect(kapi(bes, K({ pencereMs: 1 }))).toEqual({ tamam: false, neden: 'PENCERE_ESKI' });
  });
  it('PENCERE_ESKI iki sınır: bugün sınırı geçerli, ileri değil; 7 gün önce geçerli, 8 değil; sınıra oturmayan geçersiz', () => {
    expect(kapi([], K({ pencereMs: SINIR }))).toEqual({ tamam: true });
    expect(kapi([], K({ pencereMs: SINIR - 7 * GUN }))).toEqual({ tamam: true });
    expect(kapi([], K({ pencereMs: SINIR - 8 * GUN }))).toEqual({ tamam: false, neden: 'PENCERE_ESKI' });
    expect(kapi([], K({ pencereMs: SINIR + GUN }))).toEqual({ tamam: false, neden: 'PENCERE_ESKI' });
    expect(kapi([], K({ pencereMs: SINIR - 1 }))).toEqual({ tamam: false, neden: 'PENCERE_ESKI' });
  });
  it('red → hata: 400 INVALID_DECISION {neden} · 409 PENCERE_ESKI', () => {
    const r = ikiliReddi({ tamam: false, neden: 'AYNI_COIN' }, S, SIMDI);
    expect([r instanceof TrainHatasi, r.kod, r.ayrinti]).toEqual([true, 'INVALID_DECISION', { neden: 'AYNI_COIN' }]);
    const p = ikiliReddi({ tamam: false, neden: 'PENCERE_ESKI' }, S, SIMDI);
    expect([p.kod, p.ayrinti]).toEqual(['PENCERE_ESKI', { enGec: SINIR, enErken: SINIR - 7 * GUN }]);
  });
});

describe('P10 ikili · kaçan seri (d)', () => {
  const eksik = { olcum: null, eksik: 'b' as const };
  const tam = seridenOlc(S, artan, dalga, SINIR);
  it('seri eksik → bekliyor, deneme 1; DENEME_MS dolmadan deneme yok', () => {
    const x = bekleyen();
    expect([x.st, x.deneme, x.canliMs, x.eksikSeri]).toEqual(['bekliyor', 1, 0, 'b']);
    expect(denemeZamani(S, x, SIMDI + 29_999)).toBe(false);
    expect(denemeZamani(S, x, SIMDI + 30_000)).toBe(true);
  });
  it('tavan iki koşulun birlikte tutmasıyla: 10 deneme ∧ 5 dk canlı', () => {
    let x = bekleyen();
    let t = SIMDI;
    for (let i = 0; i < 9; i++) x = denemeUygula(S, x, eksik, (t += 30_000)); // deneme 10, canlı 270 sn
    expect([x.st, x.deneme, x.canliMs]).toEqual(['bekliyor', 10, 270_000]);
    x = denemeUygula(S, x, eksik, (t += 30_000)); // 11 · 300 sn
    expect([x.st, x.deneme, x.canliMs, x.eksikSeri, x.gecikmeli, x.sonucMs]).toEqual(['void', 11, 300_000, 'b', true, t]);
    // Çok deneme ama az canlı süre: tavan yok.
    let y = bekleyen();
    for (let i = 0; i < 15; i++) y = denemeUygula(S, y, eksik, SIMDI + (i + 1) * 3_600_000);
    expect([y.st, y.deneme, y.canliMs]).toEqual(['bekliyor', 16, 0]);
  });
  it('2 × DENEME_MS\'ten uzun boşluk canliMs\'e eklenmez (süreç kapalı); sınırda eklenir', () => {
    const x = bekleyen();
    expect(denemeUygula(S, x, eksik, SIMDI + 60_000).canliMs).toBe(60_000);
    expect(denemeUygula(S, x, eksik, SIMDI + 60_001).canliMs).toBe(0);
  });
  it('başarılı denemede olculdu (gecikmeli); girdi değişmez; bekliyor olmayan deneme hata', () => {
    const x = bekleyen();
    const y = denemeUygula(S, x, tam, SIMDI + 30_000);
    expect([y.st, y.olcum, y.eksikSeri, y.gecikmeli, y.sonucMs, y.deneme]).toEqual(['olculdu', tam.olcum, null, true, SIMDI + 30_000, 2]);
    expect(x.st).toBe('bekliyor');
    expect(() => denemeUygula(S, y, tam, SIMDI + 60_000)).toThrow(/bekliyor değil/);
  });
  it('anlık ölçüm: olculdu, gecikmeli değil (zil yok, §4 S10)', () => {
    const x = yeniTahmin(S, 't', 1, K(), SIMDI, tam);
    expect([x.st, x.gecikmeli, x.sonucMs, x.deneme]).toEqual(['olculdu', false, SIMDI, 1]);
  });
  it('4 ölçülmüş + 1 VOID → tur sürer (KAPANDI değil), VOID tur sayısına girmez; 5. ölçülen kapatır', () => {
    const dort = [1, 2, 3, 4].map((n) => olculmus(`o${n}`, n, 0.8, 12));
    const v: IkiliTahmin = { ...bekleyen('v', 5), st: 'void' };
    expect(ikiliTurSonu(S, [...dort, v])).toBeNull();
    expect(ikiliTurKarnesi(S, [...dort, v])).toMatchObject({ olculen: 4, void: 1 });
    expect(ikiliTurSonu(S, [...dort, v, bekleyen('b6', 6)])).toBeNull();
    expect(ikiliTurSonu(S, [...dort, olculmus('o5', 5, 0.8, 12), bekleyen('b6', 6)])).toBeNull(); // 5 ölçülen + bekleyen: kapanmaz (kapı zaten önler)
    const bes = [...dort, v, olculmus('o6', 6, 0.8, 12)];
    expect(ikiliTurSonu(S, bes)).toBe('KAPANDI');
    expect(turKararAni(S, bes)).toBe(SIMDI + 6); // 5. ölçülenin KİLİT anı
  });
});

describe('P10 ikili · karne (g)', () => {
  it('isabet, tembel, kazandı = isabet > tembel (eşitlik kazanmaz), ortalama fark, 15 gün uzaklığı', () => {
    // ort: 0,8 · 0,8 · 0,3 · 0,3 · −0,7 → tembel 2 (BİRLİKTE sayısı)
    const t = [
      olculmus('1', 1, 0.8, 12, 0.6), // tahmin 0,6 BİRLİKTE ✓
      olculmus('2', 2, 0.8, 0, 0.9), // 0 GEVŞEK ✗
      olculmus('3', 3, 0.3, 0, 0.3), // GEVŞEK ✓
      olculmus('4', 4, 0.3, 12, 0.1), // BİRLİKTE ✗
      olculmus('5', 5, -0.7, -12, -0.5), // TERS ✓
    ];
    const k = ikiliTurKarnesi(S, t);
    expect([k.olculen, k.boyu, k.isabet, k.tembel, k.kazandi, k.void]).toEqual([5, 5, 3, 2, true, 0]);
    expect(k.ortFark).toBeCloseTo((0.2 + 0.8 + 0.3 + 0.3 + 0.1) / 5, 12);
    expect(k.kisaUzaklik).toBeCloseTo((0.2 + 0.1 + 0 + 0.2 + 0.2) / 5, 12);
    const esit = [olculmus('1', 1, 0.8, 12), olculmus('2', 2, 0.8, 0)];
    expect(ikiliTurKarnesi(S, esit)).toMatchObject({ isabet: 1, tembel: 2, kazandi: false });
    const berabere = [olculmus('1', 1, 0.8, 12), olculmus('2', 2, 0.3, 0), olculmus('3', 3, 0.8, 0)];
    expect(ikiliTurKarnesi(S, berabere)).toMatchObject({ isabet: 2, tembel: 2, kazandi: false }); // eşitlik kazanmaz (D5-5)
    expect(ikiliTurKarnesi(S, [])).toMatchObject({ olculen: 0, ortFark: null, kisaUzaklik: null, kazandi: false });
  });
  it('tablo: çift başına son ölçüm (kilit anına göre)', () => {
    const t = [
      { ...olculmus('1', 1, 0.8, 12), a: 'BTC', b: 'PAXG', kilitMs: 10 },
      { ...olculmus('2', 2, 0.4, 12), a: 'BTC', b: 'PAXG', kilitMs: 20 },
      { ...olculmus('3', 3, 0.9, 12), a: 'ETH', b: 'SOL', kilitMs: 15 },
      { ...bekleyen('4', 4), a: 'SOL', b: 'JUP' },
    ];
    expect(ikiliTablosu(t).map((r) => [r.a, r.b, r.ort])).toEqual([['ETH', 'SOL', 0.9], ['BTC', 'PAXG', 0.4]]);
  });
});

describe('P10 ikili · kalıp nesnesi (motorun gördüğü saf yüz)', () => {
  const SAB = Object.fromEntries(Object.entries(IKILI_SABITLERI).map(([k, v]) => [k, { deger: v, kaynakIzi: 'TEST' }]));
  const tam = seridenOlc(S, artan, dalga, SINIR);
  const ic = (id: string, n: number, p: Partial<IkiliKarari> = {}, sonuc: IkiliIcKarari['baglam']['sonuc'] = tam as never): IkiliIcKarari => ({
    id, ...K(p), tahmin: tahminDegeri(S, K(p).tahminAdim), baglam: { simdiMs: SIMDI + n, sonuc },
  });
  const tur = (dv: unknown) => ({ kalip: 'ikili' as const, durum: 'ACIK' as const, sembol: 'BTCUSDT', aralik: '-', karar: {} as never, durumVerisi: dv as never, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true });
  it('dogrula: iç karar strict (istemcinin gönderemeyeceği baglam şart; sıra `n` kararda yok — d1 Z4)', () => {
    expect(() => ikiliKalibi.dogrula(SAB, { ...ic('x', 1), baglam: { ...ic('x', 1).baglam, n: 1 } })).toThrow(TrainHatasi);
    expect(() => ikiliKalibi.dogrula(SAB, { a: 'BTC', b: 'PAXG', pencereMs: SINIR, tahminAdim: 3 })).toThrow(TrainHatasi);
    expect(() => ikiliKalibi.dogrula(SAB, { ...ic('x', 1), fazla: 1 })).toThrow(TrainHatasi);
    expect(ikiliKalibi.dogrula(SAB, ic('x', 1)).id).toBe('x');
  });
  it('ac: ilk tahmin turu açar (aralık "-"); kapı tutmazsa hata, tur açılmaz', () => {
    const a = ikiliKalibi.ac(SAB, ic('t1', 1), null);
    expect([a.durum, a.aralik, a.sembol, a.durumVerisi.tahminler.length, a.durumVerisi.tahminler[0]!.st]).toEqual(['ACIK', '-', 'BTCUSDT', 1, 'olculdu']);
    expect(() => ikiliKalibi.ac(SAB, ic('t1', 1, { a: 'ETH', b: 'ETH' }), null)).toThrow(expect.objectContaining({ kod: 'INVALID_DECISION', ayrinti: { neden: 'AYNI_COIN' } }));
    expect(() => ikiliKalibi.ac(SAB, ic('t1', 1, { pencereMs: SINIR - 8 * GUN }), null)).toThrow(expect.objectContaining({ kod: 'PENCERE_ESKI' }));
  });
  it('kararVer: tahmin ekler, aynı id no-op, 5. ölçülen KAPANDI (net 0, karne sonuçta); bekleyen varken BEKLEYEN_VAR', () => {
    let dv = ikiliKalibi.ac(SAB, ic('t1', 1), null).durumVerisi;
    expect(ikiliKalibi.kararVer!(SAB, tur(dv), ic('t1', 1), null, SIMDI).durumVerisi).toBe(dv);
    for (const n of [2, 3, 4]) dv = ikiliKalibi.kararVer!(SAB, tur(dv), ic(`t${n}`, n), null, SIMDI).durumVerisi;
    const b = ikiliKalibi.kararVer!(SAB, tur(dv), ic('t5', 5, {}, { olcum: null, eksik: 'b' }), null, SIMDI);
    expect([b.durum, b.durumVerisi.tahminler[4]!.st]).toEqual(['ACIK', 'bekliyor']);
    expect(() => ikiliKalibi.kararVer!(SAB, tur(b.durumVerisi), ic('t6', 6), null, SIMDI)).toThrow(expect.objectContaining({ ayrinti: { neden: 'BEKLEYEN_VAR' } }));
    // Bekleyen denemede ölçülür → 5 ölçülen → KAPANDI (seri günü = 5. ölçülenin kilit anı).
    const d = ikiliDenemeAdimi(S, tur(b.durumVerisi), tam, SIMDI + 5 + 30_000)!;
    expect([d.durum, d.netP1x, (d.sonuc as { olculen: number }).olculen, turKararAni(S, d.durumVerisi.tahminler)]).toEqual(['KAPANDI', 0, 5, SIMDI + 5]);
    expect(ikiliDenemeAdimi(S, tur(b.durumVerisi), tam, SIMDI + 5 + 29_999)).toBeNull(); // DENEME_MS dolmadı
  });
  it('olay zili yalnız GEÇİŞTE (bekliyor → olculdu/void) bir kez; anlık ölçümde ve geçişten sonraki yazımlarda yok', () => {
    const k = trainKalipKaydi().find((x) => x.id === 'ikili')!;
    const once = ikiliKalibi.ac(SAB, ic('t1', 1, {}, { olcum: null, eksik: 'b' }), null).durumVerisi;
    const sonra = ikiliDenemeAdimi(S, tur(once), tam, SIMDI + 1 + 30_000)!.durumVerisi;
    expect(k.olayZilleri!(SAB, once, sonra).map((o) => o.olay)).toEqual(['ikili:t1:olculdu']);
    expect(k.olayZilleri!(SAB, sonra, sonra)).toEqual([]); // ölçülmüş tahmin sonraki yazımda yeniden zil üretmez
    const anlik = ikiliKalibi.ac(SAB, ic('t2', 1), null).durumVerisi;
    expect(k.olayZilleri!(SAB, { tahminler: [] }, anlik)).toEqual([]);
  });
  it('4 ölçülmüş + 1 VOID: tur ACIK, olculen 4 (kopuş/kısmi VOID yolu tanımlı değil)', () => {
    let dv = ikiliKalibi.ac(SAB, ic('t1', 1), null).durumVerisi;
    for (const n of [2, 3, 4]) dv = ikiliKalibi.kararVer!(SAB, tur(dv), ic(`t${n}`, n), null, SIMDI).durumVerisi;
    let b = ikiliKalibi.kararVer!(SAB, tur(dv), ic('t5', 5, {}, { olcum: null, eksik: 'ikisi' }), null, SIMDI);
    let t = SIMDI + 5;
    for (let i = 0; i < 10; i++) b = ikiliDenemeAdimi(S, tur(b.durumVerisi), { olcum: null, eksik: 'ikisi' }, (t += 30_000))!;
    const x = b.durumVerisi.tahminler[4]!;
    expect([b.durum, x.st, x.eksikSeri, ikiliTurKarnesi(S, b.durumVerisi.tahminler).olculen]).toEqual(['ACIK', 'void', 'ikisi', 4]);
    expect([ikiliKalibi.kismiVoid, ikiliKalibi.uykuda]).toEqual([undefined, undefined]);
    // VOID sonrası yeni kilit kabul edilir.
    expect(ikiliKalibi.kararVer!(SAB, tur(b.durumVerisi), ic('t6', 6), null, SIMDI).durum).toBe('KAPANDI');
  });
});

// ═══ V · vektör (C-P10: pilotun kendi fonksiyonları, gerçek Binance 1d; kabul (k)) ═══════════════════════════

describe('P10 ikili · V vektör (gerçek Binance 1d, pilot fonksiyonları) — birebir', () => {
  const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p10.json'), 'utf8'));
  const mumu = (r: number[]): Mum => ({ openTime: r[0]!, open: r[1]!, high: r[1]!, low: r[1]!, close: r[1]!, volume: 0, closeTime: r[2]! });
  const seriOku = (c: string, p: number): Mum[] | null => (V.seriler[`${c}|${p}`] as number[][] | undefined)?.map(mumu) ?? null;
  const harf = { BIRLIKTE: 'T', GEVSEK: 'L', TERS: 'O' } as const;
  it('vektör biçimi ve kapsam: kalıp ikili · mum [openTime, close, closeTime] · ölçüm ≥ 60 · liste kararındaki bütün çiftler', () => {
    expect([V.kalip, V.ders, V.mumBicimi]).toEqual(['ikili', 'P10', ['openTime', 'close', 'closeTime']]);
    expect(V.olcumler.length).toBeGreaterThanOrEqual(60);
    const ciftler = new Set(V.olcumler.map((o: { a: string; b: string }) => `${o.a}·${o.b}`));
    for (const a of S.A_SYMS) for (const b of S.B_SYMS) if (a !== b) expect([a, b, ciftler.has(`${a}·${b}`)]).toEqual([a, b, true]);
  });
  it('ölçüm: r15 · r30 · r90 · r120 · ort bayt bayt, bölge ve normalleştirilmiş ilk/son nokta aynı', () => {
    const ayrisan: string[] = [];
    for (const o of V.olcumler) {
      const a = seriOku(o.a, o.pencereMs);
      const b = seriOku(o.b, o.pencereMs);
      const r = seridenOlc(S, a, b, o.pencereMs);
      if (!r.olcum) {
        ayrisan.push(`${o.id}: ölçüm yok (${r.eksik})`);
        continue;
      }
      if (JSON.stringify(r.olcum) !== JSON.stringify(o.beklenen.olcum)) ayrisan.push(`${o.id}: ${JSON.stringify(r.olcum)} ≠ ${JSON.stringify(o.beklenen.olcum)}`);
      if (harf[bolgeOf(S, r.olcum.ort)] !== o.beklenen.bolge) ayrisan.push(`${o.id}: bölge`);
      const na = normalize(pencereMumlari(S, a!, o.pencereMs));
      const nb = normalize(pencereMumlari(S, b!, o.pencereMs));
      if (JSON.stringify([[na[0], nb[0]], [na[na.length - 1], nb[nb.length - 1]]]) !== JSON.stringify([o.beklenen.seriIlk, o.beklenen.seriSon])) ayrisan.push(`${o.id}: normalleştirme`);
    }
    expect(ayrisan).toEqual([]);
  });
  it('hizasız seri (gerçek kayıttan bir mum düşürülür) → ölçüm yok, eksik seri adlanır', () => {
    const h = V.hizasiz;
    const b = seriOku(h.b, h.pencereMs)!;
    const dusuk = [...b.slice(0, 59), ...b.slice(60)]; // «60. mum düşürüldü»
    expect(h.beklenen).toEqual({ hizali: false, olcum: null });
    expect(seridenOlc(S, seriOku(h.a, h.pencereMs), dusuk, h.pencereMs)).toEqual({ olcum: null, eksik: 'b' });
  });
  it('tur karnesi: isabet · tembel · kazandı (eşitlik kazanmaz) · ortalama fark birebir; tahmin = adım × STEP', () => {
    for (const t of V.turlar) {
      const xs: IkiliTahmin[] = t.tahminler.map((x: { a: string; b: string; tahminAdim: number; tahmin: number; ort: number }, i: number) => ({
        ...olculmus(String(i), i + 1, x.ort, x.tahminAdim),
        a: x.a,
        b: x.b,
      }));
      t.tahminler.forEach((x: { tahminAdim: number; tahmin: number }) => expect(tahminDegeri(S, x.tahminAdim)).toBe(x.tahmin));
      const k = ikiliTurKarnesi(S, xs);
      expect([t.ad, k.isabet, k.tembel, k.kazandi, k.ortFark]).toEqual([t.ad, t.beklenen.isabet, t.beklenen.tembel, t.beklenen.kazandi, t.beklenen.ortFark]);
    }
  });
});
