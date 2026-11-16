/**
 * Blok 541 · R3-PLAN (c) + (g) — P04 bölge olayı zil kaydı + `/market/klines` `startTime`.
 *
 * (c) Her bölge geçişi (değdi · tuttu · kırıldı · tepkisiz · sınanmadı · VOID) zile TEK satır
 *     (`NotificationDelivery`, gerçek `bildir`), metin = görünür durumun `olay` cümlesi, aksiyon yok →
 *     push yok (deviceTokenId null, `trainPush` işareti yok). Tekrar tik / yeniden deneme 0 ek satır.
 *     Veri: gerçek P04 vektörü (`tests/sk/train/vektorler/p04.json`, Binance 1m/5m mumları).
 * (g) `startTime` şeması (400/200), önbellek anahtarı ayrımı, Binance parametresi; yokken birebir eski.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import axios from 'axios';
import express from 'express';
import request from 'supertest';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import errorMiddleware from '../../src/core/middlewares/error';
import { validator } from '../../src/core/middlewares/validator';
import { klinesIstekSemasi, klinesSorguSemasi } from '../../src/features/market/klines.schema';
import { getKlines, klinesOnbellekAnahtari, type Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { PUSH_ISARETI, bildir, type TrainBildirimi } from '../../src/features/sk-train/bildirim';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz';
import { bolgeOlayCumlesi, trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { bolgeGecisleri, type Bolge } from '../../src/features/sk-train/kalip/bolge';
import { MUM_GECIKME_MS, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { TurServisi, motorOku, olayZilBildirimi, turZilBildirimi, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { cumleMetni, zilMetni } from '../../src/features/sk-train/zil.metni';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const DERS_DIZINI = path.join(KOK, 'src/content/sk/train/dersler');
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const V: Herhangi = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p04.json'), 'utf8'));
const P04: Herhangi = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, 'p04.json'), 'utf8'));

type Satir = (number | string)[];
const mum = (r: Satir): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const M1: Mum[] = V.mumlar1m.map(mum);
const cizim = (id: string) => V.cizimler.find((x: Herhangi) => x.id === id);

// ═══ A · saf: geçiş farkı ═══════════════════════════════════════════════════

const z = (st: Bolge['st'], ek: Partial<Bolge> = {}): Bolge => ({
  id: 'b1', n: 1, round: 1, y0: 100, y1: 110, side: 'S', atr: 10, lockT: 0, lockP: 120, wAtr: 1, dAtr: 1, turns: 0, st, ...ek,
});

describe('A · bolgeGecisleri (R3-PLAN (c))', () => {
  it('her geçiş bir kez; aynı durum geçiş vermez', () => {
    expect(bolgeGecisleri([z('wait')], [z('wait')])).toEqual([]);
    expect(bolgeGecisleri([z('wait')], [z('eval', { touchT: 5, touchP: 109 })]).map((g) => g.st)).toEqual(['eval']);
    expect(bolgeGecisleri([z('eval', { touchT: 5 })], [z('eval', { touchT: 5, best: 3 })])).toEqual([]);
    for (const son of ['held', 'broken', 'flat', 'void'] as const) {
      expect(bolgeGecisleri([z('eval', { touchT: 5 })], [z(son, { touchT: 5 })]).map((g) => g.st)).toEqual([son]);
    }
    expect(bolgeGecisleri([z('wait')], [z('expired')]).map((g) => g.st)).toEqual(['expired']);
    expect(bolgeGecisleri([z('wait')], [z('void')]).map((g) => g.st)).toEqual(['void']); // değmeden VOID: «değdi» yok
  });
  it('tek işlemde wait → sonuç (geri dolum): önce değdi, sonra sonuç', () => {
    expect(bolgeGecisleri([z('wait')], [z('held', { touchT: 5, touchP: 109 })]).map((g) => g.st)).toEqual(['eval', 'held']);
    expect(bolgeGecisleri([z('wait')], [z('void', { touchT: 5 })]).map((g) => g.st)).toEqual(['eval', 'void']);
  });
  it('öncekinde olmayan bölge wait sayılır; sonuçlanmış bölge yeniden geçiş vermez', () => {
    expect(bolgeGecisleri([], [z('wait', { id: 'b2' })])).toEqual([]);
    expect(bolgeGecisleri([], [z('expired', { id: 'b2' })]).map((g) => g.st)).toEqual(['expired']);
    expect(bolgeGecisleri([z('held', { touchT: 5 })], [z('held', { touchT: 5 })])).toEqual([]);
  });
});

// ═══ B · saf: zil metni = olay cümlesi ═══════════════════════════════════════

const DERS_CUMLELERI = { en: P04.metin.en.sonucCumleleri, tr: P04.metin.tr.sonucCumleleri };

describe('B · olay zili metni (iki dil, aksiyon yok)', () => {
  const tur = { id: 't1', userId: 'u1', seferId: 's1' };
  const durumlar = ['eval', 'held', 'broken', 'flat', 'expired', 'void'] as const;
  it('altı olayın her biri iki dilde çözülür; aksiyon false; cümle dataJson’da aynen', () => {
    for (const st of durumlar) {
      const cumle = bolgeOlayCumlesi({ side: 'S', n: 2, st, touchP: 83484.37 }, 6)!;
      const b = olayZilBildirimi(tur, 'P04', { olay: `bolge:b1:${st}`, cumle }, DERS_CUMLELERI)!;
      expect(b).not.toBeNull();
      expect([b.aksiyon, b.olay, b.deepLink]).toEqual([false, `tur:t1:bolge:b1:${st}`, '/train']);
      expect(JSON.parse(b.veri!.cumle!)).toEqual(cumle);
      for (const dil of ['en', 'tr'] as const) {
        expect(b.metin[dil].baslik).toBe('Train · P04');
        expect(b.metin[dil].govde).not.toMatch(/\{\{|\}\}/);
        expect(b.metin[dil].govde).toContain('S2');
      }
    }
  });
  it('değdi cümlesi: fiyat oyuncunun dilinde ($ önde, ondalık 0), K mum', () => {
    const cumle = bolgeOlayCumlesi({ side: 'S', n: 1, st: 'eval', touchP: 83484.37 }, 6)!;
    expect(cumleMetni(cumle, undefined, 'en')).toBe('S1 touched at $83,484. Scoring over the next 6 candles.');
    expect(cumleMetni(cumle, undefined, 'tr')).toBe('S1 $83.484 seviyesinde değdi. Sonraki 6 mumda puanlanıyor.');
    expect(cumleMetni(bolgeOlayCumlesi({ side: 'R', n: 3, st: 'held' }, 6)!, DERS_CUMLELERI.en, 'en')).toBe('R3 held: price moved 1 ATR away.');
  });
  it('şablon yoksa satır yok (uydurma metin yok)', () => {
    expect(olayZilBildirimi(tur, 'P04', { olay: 'x', cumle: { anahtar: 'yokBoyle', degerler: {} } }, DERS_CUMLELERI)).toBeNull();
    expect(olayZilBildirimi(tur, 'P04', { olay: 'x', cumle: { anahtar: 'tuttu', degerler: {} } }, DERS_CUMLELERI)).toBeNull();
  });
});

// ═══ C · DB: gerçek bildir, gerçek P04 mumları ═══════════════════════════════

/** Gerçek ders JSON'ları, yayın kapısı geçilmiş hâlde (yalnız test; `sk-train-k` ile aynı fikstür). */
function yayindaIcerik(): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-541-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.copyFileSync(path.join(KOK, 'src/content/sk/train/index.json'), path.join(kok, 'index.json'));
  for (const f of fs.readdirSync(DERS_DIZINI).filter((x) => x.endsWith('.json'))) {
    const d = JSON.parse(fs.readFileSync(path.join(DERS_DIZINI, f), 'utf8'));
    const y = { ...d, durum: 'yayinda', durumTr: 'onayli', telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } };
    fs.writeFileSync(path.join(kok, 'dersler', f), JSON.stringify(y));
  }
  return trainIcerigiOku(kok);
}

const ICERIK = yayindaIcerik();
const UID = 'sk_train_541_oyuncu_01';
let simdi = 0;
let canli: Record<string, CanliFiyat | null> = {};
const M5: Mum[] = V.mumlar5m.map(mum);
const mumKaynagi: MumKaynagi = {
  async getir(sembol, aralik, bas, limit) {
    return sembol === 'BTCUSDT' && aralik === '5m' ? M5.filter((m) => m.openTime >= bas && m.closeTime < simdi).slice(0, limit) : []; // yalnız kapanmış mumlar (borsa gibi)
  },
};
/** Push yolunun bütün kapıları açık (tercih var, cihaz var): push 0 yalnız «aksiyon değil»den gelmeli. */
const tercihSorulan: string[] = [];
/** Yazım sırası (`bildir` çağrı sırası = `createdAt` sırası = gelen kutusu sırası, K1). */
const yazimSirasi: string[] = [];
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async (s) => canli[s] ?? null },
  kaliplar: trainKalipKaydi,
  icerik: () => ICERIK,
  bildir: (b, an) => (yazimSirasi.push(b.olay), bildir)(b, an, {
    tercih: async (u) => {
      tercihSorulan.push(u);
      return true;
    },
    // 541-b: satır dili bu cihazdan çözülür; C grubu EN metni ölçer → en-US cihaz (TR yolu E grubunda, gerçek cihaz tablosuyla).
    cihazlar: async () => [{ id: 'cihaz-541', locale: 'en-US', timezone: 'Etc/UTC' }],
  }),
  pushIptal: async () => false,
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
const svc = new TurServisi(ortam());

const ziller = () => prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ queuedAt: 'asc' }, { id: 'asc' }] });

/** Çizimi kilitle (gerçek canlı fiyat = vektörün kilit fiyatı). */
async function ciz(id: string, k = id) {
  const c = cizim(id);
  // Pilot kilidi 5m sınırından 1 ms sonra; sunucu son 5m mumu sınır + MUM_GECIKME_MS sonra okur → kilit o ana kayar
  // (aynı 5m kovası, aynı ATR; değme/sonuç anları dakikalar sonra — vektörün beklenen anları değişmez).
  simdi = Math.max(c.kilitMs, Math.floor(c.kilitMs / 300_000) * 300_000 + MUM_GECIKME_MS);
  canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: simdi } };
  const { sefer } = await svc.seferAc(UID, 'P04', 'en');
  const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, k);
  return { c, tur, seferId: sefer.id };
}
/** Worker gibi dakika dakika: her kapanmış 1m mum ayrı `mumlariIsle` (ayrı işlem). */
async function dakikaDakika(turId: string, bas: number, son: number) {
  for (const m of M1.filter((x) => x.openTime >= Math.floor(bas / 60_000) * 60_000 && x.openTime <= son)) {
    simdi = m.closeTime + 1;
    await svc.mumlariIsle(turId, [m], new Date(simdi));
  }
}
const bolgeleri = async (turId: string) =>
  (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson).durumVerisi as Herhangi).bolgeler as Bolge[];

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'tr541_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await prisma.notificationDelivery.deleteMany({ where: { userId: UID } });
  await prisma.skTrainDolum.deleteMany({});
  await prisma.skTrainTur.deleteMany({});
  await prisma.skTrainSefer.deleteMany({});
  tercihSorulan.length = 0;
  yazimSirasi.length = 0;
});

describe('C · P04 bölge olayı → zil (gerçek bildir, NotificationDelivery)', () => {
  it('TUTTU (dakika dakika): değdi + tuttu = 2 satır, push 0, metin = görünür durumun olay cümlesi; tekrar tik 0 ek satır', async () => {
    const { c, tur, seferId } = await ciz('tuttu-destek');
    const son = c.beklenen.son;
    await dakikaDakika(tur.id, c.kilitMs, son.resT);
    const zs = await bolgeleri(tur.id);
    expect(zs.map((x) => [x.st, x.touchT, x.resT])).toEqual([['held', son.touchT, son.resT]]);
    const r = await ziller();
    expect(r.map((x) => x.dedupeKey)).toEqual([`train:${UID}:tur:${tur.id}:bolge:${zs[0]!.id}:eval`, `train:${UID}:tur:${tur.id}:bolge:${zs[0]!.id}:held`]);
    expect(r.map((x) => x.body)).toEqual(['S1 touched at $83,484. Scoring over the next 6 candles.', 'S1 held: price moved 1 ATR away.']);
    expect(r.map((x) => x.queuedAt.getTime())).toEqual([son.touchT, son.resT]); // satır anı = olay anı
    expect(r.every((x) => x.title === 'Train · P04' && x.deviceTokenId === null && x.deepLink === '/train' && x.topic === 'TRADE')).toBe(true);
    expect(r.every((x) => (x.dataJson as Herhangi)[PUSH_ISARETI] === undefined)).toBe(true);
    expect(tercihSorulan).toEqual([]); // aksiyon değil → push kapısına hiç gidilmedi (`bildirim.ts` tercih kapısı aynen)
    // dataJson cümlesi = görünür durumun `olay`ı (anahtar + değerler birebir)
    const gd = (await svc.sefer(UID, seferId)).turlar[0]!.gorunurDurum as Herhangi;
    expect(JSON.parse((r[1]!.dataJson as Herhangi).cumle)).toEqual(gd.bolgeler[0].olay);
    expect((r[0]!.dataJson as Herhangi)).toMatchObject({ bolgeId: zs[0]!.id, bolgeDurumu: 'eval', turId: tur.id, seferId, trainOlay: `tur:${tur.id}:bolge:${zs[0]!.id}:eval` });
    // worker ikinci tik: aynı mumlar yeniden → durum ilerlemez, satır eklenmez
    await dakikaDakika(tur.id, c.kilitMs, son.resT);
    await svc.mumlariIsle(tur.id, M1.filter((x) => x.openTime <= son.resT), new Date(simdi));
    expect(await prisma.notificationDelivery.count({ where: { userId: UID } })).toBe(2);
  }, 60_000);

  it('aynı dakikada değip TUTTU (tek işlem): değdi ve tuttu ikisi de, sırayla', async () => {
    const { c, tur } = await ciz('sinir-ayni-dakika-degip-tuttu');
    await dakikaDakika(tur.id, c.kilitMs, c.beklenen.son.resT);
    const r = await ziller();
    expect(r.map((x) => (x.dataJson as Herhangi).bolgeDurumu)).toEqual(['eval', 'held']);
    expect(r[0]!.body).toBe('R1 touched at $83,620. Scoring over the next 6 candles.');
  }, 60_000);

  it('KIRILDI · TEPKİSİZ · SINANMADI (geri dolum, tek çağrıda): her bölge kendi sonucu; push 0', async () => {
    const beklenen: Array<[string, string[]]> = [
      ['kirildi-direnc', ['eval', 'broken']],
      ['tepkisiz-destek', ['eval', 'flat']],
      ['sinanmadi-uzak', ['expired']],
    ];
    for (const [id, st] of beklenen) {
      await prisma.notificationDelivery.deleteMany({ where: { userId: UID } });
      await prisma.skTrainTur.deleteMany({});
      await prisma.skTrainSefer.deleteMany({});
      const { c, tur } = await ciz(id);
      const ilk = Math.floor(c.kilitMs / 60_000) * 60_000;
      const girdi = M1.filter((x) => x.openTime >= ilk && x.openTime <= c.beklenen.son.resT);
      simdi = girdi[girdi.length - 1]!.closeTime + 1;
      await svc.mumlariIsle(tur.id, girdi, new Date(simdi));
      expect((await bolgeleri(tur.id))[0]!.st).toBe(c.beklenen.son.st);
      const r = await ziller();
      expect({ id, st: r.map((x) => (x.dataJson as Herhangi).bolgeDurumu) }).toEqual({ id, st });
      expect(r.every((x) => x.deviceTokenId === null)).toBe(true);
      await svc.mumlariIsle(tur.id, girdi, new Date(simdi)); // tekrar
      expect(await prisma.notificationDelivery.count({ where: { userId: UID } })).toBe(st.length);
    }
  }, 120_000);

  it('K1 · iki bölgeli geri dolum: zil yazım sırası (gelen kutusu `createdAt`) = olay anı sırası, bölge sırası değil', async () => {
    // R1 (kirildi-direnc) önce çizilir ama saatler sonra değer; S2 (tuttu-destek) dakikalar içinde değip tutar.
    const { c, tur, seferId } = await ciz('kirildi-direnc');
    const c2 = cizim('tuttu-destek');
    expect(c2.kilitMs).toBe(c.kilitMs);
    await svc.turAc(UID, seferId, { kalip: 'bolge', karar: { cizim: c2.cizim } }, 'tuttu-destek');
    const ilk = Math.floor(c.kilitMs / 60_000) * 60_000;
    const girdi = M1.filter((x) => x.openTime >= ilk && x.openTime <= c.beklenen.son.resT);
    simdi = girdi[girdi.length - 1]!.closeTime + 1;
    await svc.mumlariIsle(tur.id, girdi, new Date(simdi)); // tek çağrı: dört olay tek yazımda
    const zs = await bolgeleri(tur.id);
    expect(zs.map((x) => [x.id, x.side + x.n, x.st])).toEqual([['kirildi-direnc', 'R1', 'broken'], ['tuttu-destek', 'S2', 'held']]);
    const beklenen = ['tuttu-destek:eval', 'tuttu-destek:held', 'kirildi-direnc:eval', 'kirildi-direnc:broken'].map((x) => `tur:${tur.id}:bolge:${x}`);
    expect(yazimSirasi).toEqual(beklenen);
    const r = await prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    expect(r.map((x) => (x.dataJson as Herhangi).trainOlay)).toEqual(beklenen);
    const an = r.map((x) => x.queuedAt.getTime());
    expect(an).toEqual([...an].sort((a, b) => a - b));
  }, 60_000);

  it('K1b · `bildir` createdAt kesin artar: oyuncunun son satırından ≥ 1 ms sonra (aynı ms çarpışması imkânsız)', async () => {
    // Son satır gelecekte (saat atlaması / aynı ms yerine kesin durum): sonraki üç satır +1, +2, +3 ms olmalı, çağrı sırasıyla.
    const z = (olay: string): TrainBildirimi => ({ userId: UID, olay, aksiyon: false, konu: 'TRADE', metin: { en: { baslik: 'E', govde: 'EN' }, tr: { baslik: 'T', govde: 'TR' } } });
    expect((await bildir(z('tur:k1b:0:sonuc'), new Date(simdi))).zil).toBe(true);
    const ileri = new Date(Date.now() + 3_600_000);
    await prisma.notificationDelivery.updateMany({ where: { userId: UID }, data: { createdAt: ileri } });
    const olaylar = ['tur:k1b:3:sonuc', 'tur:k1b:1:sonuc', 'tur:k1b:2:sonuc'];
    for (const o of olaylar) expect((await bildir(z(o), new Date(simdi))).zil).toBe(true);
    const r = await prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] });
    expect(r.map((x) => (x.dataJson as Herhangi).trainOlay)).toEqual(['tur:k1b:0:sonuc', ...olaylar]);
    expect(r.map((x) => x.createdAt.getTime() - ileri.getTime())).toEqual([0, 1, 2, 3]);
  }, 60_000);

  it('VOID (KARAR 140 kısmi): void satırı; yeniden deneme (aynı olay bildir) 0 ek satır', async () => {
    const { c, tur, seferId } = await ciz('yarim-dakika-kilit');
    const g = Math.floor(c.kilitMs / 60_000) * 60_000;
    simdi = g + 5 * 60_000;
    await svc.voidEt(tur.id, 'veri yok', { sembol: 'BTCUSDT', aralik: '1m', eksikMumMs: g, deneme: 3 }, new Date(simdi));
    const r = await ziller();
    expect(r.map((x) => [(x.dataJson as Herhangi).bolgeDurumu, x.body])).toEqual([['void', 'S1: no price record for one minute. VOID, no points.']]);
    const zs = await bolgeleri(tur.id);
    const b = olayZilBildirimi({ id: tur.id, userId: UID, seferId }, 'P04', { olay: `bolge:${zs[0]!.id}:void`, cumle: bolgeOlayCumlesi(zs[0]!, 6)! }, DERS_CUMLELERI)!;
    expect(await bildir(b, new Date(simdi))).toEqual({ zil: false, push: false, neden: 'tekrar' });
    expect(await prisma.notificationDelivery.count({ where: { userId: UID } })).toBe(1);
  }, 60_000);
});

// ═══ E · 541-b: zil satırı oyuncunun dilinde (gerçek cihaz tablosu, gerçek `bildir` varsayılanları) ═══

describe('E · zil dili = en son görülen cihazın dili; cihaz yoksa EN; push 0', () => {
  /** Üretim bağımlılıklarıyla `bildir` (bag yok): cihaz `getActiveDeviceTokensByUserId`, tercih `checkUserNotificationPreference`. */
  const svcUretim = new TurServisi({ ...ortam(), bildir: (b, an) => (yazimSirasi.push(b.olay), bildir)(b, an) });
  async function cihazEkle(id: string, locale: string, lastSeenAt = new Date()) {
    await prisma.deviceToken.create({ data: { id, userId: UID, token: `tok-541b-${id}`, platform: 'IOS', locale, timezone: 'Europe/Istanbul', lastSeenAt } });
  }
  beforeEach(async () => {
    await prisma.deviceToken.deleteMany({ where: { userId: UID } });
    await prisma.userNotificationPreference.deleteMany({ where: { userId: UID } });
  });
  afterAll(async () => {
    await prisma.deviceToken.deleteMany({ where: { userId: UID } });
  });
  /** `ciz` + dakika dakika TUTTU, üretim `bildir` ile. */
  async function tuttu() {
    const c = cizim('tuttu-destek');
    simdi = Math.max(c.kilitMs, Math.floor(c.kilitMs / 300_000) * 300_000 + MUM_GECIKME_MS);
    canli = { BTCUSDT: { sembol: 'BTCUSDT', fiyat: c.kilitFiyat, zamanMs: simdi } };
    const { sefer } = await svcUretim.seferAc(UID, 'P04', 'en');
    const { tur } = await svcUretim.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: c.cizim } }, 'tuttu-destek');
    for (const m of M1.filter((x) => x.openTime >= Math.floor(c.kilitMs / 60_000) * 60_000 && x.openTime <= c.beklenen.son.resT)) {
      simdi = m.closeTime + 1;
      await svcUretim.mumlariIsle(tur.id, [m], new Date(simdi));
    }
    const gd = (await svcUretim.sefer(UID, sefer.id)).turlar[0]!.gorunurDurum as Herhangi;
    return { tur, seferId: sefer.id, olay: gd.bolgeler[0].olay };
  }

  it('TR cihazlı oyuncu: P04 bölge olayları TR gövdeyle yazılır; satır locale tr-TR; push 0, tercih okunmaz', async () => {
    await cihazEkle('eski-en', 'en-US', new Date('2026-09-01T00:00:00Z'));
    await cihazEkle('yeni-tr', 'tr-TR', new Date('2026-09-02T00:00:00Z')); // en son görülen → dil bu
    const { olay } = await tuttu();
    const r = await ziller();
    expect(r.map((x) => (x.dataJson as Herhangi).bolgeDurumu)).toEqual(['eval', 'held']);
    expect(r[0]!.body).toBe('S1 $83.484 seviyesinde değdi. Sonraki 6 mumda puanlanıyor.');
    const held = cumleMetni(olay, DERS_CUMLELERI.tr, 'tr');
    expect(held).not.toBeNull();
    expect(held).not.toBe(cumleMetni(olay, DERS_CUMLELERI.en, 'en'));
    expect(r[1]!.body).toBe(held);
    expect(r.every((x) => x.title === 'Train · P04' && x.locale === 'tr-TR' && x.timezone === 'Europe/Istanbul')).toBe(true);
    // X309 · KARAR 166 K1: satır iki dili de taşır; TR = saklı metin, EN = aynı olayın EN cümlesi.
    expect(r.map((x) => (x.textByLang as Herhangi)?.tr)).toEqual(r.map((x) => ({ title: x.title, body: x.body })));
    expect((r[1]!.textByLang as Herhangi).en.body).toBe(cumleMetni(olay, DERS_CUMLELERI.en, 'en'));
    expect((r[0]!.textByLang as Herhangi).en.body).toBe('S1 touched at $83,484. Scoring over the next 6 candles.');
    expect(r.every((x) => x.deviceTokenId === null && (x.dataJson as Herhangi)[PUSH_ISARETI] === undefined)).toBe(true);
    expect(await prisma.userNotificationPreference.count({ where: { userId: UID } })).toBe(0); // aksiyon yok → tercih kapısına gidilmedi
  }, 60_000);

  it('cihazsız oyuncu: aynı olaylar EN gövde, locale en-US; push 0', async () => {
    await tuttu();
    const r = await ziller();
    expect(r.map((x) => [x.body, x.locale, x.timezone, x.deviceTokenId])).toEqual([
      ['S1 touched at $83,484. Scoring over the next 6 candles.', 'en-US', 'Etc/UTC', null],
      ['S1 held: price moved 1 ATR away.', 'en-US', 'Etc/UTC', null],
    ]);
    // X309 · KARAR 166 K1: cihazsız satır da iki dilli; EN = saklı metin, TR okuyan TR ise seçilir.
    expect(r.map((x) => (x.textByLang as Herhangi)?.en)).toEqual(r.map((x) => ({ title: x.title, body: x.body })));
    expect((r[0]!.textByLang as Herhangi).tr.body).toBe('S1 $83.484 seviyesinde değdi. Sonraki 6 mumda puanlanıyor.');
  }, 60_000);

  it('tur zili (KAPANDI + VOID): TR cihaz → TR, cihaz yok → EN; push 0', async () => {
    const tur = { id: 'tur-541b', userId: UID, seferId: 'sefer-541b', durum: 'KAPANDI' as const, sira: 3, netP1x: -123_450_000n };
    const an = new Date('2026-09-29T10:00:00Z'); // geçmiş sabit an (sk-saat-test S6: ileri tarih yok)
    await cihazEkle('tr', 'tr-TR');
    expect(await bildir(turZilBildirimi(tur, 'P04'), an)).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    await prisma.deviceToken.deleteMany({ where: { userId: UID } });
    expect(await bildir(turZilBildirimi({ ...tur, id: 'tur-541b-v', durum: 'VOID' }, 'P04'), new Date(an.getTime() + 60_000))).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    const r = await ziller();
    const tr = zilMetni(tur, 'P04', 'KAPANDI').tr;
    const en = zilMetni(tur, 'P04', 'VOID').en;
    expect(r.map((x) => [x.title, x.body, x.locale, x.deviceTokenId])).toEqual([
      [tr.baslik, tr.govde, 'tr-TR', null],
      [en.baslik, en.govde, 'en-US', null],
    ]);
    expect(tr.baslik).toBe('Train · tur kapandı');
    // X309 · KARAR 166 K1: iki satır da iki dili taşır (cihaz olsun olmasın).
    const ikiDil = (m: ReturnType<typeof zilMetni>) => ({ en: { title: m.en.baslik, body: m.en.govde }, tr: { title: m.tr.baslik, body: m.tr.govde } });
    expect(r.map((x) => x.textByLang)).toEqual([ikiDil(zilMetni(tur, 'P04', 'KAPANDI')), ikiDil(zilMetni(tur, 'P04', 'VOID'))]);
  });

  it('aksiyon olayı tercih kapalıyken: push yok, gövde yine cihazın dilinde (TR)', async () => {
    await cihazEkle('tr', 'tr-TR');
    await prisma.userNotificationPreference.create({ data: { userId: UID, pushEnabled: false } });
    const b: TrainBildirimi = { userId: UID, olay: 'sinyal:541b', aksiyon: true, konu: 'SIGNAL', metin: { en: { baslik: 'Signal', govde: 'EN' }, tr: { baslik: 'Sinyal', govde: 'TR' } } };
    expect(await bildir(b, new Date())).toEqual({ zil: true, push: false, neden: 'tercih' });
    const [x] = await ziller();
    expect([x!.title, x!.body, x!.deviceTokenId]).toEqual(['Sinyal', 'TR', null]);
    expect(x!.textByLang).toEqual({ en: { title: 'Signal', body: 'EN' }, tr: { title: 'Sinyal', body: 'TR' } });
  });

  it('d1 K1 · en-GB cihaz: aksiyonsuz satır EN gövde, satır locale/timezone cihazın kendisi (yedek en-US değil); push 0', async () => {
    await prisma.deviceToken.create({ data: { id: 'gb', userId: UID, token: 'tok-541b-gb', platform: 'IOS', locale: 'en-GB', timezone: 'Europe/London', lastSeenAt: new Date('2026-09-02T00:00:00Z') } });
    const b: TrainBildirimi = { userId: UID, olay: 'tur:gb541b:sonuc', aksiyon: false, konu: 'TRADE', metin: { en: { baslik: 'E', govde: 'EN' }, tr: { baslik: 'T', govde: 'TR' } } };
    expect(await bildir(b, new Date('2026-09-29T10:00:00Z'))).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    const [x] = await ziller();
    expect([x!.body, x!.locale, x!.timezone, x!.deviceTokenId]).toEqual(['EN', 'en-GB', 'Europe/London', null]);
  });

  it('cihaz okuma hatası satırı düşürmez: EN yazılır, push 0', async () => {
    const b: TrainBildirimi = { userId: UID, olay: 'tur:x541b:sonuc', aksiyon: false, konu: 'TRADE', metin: { en: { baslik: 'E', govde: 'EN' }, tr: { baslik: 'T', govde: 'TR' } } };
    const sonuc = await bildir(b, new Date(), { cihazlar: async () => { throw new Error('db kapalı'); } });
    expect(sonuc).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    const [x] = await ziller();
    expect([x!.body, x!.locale, x!.deviceTokenId]).toEqual(['EN', 'en-US', null]);
  });
});

// ═══ D · /market/klines startTime (R3-PLAN (g)) ════════════════════════════

describe('D · klines startTime', () => {
  const app = express();
  app.get('/k', validator(klinesIstekSemasi), (req, res) => void res.json(klinesSorguSemasi.parse(req.query)));
  app.use(errorMiddleware);

  it('şema: geçersiz 400, geçerli 200; yokken alan yok', async () => {
    for (const q of ['startTime=-1', 'startTime=1.5', 'startTime=', 'startTime=abc', 'startTime=1e12', 'startTime=1&startTime=2', 'startTime=99999999999999999']) {
      const r = await request(app).get(`/k?symbol=BTC&${q}`);
      expect({ q, s: r.status }).toEqual({ q, s: 400 });
    }
    const ok = await request(app).get('/k?symbol=BTC&interval=5m&limit=12&startTime=1790640000000');
    expect([ok.status, ok.body]).toEqual([200, { symbol: 'BTC', interval: '5m', limit: 12, startTime: 1790640000000 }]);
    expect((await request(app).get('/k?symbol=BTC&startTime=0')).body.startTime).toBe(0);
    const yok = await request(app).get('/k?symbol=BTC');
    expect([yok.status, 'startTime' in yok.body]).toEqual([200, false]);
  });

  it('önbellek anahtarı: yokken eskisiyle birebir, varken ayrı', () => {
    expect(klinesOnbellekAnahtari({ symbol: 'BTC', interval: '1m', limit: 500 })).toBe('market:klines:BTC:1m:500');
    const a = klinesOnbellekAnahtari({ symbol: 'BTC', interval: '1m', limit: 500, startTime: 1 });
    const b = klinesOnbellekAnahtari({ symbol: 'BTC', interval: '1m', limit: 500, startTime: 2 });
    expect([a, b]).toEqual(['market:klines:BTC:1m:500:s1', 'market:klines:BTC:1m:500:s2']);
    expect(klinesOnbellekAnahtari({ symbol: 'BTC', interval: '1m', limit: 500, startTime: 0 })).toBe('market:klines:BTC:1m:500:s0');
  });

  it('Binance parametresi: startTime yalnız verilince gider; iki pencere ayrı önbelleklenir', async () => {
    const satir = [1790640000000, '83500.01', '83505.28', '83478', '83478', '1.5', 1790640059999];
    const get = jest.spyOn(axios, 'get').mockResolvedValue({ data: [satir] });
    try {
      for (const k of ['market:klines:BTC:1m:1', 'market:klines:BTC:1m:1:s1790640000000', 'market:klines:BTC:1m:1:s1790640060000']) await redisClient.del(k);
      await getKlines({ symbol: 'BTC', interval: '1m', limit: 1 });
      await getKlines({ symbol: 'BTC', interval: '1m', limit: 1, startTime: 1790640000000 });
      await getKlines({ symbol: 'BTC', interval: '1m', limit: 1, startTime: 1790640060000 });
      await getKlines({ symbol: 'BTC', interval: '1m', limit: 1, startTime: 1790640000000 }); // önbellekten
      expect(get.mock.calls.map((c) => (c[1] as Herhangi).params)).toEqual([
        { symbol: 'BTCUSDT', interval: '1m', limit: 1 },
        { symbol: 'BTCUSDT', interval: '1m', limit: 1, startTime: 1790640000000 },
        { symbol: 'BTCUSDT', interval: '1m', limit: 1, startTime: 1790640060000 },
      ]);
      expect(await redisClient.exists('market:klines:BTC:1m:1:s1790640000000')).toBe(1);
      expect(await redisClient.exists('market:klines:BTC:1m:1:s1790640060000')).toBe(1);
    } finally {
      get.mockRestore();
    }
  });
});
