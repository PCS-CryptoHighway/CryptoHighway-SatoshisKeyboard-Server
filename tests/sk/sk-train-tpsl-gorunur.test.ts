/**
 * TRAIN · Blok 528 — `tp-sl-tur` görünür durum + P01 önizleme (iOS Blok 527'nin ön koşulu).
 * §3.11: istemci TP/SL/ATR hesaplamaz; sayılar sunucunun kendi hesabından.
 *
 *  G — `gorunurDurum` (P01 pozisyon · P05 işaret / gir / bırak): pilot vektörünün sayıları,
 *      null kuralları, şema katı.
 *  Ö — `p01Onizleme` saf: plan = pilot `plan()` vektörü, ızgara seçenekleri, veri yoksa null.
 *  K — öteki kalıplar davranış değiştirmez: gorunurDurum/onizleme bağı yalnız beklenen kalıplarda.
 *  R — REST (DB): GET /sk/train/sefer/:id/onizleme (bayrak, sahiplik, ders, sorgu, bayat canlı,
 *      kapalı sefer) + POST /sefer/:id/tur ve GET /sefer/:id `gorunurDurum` sözleşmesi.
 */
import { Prisma } from '@prisma/client';
import fs from 'fs';
import os from 'os';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { TrainHatasi, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { aggTradeOrnegi, basaBas, canliOrnegi, isaretliP1x, p01Kapanis, p01Onizleme, p01Plani, tpSlKalibi, type TpSlDurumu } from '../../src/features/sk-train/kalip/tp-sl-tur';
import { sonKapanmisMumlar, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { ATR_GECMISI } from '../../src/features/sk-train/atr';
import { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import { P01OnizlemeDtoSemasi, TpSlGorunurDurumSemasi, TurDtoSemasi } from '../../src/features/sk-train/train.schema';
import { TurServisi, motorOku, turServisiniKur, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler');
const VEKTOR = (ad: string) => JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler', ad), 'utf8'));
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const DERSLER: Record<string, Herhangi> = Object.fromEntries(
  fs.readdirSync(DERS_DIZINI).filter((f) => f.endsWith('.json')).map((f) => {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'));
    return [d.id, d];
  }),
);
const sabitler = (id: string): DersSabitleri => DERSLER[id].sabitler;
type Satir = (number | string)[];
const mum = (r: Satir): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const ek = (id: string) => trainKalipKaydi().find((k) => k.id === id)!;
const gor = (durumVerisi: unknown) => ({ kalip: 'tp-sl-tur', durum: 'ACIK', sembol: 'BTCUSDT', aralik: '1s', karar: {}, durumVerisi, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: true }) as Herhangi;

const P01 = VEKTOR('p01.json');
const V1 = P01.vakalar.find((x: Herhangi) => x.ad === 'p01-tp-1x1x');
const MUMLAR_15M: Mum[] = P01.atrMumlari.mumlar.map(mum).filter((m: Mum) => m.closeTime < V1.giris.zamanMs);
const CANLI_P01: CanliFiyat = { sembol: 'BTCUSDT', fiyat: V1.giris.fiyat, zamanMs: V1.giris.zamanMs };
const P05 = VEKTOR('p05.json');
const vaka5 = (olay: string) => P05.vakalar.find((x: Herhangi) => x.beklenen.olay === olay);

async function hata(f: () => unknown): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}

// ═══ G · görünür durum ═════════════════════════════════════════════════════

describe('G · tp-sl-tur gorunurDurum (sunucunun sayıları; istemci hesaplamaz)', () => {
  it('P01 pozisyon: giriş/TP/SL = pilot plan() vektörü; süre yok (bitisMs null); pencere ve başlangıç null', () => {
    const s = sabitler('P01');
    const karar = { ders: 'P01' as const, tpAtr: 1, slAtr: 1, atr: V1.atr.wilder, atrMumMs: V1.atr.sonMumMs, atrMumSayisi: 500, atrAraligi: '15m' };
    const ac = tpSlKalibi.ac(s, karar, CANLI_P01);
    const g = ek('tp-sl-tur').gorunurDurum!(s, gor(ac.durumVerisi))!;
    expect(TpSlGorunurDurumSemasi.parse(g)).toEqual(g);
    expect(g).toMatchObject({ ders: 'P01', faz: 'pozisyon', sembol: 'BTCUSDT', yon: 'LONG', giris: V1.giris.fiyat, girisMs: V1.giris.zamanMs, bitisMs: null, pencereBitisMs: null, baslangic: null });
    expect(g.tp as number).toBeCloseTo(V1.beklenen.plan.tp, 9);
    expect(g.sl as number).toBeCloseTo(V1.beklenen.plan.sl, 9);
    expect(g.atr as number).toBeCloseTo(V1.atr.wilder, 9);
  });

  it('P05 işaret: pencereBitisMs = flagT + FLAG_MS; giriş/TP/SL/bitiş null; başlangıç = hareketin başı; yön SHORT', () => {
    const v = vaka5('expired');
    const s = sabitler('P05');
    const ac = tpSlKalibi.ac(s, { ders: 'P05', isaret: { ...v.isaret, zirve: v.zirveBaslangic } }, null);
    const g = ek('tp-sl-tur').gorunurDurum!(s, gor(ac.durumVerisi))!;
    expect(g).toEqual({
      ders: 'P05', faz: 'isaret', sembol: v.isaret.sembol, yon: v.isaret.dir > 0 ? 'LONG' : 'SHORT', atr: v.isaret.atr,
      giris: null, girisMs: null, tp: null, sl: null, bitisMs: null, pencereBitisMs: v.isaret.flagT + 15 * 60_000, baslangic: v.isaret.origin, plan: null, canli: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null, // X56: açık / P05 turda olay yok
      iz: { originT: v.isaret.originT, origin: v.isaret.origin, flagT: v.isaret.flagT, flagP: v.isaret.flagP, decT: null, decP: null, enIyiP: v.isaret.flagP }, // 542-c: yeni açılmış işaret → iz ucu = işaret fiyatı
    });
  });

  it('P05 gir: TP/SL = pilot kaydı (tp, sl); bitisMs = karar + ROUND_MS; pencere null', () => {
    const v = vaka5('target');
    const s = sabitler('P05');
    const ac = tpSlKalibi.ac(s, { ders: 'P05', isaret: { ...v.isaret, zirve: v.zirveBaslangic } }, null);
    const turG = { ...gor(ac.durumVerisi), durum: 'BEKLIYOR', karar: { ders: 'P05', isaret: v.isaret } };
    const adim = tpSlKalibi.kararVer!(s, turG, { secim: 'gir' }, { sembol: v.isaret.sembol, fiyat: v.karar.decP, zamanMs: v.karar.decT }, v.karar.decT);
    const g = ek('tp-sl-tur').gorunurDurum!(s, gor(adim.durumVerisi))!;
    expect(g).toMatchObject({ ders: 'P05', faz: 'pozisyon', yon: 'LONG', giris: v.karar.decP, girisMs: v.karar.decT, bitisMs: v.karar.decT + 120 * 60_000, pencereBitisMs: null, baslangic: v.isaret.origin });
    expect(g.tp as number).toBeCloseTo(v.beklenen.kayit.tp, 9);
    expect(g.sl).toBe(v.beklenen.kayit.sl);
  });

  it('P05 bırak: pozisyon yok → TP/SL null; giriş = karar anının fiyatı; bitisMs dolu', () => {
    const v = vaka5('pass');
    const s = sabitler('P05');
    const ac = tpSlKalibi.ac(s, { ders: 'P05', isaret: { ...v.isaret, zirve: v.zirveBaslangic } }, null);
    const adim = tpSlKalibi.kararVer!(s, { ...gor(ac.durumVerisi), durum: 'BEKLIYOR' }, { secim: 'birak' }, { sembol: v.isaret.sembol, fiyat: v.karar.decP, zamanMs: v.karar.decT }, v.karar.decT);
    expect(ek('tp-sl-tur').gorunurDurum!(s, gor(adim.durumVerisi))).toEqual({
      ders: 'P05', faz: 'birak', sembol: v.isaret.sembol, yon: 'SHORT', atr: v.isaret.atr, giris: v.karar.decP, girisMs: v.karar.decT,
      tp: null, sl: null, bitisMs: v.karar.decT + 120 * 60_000, pencereBitisMs: null, baslangic: v.isaret.origin, plan: null, canli: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null, // X56: açık / P05 turda olay yok
      iz: { originT: v.isaret.originT, origin: v.isaret.origin, flagT: v.isaret.flagT, flagP: v.isaret.flagP, decT: v.karar.decT, decP: v.karar.decP, enIyiP: Math.min(v.isaret.flagP, v.karar.decP) }, // 542-c: SHORT → en düşük
    });
  });

  it('şema katı: fazla alan ya da negatif fiyat kırmızı', () => {
    const ok = { ders: 'P01', faz: 'pozisyon', sembol: 'BTCUSDT', yon: 'LONG', atr: 1, giris: 2, girisMs: 3, tp: 4, sl: 1, bitisMs: null, pencereBitisMs: null, baslangic: null, plan: null, canli: null, iz: null, iv: null, ucretOrani: null, kapatIstegiMs: null, olay: null }; // X56: + olay · S-P11-1: P01 · P05 iki alanı null taşır
    expect(TpSlGorunurDurumSemasi.safeParse(ok).success).toBe(true);
    expect(TpSlGorunurDurumSemasi.safeParse({ ...ok, fazla: 1 }).success).toBe(false);
    expect(TpSlGorunurDurumSemasi.safeParse({ ...ok, tp: -1 }).success).toBe(false);
    // 528-d1: önizleme planındaki SL de aynı kural (pozitif fiyat)
    const o = p01Onizleme(sabitler('P01'), {}, MUMLAR_15M, CANLI_P01, V1.giris.zamanMs + 1);
    expect(P01OnizlemeDtoSemasi.safeParse({ ...o, plan: { ...o.plan!, sl: -1 } }).success).toBe(false);
    expect(P01OnizlemeDtoSemasi.safeParse({ ...o, plan: { ...o.plan!, sl: 0 } }).success).toBe(false);
  });
});

// ═══ Ö · P01 önizleme (saf) ═══════════════════════════════════════════════

describe('Ö · p01Onizleme (tur açılmadan; canlı fiyat + kapanmış 15m Wilder ATR)', () => {
  const s = sabitler('P01');
  const simdi = V1.giris.zamanMs + 1;

  it('plan = pilot plan() vektörü (giriş, TP, SL, adet, net); ATR = Wilder 500 mum; ızgara 0.5…3 adım 0.25', () => {
    const o = p01Onizleme(s, { tpAtr: 1, slAtr: 1 }, MUMLAR_15M, CANLI_P01, simdi);
    expect(P01OnizlemeDtoSemasi.parse(o)).toEqual(o);
    expect([o.ders, o.sembol, o.tpAtr, o.slAtr]).toEqual(['P01', 'BTCUSDT', 1, 1]);
    expect(o.kaydirici).toEqual({ min: 0.5, max: 3, adim: 0.25, varsayilan: 1 });
    expect(o.canli).toEqual({ fiyat: V1.giris.fiyat, zaman: new Date(V1.giris.zamanMs).toISOString() });
    expect(o.atr!.deger).toBeCloseTo(V1.atr.wilder, 9);
    expect([o.atr!.aralik, o.atr!.mumSayisi, o.atr!.sonMumMs]).toEqual(['15m', 500, V1.atr.sonMumMs]);
    const p = V1.beklenen.plan;
    expect(o.plan!.giris).toBe(p.entry);
    expect(o.plan!.tp).toBeCloseTo(p.tp, 9);
    expect(o.plan!.sl).toBeCloseTo(p.sl, 9);
    expect(o.plan!.adet).toBeCloseTo(p.qty, 12);
    expect([o.plan!.hedefNetP1x, o.plan!.stopNetP1x]).toEqual([isaretliP1x(p.nTp), isaretliP1x(p.nSl)]);
    expect([o.plan!.hedefNetP1x, o.plan!.stopNetP1x]).toEqual([766, -10_000]);
    expect(o.plan!.rrBrut).toBeCloseTo(p.rrG, 12);
    expect(o.plan!.rrNet).toBeCloseTo(p.rrN, 12);
    expect(o.secenekler!.tp.map((x) => x.kat)).toEqual([0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3]);
    expect(o.secenekler!.sl.map((x) => x.kat)).toEqual(o.secenekler!.tp.map((x) => x.kat));
    expect(o.secenekler!.tp[2]!.fiyat).toBeCloseTo(p.tp, 9);
    expect(o.secenekler!.sl[2]!.fiyat).toBeCloseTo(p.sl, 9);
  });

  it('seçim ızgarada değilse 400 INVALID_DECISION; verilmezse ders sabiti TP_SL_VARSAYILAN', async () => {
    for (const q of [{ tpAtr: 1.1 }, { slAtr: 3.25 }, { tpAtr: 0.25 }]) expect((await hata(() => p01Onizleme(s, q, MUMLAR_15M, CANLI_P01, simdi))).kod).toBe('INVALID_DECISION');
    const v = VEKTOR('p01.json').vakalar.find((x: Herhangi) => x.ad === 'p01-ornek-1x2x');
    const o = p01Onizleme(s, { tpAtr: 1, slAtr: 2 }, MUMLAR_15M, CANLI_P01, simdi);
    expect(o.plan!.sl).toBeCloseTo(V1.giris.fiyat - 2 * V1.atr.wilder, 9);
    expect(v.b).toBe(2);
    expect([p01Onizleme(s, {}, MUMLAR_15M, CANLI_P01, simdi).tpAtr, p01Onizleme(s, {}, MUMLAR_15M, CANLI_P01, simdi).slAtr]).toEqual([1, 1]);
  });

  it('veri yoksa dürüst null: canlı yok/başka sembol → canli+plan+secenekler null (ATR kalır); mum yok ya da ATR ölçülemez → atr+plan null', () => {
    for (const c of [null, { ...CANLI_P01, sembol: 'ETHUSDT' }]) {
      const o = p01Onizleme(s, {}, MUMLAR_15M, c, simdi);
      expect([o.canli, o.plan, o.secenekler]).toEqual([null, null, null]);
      expect(o.atr).not.toBeNull();
    }
    for (const m of [null, MUMLAR_15M.slice(-5)]) {
      const o = p01Onizleme(s, {}, m, CANLI_P01, simdi);
      expect([o.atr, o.plan, o.secenekler]).toEqual([null, null, null]);
      expect(o.canli).not.toBeNull();
    }
  });
});

// ═══ K · öteki kalıplar ═══════════════════════════════════════════════════

describe('K · öteki kalıplar davranış değiştirmez', () => {
  it('gorunurDurum yalnız bolge (Blok 532) · cagri · tasfiye · tp-sl-tur · sinyal-seferi (Blok 533) · zamana-yayma (S-P06) · likidite (S-P07); canlı fiyatlı: bolge · sinyal-seferi · tp-sl-tur · zamana-yayma; onizleme tp-sl-tur · zamana-yayma (S-P06) · likidite (S-P07)', () => {
    const kayit = trainKalipKaydi();
    expect(kayit.filter((k) => k.gorunurDurum).map((k) => k.id).sort()).toEqual(['akis', 'bolge', 'cagri', 'ikili', 'itki', 'kabul-ret', 'likidite', 'rejim', 'sikisma', 'sinyal-seferi', 'tasfiye', 'tp-sl-tur', 'zamana-yayma']); // S-P15-2: sikisma (donmuş rozet) · S-P17-2: kabul-ret · S-P18-2: akis (canlı görünür değil: kart sembolünün canlısı kalıpta)
    expect(kayit.filter((k) => k.canliGorunur).map((k) => k.id).sort()).toEqual(['bolge', 'itki', 'kabul-ret', 'rejim', 'sinyal-seferi', 'tasfiye', 'tp-sl-tur', 'zamana-yayma']); // S-P17-2: kabul-ret uzaklık · S-P08: tasfiye perp canlı · S-P09: rejim konum
    expect(kayit.filter((k) => k.onizleme).map((k) => k.id)).toEqual(['tp-sl-tur', 'zamana-yayma', 'likidite', 'tasfiye', 'rejim', 'ikili', 'sikisma', 'itki', 'kabul-ret', 'akis']); // S-P18-2: akis piyasa tablosu · S-P17-2: kabul-ret taslak kartı (Q1) · S-P15-2: sikisma akış kapsamı · S-P10-2: ikili iki çizgi (canlı görünür değil: iki coin önizlemede)
  });
});

// ═══ R · REST (DB) ════════════════════════════════════════════════════════

function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-528-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'));
  for (const d of Object.values(DERSLER)) {
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

const ICERIK = yayindaIcerik();
let simdi = 0;
let canli: Record<string, CanliFiyat | null> = {};
let seriler: Record<string, Mum[]> = {};
let getirSayisi = 0;
let getirPatlar = false;
const mumKaynagi: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    getirSayisi += 1;
    if (getirPatlar) throw new Error('kaynak düştü (test)');
    await new Promise((r) => setImmediate(r)); // eşzamanlı istekler gerçekten üst üste binsin
    return (seriler[`${sembol}|${aralik}`] ?? []).filter((m) => m.openTime >= bas).slice(0, limit);
  },
};
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => canli[s] ?? null },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: async () => undefined,
  pushIptal: async () => undefined,
  yayinla: async () => undefined,
  kancalar: { kaynak: 'test', turKapanisi: async () => undefined, seferSonu: async () => undefined },
  islemKaydi: { getir: async () => null },
  mumlar: mumKaynagi,
  derinlik: async () => ({ durum: 'OFFLINE', sebep: 'BAG' }),
  uyu: async (ms) => {
    simdi += ms;
  },
  rastgele: () => 0.5,
});
const UID = 'sk_train_528_oyuncu_01';
const UID2 = 'sk_train_528_oyuncu_02';
const tok = `Bearer ${createMockAnonToken(UID)}`;
const tok2 = `Bearer ${createMockAnonToken(UID2)}`;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100, payload: Prisma.DbNull }, create: { key, enabled, rolloutPercent: 100, description: 'test', payload: Prisma.DbNull } });
  try {
    await redisClient.del('feature-flags:all');
  } catch {
    /* önbellek yumuşak bağımlılık */
  }
}

describe('R · GET /sk/train/sefer/:id/onizleme + gorunurDurum (REST)', () => {
  const al = (yol: string, t = tok) => request(app).get(yol).set('Authorization', t);
  const seferAc = async (ders: string) => (await request(app).post(`/sk/train/dersler/${ders}/sefer`).set('Authorization', tok)).body.data;

  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await resetDatabase();
    for (const id of [UID, UID2]) {
      await prisma.user.create({
        data: { id, username: id.slice(-16), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
      });
    }
    turServisiniKur(new TurServisi(ortam()));
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_TRAIN_BAYRAGI, true);
  }, 60_000);
  afterAll(async () => {
    await bayrak(SK_TRAIN_BAYRAGI, false);
    turServisiniKur(null);
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  });
  beforeEach(async () => {
    await prisma.skTrainDolum.deleteMany({});
    await prisma.skTrainTur.deleteMany({});
    await prisma.skTrainSefer.deleteMany({});
    simdi = V1.giris.zamanMs + 1;
    canli = { BTCUSDT: CANLI_P01 };
    seriler = { 'BTCUSDT|15m': MUMLAR_15M };
    getirSayisi = 0;
    getirPatlar = false;
    turServisiniKur(new TurServisi(ortam())); // her test temiz memo
  });

  it('P01: 200 { data: P01OnizlemeDto } — sayılar pilot vektörü; sorgu seçimi; bozuk sorgu 400; başkasının seferi 404', async () => {
    const s = await seferAc('P01');
    const r = await al(`/sk/train/sefer/${s.id}/onizleme`);
    expect(r.status).toBe(200);
    const o = P01OnizlemeDtoSemasi.parse(r.body.data);
    expect(o.atr!.deger).toBeCloseTo(V1.atr.wilder, 9);
    expect(o.plan!.tp).toBeCloseTo(V1.beklenen.plan.tp, 9);
    expect(o.plan!.sl).toBeCloseTo(V1.beklenen.plan.sl, 9);
    const q = P01OnizlemeDtoSemasi.parse((await al(`/sk/train/sefer/${s.id}/onizleme?tpAtr=2&slAtr=0.5`)).body.data);
    expect([q.tpAtr, q.slAtr]).toEqual([2, 0.5]);
    expect(q.plan!.tp).toBeCloseTo(V1.giris.fiyat + 2 * V1.atr.wilder, 9);
    for (const y of ['?tpAtr=abc', '?tpAtr=1.1', '?fazla=1', '?tpAtr=', '?tpAtr=1&tpAtr=2']) {
      const b = await al(`/sk/train/sefer/${s.id}/onizleme${y}`);
      expect([y, b.status, b.body.code]).toEqual([y, 400, 'INVALID_DECISION']);
    }
    const baska = await al(`/sk/train/sefer/${s.id}/onizleme`, tok2);
    expect([baska.status, baska.body.code]).toEqual([404, 'CAMPAIGN_NOT_FOUND']);
    expect(await prisma.skTrainTur.count()).toBe(0); // önizleme tur açmaz
  });

  it('bayat canlı → 200, canli/plan null (409 değil); mum yok → atr null', async () => {
    const s = await seferAc('P01');
    canli = { BTCUSDT: { ...CANLI_P01, zamanMs: simdi - TAZE_MS - 1 } };
    const a = P01OnizlemeDtoSemasi.parse((await al(`/sk/train/sefer/${s.id}/onizleme`)).body.data);
    expect([a.canli, a.plan, a.secenekler]).toEqual([null, null, null]);
    expect(a.atr).not.toBeNull();
    canli = { BTCUSDT: CANLI_P01 };
    seriler = {};
    turServisiniKur(new TurServisi(ortam())); // aynı sınırda memo dolu kalırdı (528-d1); mum yokluğu temiz süreçte ölçülür
    const b = P01OnizlemeDtoSemasi.parse((await al(`/sk/train/sefer/${s.id}/onizleme`)).body.data);
    expect([b.atr, b.plan]).toEqual([null, null]);
  });

  it('önizlemesi olmayan ders 404 PREVIEW_NOT_FOUND (P05 · P03); kapalı sefer 409 CAMPAIGN_CLOSED; bayrak kapalı 404', async () => {
    for (const d of ['P05', 'P03']) {
      const s = await seferAc(d);
      const r = await al(`/sk/train/sefer/${s.id}/onizleme`);
      expect([d, r.status, r.body.code]).toEqual([d, 404, 'PREVIEW_NOT_FOUND']);
    }
    const s = await seferAc('P01');
    await prisma.skTrainSefer.update({ where: { id: s.id }, data: { durum: 'VOID' } });
    const k = await al(`/sk/train/sefer/${s.id}/onizleme`);
    expect([k.status, k.body.code]).toEqual([409, 'CAMPAIGN_CLOSED']);
    await bayrak(SK_TRAIN_BAYRAGI, false);
    try {
      expect((await al(`/sk/train/sefer/${s.id}/onizleme`)).status).toBe(404);
    } finally {
      await bayrak(SK_TRAIN_BAYRAGI, true);
    }
  });

  it('POST /sefer/:id/tur ve GET /sefer/:id: P01 turunun gorunurDurum = turun iç durumu (TP/SL/giriş), şemaya uyar', async () => {
    const s = await seferAc('P01');
    const r = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } });
    expect(r.status).toBe(201);
    const tur = TurDtoSemasi.parse(r.body.data);
    const g = TpSlGorunurDurumSemasi.parse(tur.gorunurDurum);
    const dv = motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).sonucJson).durumVerisi as TpSlDurumu & { tp: number; sl: number; giris: number; adet: number };
    expect([g.faz, g.giris, g.tp, g.sl, g.bitisMs, g.pencereBitisMs]).toEqual(['pozisyon', dv.giris, dv.tp, dv.sl, null, null]);
    expect(g.tp!).toBeCloseTo(V1.beklenen.plan.tp, 9);
    const sefer = (await al(`/sk/train/sefer/${s.id}`)).body.data;
    // Blok 533: POST cevabı fiyat okumaz (canli null); GET açık turda son taze fiyatla açık neti verir — kapanış formülü
    // (`p01Kapanis`, çıkış = canlı fiyat, iki ücret); plan kilitli giriş/ATR/katla (`p01Plani`).
    expect(g.canli).toBeNull();
    const gg = TpSlGorunurDurumSemasi.parse(sefer.turlar[0].gorunurDurum);
    expect({ ...gg, canli: null }).toEqual(g);
    const c = canli.BTCUSDT!;
    const k = p01Kapanis(sabitler('P01'), { qty: dv.adet, entry: dv.giris }, c.fiyat);
    expect(gg.canli).toEqual({ fiyat: c.fiyat, zamanMs: c.zamanMs, acik: { brutP1x: isaretliP1x(k.gross), ucretP1x: isaretliP1x(k.fee), netP1x: isaretliP1x(k.net), R: null }, simdiGirersen: null, birakSonrasiAtr: null });
    // Fiyat girişten ayrılınca net de ayrılır (çıkış = canlı, giriş değil) · bayat fiyat → canli null (OFFLINE «—»).
    const eski = canli.BTCUSDT!;
    canli = { ...canli, BTCUSDT: { ...eski, fiyat: eski.fiyat + 150, zamanMs: simdi - 300 } };
    const k2 = p01Kapanis(sabitler('P01'), { qty: dv.adet, entry: dv.giris }, eski.fiyat + 150);
    expect(TpSlGorunurDurumSemasi.parse((await al(`/sk/train/sefer/${s.id}`)).body.data.turlar[0].gorunurDurum).canli!.acik!.netP1x).toBe(isaretliP1x(k2.net));
    expect(isaretliP1x(k2.net)).not.toBe(isaretliP1x(k.net));
    canli = { ...canli, BTCUSDT: { ...eski, zamanMs: simdi - TAZE_MS - 1_000 } };
    expect(TpSlGorunurDurumSemasi.parse((await al(`/sk/train/sefer/${s.id}`)).body.data.turlar[0].gorunurDurum).canli).toBeNull();
    canli = { ...canli, BTCUSDT: eski };
    const pl = p01Plani(sabitler('P01'), dv.giris, dv.atr, 1, 1);
    expect(g.plan).toEqual({ hedefNetP1x: isaretliP1x(pl.nTp), stopNetP1x: isaretliP1x(pl.nSl), rrBrut: 1, rrNet: pl.rrN, basaBas: basaBas(0.001, dv.giris, 1, dv.atr) });
    // 528-d1: worker yolu (svc.mumlariIsle) turu gerçek vektör kanıtıyla TP'de kapatır → kapanmış turda son değerler kalır
    const kanit = (V1.kanit as Herhangi[]).map((x) => (x[0] === 'c' ? canliOrnegi(x[1], x[2]) : aggTradeOrnegi({ a: x[3], p: x[2], q: x[4], T: x[1] })));
    simdi = kanit[kanit.length - 1]!.closeTime + 5_000;
    const kapali = await new TurServisi(ortam()).mumlariIsle(tur.id, kanit, new Date(simdi));
    expect(kapali.durum).toBe('KAPANDI');
    expect((kapali.sonucJson as Herhangi).res).toBe('TP');
    const sonra = (await al(`/sk/train/sefer/${s.id}`)).body.data.turlar[0];
    expect(sonra.durum).toBe('KAPANDI');
    // tp/sl/giris hâlâ dolu, aynı değerler; kapanmış turda canlı yok. X56: kapanmış turun olay cümlesi REST'te (gerçek vektör TP'si, net sunucudan).
    expect(sonra.gorunurDurum).toEqual({
      ...g,
      olay: { anahtar: 'train:p01.olay.tpVurdu', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'para', deger: Number(kapali.netP1x), ondalik: 2 } } },
    });
    expect([sonra.gorunurDurum.tp, sonra.gorunurDurum.sl, sonra.gorunurDurum.giris].every((x: unknown) => typeof x === 'number')).toBe(true);
  });

  it('528-d1 memo: eksik veri memoda kalmaz; aynı mum sınırında tek Binance turu (eşzamanlı dahil); sonuç = tur ATR; sınır geçince yeniden', async () => {
    const s = await seferAc('P01');
    // eksik veri (null) memoda kalmaz: aynı sınırda veri gelince yeniden çekilir ve ATR döner
    seriler = {};
    getirSayisi = 0;
    expect((await al(`/sk/train/sefer/${s.id}/onizleme`)).body.data.atr).toBeNull();
    expect(getirSayisi).toBeGreaterThan(0);
    seriler = { 'BTCUSDT|15m': MUMLAR_15M };
    getirSayisi = 0;
    await sonKapanmisMumlar('BTCUSDT', '15m', ATR_GECMISI, simdi, mumKaynagi); // tek çekimin istek sayısı (ölçü)
    const birCekim = getirSayisi;
    getirSayisi = 0;
    const [a, b] = await Promise.all([al(`/sk/train/sefer/${s.id}/onizleme`), al(`/sk/train/sefer/${s.id}/onizleme?tpAtr=2`)]);
    const tek = getirSayisi;
    expect(tek).toBeGreaterThan(0);
    expect(tek).toBe(birCekim); // iki eşzamanlı istek = bir çekim
    expect(a.body.data.atr).not.toBeNull();
    expect(b.body.data.atr).toEqual(a.body.data.atr);
    await al(`/sk/train/sefer/${s.id}/onizleme?slAtr=3`);
    expect(getirSayisi).toBe(tek); // aynı sınır: yeni istek yok
    // memo sonucu = tur açılışının ATR'si (aynı kapanmış mumlar, birebir)
    const tur = (await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { tpAtr: 1, slAtr: 1 } })).body.data;
    expect(tur.karar.atr).toBe(a.body.data.atr.deger);
    // hata dönen Promise memoda kalmaz (aynı sınır, temiz süreç): ilk istek 500, kaynak dönünce 200 + ATR
    turServisiniKur(new TurServisi(ortam()));
    getirPatlar = true;
    expect((await al(`/sk/train/sefer/${s.id}/onizleme`)).status).toBe(500);
    getirPatlar = false;
    expect((await al(`/sk/train/sefer/${s.id}/onizleme`)).body.data.atr).toEqual(a.body.data.atr);
    // sonraki 15m sınırı: yeni anahtar → yeniden çekilir
    getirSayisi = 0;
    simdi += 15 * 60_000;
    await al(`/sk/train/sefer/${s.id}/onizleme`);
    expect(getirSayisi).toBeGreaterThan(0);
  });
});
