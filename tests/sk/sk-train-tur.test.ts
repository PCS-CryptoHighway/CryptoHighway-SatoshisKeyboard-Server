/**
 * TRAIN · TS-1 TUR MAKİNESİ + WORKER + MUM HATTI (2026-10-02, dal `sk-train-tur`)
 * — TRAIN-MIMARI-NOTU §3.4 · §3.6–§3.8 · §7 · DERSLER KARAR 5 · 9 · 12 · 14c · 32 · 33.
 *
 *  M — DB tur makinesi: sefer idempotent · idemKey · MARKET_OFFLINE · kapanmamış
 *      mum · KAPANDI + sefer · terminal no-op · izinsiz geçiş geri alınır ·
 *      hedef tur / IFLAS · VOID · tur içi karar · oyuncu yokken kaçırma ·
 *      eşzamanlı işleme tek kez.
 *  E — ikiz eşdeğerliği: aynı gerçek mumlarla `BellekTurMotoru` ↔ DB servisi.
 *  G — mum hattı (saat enjekte): sınır + 5 sn · kapanmamış mum kaynaktan gelse
 *      de verilmez · kopuş → aralıklı deneme → geri dolum sırayla · borsa
 *      boşluğu atlanmaz · 3 deneme sonra VOID · kalıp kusuru VOID değildir.
 *  B — bildirim (DB): günde 1 push (UTC) · aksiyon olmayan push almaz · olay
 *      başına tek satır · tercih / cihaz yok → yalnız zil · eşzamanlı iki olay
 *      tek push · oyuncu harekete geçince bekleyen push iptal.
 *  C — canlı fiyat (Redis 6422, kendi önek): şimdiden önceki son tik.
 *  U — uçlar (supertest): bayrak 404 · liste/detay · sefer 201/200 ·
 *      LESSON_LOCKED · MARKET_OFFLINE · Idempotency-Key · başkasının seferi 404.
 *  K — kalıp kaydı (dizinden) · worker tikle · run-worker satırı.
 *
 * Mumlar UYDURMA DEĞİL: `vektorler/atr.json` — AT5HM347 penceresinin gerçek
 * Binance BTCUSDT 15m mumları (TS-0). Ders/kalıp fikstürleri TEST İKİZİDİR
 * (ürün dersi TS-3, ürün kalıbı TS-2x).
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
import { GUNLUK_PUSH_BUTCESI, bekleyenPushuIptalEt, bildir, zilAnahtari, type TrainBildirimi } from '../../src/features/sk-train/bildirim';
import { redisCanliFiyat, sembolTabani } from '../../src/features/sk-train/canli.fiyat';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import {
  BellekTurMotoru,
  TrainHatasi,
  bitenDeneyimMi,
  dolumUcretiP1x,
  sayiSabiti,
  type CanliFiyat,
  type DersSabitleri,
} from '../../src/features/sk-train/kalip.arayuz';
import {
  GERI_DOLUM_DENEME,
  MUM_GECIKME_MS,
  MumHatti,
  VOID_NEDENI,
  denemeAraligiMs,
  kapanmisMumlar,
  sonHazirMumMs,
  type MumKaynagi,
} from '../../src/features/sk-train/mum.service';
import { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import {
  TRAIN_WS_OLAYI,
  TurServisi,
  herkeseAcikSonuc,
  kaliplariYukle,
  motorOku,
  turServisiniKur,
  type KayitliKalip,
  type TurOrtami,
} from '../../src/features/sk-train/tur.service';
import { tikle } from '../../src/workers/sk-train.worker';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');
const IV = 15 * 60_000;

// ─── Gerçek mumlar (TS-0 vektörü) ───────────────────────────────────────────

type AtrVektoru = { mumlar: Array<[number, string, string, string, string, number]> };
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/atr.json'), 'utf-8')) as AtrVektoru;
const MUMLAR: Mum[] = VEKTOR.mumlar.map(([openTime, o, h, l, c, closeTime]) => ({
  openTime, open: Number(o), high: Number(h), low: Number(l), close: Number(c), volume: 0, closeTime,
}));
const C = (i: number) => MUMLAR[i]!;

// ─── Test ikizi kalıplar (ürün kalıbı DEĞİL) ────────────────────────────────

type DenemeKarari = { esik: number };
type DenemeDurumu = { giris: number };

const seferTanimi = (s: DersSabitleri) => ({ baslangicP1x: sayiSabiti(s, 'BAL'), hedefTur: sayiSabiti(s, 'N'), aralik: '15m', sembol: 'BTCUSDT' });

/** tp-sl ikizi: giriş canlı fiyattan, çıkış eşik çizgisinde (mum high/low), iki dolum %0,1. */
function denemeKalibi(ayar: { kapanistaGecis?: 'BEKLIYOR'; iflasAltiP1x?: number } = {}): KayitliKalip {
  return {
    id: 'tp-sl-tur',
    canliFiyatGerekir: true,
    seferTanimi,
    dogrula(_s, karar) {
      const k = karar as { esik?: unknown };
      if (typeof k?.esik !== 'number' || !(k.esik > 0)) throw new TrainHatasi('INVALID_DECISION', 'esik');
      return { esik: k.esik } satisfies DenemeKarari;
    },
    ac(s, _k, canli) {
      const adet = sayiSabiti(s, 'ADET');
      return {
        durum: 'ACIK', sembol: canli!.sembol, aralik: '15m', durumVerisi: { giris: canli!.fiyat } satisfies DenemeDurumu,
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: 'BUY', ucretP1x: dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE')), kaynak: 'canli-1s' }],
      };
    },
    ilerlet(s, tur, mumlar) {
      const adet = sayiSabiti(s, 'ADET');
      const { giris } = tur.durumVerisi as DenemeDurumu;
      const { esik } = tur.karar as DenemeKarari;
      for (const m of mumlar) {
        const ust = Math.round(giris * (1 + esik) * 100) / 100;
        const alt = Math.round(giris * (1 - esik) * 100) / 100;
        const cikis = m.high >= ust ? ust : m.low <= alt ? alt : null;
        if (cikis === null) continue;
        if (ayar.kapanistaGecis) return { durum: ayar.kapanistaGecis, dolumlar: [], durumVerisi: tur.durumVerisi };
        const ucret = dolumUcretiP1x(cikis, adet, sayiSabiti(s, 'FEE'));
        const ilk = tur.dolumlar[0]!;
        const net = Math.round((cikis - ilk.fiyat) * adet * 100) - ilk.ucretP1x - ucret;
        return {
          durum: 'KAPANDI', durumVerisi: tur.durumVerisi, netP1x: net,
          dolumlar: [{ zamanMs: m.closeTime, fiyat: cikis, adet, yon: 'SELL', ucretP1x: ucret, kaynak: `mum-15m:${m.openTime}` }],
          sonuc: { cikis, mum: m.openTime },
          ...(ayar.iflasAltiP1x !== undefined && net < ayar.iflasAltiP1x ? { seferSonu: 'IFLAS' as const } : {}),
        };
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi };
    },
  };
}

/** çağrı ikizi: sunucu BEKLIYOR açar; oyuncu karar verirse ACIK (canlıdan giriş), sonraki mumun kapanışında KAPANDI; oyuncu yoksa mumun kapanışında KACIRILDI_GECERLI. */
function cagriKalibi(): KayitliKalip {
  return {
    id: 'cagri',
    canliFiyatGerekir: true,
    seferTanimi,
    dogrula: () => ({ cagri: 'aralik-kirilimi' }),
    ac: (_s, _k, canli) => ({ durum: 'BEKLIYOR', sembol: canli!.sembol, aralik: '15m', dolumlar: [], durumVerisi: { kararli: false } }),
    kararVer(s, tur, karar, canli) {
      const k = karar as { yon?: unknown };
      if (k?.yon !== 'UP' && k?.yon !== 'DOWN') throw new TrainHatasi('INVALID_DECISION', 'yon');
      if (tur.durum !== 'BEKLIYOR') throw new TrainHatasi('WINDOW_CLOSED', 'window');
      const adet = sayiSabiti(s, 'ADET');
      return {
        durum: 'ACIK', durumVerisi: { kararli: true, yon: k.yon },
        dolumlar: [{ zamanMs: canli!.zamanMs, fiyat: canli!.fiyat, adet, yon: k.yon === 'UP' ? 'BUY' : 'SELL', ucretP1x: dolumUcretiP1x(canli!.fiyat, adet, sayiSabiti(s, 'FEE')), kaynak: 'canli-1s' }],
      };
    },
    ilerlet(s, tur, mumlar) {
      const m = mumlar[0]!;
      if (tur.durum === 'BEKLIYOR') return { durum: 'KACIRILDI_GECERLI', dolumlar: [], durumVerisi: tur.durumVerisi, sonuc: { kacirildi: 'gecerli', mum: m.openTime } };
      const adet = sayiSabiti(s, 'ADET');
      const ilk = tur.dolumlar[0]!;
      const yon = ilk.yon === 'BUY' ? 1 : -1;
      const ucret = dolumUcretiP1x(m.close, adet, sayiSabiti(s, 'FEE'));
      return {
        durum: 'KAPANDI', durumVerisi: tur.durumVerisi, netP1x: Math.round(yon * (m.close - ilk.fiyat) * adet * 100) - ilk.ucretP1x - ucret,
        dolumlar: [{ zamanMs: m.closeTime, fiyat: m.close, adet, yon: ilk.yon === 'BUY' ? 'SELL' : 'BUY', ucretP1x: ucret, kaynak: `mum-15m:${m.openTime}` }],
        sonuc: { mum: m.openTime },
      };
    },
  };
}

// ─── İçerik fikstürü (TEST METNİ — ürün dersi değil) ────────────────────────

type Ders = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SABITLER = {
  FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' },
  ADET: { deger: 0.01, kaynakIzi: 'BK69CW0G' },
  BAL: { deger: 1_000_000, kaynakIzi: 'BK69CW0G' },
  N: { deger: 2, kaynakIzi: 'EPPPYHXV' },
  IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' },
};
function ders(id: string, kalip: string, yol: string | null, durum: 'taslak' | 'yayinda', sabitler: Ders = SABITLER): Ders {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? `Test lesson ${id}` : `Deneme dersi ${id}`,
    vaat: dil === 'en' ? 'Two rounds on BTC, 15m candles' : 'BTC üzerinde iki tur, 15m mumlar',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.'] : ['Her dolum %0,1 ücret öder.'],
    sonucCumleleri: { kar: dil === 'en' ? 'The candle closed above your line.' : 'Mum çizginin üstünde kapandı.' },
  });
  const yayinda = durum === 'yayinda';
  return {
    id, kavramlar: ['T024'], tur: 'KARAR', kalip, yol, durum, durumTr: yayinda ? 'onayli' : 'pending', icerikSurumu: 1, sabitler,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [],
    telif: yayinda ? { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } : { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null },
    pilotKaynagi: null,
  };
}

function icerikKur(dersler: Ders[], manifest: Ders): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-tur-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify(manifest));
  for (const d of dersler) fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(d));
  return trainIcerigiOku(kok);
}

const ICERIK = icerikKur(
  [
    ders('X01', 'tp-sl-tur', 'deneme-yolu', 'yayinda'),
    ders('X02', 'cagri', 'deneme-yolu', 'yayinda'),
    ders('X03', 'tp-sl-tur', 'deneme-yolu', 'taslak'),
    ders('X04', 'tp-sl-tur', null, 'yayinda'),
    ders('X05', 'bolge', null, 'yayinda'), // kalıbı kayıtlı değil → oynanamaz
    ders('X06', 'tp-sl-tur', null, 'yayinda', { ...SABITLER, N: { deger: 5, kaynakIzi: 'EPPPYHXV' } }),
  ],
  {
    surum: 1,
    yollar: [{ id: 'deneme-yolu', ad: { en: 'Test path', tr: 'Deneme yolu' }, sira: 1, dersler: ['X01', 'X02', 'X03'], kapanis: 'X01', rozetId: null }],
    ustalik: { onKosul: 'deneme-yolu', dersler: ['X04'] },
  },
);

// ─── Ortam ──────────────────────────────────────────────────────────────────

let simdi = C(20).openTime;
let canliFiyat: CanliFiyat | null = null;
const yayinlar: Array<{ userId: string; alanlar: Record<string, unknown> }> = [];
const zil: TrainBildirimi[] = [];
const iptaller: string[] = [];
let kaliplar: KayitliKalip[] = [denemeKalibi(), cagriKalibi()];

const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => simdi,
  tazeMs: TAZE_MS,
  canli: { son: async () => canliFiyat },
  kaliplar: () => kaliplar,
  icerik: () => ICERIK,
  bildir: async (b) => {
    zil.push(b);
  },
  pushIptal: async (_u, o) => {
    iptaller.push(o);
  },
  yayinla: async (userId, alanlar) => {
    yayinlar.push({ userId, alanlar });
  },
});
const svc = new TurServisi(ortam());
/** Canlı fiyat = i. mumun açılışı, yaş 1 sn (saat o mumun açılışı + 1 sn). */
function canliAt(i: number, yasMs = 1_000) {
  simdi = C(i).openTime + 1_000;
  canliFiyat = { sembol: 'BTCUSDT', fiyat: C(i).open, zamanMs: simdi - yasMs };
}

const UID = 'sk_train_tur_oyuncu_01';
const UID2 = 'sk_train_tur_oyuncu_02';

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: `trtur_${id.slice(-2)}`, email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}

async function temizle() {
  await prisma.skTrainDolum.deleteMany({});
  await prisma.skTrainTur.deleteMany({});
  await prisma.skTrainSefer.deleteMany({});
  await prisma.skTrainSinyal.deleteMany({});
  await prisma.notificationDelivery.deleteMany({});
  await prisma.deviceToken.deleteMany({});
  await prisma.userNotificationPreference.deleteMany({});
  yayinlar.length = 0;
  zil.length = 0;
  iptaller.length = 0;
  kaliplar = [denemeKalibi(), cagriKalibi()];
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await kullanici(UID);
  await kullanici(UID2);
}, 60_000);

afterAll(async () => {
  turServisiniKur(null);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

beforeEach(async () => {
  await temizle();
  canliAt(20);
});

const turSatiri = (id: string) => prisma.skTrainTur.findUniqueOrThrow({ where: { id }, include: { dolumlar: { orderBy: { zaman: 'asc' } } } });
const seferSatiri = (id: string) => prisma.skTrainSefer.findUniqueOrThrow({ where: { id } });
async function hata(f: () => Promise<unknown>): Promise<TrainHatasi> {
  try {
    await f();
  } catch (h) {
    if (h instanceof TrainHatasi) return h;
    throw h;
  }
  throw new Error('TrainHatasi bekleniyordu');
}

// ═══ M · DB tur makinesi ═══════════════════════════════════════════════════

describe('M · DB tur makinesi', () => {
  it('sefer idempotent: ikinci açılış aynı seferi döner; sefer tanımı kalıptan (bakiye, hedef tur)', async () => {
    const a = await svc.seferAc(UID, 'X01', 'en');
    const b = await svc.seferAc(UID, 'X01', 'en');
    expect([a.yeni, b.yeni]).toEqual([true, false]);
    expect(b.sefer.id).toBe(a.sefer.id);
    expect(a.sefer).toMatchObject({ dersId: 'X01', durum: 'ACIK', baslangicP1x: 1_000_000, bakiyeP1x: 1_000_000, hedefTur: 2, bitenTur: 0, turlar: [], siradakiTur: null });
    expect(await prisma.skTrainSefer.count()).toBe(1);
  });

  it('eşzamanlı iki sefer açılışı tek sefer doğurur (kısmi tekil → açık sefer döner)', async () => {
    const [a, b] = await Promise.all([svc.seferAc(UID, 'X01', 'en'), svc.seferAc(UID, 'X01', 'en')]);
    expect(a.sefer.id).toBe(b.sefer.id);
    expect(await prisma.skTrainSefer.count()).toBe(1);
  });

  it('idemKey: aynı istemci anahtarı ikinci turu açmaz (yan etki yok); anahtarsız iki istek iki tur', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const a = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }, 'anahtar-0001');
    const b = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.009 } }, 'anahtar-0001');
    expect([a.yeni, b.yeni]).toEqual([true, false]);
    expect(b.tur).toEqual(a.tur);
    expect(await prisma.skTrainTur.count()).toBe(1);
    expect(await prisma.skTrainDolum.count()).toBe(1);
    expect(a.tur).toMatchObject({ sira: 1, durum: 'ACIK', oyuncuKarari: true, kararAni: new Date(simdi).toISOString(), karar: { esik: 0.002 }, sonuc: null });
    const c = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect(c.tur.sira).toBe(2);
  });

  it('hedef tur: biten + açık tur hedefe ulaşınca yeni tur açılmaz (409 CAMPAIGN_CLOSED)', async () => {
    const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } });
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } });
    const h = await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.02 } }));
    expect([h.kod, h.http, h.ayrinti?.neden]).toEqual(['CAMPAIGN_CLOSED', 409, 'hedef-tur']);
  });

  it('MARKET_OFFLINE: bayat · gelecekten · yok → tur BAŞLAMAZ (409); sınırda (yaş = TAZE_MS) taze', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    for (const c of [{ yas: TAZE_MS + 1 }, { yas: -1 }, null]) {
      canliFiyat = c ? { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - c.yas } : null;
      const h = await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }));
      expect([h.kod, h.http]).toEqual(['MARKET_OFFLINE', 409]);
    }
    expect(await prisma.skTrainTur.count()).toBe(0);
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - TAZE_MS };
    await expect(svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).resolves.toMatchObject({ yeni: true });
  });

  it('geçersiz karar 400 · yanlış kalıp 400 · kapalı sefer 409', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: -1 } }))).http).toBe(400);
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'cagri', karar: {} }))).kod).toBe('INVALID_DECISION');
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur' }))).kod).toBe('INVALID_DECISION');
    await prisma.skTrainSefer.update({ where: { id: s.id }, data: { durum: 'BITTI' } });
    expect((await hata(() => svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } }))).kod).toBe('CAMPAIGN_CLOSED');
  });

  it('kapanmamış mum karar vermez; kapanmış mumla KAPANDI (kapanış mumu kesin); terminal tur no-op', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    // saat 21. mumun içinde: o mum kapanmadı → kalıba gitmez
    simdi = C(20).openTime + 10 * 60_000;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 21), new Date(simdi));
    let t = await turSatiri(tur.id);
    expect([t.durum, motorOku(t.sonucJson).sonIslenenMumMs, t.acilisMumMs]).toEqual(['ACIK', null, null]);
    // kapanışlar geçti
    simdi = C(40).closeTime + 1;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 50), new Date(simdi));
    t = await turSatiri(tur.id);
    expect(t.durum).toBe('KAPANDI');
    expect(t.kapatan).toBe('SUNUCU');
    expect(t.dolumlar).toHaveLength(2);
    expect(t.ucretP1x).toBe(t.dolumlar[0]!.ucretP1x + t.dolumlar[1]!.ucretP1x);
    const ac = herkeseAcikSonuc(t.sonucJson)!;
    expect(Number(t.kapanisMumMs)).toBe(ac.mum); // kapanış mumu = kalıbın kapattığı mum (sonrası verilmedi)
    expect(Number(t.acilisMumMs)).toBe(C(20).openTime);
    expect(t.kapandi!.getTime()).toBe(simdi);
    const sf = await seferSatiri(s.id);
    expect(sf.bakiyeP1x).toBe(1_000_000n + t.netP1x!);
    expect(sf.bitenTur).toBe(1);
    expect(bitenDeneyimMi(t)).toBe(true);
    // ikinci kez kapanmaz
    const once = JSON.stringify(await turSatiri(tur.id), (_k, v) => (typeof v === 'bigint' ? String(v) : v));
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(tur.id, MUMLAR, new Date(simdi));
    await svc.voidEt(tur.id, 'deneme', {}, new Date(simdi));
    expect(JSON.stringify(await turSatiri(tur.id), (_k, v) => (typeof v === 'bigint' ? String(v) : v))).toBe(once);
    expect((await seferSatiri(s.id)).bitenTur).toBe(1);
    // WS: kullanıcıya tek kare; zil: oyuncunun turu sunucuda kapandı → sonuç satırı, push YOK
    expect(yayinlar).toEqual([{ userId: UID, alanlar: { turId: tur.id, seferId: s.id, durum: 'KAPANDI' } }]);
    expect(zil).toHaveLength(1);
    expect(zil[0]).toMatchObject({ userId: UID, olay: `tur:${tur.id}:sonuc`, aksiyon: false });
  });

  it('izinsiz geçiş (ACIK → BEKLIYOR) reddedilir; işlem geri alınır, tur değişmez', async () => {
    kaliplar = [denemeKalibi({ kapanistaGecis: 'BEKLIYOR' })];
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    simdi = C(78).closeTime + 1;
    await expect(svc.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi))).rejects.toThrow(/izinsiz geçiş ACIK → BEKLIYOR/);
    const t = await turSatiri(tur.id);
    expect([t.durum, t.dolumlar.length, t.acilisMumMs, motorOku(t.sonucJson).sonIslenenMumMs]).toEqual(['ACIK', 1, null, null]);
  });

  it('hedef tura ulaşınca sefer BITTI; seferSonu IFLAS kalır, sonraki tur onu BITTI yapmaz', async () => {
    const s = (await svc.seferAc(UID, 'X01', 'en')).sefer; // N = 2
    const a = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const b = (await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(a.id, MUMLAR.slice(20), new Date(simdi));
    expect((await seferSatiri(s.id)).durum).toBe('ACIK');
    await svc.mumlariIsle(b.id, MUMLAR.slice(20), new Date(simdi));
    const sf = await seferSatiri(s.id);
    expect([sf.durum, sf.bitenTur, sf.bitti?.getTime()]).toEqual(['BITTI', 2, simdi]);

    await temizle();
    kaliplar = [denemeKalibi({ iflasAltiP1x: 10_000_000 })]; // her net bu eşiğin altında → IFLAS
    canliAt(20);
    const s2 = (await svc.seferAc(UID, 'X01', 'en')).sefer;
    const c = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    const d = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    simdi = C(78).closeTime + 1;
    await svc.mumlariIsle(c.id, MUMLAR.slice(20), new Date(simdi));
    expect((await seferSatiri(s2.id)).durum).toBe('IFLAS');
    kaliplar = [denemeKalibi()]; // ikinci tur seferSonu'suz kapanır: biten = hedef, ama sefer zaten IFLAS
    await svc.mumlariIsle(d.id, MUMLAR.slice(20), new Date(simdi));
    expect((await turSatiri(d.id)).durum).toBe('KAPANDI');
    expect((await seferSatiri(s2.id)).durum).toBe('IFLAS');
  });

  it('VOID: kayıt kalır; bakiye, biten tur, seri yok; zil "VOID" + WS', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    await svc.voidEt(tur.id, VOID_NEDENI, { eksikMumMs: C(21).openTime }, new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.netP1x, t.kapatan]).toEqual(['VOID', null, 'SUNUCU']);
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual({ void: VOID_NEDENI, eksikMumMs: C(21).openTime });
    const sf = await seferSatiri(s.id);
    expect([sf.bakiyeP1x, sf.bitenTur, sf.durum]).toEqual([1_000_000n, 0, 'ACIK']);
    expect(bitenDeneyimMi(t)).toBe(false);
    expect(zil.map((z) => [z.olay, z.aksiyon, z.metin.en.baslik])).toEqual([[`tur:${tur.id}:void`, false, 'VOID · market data unavailable']]);
    expect(yayinlar.map((y) => y.alanlar.durum)).toEqual(['VOID']);
  });

  it('tur içi karar: sunucunun açtığı çağrı (oyuncuKarari=false) → oyuncu karar verir → ACIK, karar anı; bekleyen sinyal push\'u iptal', async () => {
    const s = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const sinyal = await prisma.skTrainSinyal.create({ data: { dersId: 'X02', sembol: 'BTCUSDT', aralik: '15m', mumMs: BigInt(C(19).openTime), yon: 'LONG', pencereBitis: new Date(C(20).closeTime + 1), kuralJson: { kural: 'deneme' } } });
    const { tur } = await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: `sinyal:${sinyal.id}:${UID}`, sinyalId: sinyal.id });
    expect(tur).toMatchObject({ durum: 'BEKLIYOR', oyuncuKarari: false, kararAni: null, sinyalId: sinyal.id, dolumlar: [] });
    expect((await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: `sinyal:${sinyal.id}:${UID}`, sinyalId: sinyal.id })).yeni).toBe(false);
    simdi += 30_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - 500 };
    const k = await svc.kararVer(UID, tur.id, { karar: { yon: 'UP' } });
    expect(k).toMatchObject({ durum: 'ACIK', oyuncuKarari: true, kararAni: new Date(simdi).toISOString() });
    expect(k.dolumlar).toHaveLength(1);
    expect(iptaller).toEqual([`sinyal:${sinyal.id}`]);
    simdi = C(21).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 22), new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.kapatan, bitenDeneyimMi(t)]).toEqual(['KAPANDI', 'SUNUCU', true]);
    expect(zil.map((z) => z.olay)).toEqual([`tur:${tur.id}:sonuc`]);
    // kapanmış tura karar 409 ROUND_CLOSED · tur içi kararı olmayan kalıp 400 · başkasının turu 404
    expect((await hata(() => svc.kararVer(UID, tur.id, { karar: { yon: 'UP' } }))).kod).toBe('ROUND_CLOSED');
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - 500 };
    const s2 = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const tp = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).tur;
    expect((await hata(() => svc.kararVer(UID, tp.id, { karar: {} }))).kod).toBe('INVALID_DECISION');
    await expect(svc.kararVer(UID2, tp.id, { karar: {} })).rejects.toMatchObject({ statusCode: 404 });
  });

  it('oyuncu yokken süresi dolan çağrı KACIRILDI_GECERLI: seriye/sefere sayılmaz, zil yok (KARAR 9b · 14c)', async () => {
    const s = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const { tur } = await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: 'cagri-1' });
    simdi = C(20).closeTime + 1 + MUM_GECIKME_MS;
    await svc.mumlariIsle(tur.id, MUMLAR.slice(20, 21), new Date(simdi));
    const t = await turSatiri(tur.id);
    expect([t.durum, t.kapatan, t.oyuncuKarari, bitenDeneyimMi(t)]).toEqual(['KACIRILDI_GECERLI', 'SUNUCU', false, false]);
    expect((await seferSatiri(s.id)).bitenTur).toBe(0);
    expect(zil).toEqual([]);
    expect(yayinlar.map((y) => y.alanlar.durum)).toEqual(['KACIRILDI_GECERLI']);
    // Sunucunun açtığı (oyuncunun karar vermediği) tur VOID olsa da zile yazılmaz — sonuç oyuncunun değil.
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(21).open, zamanMs: simdi - 500 };
    const ikinci = (await svc.turAcSunucu({ seferId: s.id, karar: {}, idemKey: 'cagri-2' })).tur;
    await svc.voidEt(ikinci.id, VOID_NEDENI, {}, new Date(simdi));
    expect((await turSatiri(ikinci.id)).durum).toBe('VOID');
    expect(zil).toEqual([]);
  });

  it('eşzamanlı iki işleme aynı turu bir kez kapatır (satır kilidi + koşullu UPDATE)', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    simdi = C(78).closeTime + 1;
    const svc2 = new TurServisi(ortam());
    await Promise.all([svc.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi)), svc2.mumlariIsle(tur.id, MUMLAR.slice(20), new Date(simdi)), svc.voidEt(tur.id, 'yaris', {}, new Date(simdi))]);
    const t = await turSatiri(tur.id);
    const sf = await seferSatiri(s.id);
    if (t.durum === 'KAPANDI') {
      expect(t.dolumlar).toHaveLength(2);
      expect([sf.bitenTur, sf.bakiyeP1x]).toEqual([1, 1_000_000n + t.netP1x!]);
    } else {
      expect(t.durum).toBe('VOID');
      expect([t.dolumlar.length, sf.bitenTur, sf.bakiyeP1x]).toEqual([1, 0, 1_000_000n]);
    }
    expect(yayinlar).toHaveLength(1); // tek geçiş, tek kare
  });

  it('DTO: açık turda sonuç null ve iç durum (_motor) istemciye gitmez; sıradaki değerlendirme = mum kapanışı + 5 sn', async () => {
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    const dto = await svc.sefer(UID, s.id);
    expect(dto.turlar[0]!.sonuc).toBeNull();
    expect(JSON.stringify(dto)).not.toContain('_motor');
    expect(dto.siradakiTur).toBe(new Date(C(20).closeTime + 1 + MUM_GECIKME_MS).toISOString());
    await expect(svc.sefer(UID2, s.id)).rejects.toMatchObject({ statusCode: 404 });
  });
});

// ═══ E · ikiz eşdeğerliği ══════════════════════════════════════════════════

describe('E · BellekTurMotoru ↔ DB servisi (aynı gerçek mumlar, mum mum)', () => {
  it.each([0.002, 0.004, 0.006])('eşik %s: durum, net, ücret, dolumlar, kapanış mumu, sefer bakiyesi birebir', async (esik) => {
    const ikiz = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi()] });
    const is = ikiz.seferAc({ userId: UID, dersId: 'X06', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur: 5, sabitler: SABITLER as unknown as DersSabitleri });
    const it_ = ikiz.turAc({ seferId: is.id, kalip: 'tp-sl-tur', karar: { esik }, canli: canliFiyat, idemKey: 'e', oyuncuKarari: true });
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik } });
    for (let i = 20; i < MUMLAR.length && it_.durum === 'ACIK'; i++) {
      simdi = C(i).closeTime + 1 + MUM_GECIKME_MS;
      ikiz.mumlariIsle(it_.id, [C(i)]);
      await svc.mumlariIsle(tur.id, [C(i)], new Date(simdi));
    }
    const t = await turSatiri(tur.id);
    const sf = await seferSatiri(s.id);
    expect(t.durum).toBe(it_.durum);
    expect(t.netP1x === null ? null : Number(t.netP1x)).toBe(it_.netP1x);
    expect(Number(t.ucretP1x)).toBe(it_.ucretP1x);
    expect(t.kapanisMumMs === null ? null : Number(t.kapanisMumMs)).toBe(it_.kapanisMumMs);
    expect(t.dolumlar.map((d) => [Number(d.fiyat), Number(d.adet), d.yon, Number(d.ucretP1x), d.kaynak, d.zaman.getTime()])).toEqual(
      it_.dolumlar.map((d) => [d.fiyat, d.adet, d.yon, d.ucretP1x, d.kaynak, d.zamanMs]),
    );
    expect([Number(sf.bakiyeP1x), sf.bitenTur]).toEqual([is.bakiyeP1x, is.bitenTur]);
    expect(herkeseAcikSonuc(t.sonucJson)).toEqual(it_.sonuc);
  });
});

// ═══ G · mum hattı ═════════════════════════════════════════════════════════

/** Sahte kaynak: gerçek mumlar; `simdi`ye göre AÇIK olan mumu da döner (Binance gibi); `dusur` true iken null. */
function sahteKaynak(ayar: { dusur?: () => boolean; bosluk?: number } = {}) {
  const istekler: Array<{ baslangicMs: number; limit: number; an: number }> = [];
  const kaynak: MumKaynagi = {
    async getir(_sembol, _aralik, baslangicMs, limit) {
      istekler.push({ baslangicMs, limit, an: simdi });
      if (ayar.dusur?.()) return null;
      return MUMLAR.filter((m) => m.openTime >= baslangicMs && m.openTime <= simdi && m.openTime !== ayar.bosluk)
        .slice(0, limit)
        .map((m) => (m.closeTime < simdi ? m : { ...m, close: m.open, high: m.open, low: m.open })); // açık mum: yarım OHLC
    },
  };
  return { kaynak, istekler };
}

describe('G · mum hattı (sınır + 5 sn, geri dolum, VOID)', () => {
  it('sonHazirMumMs: sınırdan 4,999 sn sonra önceki mum hazır değil, 5 sn sonra hazır (eşikler literal)', () => {
    const sinir = C(21).openTime; // C20 kapandı
    expect(MUM_GECIKME_MS).toBe(5_000);
    expect(sonHazirMumMs('15m', sinir + 4_999)).toBe(C(19).openTime);
    expect(sonHazirMumMs('15m', sinir + 5_000)).toBe(C(20).openTime);
    expect(denemeAraligiMs('15m')).toBe(900_000);
    expect(denemeAraligiMs('1m')).toBe(60_000);
    expect(GERI_DOLUM_DENEME).toBe(3);
  });

  it('kapanmamış mum kaynaktan gelse de verilmez; boşluk atlanmaz', async () => {
    const { kaynak } = sahteKaynak({ bosluk: C(23).openTime });
    simdi = C(25).openTime + 7 * 60_000; // C25 açık
    const r = await kapanmisMumlar(kaynak, 'BTCUSDT', '15m', C(20).openTime, C(25).openTime, simdi);
    expect(r.mumlar.map((m) => m.openTime)).toEqual([C(20).openTime, C(21).openTime, C(22).openTime]);
    expect(r.eksikMs).toBe(C(23).openTime);
    const r2 = await kapanmisMumlar(sahteKaynak().kaynak, 'BTCUSDT', '15m', C(20).openTime, C(25).openTime, simdi);
    // C25 açık: kaynak (Binance gibi) yarım OHLC'siyle döndürse de verilmez. Hat sonHazir'ı hiçbir zaman
    // açık muma koymaz (`sonHazirMumMs`); burada elle konunca "kaynak kapanmış C25 vermedi" = eksik.
    expect(r2.mumlar[r2.mumlar.length - 1]!.openTime).toBe(C(24).openTime);
    expect(r2.eksikMs).toBe(C(25).openTime);
  });

  it('sınırdan 5 sn önce kaynağa gidilmez; 5 sn sonra bir sorgu, tur mumu alır', async () => {
    const { kaynak, istekler } = sahteKaynak();
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } }); // eşik uzak: kapanmaz
    simdi = C(21).openTime + 4_999;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    simdi = C(21).openTime + 5_000;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 1, islenen: 1, dusenDeneme: 0 });
    expect(istekler[0]).toMatchObject({ baslangicMs: C(20).openTime, limit: 1 });
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(C(20).openTime);
    expect((await hat.tikle(new Date(simdi + 1_000))).sorgu).toBe(0); // sıradaki mum henüz kapanmadı
  });

  it('kopuş: deneme düşer, tur BEKLER; deneme aralığından önce yeniden sorulmaz; dönünce kaçan mumlar sırayla — sonuç canlıdaki ile aynı', async () => {
    let kopuk = true;
    const { kaynak, istekler } = sahteKaynak({ dusur: () => kopuk });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.004 } });
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ sorgu: 1, dusenDeneme: 1, voidEdilen: 0 });
    expect(hat.grupDurumu('BTCUSDT', '15m')).toMatchObject({ eksikMs: C(20).openTime, denemeler: 1 });
    expect((await turSatiri(tur.id)).durum).toBe('ACIK');
    simdi += denemeAraligiMs('15m') - 1;
    expect((await hat.tikle(new Date(simdi))).sorgu).toBe(0);
    kopuk = false;
    simdi += 1;
    const r = await hat.tikle(new Date(simdi));
    expect(r).toMatchObject({ sorgu: 1, dusenDeneme: 0 });
    expect(istekler[istekler.length - 1]).toMatchObject({ baslangicMs: C(20).openTime, limit: 2 });
    expect(hat.grupDurumu('BTCUSDT', '15m')).toBeUndefined();
    // Oracle: aynı mumlar canlıdaki gibi mum mum ikize verilir.
    const ikiz = new BellekTurMotoru({ saat: () => simdi, tazeMs: TAZE_MS, kaliplar: [denemeKalibi()] });
    const is = ikiz.seferAc({ userId: UID, dersId: 'X06', icerikSurumu: 1, baslangicP1x: 1_000_000, hedefTur: 5, sabitler: SABITLER as unknown as DersSabitleri });
    canliAt(20);
    const it_ = ikiz.turAc({ seferId: is.id, kalip: 'tp-sl-tur', karar: { esik: 0.004 }, canli: canliFiyat, idemKey: 'o', oyuncuKarari: true });
    simdi = C(22).openTime + MUM_GECIKME_MS;
    for (const i of [20, 21]) ikiz.mumlariIsle(it_.id, [C(i)]);
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe(it_.durum);
    expect(t.kapanisMumMs === null ? null : Number(t.kapanisMumMs)).toBe(it_.kapanisMumMs);
    expect(motorOku(t.sonucJson).sonIslenenMumMs).toBe(it_.durum === 'ACIK' ? C(21).openTime : it_.kapanisMumMs);
  });

  it(`${GERI_DOLUM_DENEME} deneme düşerse eksik mumu bekleyen tur VOID (kayıt + zil); öncesinde VOID yok`, async () => {
    const { kaynak, istekler } = sahteKaynak({ dusur: () => true });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } });
    simdi = C(21).openTime + MUM_GECIKME_MS;
    for (let k = 1; k < GERI_DOLUM_DENEME; k++) {
      expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 0 });
      expect((await turSatiri(tur.id)).durum).toBe('ACIK');
      simdi += denemeAraligiMs('15m');
    }
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ dusenDeneme: 1, voidEdilen: 1 });
    expect(istekler).toHaveLength(GERI_DOLUM_DENEME);
    expect(new Set(istekler.map((x) => x.baslangicMs))).toEqual(new Set([C(20).openTime]));
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('VOID');
    expect(herkeseAcikSonuc(t.sonucJson)).toMatchObject({ void: VOID_NEDENI, eksikMumMs: C(20).openTime, deneme: GERI_DOLUM_DENEME, sembol: 'BTCUSDT', aralik: '15m' });
    expect(zil.map((z) => z.olay)).toEqual([`tur:${tur.id}:void`]);
    expect((await seferSatiri(s.id)).bakiyeP1x).toBe(1_000_000n);
  });

  it('borsa kaydında boşluk: boşluktan önceki mumlar işlenir, sonrası verilmez; 3 denemede de yoksa VOID', async () => {
    const { kaynak } = sahteKaynak({ bosluk: C(22).openTime });
    const hat = new MumHatti(svc, kaynak);
    const s = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const { tur } = await svc.turAc(UID, s.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } });
    simdi = C(24).openTime + MUM_GECIKME_MS;
    await hat.tikle(new Date(simdi));
    expect(motorOku((await turSatiri(tur.id)).sonucJson).sonIslenenMumMs).toBe(C(21).openTime);
    for (let k = 1; k < GERI_DOLUM_DENEME; k++) {
      simdi += denemeAraligiMs('15m');
      await hat.tikle(new Date(simdi));
    }
    const t = await turSatiri(tur.id);
    expect(t.durum).toBe('VOID');
    expect(herkeseAcikSonuc(t.sonucJson)).toMatchObject({ eksikMumMs: C(22).openTime });
  });

  it('kalıp kusuru veri eksiği değildir: tur VOID edilmez, aynı gruptaki öteki tur işlenir', async () => {
    const bozuk: KayitliKalip = { ...cagriKalibi(), ilerlet: () => { throw new RangeError('kalıp kusuru'); } };
    kaliplar = [denemeKalibi(), bozuk];
    const { kaynak } = sahteKaynak();
    const hat = new MumHatti(svc, kaynak);
    const s1 = (await svc.seferAc(UID, 'X02', 'en')).sefer;
    const c = (await svc.turAcSunucu({ seferId: s1.id, karar: {}, idemKey: 'bozuk' })).tur;
    const s2 = (await svc.seferAc(UID, 'X06', 'en')).sefer;
    const t = (await svc.turAc(UID, s2.id, { kalip: 'tp-sl-tur', karar: { esik: 0.05 } })).tur;
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await hat.tikle(new Date(simdi))).toMatchObject({ islenen: 1, voidEdilen: 0, dusenDeneme: 0 });
    expect((await turSatiri(c.id)).durum).toBe('BEKLIYOR');
    expect(motorOku((await turSatiri(t.id)).sonucJson).sonIslenenMumMs).toBe(C(20).openTime);
  });

  it('worker tikle: hattın sonucunu döner (açık tur yoksa kaynağa gidilmez)', async () => {
    const { kaynak, istekler } = sahteKaynak();
    simdi = C(21).openTime + MUM_GECIKME_MS;
    expect(await tikle(new MumHatti(svc, kaynak), new Date(simdi))).toEqual({ islenen: 0, voidEdilen: 0, dusenDeneme: 0, sorgu: 0 });
    expect(istekler).toHaveLength(0);
  });
});

// ═══ B · bildirim (DB) ═════════════════════════════════════════════════════

describe('B · bildirim bütçesi + zil (NotificationDelivery)', () => {
  const metin = { en: { baslik: 'Signal', govde: 'P02 · BTC' }, tr: { baslik: 'Sinyal', govde: 'P02 · BTC' } };
  const olay = (o: string, aksiyon = true): TrainBildirimi => ({ userId: UID, olay: o, aksiyon, konu: 'SIGNAL', metin });
  const GUN = new Date('2026-10-02T10:00:00Z');
  async function cihaz(id: string, lastSeenAt: Date, locale = 'tr-TR') {
    await prisma.deviceToken.create({ data: { id, userId: UID, token: `tok-${id}`, platform: 'IOS', locale, timezone: 'Europe/Istanbul', lastSeenAt } });
  }
  const satirlar = () => prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: { queuedAt: 'asc' } });

  it(`günde en çok ${GUNLUK_PUSH_BUTCESI} push (UTC); sonrası yalnız zil; ertesi gün yeniden; push en son görülen cihaza, dili ondan`, async () => {
    await cihaz('eski', new Date('2026-09-01T00:00:00Z'), 'en-US');
    await cihaz('yeni', new Date('2026-10-01T00:00:00Z'), 'tr-TR');
    expect(await bildir(olay('sinyal:a'), GUN)).toEqual({ zil: true, push: true });
    expect(await bildir(olay('sinyal:b'), new Date(GUN.getTime() + 3_600_000))).toEqual({ zil: true, push: false, neden: 'butce' });
    expect(await bildir(olay('sinyal:c'), new Date('2026-10-02T23:59:59Z'))).toMatchObject({ push: false, neden: 'butce' });
    expect(await bildir(olay('sinyal:d'), new Date('2026-10-03T00:00:00Z'))).toEqual({ zil: true, push: true });
    const r = await satirlar();
    expect(r.map((x) => [x.dedupeKey, x.deviceTokenId, x.title, x.status])).toEqual([
      [zilAnahtari(UID, 'sinyal:a'), 'yeni', 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:b'), null, 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:c'), null, 'Sinyal', 'QUEUED'],
      [zilAnahtari(UID, 'sinyal:d'), 'yeni', 'Sinyal', 'QUEUED'],
    ]);
  });

  it('aksiyon olmayan olay (tur sonucu) push almaz; aynı olay iki kez yazılmaz', async () => {
    await cihaz('c1', new Date());
    expect(await bildir(olay('tur:x:sonuc', false), GUN)).toEqual({ zil: true, push: false, neden: 'aksiyon-degil' });
    expect(await bildir(olay('tur:x:sonuc', false), GUN)).toEqual({ zil: false, push: false, neden: 'tekrar' });
    expect(await bildir(olay('sinyal:a'), GUN)).toEqual({ zil: true, push: true }); // bütçe sonuç satırıyla harcanmadı
    expect(await prisma.notificationDelivery.count()).toBe(2);
  });

  it('tercih (ana anahtar) kapalı → yalnız zil; cihaz yok → yalnız zil', async () => {
    expect(await bildir(olay('sinyal:a'), GUN)).toMatchObject({ zil: true, push: false, neden: 'cihaz-yok' });
    await cihaz('c1', new Date());
    await prisma.userNotificationPreference.upsert({ where: { userId: UID }, create: { userId: UID, pushEnabled: false }, update: { pushEnabled: false } });
    expect(await bildir(olay('sinyal:b'), GUN)).toMatchObject({ zil: true, push: false, neden: 'tercih' });
    expect((await satirlar()).every((x) => x.deviceTokenId === null)).toBe(true);
  });

  it('eşzamanlı beş aksiyon olayı: tam bir push (danışma kilidi)', async () => {
    await cihaz('c1', new Date());
    const r = await Promise.all(['a', 'b', 'c', 'd', 'e'].map((x) => bildir(olay(`sinyal:${x}`), GUN)));
    expect(r.filter((x) => x.push)).toHaveLength(1);
    expect(r.every((x) => x.zil)).toBe(true);
    expect((await satirlar()).filter((x) => x.deviceTokenId !== null)).toHaveLength(1);
  });

  it('oyuncu harekete geçti: bekleyen (QUEUED) push yalnız-zile döner; zil kalır', async () => {
    await cihaz('c1', new Date());
    await bildir(olay('sinyal:a'), GUN);
    expect(await bekleyenPushuIptalEt(UID, 'sinyal:a')).toBe(true);
    const [x] = await satirlar();
    expect([x!.deviceTokenId, x!.dedupeKey]).toEqual([null, zilAnahtari(UID, 'sinyal:a')]);
    expect(await bekleyenPushuIptalEt(UID, 'sinyal:a')).toBe(false);
  });
});

// ═══ C · canlı fiyat ═══════════════════════════════════════════════════════

describe('C · canlı fiyat (Redis 6422, kendi önek)', () => {
  const ONEK = 'test:sk-train-tur:ticks';
  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.del(`${ONEK}:BTC:1s`);
  });
  it('şimdiden önceki SON tik; gelecekten örnek yok; kapsam dışı sembol null', async () => {
    const k = `${ONEK}:BTC:1s`;
    await redisClient.del(k);
    const t = 1_790_216_100_000;
    await redisClient.zAdd(k, [{ score: t - 2_000, value: `${t - 2_000}:84000.5` }, { score: t - 500, value: `${t - 500}:84001.25` }, { score: t + 900, value: `${t + 900}:84002` }]);
    const kaynak = redisCanliFiyat(redisClient, ONEK);
    expect(await kaynak.son('BTCUSDT', t)).toEqual({ sembol: 'BTCUSDT', fiyat: 84001.25, zamanMs: t - 500 });
    expect(await kaynak.son('BTCUSDT', t - 3_000)).toBeNull();
    expect(await kaynak.son('DOGEUSDT', t)).toBeNull();
    expect([sembolTabani('BTCUSDT'), sembolTabani('PAXGUSDT'), sembolTabani('BTC'), sembolTabani('BTCEUR')]).toEqual(['BTC', 'PAXG', null, null]);
  });
});

// ═══ U · uçlar ═════════════════════════════════════════════════════════════

describe('U · /sk/train uçları', () => {
  const tok = `Bearer ${createMockAnonToken(UID)}`;
  const tok2 = `Bearer ${createMockAnonToken(UID2)}`;
  async function bayrak(key: string, enabled: boolean, allowUserIds?: string[]) {
    const payload = allowUserIds ? { allowUserIds } : Prisma.DbNull;
    await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100, payload }, create: { key, enabled, rolloutPercent: 100, description: 'test', payload } });
    try {
      await redisClient.del('feature-flags:all');
    } catch {
      /* önbellek yumuşak bağımlılık */
    }
  }
  beforeAll(async () => {
    turServisiniKur(new TurServisi(ortam()));
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_TRAIN_BAYRAGI, true);
  });
  afterAll(async () => {
    await bayrak(SK_TRAIN_BAYRAGI, false);
  });

  it('bayrak kapalıyken her uç 404; testçiye (allowUserIds) açık', async () => {
    await bayrak(SK_TRAIN_BAYRAGI, false);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok)).status).toBe(404);
    await bayrak(SK_TRAIN_BAYRAGI, false, [UID]);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok)).status).toBe(200);
    expect((await request(app).get('/sk/train/dersler').set('Authorization', tok2)).status).toBe(404);
    await bayrak(SK_TRAIN_BAYRAGI, true);
  });

  it('GET /dersler: yalnız yayında + oynanabilir (taslak ve kalıbı olmayan yok); ustalık kilitli + koşul tek satır; TR', async () => {
    const r = await request(app).get('/sk/train/dersler').set('Authorization', tok);
    expect(r.status).toBe(200);
    expect(r.body.data.map((d: { id: string }) => d.id)).toEqual(['X01', 'X02', 'X04', 'X06']);
    expect(r.body.data[0]).toEqual({
      id: 'X01', baslik: 'Test lesson X01', vaat: 'Two rounds on BTC, 15m candles', kalip: 'tp-sl-tur', tur: 'KARAR', yol: 'deneme-yolu',
      sure: { aralik: '15m', tur: 2 }, kaynakIzleri: ['BK69CW0G', 'EPPPYHXV', 'MAVJMJWV', 'UCT88WB1'], oyuncuDurumu: 'acik', kosul: null,
    });
    expect(r.body.data[2]).toMatchObject({ id: 'X04', oyuncuDurumu: 'kilitli', kosul: 'Opens after the Test path closing campaign' });
    const tr = await request(app).get('/sk/train/dersler?yol=deneme-yolu').set('Authorization', tok).set('Accept-Language', 'tr-TR');
    expect(tr.body.data.map((d: { id: string; baslik: string }) => [d.id, d.baslik])).toEqual([['X01', 'Deneme dersi X01'], ['X02', 'Deneme dersi X02']]);
    expect((await request(app).get('/sk/train/dersler?yol=Kotu Yol').set('Authorization', tok)).status).toBe(400);
  });

  it('GET /dersler/:id: detay + kaynak izli sabitler; taslak/kalıpsız 404', async () => {
    const r = await request(app).get('/sk/train/dersler/X01').set('Authorization', tok);
    expect(r.status).toBe(200);
    expect(r.body.data).toMatchObject({ id: 'X01', nasilCalisir: ['Each fill pays a 0.1% fee.'], sabitler: { FEE: { deger: 0.001, kaynakIzi: 'UCT88WB1' } } });
    for (const id of ['X03', 'X05', 'YOK1']) {
      const y = await request(app).get(`/sk/train/dersler/${id}`).set('Authorization', tok);
      expect([y.status, y.body.code]).toEqual([404, 'LESSON_NOT_FOUND']);
    }
  });

  it('POST /dersler/:id/sefer 201 → 200 aynı sefer; ustalık kilitliyken 409 LESSON_LOCKED (koşul satırı); kapanış seferi bitince açılır', async () => {
    const a = await request(app).post('/sk/train/dersler/X01/sefer').set('Authorization', tok);
    const b = await request(app).post('/sk/train/dersler/X01/sefer').set('Authorization', tok);
    expect([a.status, b.status]).toEqual([201, 200]);
    expect(b.body.data.id).toBe(a.body.data.id);
    const k = await request(app).post('/sk/train/dersler/X04/sefer').set('Authorization', tok).set('Accept-Language', 'tr');
    expect(k.status).toBe(409);
    expect(k.body).toMatchObject({ code: 'LESSON_LOCKED', details: { kosul: 'Deneme yolu kapanış seferinden sonra açılır' } });
    await prisma.skTrainSefer.update({ where: { id: a.body.data.id }, data: { durum: 'IFLAS', bitti: new Date() } }); // kâr şartı yok: IFLAS da bitiş
    const l = await request(app).get('/sk/train/dersler').set('Authorization', tok);
    expect(l.body.data.find((d: { id: string }) => d.id === 'X04').oyuncuDurumu).toBe('acik');
    expect(l.body.data.find((d: { id: string }) => d.id === 'X01').oyuncuDurumu).toBe('bitti');
    expect((await request(app).post('/sk/train/dersler/X04/sefer').set('Authorization', tok)).status).toBe(201);
  });

  it('POST /sefer/:id/tur: MARKET_OFFLINE 409 (yaş ayrıntısı) · 201 · Idempotency-Key 200 · gövde 400 · başkasının seferi 404; GET /sefer/:id', async () => {
    const s = (await request(app).post('/sk/train/dersler/X06/sefer').set('Authorization', tok)).body.data;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: C(20).open, zamanMs: simdi - TAZE_MS - 1 };
    const off = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect([off.status, off.body.code, off.body.details]).toEqual([409, 'MARKET_OFFLINE', { yasMs: TAZE_MS + 1 }]);
    canliAt(20);
    const a = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'istemci-0001').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    const b = await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'istemci-0001').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } });
    expect([a.status, b.status, b.body.data.id]).toEqual([201, 200, a.body.data.id]);
    expect(a.body.data).toMatchObject({ sira: 1, durum: 'ACIK', sonuc: null, dolumlar: [{ yon: 'BUY', kaynak: 'canli-1s' }] });
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).send({ kalip: 'tp-sl-tur', karar: { esik: 'x' } })).body.code).toBe('INVALID_DECISION');
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok).set('Idempotency-Key', 'kisa').send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).status).toBe(400);
    expect((await request(app).post(`/sk/train/sefer/${s.id}/tur`).set('Authorization', tok2).send({ kalip: 'tp-sl-tur', karar: { esik: 0.002 } })).status).toBe(404);
    const g = await request(app).get(`/sk/train/sefer/${s.id}`).set('Authorization', tok);
    expect(g.status).toBe(200);
    expect(g.body.data).toMatchObject({ id: s.id, turlar: [{ id: a.body.data.id }], siradakiTur: new Date(C(20).closeTime + 1 + MUM_GECIKME_MS).toISOString() });
    expect(JSON.stringify(g.body)).not.toContain('_motor');
    expect((await request(app).get(`/sk/train/sefer/${s.id}`).set('Authorization', tok2)).status).toBe(404);
    const k = await request(app).post(`/sk/train/tur/${a.body.data.id}/karar`).set('Authorization', tok).send({ karar: {} });
    expect([k.status, k.body.code]).toEqual([400, 'INVALID_DECISION']);
  });
});

// ═══ K · kalıp kaydı + worker satırı ═══════════════════════════════════════

describe('K · kalıp kaydı (dizinden) + worker', () => {
  it('dizindeki her TrainKalibi dışa aktarımı kayda girer; kalıp olmayan yok sayılır; aynı kimlik iki dosyada → hata; dizin yoksa boş', () => {
    const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-kalip-'));
    const govde = (id: string) => `module.exports = { kalip: { id: '${id}', canliFiyatGerekir: false, dogrula() {}, ac() {}, ilerlet() {} }, yardimci: 1 };`;
    fs.writeFileSync(path.join(kok, 'a.js'), govde('bolge'));
    fs.writeFileSync(path.join(kok, 'b.js'), govde('likidite'));
    fs.writeFileSync(path.join(kok, 'not.test.js'), govde('cagri'));
    fs.writeFileSync(path.join(kok, 'tur.d.ts'), 'export {};');
    expect(kaliplariYukle(kok).map((k) => k.id).sort()).toEqual(['bolge', 'likidite']);
    fs.writeFileSync(path.join(kok, 'c.js'), govde('bolge'));
    expect(() => kaliplariYukle(kok)).toThrow(/iki kez kayıtlı: bolge/);
    expect(kaliplariYukle(path.join(kok, 'yok'))).toEqual([]);
  });

  it('run-worker Train worker\'ını başlatır; WS olayı `train:tur`', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'src/workers/run-worker.ts'), 'utf8');
    expect(kaynak).toMatch(/^import \{ startSkTrainWorker \} from '\.\/sk-train\.worker';/m);
    expect(kaynak).toMatch(/^ {2}startSkTrainWorker\(\);/m);
    expect(TRAIN_WS_OLAYI).toBe('train:tur');
  });
});
