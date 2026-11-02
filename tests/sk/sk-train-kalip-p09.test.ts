/**
 * TRAIN · KALIP `rejim` — P09 trend mi yatay mı (S-P09-2, 2026-11-02) · `P09-PLAN-2026-11-02.md` §3 kabul (a)–(j).
 *
 *  A — saflık: DB/Redis/saat yok, ATR yalnız `atr.ts`; `bolge.ts` dokunulmaz (P04 süiti ayrıca yeşil)
 *  V — vektör (C-P09, pilotun kendi fonksiyonları, gerçek BTCUSDT 15m): 111 kilidin kutusu, ATR'si, eşikleri,
 *      ölçüleri, penceresi, sonucu, sahte kırılımı ve konumu kalıbın akışıyla birebir; cümle dalları + sayıları birebir
 *  K — kilit: kapı (MAXO · TUR_DOLU · SPACE · HAZIR_DEGIL) + `BOX_CHANGED` iki nedeni (formül) + dondurma + no-op;
 *      red `details` sözleşmesi `RejimKilitReddiSemasi` (SPACE `kalanMum` + `sonrakiKilitMs`, iOS çoğul cümlesi)
 *  P — pencere: WIN mumda sonuç; pencere dışı mum sayılmaz; KARAR 140 kısmi VOID; VOID kalıcı ve puansız
 *  G — görünür durum · önizleme (sızma yok) · karar görünümü · karne · zil
 *  D — DB uçtan uca: önizleme → SPACE reddi HTTP gövdesinde (merkez katman) → 3 kilit (sunucu turu seçer) → oyuncu
 *      yokken hat sonuçlar (KARAR 5) → sefer BITTI,
 *      karne, 3 olay zili (push yok), seri kancası yalnız KAPANDI'da
 */
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import errorMiddleware from '../../src/core/middlewares/error';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici';
import { TrainHatasi, type CanliFiyat, type DersSabitleri, type TurGorunumu } from '../../src/features/sk-train/kalip.arayuz';
import { rejimGorunurDurum, rejimOlayCumlesi, rejimOnizlemesi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import {
  REJIM_SABITLERI,
  REJIM_SURE_SABITLERI,
  beklenenKutuSonMumMs,
  rejimCumleGirdisi,
  rejimDersKarnesi,
  rejimHukmu,
  rejimKalibi,
  rejimKapisi,
  rejimKonumu,
  rejimMumuIsle,
  rejimPenceresi,
  rejimSabitleri,
  rejimTurKarnesi,
  type Okuma,
  type RejimKarariIc,
  type RejimTurDurumu,
} from '../../src/features/sk-train/kalip/rejim';
import { MUM_GECIKME_MS, MumHatti, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { rejimCumleleri, sablonTutuculari, type CumleSatiri } from '../../src/features/sk-train/sonuc.cumlesi';
import { RejimGorunurDurumSemasi, RejimKilitReddiSemasi, RejimOnizlemeDtoSemasi } from '../../src/features/sk-train/train.schema';
import { TurServisi, motorOku, olayZilBildirimi, type OnizlemeBaglami, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { trainHome } from '../../src/features/sk-train/ilerleme.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.join(__dirname, '../..');
const DERS = JSON.parse(fs.readFileSync(path.join(KOK, 'src/content/sk/train/dersler/p09.json'), 'utf8'));
const V = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p09.json'), 'utf8'));
const S: DersSabitleri = DERS.sabitler;
const SB = rejimSabitleri(S);
const IVMS = SB.IVMS;
const mum = (r: (number | string)[]): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const MUMLAR: Mum[] = V.mumlar15m.map(mum);
const OKUMA = (id: string) => V.okumalar.find((z: Herhangi) => z.id === id);
/** Kilitten önce kapanmış son NK mum (pilot `c.T < lockT`) — sunucunun `kapanmisMumlar`ı. */
const oncesi = (lockT: number) => MUMLAR.filter((m) => m.closeTime < lockT).slice(-(SB.NK + 1));
const pencereMumlari = (z: { winStart: number; winEnd: number }) => MUMLAR.filter((m) => m.openTime >= z.winStart && m.openTime < z.winEnd);
const canliAn = (zamanMs: number, fiyat = 80000): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat, zamanMs });
const karar = (id: string, rejim: 'TREND' | 'YATAY', lockT: number, ek: Partial<RejimKarariIc> = {}, mumlar = oncesi(lockT)) =>
  rejimKalibi.dogrula(S, { id, rejim, kutuSonMumMs: beklenenKutuSonMumMs(SB, lockT), baglam: { mumlar, n: 1 }, ...ek });

function gor(d: RejimTurDurumu, sonIslenenMumMs: number | null = null): TurGorunumu<RejimKarariIc, RejimTurDurumu> {
  return { kalip: 'rejim', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '15m', karar: {} as RejimKarariIc, durumVerisi: d, acilisMumMs: null, sonIslenenMumMs, dolumlar: [], oyuncuKarari: true };
}
/** Kalıbın kendi akışı: kilit (`ac`) + penceresindeki kapanmış mumlar tek tek (`ilerlet`). */
function kosu(id: string, rejim: 'TREND' | 'YATAY', lockT: number, kac = Infinity): { z: Okuma; ara: Okuma | null } {
  const a = rejimKalibi.ac(S, karar(id, rejim, lockT), canliAn(lockT));
  let d = a.durumVerisi;
  let son: number | null = null;
  let ara: Okuma | null = null;
  for (const m of pencereMumlari(d.okumalar[0]!).slice(0, kac)) {
    d = rejimKalibi.ilerlet(S, gor(d, son), [m]).durumVerisi;
    son = m.openTime;
    if (d.okumalar[0]!.k === 8) ara = { ...d.okumalar[0]! };
  }
  return { z: d.okumalar[0]!, ara };
}
async function hata(f: () => unknown): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}
/** Merkez hata katmanının yazdığı HTTP gövdesi (istemcinin okuduğu tek yer, KARAR 85). */
function govde(h: TrainHatasi): { status: number; body: Herhangi } {
  let status = 0;
  let body: Herhangi = null;
  const res = {
    status(c: number) {
      status = c;
      return this;
    },
    json(b: unknown) {
      body = b;
      return this;
    },
  } as unknown as Response;
  errorMiddleware(h, { method: 'POST', originalUrl: '/sk/train/sefer/x/tur', ip: '127.0.0.1', body: {}, query: {}, params: {} } as unknown as Request, res, () => undefined);
  return { status, body };
}

// ═══ A · saflık + sabitler ══════════════════════════════════════════════════

describe('A · saf kalıp, sabitler ders JSON ile birebir', () => {
  it('rejim.ts: prisma/redis/axios/Date.now yok; ATR yalnız atr.ts', () => {
    const kod = fs.readFileSync(path.join(KOK, 'src/features/sk-train/kalip/rejim.ts'), 'utf8');
    expect(kod).not.toMatch(/prisma|redis|axios|Date\.now|new Date\(/);
    expect([...kod.matchAll(/^import .* from '([^']+)'/gm)].map((m) => m[1]).sort()).toEqual(['../../market/klines.service', '../atr', '../kalip.arayuz', './sure.tavani', 'zod']); // 4c: ortak süre çekirdeği (saf)
  });
  it('REJIM_SABITLERI = ders JSON = vektörün pilot sabitleri (ders JSON\'una girmeyen TRY_* hariç)', () => {
    // S-P09-4: ders JSON = pilot sabitleri + süre tavanı sabitleri (pilotta yok; EXPIRE d1 §3, kaynak izi SZDYJYT2)
    expect(Object.fromEntries(Object.entries(S).map(([k, v]) => [k, (v as Herhangi).deger]))).toEqual({ ...REJIM_SABITLERI, ...REJIM_SURE_SABITLERI });
    expect([S.IDLE_BELL_MS!.kaynakIzi, S.IDLE_CLOSE_MS!.kaynakIzi]).toEqual(['SZDYJYT2', 'SZDYJYT2']);
    const { TRY_MAX: _t, RETRY_MS: _r, TRY_MS: _m, ...pilot } = V.sabitler;
    // ATRN: pilot `watr(a, n = 14)` varsayılanı (sabit satırında yok; ders JSON'unda KARAR 34 kodlu)
    expect({ ...Object.fromEntries(Object.entries(pilot).map(([k, v]) => [k, (v as Herhangi).deger ?? v])), ATRN: 14 }).toEqual(REJIM_SABITLERI);
  });
  it('u03 eşdeğerlik koşulu: canlı tazelik ≤ mum gecikmesi (kilit mumundan sonraki mum kayıtta görünürken tik bayattır)', () => {
    expect(TAZE_MS).toBeLessThanOrEqual(MUM_GECIKME_MS);
  });
  it('ders sabiti eksikse kalıp uydurmaz', () => {
    const { WIN: _w, ...eksik } = S;
    expect(() => rejimSabitleri(eksik)).toThrow(/WIN/);
  });
});

// ═══ V · vektör ═════════════════════════════════════════════════════════════

describe('V · pilot vektörü (111 gerçek kilit) kalıbın akışıyla birebir', () => {
  it('vektör kümesi: üç sonuç da, sahte kırılımlı okuma, her cümle dalı', () => {
    expect(V.okumalar).toHaveLength(111);
    expect(V.sayim).toEqual({ range: 64, trend: 32, mixed: 15 });
    expect(V.okumalar.some((z: Herhangi) => z.beklenen.sahte > 0)).toBe(true);
    expect(new Set(V.cumleler.map((c: Herhangi) => c.dal))).toEqual(new Set(['dar', 'yonlu', 'sahte', null]));
  });
  it.each(V.okumalar.map((z: Herhangi) => z.id as string) as string[])('%s', (id) => {
    const v = OKUMA(id);
    expect(beklenenKutuSonMumMs(SB, v.kilitMs)).toBe(v.kutuSonMumMs);
    expect(rejimPenceresi(SB, v.kilitMs)).toEqual({ winStart: v.winStart, winEnd: v.winEnd });
    const { z, ara } = kosu(id, 'TREND', v.kilitMs);
    const b = v.beklenen;
    expect([z.ust, z.alt, z.ilkMumMs, z.sonMumMs, z.ilkAcilis, z.kutuSonKapanis]).toEqual([v.kutu.ust, v.kutu.alt, v.kutu.ilkMumMs, v.kutu.sonMumMs, v.kutu.ilkAcilis, v.kutu.sonKapanis]);
    expect(z.atr).toBe(b.atr);
    expect([z.yukseklikAtr, z.yonPayi]).toEqual([b.yukseklikAtr, b.yonPayi]);
    expect([z.ust + SB.AWAY * z.atr, z.alt - SB.AWAY * z.atr]).toEqual([b.trendUst, b.trendAlt]);
    expect([z.k, z.sahte, z.st, z.endClose, z.resT]).toEqual([b.pencereMum, b.sahte, b.st, b.endClose, b.resT]);
    expect(rejimKonumu(z, z.endClose!)).toEqual(b.sonKonum);
    expect(rejimKonumu(z, ara!.sonKapanis!)).toEqual(b.araKonum);
  });
  it.each(V.cumleler.map((c: Herhangi) => c.ad as string) as string[])('cümle %s: dal ve sayılar pilot `sentence` ile birebir; şablonlar ders JSON\'unda', (ad) => {
    const c = V.cumleler.find((x: Herhangi) => x.ad === ad);
    const zs = c.okumalar.map((id: string, i: number) => ({ ...kosu(id, c.secimler[i] === 'trend' ? 'TREND' : 'YATAY', OKUMA(id).kilitMs).z, n: i + 1 }));
    const g = rejimCumleGirdisi(SB, zs);
    expect(g.dal).toBe(c.dal);
    const sayilar = (c.beklenen.en as string).match(/\d+(?:\.\d+)?/g)!;
    const benim = [g.ok, g.scored, g.trendOk, g.trendN, g.rangeOk, g.rangeN, g.inBox, g.outBox,
      ...(g.dal === 'dar' || g.dal === 'yonlu' ? [g.esik, g.a, g.b, g.c, g.d] : g.dal === 'sahte' ? [g.fakeIn!.toFixed(1), g.fakeOut!.toFixed(1)] : [])];
    expect(benim.map(String)).toEqual(sayilar);
    const satirlar = rejimCumleleri(g);
    const dalSatirlari: Record<string, string[]> = { dar: ['dar', 'genis'], yonlu: ['yonlu', 'yanal'], sahte: ['sahteYatay', 'sahteTrend'], null: [] };
    expect(satirlar.map((x) => x.anahtar)).toEqual(['isabet', 'isabetTrend', 'isabetYatay', 'bitis', ...dalSatirlari[String(g.dal)]!]);
    if (g.dal === 'sahte') expect(satirlar.slice(4).map((x) => Object.values(x.degerler)[0]!.ondalik)).toEqual([1, 1]);
    for (const s of satirlar) for (const dil of ['en', 'tr'] as const) {
      const sablon = DERS.metin[dil].sonucCumleleri[s.anahtar];
      expect({ dil, a: s.anahtar, t: sablon === undefined ? null : sablonTutuculari(sablon) }).toEqual({ dil, a: s.anahtar, t: Object.keys(s.degerler).sort() });
    }
  });
});

// ═══ K · kilit ══════════════════════════════════════════════════════════════

describe('K · kilit kapısı · BOX_CHANGED · dondurma · no-op', () => {
  const v1 = OKUMA('k1');
  const L = v1.kilitMs;
  const ac = () => rejimKalibi.ac(S, karar('o1', 'TREND', L), canliAn(L)).durumVerisi;

  it('BOX_CHANGED formülü: beklenen = floor(lockT/IVMS)·IVMS − IVMS (sınırda da kilit mumu kutuya girmez)', () => {
    expect(beklenenKutuSonMumMs(SB, 10 * IVMS)).toBe(9 * IVMS);
    expect(beklenenKutuSonMumMs(SB, 10 * IVMS + 1)).toBe(9 * IVMS);
    expect(beklenenKutuSonMumMs(SB, 11 * IVMS - 1)).toBe(9 * IVMS);
    expect(rejimPenceresi(SB, 10 * IVMS)).toEqual({ winStart: 11 * IVMS, winEnd: 27 * IVMS });
  });
  it('OTURUYOR: kayıt beklenen mumu henüz taşımıyor → 409, eski kutu kilitlenmez', async () => {
    const h = await hata(() => rejimKalibi.ac(S, karar('o1', 'TREND', L, {}, oncesi(L).slice(0, -1)), canliAn(L)));
    expect([h.kod, h.http, h.ayrinti]).toEqual(['BOX_CHANGED', 409, { neden: 'OTURUYOR', kutuSonMumMs: v1.kutuSonMumMs }]);
  });
  it('KAPANIS: istemcinin gördüğü kutu ≠ beklenen → 409; doğru kutuyla kabul', async () => {
    const h = await hata(() => rejimKalibi.ac(S, karar('o1', 'TREND', L, { kutuSonMumMs: v1.kutuSonMumMs - IVMS }), canliAn(L)));
    expect([h.kod, h.http, h.ayrinti]).toEqual(['BOX_CHANGED', 409, { neden: 'KAPANIS', kutuSonMumMs: v1.kutuSonMumMs }]);
    expect(ac().okumalar).toHaveLength(1);
  });
  it('kayıtta kilit mumundan sonraki mum gelse de kutu beklenen mumda biter (oluşan/ileri mum kutuya girmez)', () => {
    const fazla = MUMLAR.filter((m) => m.openTime <= v1.kutuSonMumMs + IVMS).slice(-(SB.NK + 1));
    const z = rejimKalibi.ac(S, karar('o1', 'TREND', L, {}, fazla), canliAn(L)).durumVerisi.okumalar[0]!;
    expect([z.sonMumMs, z.ust, z.alt, z.atr]).toEqual([v1.kutuSonMumMs, v1.kutu.ust, v1.kutu.alt, v1.beklenen.atr]);
  });
  it('MAXO · TUR_DOLU · SPACE (kalan mum + an) · HAZIR_DEGIL → 400 INVALID_DECISION {neden}', async () => {
    let d = ac();
    // SPACE: ilk kilitten 2 kapanmış mum sonra
    const L2 = Math.ceil(L / IVMS) * IVMS + 2 * IVMS + 1_000;
    let h = await hata(() => rejimKalibi.kararVer!(S, gor(d), karar('o2', 'YATAY', L2), canliAn(L2), L2));
    expect([h.kod, h.http, h.ayrinti]).toEqual(['INVALID_DECISION', 400, { neden: 'SPACE', kalanMum: 2, sonrakiKilitMs: Math.ceil(L / IVMS) * IVMS + 4 * IVMS }]);
    expect(RejimKilitReddiSemasi.parse(h.ayrinti)).toEqual(h.ayrinti);
    // tam SPACE kapanmış mum sonra açılır
    const L3 = Math.ceil(L / IVMS) * IVMS + 4 * IVMS + 1_000;
    d = rejimKalibi.kararVer!(S, gor(d), karar('o2', 'YATAY', L3), canliAn(L3), L3).durumVerisi;
    const L4 = L3 + 5 * IVMS; // son kilit mum ortasında: kilit mumundan sonra 4 kapanmış mum
    d = rejimKalibi.kararVer!(S, gor(d), karar('o3', 'TREND', L4), canliAn(L4), L4).durumVerisi;
    expect(d.okumalar.map((z) => [z.id, z.n, z.st])).toEqual([['o1', 1, 'run'], ['o2', 1, 'run'], ['o3', 1, 'run']]);
    const L5 = L4 + 5 * IVMS;
    h = await hata(() => rejimKalibi.kararVer!(S, gor(d), karar('o4', 'TREND', L5), canliAn(L5), L5));
    expect(h.ayrinti).toEqual({ neden: 'TUR_DOLU' }); // üçü açık da olsa sefer = 1 tur (DENETIM-INIS-SP09 D1)
    // biri sonuçlandı, sefer yine 3 okumayla dolu → TUR_DOLU (MAXO «yer açılır» cümlesi yanlış olurdu)
    const dolu = { okumalar: d.okumalar.map((z, i) => (i === 0 ? { ...z, st: 'range' as const } : z)) };
    h = await hata(() => rejimKalibi.kararVer!(S, gor(dolu), karar('o4', 'TREND', L5), canliAn(L5), L5));
    expect(h.ayrinti).toEqual({ neden: 'TUR_DOLU' });
    // HAZIR_DEGIL: 16 mum ya da ATR yok
    h = await hata(() => rejimKalibi.ac(S, karar('o9', 'TREND', L, {}, oncesi(L).slice(-15)), canliAn(L)));
    expect(h.ayrinti).toEqual({ neden: 'HAZIR_DEGIL' });
    expect(RejimKilitReddiSemasi.parse(h.ayrinti)).toEqual(h.ayrinti);
  });
  it('red sözleşmesi: SPACE kalanMum (≥ 1) + sonrakiKilitMs ister; öteki nedenler sayı taşımaz', () => {
    const an = 4 * IVMS;
    expect(RejimKilitReddiSemasi.safeParse({ neden: 'SPACE', kalanMum: 1, sonrakiKilitMs: an }).success).toBe(true);
    for (const kotu of [
      { neden: 'SPACE' }, { neden: 'SPACE', kalanMum: 2 }, { neden: 'SPACE', sonrakiKilitMs: an }, { neden: 'SPACE', kalanMum: 0, sonrakiKilitMs: an },
      { neden: 'SPACE', kalanMum: 1.5, sonrakiKilitMs: an }, { neden: 'MAXO', kalanMum: 1, sonrakiKilitMs: an }, { neden: 'TUR_DOLU', kalanMum: 1 }, { neden: 'OFFLINE' },
    ]) expect(RejimKilitReddiSemasi.safeParse(kotu).success).toBe(false);
    for (const n of ['MAXO', 'TUR_DOLU', 'HAZIR_DEGIL']) expect(RejimKilitReddiSemasi.safeParse({ neden: n }).success).toBe(true);
  });
  it('kutu ve ATR kilitte donar; aynı id ikinci kez → no-op; canlı fiyat yok → MARKET_OFFLINE; istemci bağlam gönderemez', async () => {
    const d = ac();
    const z0 = { ...d.okumalar[0]! };
    const ileri = d.okumalar[0]!.winStart + 3 * IVMS;
    const tekrar = rejimKalibi.kararVer!(S, gor(d), karar('o1', 'YATAY', ileri), canliAn(ileri), ileri);
    expect(tekrar.durumVerisi).toBe(d);
    expect(d.okumalar[0]).toEqual(z0);
    expect((await hata(() => rejimKalibi.ac(S, karar('o1', 'TREND', L), null))).kod).toBe('MARKET_OFFLINE');
    expect((await hata(() => rejimKalibi.dogrula(S, { id: 'x', rejim: 'TREND', kutuSonMumMs: 0, baglam: { mumlar: [], n: 1 }, atr: 1 }))).kod).toBe('INVALID_DECISION');
    const delik = oncesi(L).filter((_, i) => i !== 50);
    expect((await hata(() => rejimKalibi.ac(S, karar('o1', 'TREND', L, {}, delik), canliAn(L)))).kod).toBe('MARKET_OFFLINE');
  });
});

// ═══ P · pencere ════════════════════════════════════════════════════════════

describe('P · pencere yürüyüşü · KARAR 140 · tur sonu', () => {
  const v = OKUMA('k20'); // trend, 1 sahte kırılım
  it('pencere dışındaki mum (kilit mumu) sayılmaz; WIN. kapanışta sonuç; sonra mum etkisiz', () => {
    const a = rejimKalibi.ac(S, karar('o1', 'TREND', v.kilitMs), canliAn(v.kilitMs)).durumVerisi;
    const kilitMumu = MUMLAR.find((m) => m.openTime === a.okumalar[0]!.winStart - IVMS)!;
    const d1 = rejimKalibi.ilerlet(S, gor(a), [kilitMumu]).durumVerisi;
    expect([d1.okumalar[0]!.k, d1.okumalar[0]!.st]).toEqual([0, 'run']);
    const { z } = kosu('o1', 'TREND', v.kilitMs, 15);
    expect([z.k, z.st]).toEqual([15, 'run']);
    expect(kosu('o1', 'TREND', v.kilitMs).z.st).toBe('trend');
  });
  it('kenar dahil: kutunun tam kenarında kapanış YATAY; kenarın AWAY×ATR ötesi TREND, berisi KARARSIZ', () => {
    const z = { ust: 100, alt: 90, atr: 4 };
    expect([rejimHukmu(SB, z, 100), rejimHukmu(SB, z, 90), rejimHukmu(SB, z, 104), rejimHukmu(SB, z, 103.99), rejimHukmu(SB, z, 86)]).toEqual(['range', 'range', 'trend', 'mixed', 'trend']);
  });
  it('pencere sonu dahil değil: winEnd açılışlı mum (pencerenin 17. mumu) sayılmaz', () => {
    const z = { ...kosu('o1', 'TREND', v.kilitMs, 5).z };
    const zs = [z];
    expect(rejimMumuIsle(SB, zs, MUMLAR.find((m) => m.openTime === z.winEnd)!)).toBe(false);
    expect([zs[0]!.k, zs[0]!.st]).toEqual([5, 'run']);
  });
  it('tek okuma sonuçlansa da tur açık kalır (sefer MAXO okumayla biter)', () => {
    const a = rejimKalibi.ac(S, karar('o1', 'TREND', v.kilitMs), canliAn(v.kilitMs)).durumVerisi;
    let d = a;
    let son: number | null = null;
    let adim = null as Herhangi;
    for (const m of pencereMumlari(a.okumalar[0]!)) {
      adim = rejimKalibi.ilerlet(S, gor(d, son), [m]);
      d = adim.durumVerisi;
      son = m.openTime;
    }
    expect([d.okumalar[0]!.st, adim.durum, adim.netP1x]).toEqual(['trend', 'ACIK', undefined]);
  });
  it('ilerlet: 15m boşluğu ve pencerenin ilk mumunun atlanması sessiz geçmez (RangeError)', () => {
    const a = rejimKalibi.ac(S, karar('o1', 'TREND', v.kilitMs), canliAn(v.kilitMs)).durumVerisi;
    const pm = pencereMumlari(a.okumalar[0]!);
    expect(() => rejimKalibi.ilerlet(S, gor(a), [pm[1]!])).toThrow(/ilk mumu/);
    expect(() => rejimKalibi.ilerlet(S, gor(a, pm[0]!.openTime), [pm[2]!])).toThrow(/boşluğu/);
  });
  it('kısmi VOID: yalnız o mumu penceresinde taşıyan okuma VOID; ötekisi bekler, sonra puanlanır; imleç boşluğu geçer', () => {
    // o1 ve o2 üst üste binen pencereler; boşluk o1'in son mumunda (o2'nin penceresinde de) · o3 penceresi boşluktan sonra
    const v1 = OKUMA('k1');
    let d = rejimKalibi.ac(S, karar('o1', 'TREND', v1.kilitMs), canliAn(v1.kilitMs)).durumVerisi;
    const z1 = d.okumalar[0]!;
    let son: number | null = null;
    const ilerle = (m: Mum) => { d = rejimKalibi.ilerlet(S, gor(d, son), [m]).durumVerisi; son = m.openTime; };
    for (const m of MUMLAR.filter((x) => x.openTime >= z1.winStart && x.openTime < z1.winStart + 4 * IVMS)) ilerle(m);
    const L2 = son! + IVMS + 60_000;
    d = rejimKalibi.kararVer!(S, gor(d, son), karar('o2', 'YATAY', L2), canliAn(L2), L2).durumVerisi;
    const g = z1.winEnd - IVMS; // o1'in 16. mumu; o2'nin penceresinde
    for (const m of MUMLAR.filter((x) => x.openTime > son! && x.openTime < g)) ilerle(m);
    const kv = rejimKalibi.kismiVoid!(S, gor(d, son), 'veri yok', { eksikMumMs: g })!;
    expect(kv.sonIslenenMumMs).toBe(g);
    const [a1, a2] = kv.adim.durumVerisi.okumalar;
    expect([a1!.st, a1!.resT, a1!.voidMs, a1!.voidNeden]).toEqual(['void', g + IVMS - 1, g, 'veri yok']);
    expect(a2!.st).toBe('void'); // o2 penceresi de o mumu taşıyor
    // sıradaki mum değilse kanca null (motor bütün turu VOID eder)
    expect(rejimKalibi.kismiVoid!(S, gor(d, son), 'veri yok', { eksikMumMs: g + IVMS })).toBeNull();
    expect(rejimKalibi.kismiVoid!(S, gor(d, son), 'veri yok', { eksikMumMs: 'x' })).toBeNull();
  });
  it('kısmi VOID penceresi sonra başlayan okumaya dokunmaz; VOID kalıcı, puanlanana girmez; biri VOID → tur VOID (seri yok)', () => {
    const zs: Okuma[] = ['k1', 'k2', 'k3'].map((id, i) => ({ ...kosu(id, 'TREND', OKUMA(id).kilitMs).z, n: i + 1, id }));
    const yarim = { ...zs[2]!, st: 'run' as const, k: 3 };
    const d = { okumalar: [zs[0]!, zs[1]!, yarim] };
    const g = yarim.winStart + 3 * IVMS;
    const kv = rejimKalibi.kismiVoid!(S, gor(d, g - IVMS), 'veri yok', { eksikMumMs: g })!;
    expect(kv.adim.durumVerisi.okumalar.map((z) => z.st)).toEqual([zs[0]!.st, zs[1]!.st, 'void']);
    // penceresi boşluktan SONRA başlayan açık okuma bekler (VOID olmaz)
    const sonra0 = { ...yarim, id: 'o4', n: 3, k: 0, winStart: g + IVMS, winEnd: g + 17 * IVMS };
    const kv2 = rejimKalibi.kismiVoid!(S, gor({ okumalar: [zs[0]!, zs[1]!, sonra0] }, g - IVMS), 'veri yok', { eksikMumMs: g })!;
    expect([kv2.adim.durumVerisi.okumalar[2]!.st, kv2.adim.durum, kv2.sonIslenenMumMs]).toEqual(['run', 'ACIK', g]);
    expect([kv.adim.durum, kv.adim.netP1x]).toEqual(['VOID', undefined]);
    expect((kv.adim.sonuc as Herhangi).okumaKayitlari).toHaveLength(3);
    const k = rejimTurKarnesi(SB, kv.adim.durumVerisi.okumalar);
    expect([k.rozet, k.kapanan, k.puanlanan]).toEqual(['VOID', 3, zs.slice(0, 2).filter((z) => z.st !== 'mixed').length]);
    // VOID kalıcı: sonraki mum st'yi değiştirmez
    const sonra = rejimKalibi.ilerlet(S, { ...gor(kv.adim.durumVerisi, g), durum: 'ACIK' }, [MUMLAR.find((m) => m.openTime === g + IVMS)!]);
    expect(sonra.durumVerisi.okumalar[2]!.st).toBe('void');
  });
  it('MAXO okumanın hepsi gerçek sonuçla bitince tur KAPANDI (net 0, dolum yok); sefer tamam', () => {
    // tek tur, üç okuma (aralarında 5 mum), mumlar ilk pencerenin başından sonuncunun sonuna dek sırayla
    const L = OKUMA('k1').kilitMs;
    let d = rejimKalibi.ac(S, karar('o1', 'TREND', L), canliAn(L)).durumVerisi;
    let son: number | null = null;
    let adim = null as Herhangi;
    const kilitler = [L + 5 * IVMS, L + 10 * IVMS];
    for (const m of MUMLAR.filter((x) => x.openTime >= d.okumalar[0]!.winStart && x.openTime < L + 30 * IVMS)) {
      const kl = kilitler.find((t) => t > m.openTime && t < m.closeTime);
      if (kl) d = rejimKalibi.kararVer!(S, gor(d, son), { ...karar(`o${d.okumalar.length + 1}`, 'YATAY', kl), baglam: { mumlar: oncesi(kl), n: d.okumalar.length + 1 } }, canliAn(kl), kl).durumVerisi;
      adim = rejimKalibi.ilerlet(S, gor(d, son), [m]);
      d = adim.durumVerisi;
      son = m.openTime;
      if (adim.durum !== 'ACIK') break;
    }
    expect(d.okumalar.map((z) => [z.n, z.k])).toEqual([[1, 16], [2, 16], [3, 16]]);
    expect([adim.durum, adim.netP1x, adim.dolumlar]).toEqual(['KAPANDI', 0, []]);
    expect(adim.sonuc.okumaKayitlari).toHaveLength(3);
    expect(rejimKalibi.seferTamamMi!([{ durum: 'KAPANDI', durumVerisi: d }], S)).toBe(true);
    expect(rejimKalibi.seferTamamMi!([{ durum: 'ACIK', durumVerisi: d }], S)).toBe(false);
    expect(rejimKalibi.seferTamamMi!([{ durum: 'VOID', durumVerisi: d }], S)).toBe(true);
  });
});

// ═══ G · görünür durum · önizleme · karne · zil ════════════════════════════

describe('G · görünür durum · önizleme · karar görünümü · karne · zil', () => {
  const ek = trainKalipKaydi().find((k) => k.id === 'rejim')!;
  const v = OKUMA('k20');

  it('(e) görünür durum: sözleşme alanları; konum yalnız süren okumada ve canlıyla; sonKonum yalnız sonuçta; sayaç', () => {
    const suren = kosu('o1', 'TREND', v.kilitMs, 8).z;
    const biten = { ...kosu('o2', 'TREND', v.kilitMs).z, n: 2 };
    const c = canliAn(suren.winStart + 8 * IVMS + 30_000, suren.ust + 2 * suren.atr);
    const g = RejimGorunurDurumSemasi.parse(rejimGorunurDurum(SB, { durumVerisi: { okumalar: [biten, suren] }, sonIslenenMumMs: suren.winStart + 7 * IVMS }, c));
    expect(g.okumalar.map((z) => z.n)).toEqual([1, 2]);
    const [o1, o2] = g.okumalar;
    expect([o1!.konum?.yer, o1!.sonKonum, o1!.k, o1!.pencereMum, o1!.olay]).toEqual(['UST', null, 8, 16, null]);
    expect(o1!.konum!.atr).toBeCloseTo(2, 9);
    expect(o1!.baslangic).toEqual({ '15m': suren.ilkMumMs, '1h': Math.floor(suren.ilkMumMs / 3_600_000) * 3_600_000 });
    expect([o1!.trendUst, o1!.trendAlt]).toEqual([suren.ust + suren.atr, suren.alt - suren.atr]);
    expect([o2!.konum, o2!.sonKonum, o2!.st, o2!.endClose]).toEqual([null, v.beklenen.sonKonum, 'trend', v.beklenen.endClose]);
    expect(o2!.olay).toEqual({ anahtar: 'train:p09.olay.trend.dogru', degerler: { p1: { tur: 'sayi', deger: 2, ondalik: 0 } } });
    expect([g.sayac, g.turYeri, g.bekliyor]).toEqual([{ acik: 1, puanlanan: 1, dogru: 1, serbest: 1 }, { turNo: 1, yer: 2 }, null]);
    // KARARSIZ ve VOID puanlanmaz (sayaç)
    const mixed = { ...kosu('o3', 'TREND', OKUMA('k8').kilitMs).z, n: 3 };
    const vd = { ...suren, id: 'o4', n: 4, st: 'void' as const, resT: suren.winEnd - 1 };
    expect(rejimGorunurDurum(SB, { durumVerisi: { okumalar: [biten, mixed, vd] }, sonIslenenMumMs: null }, null).sayac).toEqual({ acik: 0, puanlanan: 1, dogru: 1, serbest: 0 });
    // serbest (I-P09a iniş D1, pilot «x OF 3 FREE»): MAXO − turdaki BÜTÜN okumalar; sonuç yer açmaz (TUR_DOLU modeli)
    const serbest = (okumalar: Okuma[]) => rejimGorunurDurum(SB, { durumVerisi: { okumalar }, sonIslenenMumMs: null }, null).sayac.serbest;
    expect([serbest([]), serbest([suren]), serbest([biten]), serbest([biten, suren]), serbest([biten, { ...suren, id: 'o5', n: 3 }, mixed])]).toEqual([3, 2, 2, 1, 0]);
    expect(serbest([{ ...suren, id: 'a' }, { ...suren, id: 'b', n: 2 }, { ...suren, id: 'c', n: 3 }])).toBe(0); // üçü açık da 0
    expect(RejimGorunurDurumSemasi.safeParse({ ...g, sayac: { acik: 1, puanlanan: 1, dogru: 1 } }).success).toBe(false); // alan zorunlu
    // canlı yok → konum yok, saat yok → bekliyor null (OFFLINE dürüst)
    const off = rejimGorunurDurum(SB, { durumVerisi: { okumalar: [suren] }, sonIslenenMumMs: null }, null);
    expect([off.okumalar[0]!.konum, off.bekliyor, off.canli]).toEqual([null, null, null]);
  });
  it('(e) ara hâller: pencere bitti, son mum işlenmedi → PUANLANIYOR; ≥ 2 kapanmış mum işlenmedi → KAYIT_BEKLENIYOR (konum yok)', () => {
    const z = kosu('o1', 'TREND', v.kilitMs, 15).z;
    const p = rejimGorunurDurum(SB, { durumVerisi: { okumalar: [z] }, sonIslenenMumMs: z.winEnd - 2 * IVMS }, canliAn(z.winEnd + 2_000));
    expect(p.bekliyor).toBe('PUANLANIYOR');
    const k = rejimGorunurDurum(SB, { durumVerisi: { okumalar: [z] }, sonIslenenMumMs: z.winEnd - 2 * IVMS }, canliAn(z.winEnd + 2 * IVMS + 2_000));
    expect([k.bekliyor, k.okumalar[0]!.konum]).toEqual(['KAYIT_BEKLENIYOR', null]);
  });
  it('(d) önizleme: kenar · ATR · zaman; yükseklik/yön payı/ilk açılış/sahte YOK; kapı seferin açık turundan', async () => {
    const L = v.kilitMs;
    const b = (acik: RejimTurDurumu | null, canli: CanliFiyat | null = canliAn(L)): OnizlemeBaglami => ({
      dersId: 'P09', sabitler: S, sorgu: {}, simdiMs: L,
      kapanmisMumlar: async () => oncesi(L), canli: async () => canli, acikTur: async () => (acik ? { durum: 'ACIK', durumVerisi: acik } : null),
    });
    const o = RejimOnizlemeDtoSemasi.parse(await rejimOnizlemesi(b(null)));
    expect(o).toEqual({
      kalip: 'rejim', kutu: { ust: v.kutu.ust, alt: v.kutu.alt, ilkMumMs: v.kutu.ilkMumMs, sonMumMs: v.kutuSonMumMs, baslangic: { '15m': v.kutu.ilkMumMs, '1h': Math.floor(v.kutu.ilkMumMs / 3_600_000) * 3_600_000 } },
      atr: v.beklenen.atr, kilitAcik: true, neden: null, kalanMum: null, sonrakiKilitMs: null,
      sonrakiKapanisMs: Math.floor(L / IVMS) * IVMS + IVMS + 5_000, canli: { fiyat: 80000, zamanMs: L },
    });
    expect(JSON.stringify(o)).not.toMatch(/yukseklik|yonPayi|ilkAcilis|sahte|sonKapanis/);
    const d = rejimKalibi.ac(S, karar('o1', 'TREND', L - 2 * IVMS), canliAn(L - 2 * IVMS)).durumVerisi;
    const sp = await rejimOnizlemesi(b(d));
    expect([sp.kilitAcik, sp.neden, sp.kalanMum]).toEqual([false, 'SPACE', 3]); // kilit mumundan sonra 1 kapanmış mum
    const off = await rejimOnizlemesi(b(null, null));
    expect([off.kilitAcik, off.neden, off.kutu?.ust]).toEqual([false, 'OFFLINE', v.kutu.ust]);
  });
  it('(f) kararGorunur → {rejim} (kutu ve bağlam mumları istemciye gitmez)', () => {
    const k = karar('o1', 'TREND', v.kilitMs) as unknown as Record<string, unknown>;
    expect(Object.keys(ek.kararGorunur!(k))).toEqual(['rejim']);
  });
  it('(g) karne: tur (süren turda da, iç durumdan) + ders (bütün okumalar); hazır ≥ 3 puanlanan; KARARSIZ ve VOID oranlara girmez', () => {
    const zs: Okuma[] = ['k1', 'k2', 'k3', 'k8'].map((id, i) => ({ ...kosu(id, i % 2 ? 'YATAY' : 'TREND', OKUMA(id).kilitMs).z, n: (i % 3) + 1, id }));
    expect(zs.map((z) => z.st)).toEqual(['range', OKUMA('k2').beklenen.st, OKUMA('k3').beklenen.st, 'mixed']);
    const ozet = (okumalar: Okuma[]) => ({ durum: 'ACIK' as const, oyuncuKarari: true, netP1x: null, sonuc: null, durumVerisi: { okumalar } });
    const k = ek.karne!(S, { dersId: 'P09', durum: 'ACIK', baslangicP1x: 0, turlar: [ozet(zs.slice(3))], dersTurlari: [ozet(zs.slice(0, 3)), ozet(zs.slice(3))] }) as Herhangi;
    expect(k.tur).toMatchObject({ yer: 2, kapanan: 1, boyu: 3, okunan: 1, puanlanan: 0, rozet: 'ACIK' });
    const t = zs.slice(0, 3).filter((z) => z.st === 'trend' || z.st === 'range');
    expect(k.ders).toMatchObject({ okunan: 4, puanlanan: t.length, bitis: { kararsiz: 1 + zs.slice(0, 3).filter((z) => z.st === 'mixed').length } });
    expect(k.ders.atrOrt).toBeCloseTo(t.reduce((a, z) => a + z.atr, 0) / t.length, 9);
    expect(k.ders.tum).toEqual({ tur: 2, okunan: 4, puanlanan: t.length, dogru: k.ders.dogru });
    expect(k.ders.hazir).toBe(t.length >= 3);
    // hazır değilken cümle yok; hazırken satırlar ders JSON şablonlarıyla
    const hazir = rejimDersKarnesi(SB, ['k1', 'k2', 'k3', 'k4', 'k5'].map((id, i) => ({ ...kosu(id, 'TREND', OKUMA(id).kilitMs).z, n: i + 1 })), 2);
    expect(hazir.hazir).toBe(true);
    expect(rejimDersKarnesi(SB, zs.slice(3), 1).cumle).toBeNull();
    const iki = ['k1', 'k2'].map((id, i) => ({ ...kosu(id, 'TREND', OKUMA(id).kilitMs).z, n: i + 1 })).filter((z) => z.st !== 'mixed');
    expect(iki.length).toBe(2);
    expect([rejimDersKarnesi(SB, iki, 1).hazir, rejimDersKarnesi(SB, iki, 1).cumle]).toEqual([false, null]);
  });
  it('(i) zil: her sonuç TEK kayıt `rejim:<id>:<st>`, an = resT, iki dilde çözülür, aksiyon yok; süren okuma kayıt vermez', () => {
    const run = kosu('o1', 'TREND', v.kilitMs, 15).z;
    const biten = kosu('o1', 'TREND', v.kilitMs).z;
    const mixed = { ...kosu('o2', 'TREND', OKUMA('k8').kilitMs).z, id: 'o2', n: 2 };
    const vd = { ...run, id: 'o3', n: 3, st: 'void' as const, resT: run.winEnd - 1 };
    const olaylar = ek.olayZilleri!(S, { okumalar: [run, { ...mixed, st: 'run' }, { ...vd, st: 'run' }] }, { okumalar: [biten, mixed, vd] });
    expect(olaylar.map((o) => [o.olay, o.anMs])).toEqual([[`rejim:o1:trend`, biten.resT], [`rejim:o3:void`, vd.resT], [`rejim:o2:mixed`, mixed.resT]].sort((a, b) => (a[1] as number) - (b[1] as number) || 0));
    expect(ek.olayZilleri!(S, { okumalar: [biten] }, { okumalar: [biten] })).toEqual([]);
    for (const o of olaylar) {
      const b = olayZilBildirimi({ id: 't1', userId: 'u', seferId: 's' }, 'P09', o, { en: DERS.metin.en.sonucCumleleri, tr: DERS.metin.tr.sonucCumleleri })!;
      expect([b.aksiyon, b.olay]).toEqual([false, `tur:t1:${o.olay}`]);
    }
    expect(rejimOlayCumlesi({ ...biten, rejim: 'YATAY' })!.anahtar).toBe('train:p09.olay.trend.yanlis');
    expect(rejimOlayCumlesi(run)).toBeNull();
    expect(ek.turZiliAksiyon).toBeUndefined(); // tur sonucu push istemez (KARAR 138)
  });
});

// ═══ D · DB uçtan uca ═══════════════════════════════════════════════════════

/** S-P09-3: gerçek içerik deposu (P09 `yayinda` · `durumTr: onayli`, Onay 210) — ezme yok; yükleyicinin yayın kapısı geçer. */
const ICERIK = trainIcerigiOku();

const UID = 'sk_train_p09_oyuncu_01';
let simdi = 0;
let canli: CanliFiyat | null = null;
const zil: Herhangi[] = [];
const kapanislar: string[] = [];
const kaynak: MumKaynagi = { async getir(_s, _a, bas, limit) { return MUMLAR.filter((m) => m.openTime >= bas).slice(0, limit); } };
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async () => canli },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async (b) => void zil.push(b),
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async (id: string) => void kapanislar.push(id), seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: kaynak,
  uyu: async (ms) => void (simdi += ms),
  rastgele: () => 0.5,
});
const svc = new TurServisi(ortam());

describe('D · DB uçtan uca (TurServisi + MumHatti, gerçek vektör mumları)', () => {
  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await resetDatabase();
    await prisma.user.create({
      data: { id: UID, username: 'trp9_0001', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
    });
  }, 60_000);
  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  });

  it('önizleme → kilit (BOX_CHANGED · SPACE) → 3 okuma tek turda → oyuncu yokken hat sonuçlar → sefer BITTI · karne · 3 zil · seri kancası', async () => {
    const [v1, v2, v3] = ['k2', 'k3', 'k4'].map(OKUMA); // k1'den önce kayıtta yalnız NK mum var; sunucu NK + 1 ister
    const an = (ms: number) => { simdi = ms + 200; canli = canliAn(ms, MUMLAR.filter((m) => m.closeTime < ms).slice(-1)[0]!.close); };
    an(v1.kilitMs);
    // GET /dersler (S-P09-3): gerçek depoda P09 oyuncu listesinde, yolsuz (LESSONS'ta serbest)
    const liste = await svc.dersler(UID, 'en');
    expect(liste.map((d) => d.id)).toContain('P09');
    const kart = liste.find((d) => d.id === 'P09')!;
    expect([kart.oyuncuDurumu, kart.kosul]).toEqual(['acik', null]);
    expect([kart.okuma, kart.sure, kart.kalip, kart.yol]).toEqual([{ sayi: 3, pencereSaat: 4 }, null, 'rejim', null]);
    const { sefer } = await svc.seferAc(UID, 'P09', 'en');
    const o = RejimOnizlemeDtoSemasi.parse(await svc.onizleme(UID, sefer.id, {}));
    expect([o.kilitAcik, o.kutu!.sonMumMs, o.atr]).toEqual([true, v1.kutuSonMumMs, v1.beklenen.atr]);
    // bayat kutu → 409 KAPANIS, tur açılmaz
    const h = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'YATAY', kutuSonMumMs: o.kutu!.sonMumMs - IVMS } }, 'p09-1'));
    expect([h.kod, (h.ayrinti as Herhangi).neden]).toEqual(['BOX_CHANGED', 'KAPANIS']);
    expect(await prisma.skTrainTur.count()).toBe(0);
    // istemci bağlam gönderemez
    expect((await hata(() => svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'YATAY', kutuSonMumMs: o.kutu!.sonMumMs, baglam: {} } }))).kod).toBe('INVALID_DECISION');
    const a = await svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'YATAY', kutuSonMumMs: o.kutu!.sonMumMs } }, 'p09-1');
    expect([a.yeni, a.tur.durum, a.tur.aralik, a.tur.karar]).toEqual([true, 'ACIK', '15m', { rejim: 'YATAY' }]);
    expect((await svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'YATAY', kutuSonMumMs: o.kutu!.sonMumMs } }, 'p09-1')).tur.id).toBe(a.tur.id); // tekrar no-op
    // SPACE: kilit mumundan sonra 1 kapanmış mum → 400 gövdesi `details` {neden, kalanMum, sonrakiKilitMs} (553: iOS çoğul cümle)
    const ilk = Math.ceil(v1.kilitMs / IVMS) * IVMS;
    an(ilk + IVMS + 30_000);
    const hs = await hata(() => svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'TREND', kutuSonMumMs: beklenenKutuSonMumMs(SB, simdi) } }, 'p09-s'));
    const g = govde(hs);
    expect([g.status, g.body.code, g.body.details]).toEqual([400, 'INVALID_DECISION', { neden: 'SPACE', kalanMum: SB.SPACE - 1, sonrakiKilitMs: ilk + SB.SPACE * IVMS }]);
    expect(RejimKilitReddiSemasi.parse(g.body.details)).toEqual(g.body.details);
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } }).then((t) => motorOku(t.sonucJson).durumVerisi as RejimTurDurumu)).okumalar.map((z) => z.id)).toEqual(['p09-1']);
    // Home «bugünün dersi» kartı da aynı `okuma` alanını taşır (ilerleme.service, tek kaynak kartOkumasi)
    expect((await trainHome(UID, 'en', new Date(simdi), ICERIK)).bugununDersi).toMatchObject({ id: 'P09', okuma: { sayi: 3, pencereSaat: 4 }, sure: null });
    // `POST /tur/:id/karar` oyuncuya kapalı: uydurma mum bağlamıyla okuma kilitlenemez (400), tur değişmez
    const uydurma = { id: 'sahte', rejim: 'TREND', kutuSonMumMs: o.kutu!.sonMumMs, baglam: { mumlar: oncesi(v1.kilitMs).map((m) => ({ ...m, high: m.high * 2 })), n: 2 } };
    const hk = await hata(() => svc.kararVer(UID, a.tur.id, { karar: uydurma }));
    expect([hk.kod, hk.http, hk.message]).toEqual(['INVALID_DECISION', 400, 'Reads lock through the campaign round endpoint']);
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } }).then((t) => motorOku(t.sonucJson).durumVerisi as RejimTurDurumu)).okumalar.map((z) => z.id)).toEqual(['p09-1']);
    // ikinci ve üçüncü kilit aynı tura (sunucu seçer); aradaki mumlar karar öncesi işlenir
    for (const [v, k, r] of [[v2, 'p09-2', 'TREND'], [v3, 'p09-3', 'YATAY']] as const) {
      an(v.kilitMs);
      const p = await svc.onizleme(UID, sefer.id, {}) as Herhangi;
      const b = await svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: r, kutuSonMumMs: p.kutu.sonMumMs } }, k);
      expect([b.yeni, b.tur.id]).toEqual([false, a.tur.id]);
    }
    expect(await prisma.skTrainTur.count()).toBe(1);
    const dv = () => prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } }).then((t) => motorOku(t.sonucJson).durumVerisi as RejimTurDurumu);
    const zs = (await dv()).okumalar;
    expect(zs.map((z) => [z.id, z.n, z.rejim, z.ust, z.alt, z.atr])).toEqual([
      ['p09-1', 1, 'YATAY', v1.kutu.ust, v1.kutu.alt, v1.beklenen.atr], ['p09-2', 2, 'TREND', v2.kutu.ust, v2.kutu.alt, v2.beklenen.atr], ['p09-3', 3, 'YATAY', v3.kutu.ust, v3.kutu.alt, v3.beklenen.atr],
    ]);
    // dördüncü: hemen ardından da, k1 penceresi bitince de (karar öncesi mumlar işlendi) TUR_DOLU
    const dorduncu = async (ms: number) => {
      an(ms);
      return ((await hata(async () => svc.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'TREND', kutuSonMumMs: beklenenKutuSonMumMs(SB, ms) } }, 'p09-4'))).ayrinti as Herhangi).neden;
    };
    expect(await dorduncu(v3.kilitMs + 60_000)).toBe('TUR_DOLU'); // üçü açık (D1: önce TUR_DOLU)
    expect(await dorduncu(v1.winEnd + 60_000)).toBe('TUR_DOLU');
    expect((await dv()).okumalar[0]!.st).toBe(v1.beklenen.st);
    // oyuncu yok: hat her kapanmış 15m mumu işler (KARAR 5); son pencere bitince tur KAPANDI → sefer BITTI
    const hat = new MumHatti(svc, kaynak);
    for (let t = Math.ceil(simdi / IVMS) * IVMS + 6_000; t <= v3.winEnd + 6_000; t += IVMS) {
      simdi = t;
      await hat.tikle(new Date(t));
    }
    const son = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } });
    const beklenenSt = [v1, v2, v3].map((v) => v.beklenen.st);
    expect((await dv()).okumalar.map((z) => [z.st, z.endClose, z.sahte])).toEqual([v1, v2, v3].map((v) => [v.beklenen.st, v.beklenen.endClose, v.beklenen.sahte]));
    expect([son.durum, Number(son.netP1x), son.oyuncuKarari]).toEqual(['KAPANDI', 0, true]);
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });
    expect([s.durum, s.bitenTur]).toEqual(['BITTI', 1]);
    expect(kapanislar).toEqual([a.tur.id]); // seri/ödül kancası: KAPANDI geçişi tek kez
    const olayZilleri = zil.filter((b) => String(b.olay).includes(':rejim:'));
    expect(olayZilleri.map((b) => [b.olay, b.aksiyon])).toEqual(
      [['p09-1', v1], ['p09-2', v2], ['p09-3', v3]].map(([id, v]) => [`tur:${a.tur.id}:rejim:${id}:${(v as Herhangi).beklenen.st}`, false]),
    );
    const karne = (s.karneJson ?? null) as Herhangi;
    expect(karne.tur).toMatchObject({ yer: 1, kapanan: 3, boyu: 3, okunan: 3, rozet: 'SERI' });
    expect(karne.ders.okunan).toBe(3);
    expect(karne.ders.bitis.kararsiz).toBe(beklenenSt.filter((x) => x === 'mixed').length);
  }, 120_000);

  it('P09 tur hızı: önizlemeden sonra aynı mum sınırında kilit Binance\'e gitmez (aynı memo, NK + 1) — yavaş kaynakta süre bütçesi', async () => {
    // Pencere ölçümü: POST /tur her statüde 2,4–3,3 sn = soğuk TLS (~2,4 sn) × kilidin ayrı `n` (NK + 1) ile yaptığı REST isteği.
    const GECIKME_MS = 1_500; // soğuk bağlantının yerine (gerçek saat); önce: kilit ≥ GECIKME_MS, sonra: istek yok
    let istek = 0;
    const yavas: MumKaynagi = { async getir(s, a, bas, limit) { istek += 1; await new Promise((r) => setTimeout(r, GECIKME_MS)); return kaynak.getir(s, a, bas, limit); } };
    const svc2 = new TurServisi({ ...ortam(), mumlar: yavas });
    const v = OKUMA('k2');
    simdi = v.kilitMs + 200;
    canli = canliAn(v.kilitMs, MUMLAR.filter((m) => m.closeTime < v.kilitMs).slice(-1)[0]!.close);
    await prisma.skTrainSefer.updateMany({ where: { userId: UID, durum: 'ACIK' }, data: { durum: 'VOID' } });
    const { sefer } = await svc2.seferAc(UID, 'P09', 'en');
    const o = RejimOnizlemeDtoSemasi.parse(await svc2.onizleme(UID, sefer.id, {}));
    const onizlemeIstegi = istek;
    expect([o.kilitAcik, onizlemeIstegi > 0]).toEqual([true, true]);
    const t0 = Date.now();
    const a = await svc2.turAc(UID, sefer.id, { kalip: 'rejim', karar: { rejim: 'TREND', kutuSonMumMs: o.kutu!.sonMumMs } }, 'p09-hiz');
    const sure = Date.now() - t0;
    expect([a.yeni, a.tur.durum]).toEqual([true, 'ACIK']);
    expect(istek - onizlemeIstegi).toBe(0); // kilit önizlemenin kapanmış mumlarını kullandı
    expect(sure).toBeLessThan(GECIKME_MS); // bütçe: tek REST bile bunu aşar
    // okuma, önizlemenin gösterdiği kutu ve ATR ile kilitlendi (aynı mumlar)
    const z = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.tur.id } })).sonucJson).durumVerisi as RejimTurDurumu).okumalar[0]!;
    expect([z.ust, z.alt, z.atr]).toEqual([o.kutu!.ust, o.kutu!.alt, o.atr]);
  }, 60_000);
});
