/**
 * TRAIN · BLOK 542 (R3 S2) — bekleme/izleme görünür durumu · R3-PLAN (g) · KARAR 146.
 *
 *  O — P05 ölçer (`p05Olcer`): satırlar algılayıcının kendi `p05Olc` ölçümü (gerçek 15m vektör, 3 sembol);
 *      işaretin verildiği kapanışta işaretli sembol `esikteMi` + `ust`; mum eksik / fiyat bayat → null.
 *  İ — P03 izleme (`p03Izleme`): aralık `cagriAraligi`, uzaklık pilot `dist`, hal önceliği BREAK › SCORING ›
 *      OUTSIDE › izliyor; çağrının `olayMumuMs` = `karar.kirilimMumMs`; bayat fiyat / bayat aralık → null.
 *  K — ara karne (sefer ACIK): P02 `egri` + `dususDipP1x` + `degisimYuzde` (başlangıç 0 → null);
 *      P03 `kirilim` · `tuttu` · `geriDondu`.
 *  Ş — `SeferDto`: `p05Olcer` · `p03Izleme` zorunlu (eksik → ret), null serbest, satırlar `.strict()`;
 *      biten seferde null.
 */
import fs from 'fs';
import path from 'path';

import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { BellekTurMotoru, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import {
  P03_SABITLERI,
  cagriAc,
  cagriAraligi,
  cagriKalibi,
  cagriSabitleri,
  cagriSeferHedefi,
  p03Izleme,
  type CagriAcilisi,
  type CagriAraligi,
  type CagriDurumu,
  type CagriTurOzeti,
} from '../../src/features/sk-train/kalip/cagri';
import { P02_SABITLERI, p02Karnesi } from '../../src/features/sk-train/kalip/sinyal-seferi';
import { P05_SABITLERI, p05IsaretAra, p05Olc, p05Olcer, type P05Kurulum } from '../../src/features/sk-train/kalip/tp-sl-tur';
import { P03IzlemeSatiriSemasi, P05OlcerSatiriSemasi, SeferDtoSemasi, seferDto } from '../../src/features/sk-train/train.schema';
import type { SeferTurOzeti } from '../../src/features/sk-train/tur.service';

type Satir = [number, number | string, number | string, number | string, number | string, number | string, number];
const mum = (r: Satir): Mum => ({ openTime: r[0], open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5], closeTime: r[6] });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const oku = (ad: string): any => JSON.parse(fs.readFileSync(path.join(__dirname, 'train', 'vektorler', ad), 'utf8'));

// ─── O · P05 ölçer ──────────────────────────────────────────────────────────

const P05V = oku('p05.json');
const P05_15M: Record<string, Mum[]> = Object.fromEntries(
  Object.entries(P05V.degerlendirme.mumlar15m as Record<string, Satir[]>).map(([s, a]) => [s, a.map(mum)]),
);
const SYMS5 = String(P05_SABITLERI.SYMS!.deger).split(',');
const TH = Number(P05_SABITLERI.TH!.deger);
const oncesi = (T: number) => Object.fromEntries(Object.entries(P05_15M).map(([s, a]) => [s, a.filter((m) => m.openTime < T)]));

/** Taramayı pilot sırasıyla yürütür; ilk işaretin anını ve işaretini döner. */
function ilkIsaret() {
  let kurulum: P05Kurulum = {};
  for (const T of P05V.degerlendirme.anlar as number[]) {
    const r = p05IsaretAra(P05_SABITLERI, { mumlar: oncesi(T), simdiMs: T + 5_000, kurulum, acikTurVar: false, beklemeBitisMs: 0 });
    kurulum = r.kurulum;
    if (r.isaret) return { T, isaret: r.isaret };
  }
  throw new Error('vektörde işaret yok');
}

describe('O · P05 ölçer = algılayıcının kendi ölçümü', () => {
  const { T, isaret } = ilkIsaret();

  it('işaret kapanışında: işaretli sembol eşikte ve üstte; sayılar p05Olc ile birebir', () => {
    const o = p05Olcer(P05_SABITLERI, { mumlar: oncesi(T), canliTaze: true })!;
    expect(o.map((x) => x.sembol)).toEqual(SYMS5);
    for (const x of o) {
      P05OlcerSatiriSemasi.parse(x);
      const d = p05Olc(P05_SABITLERI, x.sembol, oncesi(T)[x.sembol]!)!;
      expect(x.hareketAtr).toBe(d.ratio);
      expect(x.oran).toBe(d.ratio / TH);
      expect(x.yon).toBe(d.dir > 0 ? 'LONG' : 'SHORT');
      expect(x.esikteMi).toBe(d.ratio >= TH);
    }
    const u = o.find((x) => x.sembol === isaret.sembol)!;
    expect([u.esikteMi, u.ust, u.yon]).toEqual([true, true, isaret.dir > 0 ? 'LONG' : 'SHORT']);
    expect(o.filter((x) => x.ust)).toHaveLength(1);
  });

  it('işaretten önceki kapanış: hiçbir sembol eşikte değilse algılayıcı da işaret vermez', () => {
    const anlar = P05V.degerlendirme.anlar as number[];
    const onceki = anlar[anlar.indexOf(T) - 1]!;
    const o = p05Olcer(P05_SABITLERI, { mumlar: oncesi(onceki), canliTaze: true })!;
    const r = p05IsaretAra(P05_SABITLERI, { mumlar: oncesi(onceki), simdiMs: onceki + 5_000, kurulum: {}, acikTurVar: false, beklemeBitisMs: 0 });
    expect(o.some((x) => x.esikteMi && x.ust)).toBe(r.isaret !== null);
  });

  it('OFFLINE: canlı fiyat bayat → null · bir sembolün mumu yok → null · mum yetersiz → null', () => {
    expect(p05Olcer(P05_SABITLERI, { mumlar: oncesi(T), canliTaze: false })).toBeNull();
    expect(p05Olcer(P05_SABITLERI, { mumlar: { ...oncesi(T), [SYMS5[1]!]: null }, canliTaze: true })).toBeNull();
    expect(p05Olcer(P05_SABITLERI, { mumlar: { ...oncesi(T), [SYMS5[2]!]: oncesi(T)[SYMS5[2]!]!.slice(-5) }, canliTaze: true })).toBeNull();
  });
});

// ─── İ · P03 izleme ─────────────────────────────────────────────────────────

const S3: DersSabitleri = P03_SABITLERI;
const C3 = cagriSabitleri(S3);
const IV = 15 * 60_000;
/** Kırılım mumu (oluşan) = 100. aralık; aralık 80…99 (N=20). */
const KIR = 100 * IV;
const SIMDI = KIR + 60_000;
function sentetikMumlar(ust: number, alt: number): Mum[] {
  return Array.from({ length: C3.n }, (_, i) => {
    const t = KIR - (C3.n - i) * IV;
    return { openTime: t, open: (ust + alt) / 2, high: i === 3 ? ust : (ust + alt) / 2 + 1, low: i === 7 ? alt : (ust + alt) / 2 - 1, close: (ust + alt) / 2, volume: 10, closeTime: t + IV - 1 };
  });
}
const SINIR: Record<string, [number, number]> = { BTCUSDT: [110, 90], ETHUSDT: [55, 45], SOLUSDT: [22, 18] };
const araliklar = (): Record<string, CagriAraligi | null> => Object.fromEntries(C3.semboller.map((s) => [s, cagriAraligi(S3, sentetikMumlar(...SINIR[s]!))]));
const fiyatlar = (o: Partial<Record<string, number>> = {}, zamanMs = SIMDI - 1_000): Record<string, CanliFiyat | null> =>
  Object.fromEntries(C3.semboller.map((s) => [s, { sembol: s, fiyat: o[s] ?? (SINIR[s]![0] + SINIR[s]![1]) / 2, zamanMs }]));
type IzlemeTuru = CagriTurOzeti & { kirilimMumMs: number };
const dv = (d: Partial<CagriDurumu>): CagriDurumu => ({
  acildiMs: KIR + 10_000, sonKararMs: KIR + 70_000, kirilimFiyati: 111, secim: null, secimMs: null, giris: null, adet: null,
  kirilimKapanisi: null, kirilimHacmi: null, dogrulandi: null, sonraki: 0, ...d,
});

describe('İ · P03 izleme ızgarası', () => {
  it('izliyor: aralık cagriAraligi, uzaklık pilot dist (yüzde + fiyat)', () => {
    const r = p03Izleme(S3, { araliklar: araliklar(), canli: fiyatlar({ BTCUSDT: 104 }), turlar: [], simdiMs: SIMDI, tazeMs: TAZE_MS })!;
    expect(r.map((x) => x.sembol)).toEqual(C3.semboller);
    r.forEach((x) => P03IzlemeSatiriSemasi.parse(x));
    const b = r[0]!;
    expect([b.ust, b.alt, b.fiyat, b.hal, b.disariYon, b.puanlanan, b.olayMumuMs, b.puanMumu]).toEqual([110, 90, 104, 'izliyor', null, null, null, C3.m]);
    expect(b.yukariUzaklik).toEqual({ yuzde: ((110 - 104) / 104) * 100, fiyat: 6 });
    expect(b.asagiUzaklik).toEqual({ yuzde: ((104 - 90) / 104) * 100, fiyat: 14 });
  });

  it('disarida: aralık dışında fiyat → yön + eksi uzaklık', () => {
    const r = p03Izleme(S3, { araliklar: araliklar(), canli: fiyatlar({ BTCUSDT: 111, ETHUSDT: 44 }), turlar: [], simdiMs: SIMDI, tazeMs: TAZE_MS })!;
    expect([r[0]!.hal, r[0]!.disariYon, r[0]!.yukariUzaklik.fiyat]).toEqual(['disarida', 1, -1]);
    expect([r[1]!.hal, r[1]!.disariYon, r[1]!.asagiUzaklik.fiyat]).toEqual(['disarida', -1, -1]);
    expect(r[2]!.hal).toBe('izliyor');
  });

  it('kirilim › puanlaniyor › disarida: karar bekleyen çağrı fiyat dışarıdayken de BREAK; olayMumuMs çağrının', () => {
    const turlar: IzlemeTuru[] = [
      { sembol: 'BTCUSDT', durum: 'BEKLIYOR', durumVerisi: dv({}), kirilimMumMs: KIR },
      { sembol: 'ETHUSDT', durum: 'ACIK', durumVerisi: dv({ secim: 'GIR', sonraki: 2 }), kirilimMumMs: KIR - 3 * IV },
      { sembol: 'SOLUSDT', durum: 'KAPANDI', durumVerisi: dv({ secim: 'GEC', sonraki: 5 }), kirilimMumMs: KIR - 9 * IV },
    ];
    const r = p03Izleme(S3, { araliklar: araliklar(), canli: fiyatlar({ BTCUSDT: 111, ETHUSDT: 56 }), turlar, simdiMs: SIMDI, tazeMs: TAZE_MS })!;
    expect(r.map((x) => [x.hal, x.puanlanan, x.olayMumuMs, x.disariYon])).toEqual([
      ['kirilim', null, KIR, null],
      ['puanlaniyor', 2, KIR - 3 * IV, null],
      ['izliyor', null, null, null],
    ]);
    // Karar penceresi bitti, seçim yok (BEKLIYOR, SEÇİLMEDİ puanlanıyor) → SCORING.
    const r2 = p03Izleme(S3, { araliklar: araliklar(), canli: fiyatlar({}, KIR + 80_000), turlar, simdiMs: KIR + 81_000, tazeMs: TAZE_MS })!;
    expect(r2[0]!.hal).toBe('puanlaniyor');
  });

  it('OFFLINE: fiyat bayat · aralık bayat (sonraki mum) · sembol fiyatı yok · aralık yok → null', () => {
    const g = { araliklar: araliklar(), turlar: [], tazeMs: TAZE_MS };
    expect(p03Izleme(S3, { ...g, canli: fiyatlar({}, SIMDI - TAZE_MS - 1), simdiMs: SIMDI })).toBeNull();
    expect(p03Izleme(S3, { ...g, canli: fiyatlar({}, KIR + IV + 1_000), simdiMs: KIR + IV + 2_000 })).toBeNull();
    expect(p03Izleme(S3, { ...g, canli: { ...fiyatlar(), SOLUSDT: null }, simdiMs: SIMDI })).toBeNull();
    expect(p03Izleme(S3, { ...g, araliklar: { ...araliklar(), ETHUSDT: null }, canli: fiyatlar(), simdiMs: SIMDI })).toBeNull();
  });

  it('gerçek vektör: sunucunun açtığı çağrı → o sembol BREAK, olayMumuMs = karar.kirilimMumMs, aralık pilotunki', () => {
    const V = oku('p03.json');
    const sc = V.senaryolar[0];
    const mumlar = (sc.mumlar as Satir[]).map(mum).slice(0, C3.n);
    const e = sc.pilot.olay;
    const motor = new BellekTurMotoru({ saat: () => e.t, tazeMs: TAZE_MS, kaliplar: [cagriKalibi] });
    const sefer = motor.seferAc({ userId: 'u1', dersId: 'P03', icerikSurumu: 1, baslangicP1x: 0, hedefTur: cagriSeferHedefi(S3), sabitler: S3 });
    const tur = cagriAc(motor, { seferId: sefer.id, sabitler: S3, kapanmisMumlar: mumlar, yon: e.dir, canli: { sembol: sc.sembol, fiyat: e.px, zamanMs: e.t }, turlar: [] })!;
    const a = cagriAraligi(S3, mumlar)!;
    const turlar: IzlemeTuru[] = [...motor.turlar.values()].map((t) => ({
      sembol: t.sembol, durum: t.durum, durumVerisi: t.durumVerisi as CagriDurumu, kirilimMumMs: (t.karar as CagriAcilisi).kirilimMumMs,
    }));
    const r = p03Izleme(S3, {
      araliklar: Object.fromEntries(C3.semboller.map((s) => [s, a])),
      canli: Object.fromEntries(C3.semboller.map((s) => [s, { sembol: s, fiyat: e.px, zamanMs: e.t }])),
      turlar, simdiMs: e.t, tazeMs: TAZE_MS,
    })!;
    const satir = r.find((x) => x.sembol === sc.sembol)!;
    expect([satir.hal, satir.olayMumuMs, satir.ust, satir.alt]).toEqual(['kirilim', (tur.karar as CagriAcilisi).kirilimMumMs, sc.pilot.aralik.hi, sc.pilot.aralik.lo]);
    expect(r.filter((x) => x.sembol !== sc.sembol).every((x) => x.hal === 'disarida')).toBe(true);
  });
});

// ─── K · ara karne alanları ─────────────────────────────────────────────────

const kalip = (id: string) => trainKalipKaydi().find((k) => k.id === id)!;
const ozet = (o: Partial<SeferTurOzeti>): SeferTurOzeti => ({ durum: 'KAPANDI', oyuncuKarari: true, netP1x: 0, ucretP1x: 0, sonuc: null, ...o });

describe('K · ara karne (sefer sürerken) görünür sayılar', () => {
  it('P02: egri + dususDipP1x + degisimYuzde ara karnede (ACIK); cümle yok', () => {
    const p02 = (bakiye: number, net: number, kapanisMs: number) => ozet({
      netP1x: net, ucretP1x: 100,
      sonuc: { riskYuzde: 1, bakiyeSonrasiP1x: bakiye, ucretP1x: 100, brutP1x: net + 100, neden: net > 0 ? 'TP' : 'SL', kapanisMs, gecikmeMs: 1_000 },
    });
    const turlar = [p02(990_000, -10_000, 1_000), p02(1_010_000, 20_000, 2_000), ozet({ durum: 'ACIK', netP1x: null })];
    const k = kalip('sinyal-seferi').karne!(P02_SABITLERI, { dersId: 'P02', durum: 'ACIK', baslangicP1x: 1_000_000, turlar, dersTurlari: turlar })!;
    expect(k.durum).toBe('ACIK');
    expect(k.cumle).toBeNull();
    expect(k.egri).toEqual([
      { islem: 0, bakiyeP1x: 1_000_000, zamanMs: null },
      { islem: 1, bakiyeP1x: 990_000, zamanMs: 1_000 },
      { islem: 2, bakiyeP1x: 1_010_000, zamanMs: 2_000 },
    ]);
    expect(k.dususDipP1x).toBe(990_000);
    expect(k.degisimYuzde).toBeCloseTo(1, 12);
  });

  it('P02 degisimYuzde: başlangıç 0 → null (KARAR 39), bölme yok', () => {
    const k = p02Karnesi({ ...P02_SABITLERI, START: { deger: 0, kaynakIzi: 'BK69CW0G' } }, { durum: 'ACIK', islemler: [], kacirmalar: [], lags: [] });
    expect(k.degisimYuzde).toBeNull();
    const k2 = p02Karnesi(P02_SABITLERI, { durum: 'ACIK', islemler: [], kacirmalar: [], lags: [] });
    expect(k2.degisimYuzde).toBe(0);
  });

  it('P03: kirilim · tuttu · geriDondu ara karnede (ACIK); VOID sayılmaz', () => {
    const r = (tuttu: boolean) => ozet({ sonuc: { tuttu, secim: 'GIR', islem: true, brutP1x: 1, netP1x: 1 } });
    const turlar = [r(true), r(true), r(false), ozet({ durum: 'VOID', sonuc: { void: 'gap' } }), ozet({ durum: 'ACIK', netP1x: null })];
    const k = kalip('cagri').karne!(P03_SABITLERI, { dersId: 'P03', durum: 'ACIK', baslangicP1x: 0, turlar, dersTurlari: turlar })!;
    expect([k.kirilim, k.tuttu, k.geriDondu, k.cumle]).toEqual([3, 2, 1, null]);
  });
});

// ─── Ş · SeferDto ───────────────────────────────────────────────────────────

describe('Ş · SeferDto bekleme alanları', () => {
  const satir = {
    id: 's1', userId: 'u1', dersId: 'P05', durum: 'ACIK', baslangicP1x: 0n, bakiyeP1x: 0n, hedefTur: 10, bitenTur: 0,
    acildi: new Date(0), bitti: null, karneJson: null, icerikSurumu: 1, turlar: [],
  } as unknown as Parameters<typeof seferDto>[0];
  const olcer = [{ sembol: 'BTCUSDT', hareketAtr: 1.2, oran: 0.48, yon: 'LONG' as const, esikteMi: false, ust: true }];

  it('ACIK: değerler geçer; varsayılan null; biten seferde null', () => {
    expect(seferDto(satir, null).p05Olcer).toBeNull();
    expect(seferDto(satir, null).p03Izleme).toBeNull();
    expect(seferDto(satir, null, undefined, undefined, null, { p05Olcer: olcer, p03Izleme: null }).p05Olcer).toEqual(olcer);
    const biten = { ...satir, durum: 'BITTI', bitti: new Date(1) } as typeof satir;
    expect(seferDto(biten, null, undefined, undefined, null, { p05Olcer: olcer, p03Izleme: null }).p05Olcer).toBeNull();
  });

  it('zorunlu + strict: alan eksik → ret; satırda fazladan alan → ret; null serbest', () => {
    const d = seferDto(satir, null);
    const { p05Olcer: _a, ...eksik } = d; // eslint-disable-line @typescript-eslint/no-unused-vars
    expect(SeferDtoSemasi.safeParse(eksik).success).toBe(false);
    expect(SeferDtoSemasi.safeParse({ ...d, p05Olcer: [{ ...olcer[0], fazla: 1 }] }).success).toBe(false);
    expect(SeferDtoSemasi.safeParse({ ...d, p03Izleme: [{ sembol: 'X' }] }).success).toBe(false);
    const izleme = {
      sembol: 'BTCUSDT', ust: 110, alt: 90, fiyat: 100, yukariUzaklik: { yuzde: 10, fiyat: 10 }, asagiUzaklik: { yuzde: 10, fiyat: 10 },
      hal: 'izliyor', disariYon: null, puanlanan: null, puanMumu: 5, olayMumuMs: null,
    };
    expect(SeferDtoSemasi.safeParse({ ...d, p03Izleme: [izleme] }).success).toBe(true);
    expect(SeferDtoSemasi.safeParse({ ...d, p03Izleme: [{ ...izleme, fazla: 1 }] }).success).toBe(false);
    expect(SeferDtoSemasi.safeParse({ ...d, p03Izleme: [{ ...izleme, hal: 'BREAK' }] }).success).toBe(false);
    expect(SeferDtoSemasi.safeParse({ ...d, p05Olcer: null, p03Izleme: null }).success).toBe(true);
  });
});
