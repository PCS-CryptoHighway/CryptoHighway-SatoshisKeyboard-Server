/**
 * S-P12-0 · izleme kaydı + motor (P12-PLAN-2026-11-06.md d1 E1 · E3 · K2 · K5 · K6 · kabul «S-P12-0»).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  S — saf `izlemeAdimi`: C-P12 vektörünün 20 gerçek izlemesi (gerçek aggTrades, `T > t1`) birebir · sınırlar
 *      (`T == t1` atlanır, aynı ms'de `a` sırası, canlı 1s kanıt değil, değmeyen → devam).
 *  B — bellek ikizi: `izlemeAc` yalnız KAPANDI geçişinde; izleme tek geçiş; izlemesiz kalıpta kayıt yok.
 *  D — DB motoru: KAPANDI + izleme AYNI işlemde (izleme yazılamazsa tur da kapanmaz) · K6 sayısal sütun kayıpsız ·
 *      tek geçiş (iki işleyici → bir çözüm, bir karne yazımı) · iki izleme aynı anda → son karne ikisini içerir ·
 *      çözüm yolu tur/sefer/ödül/seri kancalarına dokunmaz (K2).
 *  H — hat: izleme AYRI grup (2 sa geride izleme, açık turun kanıt isteğini geri çekmez; K5) · kayıt alınamazsa
 *      deneme tavanında `sonra = VOID`, tur ve sefer değişmez (S6).
 *  E — `kararAniKilitte` (E3): kapalıyken karar anı kilitten önceki saat (bugünkü yer), açıkken kilit içindeki saat.
 *  N — yapısal nöbet: izleme yolu `sonrasi` · `seferSonu` · `enIyiKarneyiYaz` · `odulYaz` çağırmaz.
 *
 * Test kalıbı = P12'nin S-P12-2 kalıbı DEĞİL; motorun izleme kancasını sınayan en küçük tp-sl ikizi (HAND kapanışı
 * istekten sonraki ilk işlemde). Fiyat/zaman yalnız C-P12 vektörünün gerçek kaydından.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { trainIcerigiOku, trainSemaJson, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import { izlemeAdimi } from '../../src/features/sk-train/izleme';
import { BellekTurMotoru, sayiSabiti, TrainHatasi, type CanliFiyat, type DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import {
  GERI_DOLUM_DENEME,
  MumHatti,
  ORNEK_DENEME_ARALIGI_MS,
  aggTradeOrnegi,
  canliOrnegi,
  type FiyatOrnegi,
  type IslemKaydiKaynagi,
} from '../../src/features/sk-train/mum.service';
import { TurServisi, type KayitliKalip, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.join(__dirname, '../..');

// ─── C-P12 vektörü (gerçek BTCUSDT aggTrades; `tests/sk/train/uretec/p12-vektor-uret.cjs`) ─────────

/** Kanıt satırı: `['a', T, p, a]` aggTrade (gerçek sıra) · `['m', t, o, h, l, c, v, T]` dokunmayan kapanmış 1m mum (vektör sıkıştırması). */
type Agg = [string, ...number[]];
interface VTur {
  ad: string;
  kip: string;
  giris: { zamanMs: number; fiyat: number };
  req: number;
  plan: { tp: number; sl: number };
  cikis: { res: string; dokunan: { a: number; p: number; T: number } };
  sonuc: { res: string; t1: number };
  izleme?: { sonra: 'TP' | 'SL' | 'VOID'; sonraMs: number; dokunan: { a: number; p: number; T: number } | null; kanit: Agg[] | null; kanitSayisi: number };
}
const VEKTOR = JSON.parse(fs.readFileSync(path.join(KOK, 'tests/sk/train/vektorler/p12.json'), 'utf-8')) as {
  turlar: VTur[];
  sinirlar: { izlemeVoid: { kaynakTur: string; kanit: Agg[]; beklenen: string } };
};
const IZLEMELI = VEKTOR.turlar.filter((t) => t.sonuc.res === 'HAND' && t.izleme);
/** Kanıtın işlemleri; `'m'` mumu atlanır ama önce seviyeye DEĞMEDİĞİ doğrulanır (sıkıştırma doğru mu). */
function islemler(k: Agg[], tp: number, sl: number): FiyatOrnegi[] {
  const out: FiyatOrnegi[] = [];
  for (const x of k) {
    if (x[0] === 'a') out.push(aggTradeOrnegi({ a: x[3], p: x[2], q: 0, T: x[1] })!);
    else if (x[0] === 'm') {
      const [, , , h, l] = x as number[] & [string, number, number, number, number];
      if (!(h! < tp && l! > sl)) throw new Error(`vektör: 'm' mumu seviyeye değiyor (${x[1]})`);
    } else throw new Error(`vektör: bilinmeyen kanıt satırı ${String(x[0])}`);
  }
  return out;
}
const dokunanIslem = (d: { a: number; p: number; T: number }): FiyatOrnegi => aggTradeOrnegi({ a: d.a, p: d.p, q: 0, T: d.T })!;
const tamKanitli = (t: VTur) => t.izleme!.kanit !== null;
const kanitOf = (t: VTur) => islemler(t.izleme!.kanit!, t.plan.tp, t.plan.sl);
const VSL = IZLEMELI.find((t) => t.izleme!.sonra === 'SL' && tamKanitli(t))!;
const VTP = IZLEMELI.find((t) => t.izleme!.sonra === 'TP' && tamKanitli(t))!;

describe('S · saf izlemeAdimi', () => {
  it('vakum: vektörde TP ve SL izlemeleri var; ikisinin tam kanıtı var', () => {
    expect(IZLEMELI.length).toBeGreaterThanOrEqual(20);
    expect(VSL).toBeDefined();
    expect(VTP).toBeDefined();
  });

  it.each(IZLEMELI.filter(tamKanitli).map((t) => [t.ad, t] as const))('%s: tam gerçek kanıtla yeniden oynatma birebir', (_ad, t) => {
    const z = t.izleme!;
    const k = kanitOf(t);
    expect(k.length).toBeGreaterThan(100);
    expect(izlemeAdimi({ tp: t.plan.tp, sl: t.plan.sl, t1Ms: t.sonuc.t1 }, k)).toEqual({ sonra: z.sonra, sonraMs: z.sonraMs });
  });

  it.each(IZLEMELI.map((t) => [t.ad, t] as const))('%s: dokunan gerçek işlem birebir (yön + an)', (_ad, t) => {
    const z = t.izleme!;
    expect(z.dokunan!.T).toBe(z.sonraMs);
    expect(izlemeAdimi({ tp: t.plan.tp, sl: t.plan.sl, t1Ms: t.sonuc.t1 }, [dokunanIslem(z.dokunan!)])).toEqual({ sonra: z.sonra, sonraMs: z.sonraMs });
  });

  it('sınır: T == t1 sayılmaz · aynı ms\'de aggTrade sırası · canlı 1s kanıt değil · değmeyen → devam', () => {
    const k = { tp: 100, sl: 90, t1Ms: 1_000 };
    expect(izlemeAdimi(k, [aggTradeOrnegi({ a: 1, p: 101, q: 0, T: 1_000 })!])).toBe('devam');
    // Aynı ms: kimlik sırası (dizi tersten verilse de) — önce SL'ye değen işlem.
    const ayni = [aggTradeOrnegi({ a: 8, p: 101, q: 0, T: 2_000 })!, aggTradeOrnegi({ a: 7, p: 89, q: 0, T: 2_000 })!];
    expect(izlemeAdimi(k, ayni)).toEqual({ sonra: 'SL', sonraMs: 2_000 });
    expect(izlemeAdimi(k, [canliOrnegi(3_000, 120)])).toBe('devam');
    expect(izlemeAdimi(k, [aggTradeOrnegi({ a: 9, p: 95, q: 0, T: 4_000 })!])).toBe('devam');
    // Seviyenin kendisi değer (p ≥ tp · p ≤ sl).
    expect(izlemeAdimi(k, [aggTradeOrnegi({ a: 10, p: 100, q: 0, T: 5_000 })!])).toEqual({ sonra: 'TP', sonraMs: 5_000 });
    expect(izlemeAdimi(k, [aggTradeOrnegi({ a: 11, p: 90, q: 0, T: 5_000 })!])).toEqual({ sonra: 'SL', sonraMs: 5_000 });
  });

  it('kesik kayıt (vektör `izlemeVoid`): değen dakika işlem kaydında yok → saf adım devam (VOID hattın kopuş kuralından, H)', () => {
    const v = VEKTOR.sinirlar.izlemeVoid;
    const t = VEKTOR.turlar.find((x) => x.ad === v.kaynakTur)!;
    expect(v.beklenen).toBe('VOID');
    // Değen dakika yalnız 1m mumla var (işlem kaydı yok) → sıra bilinemez; yalnız işlemler kanıttır.
    const degenMum = v.kanit.filter((x) => x[0] === 'm' && ((x[3] as number) >= t.plan.tp || (x[4] as number) <= t.plan.sl));
    expect(degenMum.length).toBeGreaterThanOrEqual(1);
    const yalnizIslem = v.kanit.filter((x) => x[0] === 'a').map((x) => aggTradeOrnegi({ a: x[3] as number, p: x[2] as number, q: 0, T: x[1] as number })!);
    expect(izlemeAdimi({ tp: t.plan.tp, sl: t.plan.sl, t1Ms: t.sonuc.t1 }, yalnizIslem)).toBe('devam');
  });
});

// ─── Test kalıbı: HAND kapanışı istekten sonraki ilk işlemde + izleme ─────────────────────────

type KKarar = { req: number; tp: number; sl: number };
type KDurum = { giris: number } & KKarar;
let karneYazimi = 0;
let kilitteBayrak = false;
let kararAnlari: number[] = [];
function izleKalibi(ayar: { izleme: boolean } = { izleme: true }): KayitliKalip {
  return {
    id: 'tp-sl-tur',
    canliFiyatGerekir: true,
    ornekKaynagi: 'islem',
    seferTanimi: (s: DersSabitleri) => ({ baslangicP1x: sayiSabiti(s, 'BAL'), hedefTur: sayiSabiti(s, 'N'), aralik: '1s', sembol: 'BTCUSDT' }),
    dogrula(_s, karar) {
      const k = karar as Partial<KKarar>;
      if (![k?.req, k?.tp, k?.sl].every((x) => typeof x === 'number')) throw new TrainHatasi('INVALID_DECISION', 'karar');
      return { req: k.req!, tp: k.tp!, sl: k.sl! } satisfies KKarar;
    },
    ac(_s, k: KKarar, canli) {
      return { durum: 'ACIK', sembol: canli!.sembol, aralik: '1s', dolumlar: [], durumVerisi: { giris: canli!.fiyat, ...k } satisfies KDurum };
    },
    ilerlet(_s, tur, girdi) {
      const d = tur.durumVerisi as KDurum;
      for (const o of girdi) {
        if ((o as FiyatOrnegi).ornek !== 'gecmis-aggTrades' || o.openTime <= d.req) continue;
        return {
          durum: 'KAPANDI', durumVerisi: d, dolumlar: [], netP1x: Math.round((o.close - d.giris) * 100),
          sonuc: { res: 'HAND', t1: o.openTime },
          ...(ayar.izleme ? { izlemeAc: { tp: d.tp, sl: d.sl, t1Ms: o.openTime } } : {}),
        };
      }
      return { durum: 'ACIK', dolumlar: [], durumVerisi: d };
    },
    kararVer(_s, tur, _k, _c, simdiMs) {
      kararAnlari.push(simdiMs);
      return { durum: tur.durum, dolumlar: [], durumVerisi: tur.durumVerisi };
    },
    izlemeDersi: () => true,
    kararAniKilitte: () => kilitteBayrak,
    karne: (_s, g) => {
      karneYazimi += 1;
      return { puan: null, izlemeler: (g.izlemeler ?? []).map((z) => ({ turSira: z.turSira, sonra: z.sonra, sonraMs: z.sonraMs, tp: z.tp, sl: z.sl })) };
    },
  };
}

describe('B · bellek ikizi', () => {
  const kur = (izleme: boolean) => {
    let saat = VSL.giris.zamanMs + 1_000;
    const m = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [izleKalibi({ izleme })] });
    const s = m.seferAc({ userId: 'u', dersId: 'X12', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 2, sabitler: {} });
    const canli: CanliFiyat = { sembol: 'BTCUSDT', fiyat: VSL.giris.fiyat, zamanMs: saat - 500 };
    const tur = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { req: VSL.req, tp: VSL.plan.tp, sl: VSL.plan.sl }, canli, idemKey: `b-${izleme}`, oyuncuKarari: true });
    saat = VSL.cikis.dokunan.T + 2_000;
    m.mumlariIsle(tur.id, [dokunanIslem(VSL.cikis.dokunan)]);
    return { m, tur, ileri: (ms: number) => void (saat = ms) };
  };

  it('izleme KAPANDI geçişinde açılır, tek geçişle çözülür; ikinci kanıt ve VOID no-op', () => {
    const { m, tur, ileri } = kur(true);
    expect(m.turlar.get(tur.id)!.durum).toBe('KAPANDI');
    const z0 = m.izlemeler.get(tur.id)!;
    expect(z0).toMatchObject({ durum: 'IZLENIYOR', t1Ms: VSL.sonuc.t1, tp: VSL.plan.tp, sl: VSL.plan.sl, sonra: null });
    ileri(VSL.izleme!.sonraMs + 5_000);
    const z = m.izlemeIsle(tur.id, kanitOf(VSL));
    expect(z).toMatchObject({ durum: VSL.izleme!.sonra, sonra: VSL.izleme!.sonra, sonraMs: VSL.izleme!.sonraMs });
    const once = { ...z };
    m.izlemeIsle(tur.id, [aggTradeOrnegi({ a: 1, p: 1e9, q: 0, T: VSL.izleme!.sonraMs + 1 })!]);
    m.izlemeVoidEt(tur.id);
    expect(m.izlemeler.get(tur.id)).toEqual(once);
    const s = m.seferler.get(tur.seferId)!;
    expect(s.bitenTur).toBe(1); // izleme seferi değiştirmez
  });

  it('izlemesiz kalıp (P01/P05/P11 eşi): kayıt doğmaz', () => {
    const { m } = kur(false);
    expect(m.izlemeler.size).toBe(0);
  });

  it('izlemeAc KAPANDI dışında reddedilir', () => {
    const k = izleKalibi();
    const bozuk: KayitliKalip = { ...k, ilerlet: (_s, tur) => ({ durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi, izlemeAc: { tp: 1, sl: 1, t1Ms: 1 } }) };
    let saat = VSL.giris.zamanMs + 1_000;
    const m = new BellekTurMotoru({ saat: () => saat, tazeMs: TAZE_MS, kaliplar: [bozuk] });
    const s = m.seferAc({ userId: 'u', dersId: 'X12', icerikSurumu: 1, baslangicP1x: 0, hedefTur: 2, sabitler: {} });
    const tur = m.turAc({ seferId: s.id, kalip: 'tp-sl-tur', karar: { req: 0, tp: 1, sl: 1 }, canli: { sembol: 'BTCUSDT', fiyat: 1, zamanMs: saat - 500 }, idemKey: 'bz', oyuncuKarari: true });
    saat += 10_000;
    expect(() => m.mumlariIsle(tur.id, [aggTradeOrnegi({ a: 1, p: 1, q: 0, T: saat - 5_000 })!])).toThrow(/izleme yalnız KAPANDI/);
  });
});

// ─── DB motoru ─────────────────────────────────────────────────────────────────────────────────

type Ders = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const SABITLER = { BAL: { deger: 0, kaynakIzi: 'BK69CW0G' }, N: { deger: 2, kaynakIzi: 'EPPPYHXV' } };
function ders(id: string, sabitler: Ders): Ders {
  const metin = (dil: 'en' | 'tr') => ({
    baslik: dil === 'en' ? `Test lesson ${id}` : `Deneme dersi ${id}`,
    vaat: dil === 'en' ? 'Watch test on BTC' : 'BTC üzerinde izleme denemesi',
    nasilCalisir: dil === 'en' ? ['Each fill pays a 0.1% fee.'] : ['Her dolum %0,1 ücret öder.'],
    sonucCumleleri: { kar: dil === 'en' ? 'Closed by hand.' : 'Elle kapandı.' },
  });
  return {
    id, kavramlar: ['T024'], tur: 'KARAR', kalip: 'tp-sl-tur', yol: null, durum: 'yayinda', durumTr: 'onayli', icerikSurumu: 1, sabitler,
    metin: { en: metin('en'), tr: metin('tr') }, sorular: [],
    telif: { skor: 0, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' }, pilotKaynagi: null,
  };
}
function icerikKur(dersler: Ders[]): TrainIcerigi {
  const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'sk-train-izleme-'));
  fs.mkdirSync(path.join(kok, 'dersler'));
  fs.writeFileSync(path.join(kok, 'sema.json'), JSON.stringify(trainSemaJson()));
  fs.writeFileSync(path.join(kok, 'index.json'), JSON.stringify({ surum: 1, yollar: [], ustalik: { onKosul: null, dersler: [] } }));
  for (const d of dersler) fs.writeFileSync(path.join(kok, 'dersler', `${String(d.id).toLowerCase()}.json`), JSON.stringify(d));
  return trainIcerigiOku(kok);
}
const ICERIK = icerikKur([ders('X12', SABITLER), ders('X13', { ...SABITLER, N: { deger: 1, kaynakIzi: 'EPPPYHXV' } })]);

const UID = 'sk_train_izleme_oyuncu_01';
let kalipYerine: KayitliKalip | null = null;
let simdi = 0;
let artanSaat: number[] | null = null;
let canliFiyat: CanliFiyat | null = null;
let islemKaydi: IslemKaydiKaynagi = { getir: async () => null };
const kancalar: string[] = [];
const yayinSayisi = { n: 0 };
const ortam = (): TurOrtami => ({
  db: prisma,
  saat: () => {
    if (!artanSaat) return simdi;
    simdi += 1;
    artanSaat.push(simdi);
    return simdi;
  },
  tazeMs: TAZE_MS,
  canli: { son: async () => canliFiyat },
  kaliplar: () => [kalipYerine ?? izleKalibi()],
  icerik: () => ICERIK,
  bildir: async () => void (yayinSayisi.n += 1),
  pushIptal: async () => undefined,
  yayinla: async () => void (yayinSayisi.n += 1),
  kancalar: {
    kaynak: 'test',
    turKapanisi: async (id) => void kancalar.push(`turKapanisi:${id}`),
    seferSonu: async (id) => void kancalar.push(`seferSonu:${id}`),
  },
  islemKaydi: { getir: (...a) => islemKaydi.getir(...a) },
});
const svc = new TurServisi(ortam());
const bosKaynak = { getir: async () => [] as Mum[] };

/** Vektör turunu DB'de aç ve gerçek dokunan işlemle HAND kapat; tur + izleme satırı. */
async function kapat(v: VTur, seferId?: string) {
  simdi = v.giris.zamanMs + 1_000;
  canliFiyat = { sembol: 'BTCUSDT', fiyat: v.giris.fiyat, zamanMs: simdi - 500 };
  const sid = seferId ?? (await svc.seferAc(UID, 'X12', 'en')).sefer.id;
  const { tur } = await svc.turAc(UID, sid, { kalip: 'tp-sl-tur', karar: { req: v.req, tp: v.plan.tp, sl: v.plan.sl } });
  simdi = v.cikis.dokunan.T + 2_000;
  await svc.mumlariIsle(tur.id, [dokunanIslem(v.cikis.dokunan)], new Date(simdi));
  return { seferId: sid, turId: tur.id };
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
}, 60_000);
afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});
beforeEach(async () => {
  await resetDatabase();
  await prisma.user.create({
    data: { id: UID, username: 'trizleme_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  karneYazimi = 0;
  kilitteBayrak = false;
  kararAnlari = [];
  artanSaat = null;
  kancalar.length = 0;
  yayinSayisi.n = 0;
  islemKaydi = { getir: async () => null };
  kalipYerine = null;
}, 60_000);

describe('D · DB motoru', () => {
  it('KAPANDI ile izleme satırı aynı işlemde; sayısal sütunlar kayıpsız (K6)', async () => {
    const { turId } = await kapat(VSL);
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } });
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId } });
    expect(t.durum).toBe('KAPANDI');
    expect(z.durum).toBe('IZLENIYOR');
    expect(z.tp.toNumber()).toBe(VSL.plan.tp); // 14+ anlamlı hane: Json olsaydı kırpılırdı
    expect(z.sl.toNumber()).toBe(VSL.plan.sl);
    expect(Number(z.t1Ms)).toBe(VSL.sonuc.t1);
    expect(Number(z.sonIslenenMs)).toBe(VSL.sonuc.t1);
    expect(z).toMatchObject({ userId: UID, seferId: t.seferId, sembol: 'BTCUSDT', sonra: null, sonraMs: null });
  });

  it('izleme yazılamazsa tur da kapanmaz (işlem geri alınır)', async () => {
    simdi = VSL.giris.zamanMs + 1_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: VSL.giris.fiyat, zamanMs: simdi - 500 };
    const { sefer } = await svc.seferAc(UID, 'X12', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { req: VSL.req, tp: VSL.plan.tp, sl: VSL.plan.sl } });
    // Aynı `turId` ile önceden satır: tekil kısıt izlemenin yazımını düşürür.
    await prisma.skTrainIzleme.create({ data: { turId: tur.id, userId: UID, seferId: sefer.id, sembol: 'BTCUSDT', tp: 1, sl: 1, t1Ms: 0n, sonIslenenMs: 0n } });
    simdi = VSL.cikis.dokunan.T + 2_000;
    await expect(svc.mumlariIsle(tur.id, [dokunanIslem(VSL.cikis.dokunan)], new Date(simdi))).rejects.toThrow();
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: sefer.id } });
    expect(t.durum).toBe('ACIK');
    expect(s.bitenTur).toBe(0);
  });

  it('izlemeAc KAPANDI geçişi dışında reddedilir; işlem geri alınır (tur ACIK, izleme yok)', async () => {
    const k = izleKalibi();
    kalipYerine = { ...k, ilerlet: (_s, tur) => ({ durum: 'ACIK', dolumlar: [], durumVerisi: tur.durumVerisi, izlemeAc: { tp: 1, sl: 1, t1Ms: 1 } }) };
    simdi = VSL.giris.zamanMs + 1_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: VSL.giris.fiyat, zamanMs: simdi - 500 };
    const { sefer } = await svc.seferAc(UID, 'X12', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { req: VSL.req, tp: VSL.plan.tp, sl: VSL.plan.sl } });
    simdi = VSL.cikis.dokunan.T + 2_000;
    await expect(svc.mumlariIsle(tur.id, [dokunanIslem(VSL.cikis.dokunan)], new Date(simdi))).rejects.toThrow(/izleme yalnız KAPANDI/);
    expect((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).durum).toBe('ACIK');
    expect(await prisma.skTrainIzleme.count()).toBe(0);
  });

  it('tek geçiş: aynı kanıtla iki işleyici → bir çözüm, BITTI seferde bir karne yeniden yazımı; kanca/yayın yok (K2)', async () => {
    simdi = VSL.giris.zamanMs + 1_000;
    const tekTurluk = (await svc.seferAc(UID, 'X13', 'en')).sefer.id; // N = 1 → bu tur seferi bitirir
    const { seferId, turId } = await kapat(VSL, tekTurluk);
    const s0 = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId } });
    expect(s0.durum).toBe('BITTI');
    const karne0 = karneYazimi;
    const kanca0 = [...kancalar];
    const yayin0 = yayinSayisi.n;
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId } });
    simdi = VSL.izleme!.sonraMs + 5_000;
    const kanit = kanitOf(VSL);
    await Promise.all([svc.izlemeIsle(z.id, kanit, new Date(simdi)), svc.izlemeIsle(z.id, kanit, new Date(simdi))]);
    const z2 = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { id: z.id } });
    expect(z2).toMatchObject({ durum: VSL.izleme!.sonra, sonra: VSL.izleme!.sonra });
    expect(Number(z2.sonraMs)).toBe(VSL.izleme!.sonraMs);
    expect(karneYazimi - karne0).toBe(1);
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId } });
    expect((s.karneJson as { izlemeler: { sonra: string }[] }).izlemeler).toEqual([expect.objectContaining({ turSira: 1, sonra: VSL.izleme!.sonra, sonraMs: VSL.izleme!.sonraMs })]);
    // Tur ve sefer değişmedi; ödül/seri/push kancası ve WS yayını yok.
    expect({ durum: s.durum, bitenTur: s.bitenTur, bakiyeP1x: s.bakiyeP1x, bitti: s.bitti }).toEqual({ durum: s0.durum, bitenTur: s0.bitenTur, bakiyeP1x: s0.bakiyeP1x, bitti: s0.bitti });
    expect(kancalar).toEqual(kanca0);
    expect(yayinSayisi.n).toBe(yayin0);
  });

  it('iki izleme aynı seferde aynı anda çözülür → son karne ikisini de içerir', async () => {
    const a = await kapat(VSL);
    const b = await kapat(VTP, a.seferId);
    const s0 = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: a.seferId } });
    expect(s0.durum).toBe('BITTI'); // N = 2
    const za = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: a.turId } });
    const zb = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: b.turId } });
    simdi = Math.max(VSL.izleme!.sonraMs, VTP.izleme!.sonraMs) + 5_000;
    await Promise.all([
      svc.izlemeIsle(za.id, kanitOf(VSL), new Date(simdi)),
      svc.izlemeIsle(zb.id, kanitOf(VTP), new Date(simdi)),
    ]);
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: a.seferId } });
    const izl = (s.karneJson as { izlemeler: { turSira: number; sonra: string | null }[] }).izlemeler;
    expect(izl.map((x) => [x.turSira, x.sonra])).toEqual([[1, VSL.izleme!.sonra], [2, VTP.izleme!.sonra]]);
  });

  it('çözüm sefer kilidini bekler: kilit başkasındayken tamamlanmaz, kilit bırakılınca çözülür (yarışsız)', async () => {
    const { seferId, turId } = await kapat(VSL);
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId } });
    let birak!: () => void;
    const bekle = new Promise<void>((r) => (birak = r));
    let kilitte!: () => void;
    const kilitAlindi = new Promise<void>((r) => (kilitte = r));
    const tutucu = prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "SkTrainSefer" WHERE "id" = ${seferId} FOR UPDATE`;
        kilitte();
        await bekle;
      },
      { timeout: 20_000 },
    );
    await kilitAlindi;
    simdi = VSL.izleme!.sonraMs + 5_000;
    let bitti = false;
    const is = svc.izlemeIsle(z.id, kanitOf(VSL), new Date(simdi)).then(() => void (bitti = true));
    await new Promise((r) => setTimeout(r, 750));
    expect(bitti).toBe(false);
    expect((await prisma.skTrainIzleme.findUniqueOrThrow({ where: { id: z.id } })).durum).toBe('IZLENIYOR');
    birak();
    await tutucu;
    await is;
    expect(bitti).toBe(true);
    expect((await prisma.skTrainIzleme.findUniqueOrThrow({ where: { id: z.id } })).durum).toBe(VSL.izleme!.sonra);
  });

  it('sefer sürerken çözüm karne yazmaz (karne yalnız biten seferde; açık karne GET yolundan)', async () => {
    const { turId } = await kapat(VSL); // N = 2 → sefer ACIK
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId } });
    const k0 = karneYazimi;
    simdi = VSL.izleme!.sonraMs + 5_000;
    await svc.izlemeIsle(z.id, kanitOf(VSL), new Date(simdi));
    expect(karneYazimi).toBe(k0);
    expect((await prisma.skTrainIzleme.findUniqueOrThrow({ where: { id: z.id } })).sonra).toBe(VSL.izleme!.sonra);
  });
});

describe('H · hat', () => {
  it('ayrı grup (K5): 2 sa geride izleme, aynı sembolün açık turunun kanıt isteğini geri çekmez', async () => {
    const a = await kapat(VSL); // izleme imleci t1
    const t1 = VSL.sonuc.t1;
    simdi = t1 + 2 * 3_600_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: VSL.giris.fiyat, zamanMs: simdi - 500 };
    const { tur } = await svc.turAc(UID, a.seferId, { kalip: 'tp-sl-tur', karar: { req: simdi + 3_600_000, tp: 1e9, sl: 1 } });
    const istekler: Array<[number, number]> = [];
    islemKaydi = { getir: async (_s, bas, son) => (istekler.push([bas, son]), { ornekler: [], tamamMs: son, sayfa: 1 }) };
    const hat = new MumHatti(svc, bosKaynak, { islemKaydi });
    simdi += TAZE_MS + 2_000;
    await hat.tikle(new Date(simdi));
    expect(istekler.some(([bas]) => bas === t1 + 1)).toBe(true); // izleme grubu
    const turIstegi = istekler.find(([bas]) => bas > t1 + 3_600_000);
    expect(turIstegi).toBeDefined(); // tur grubu kendi imlecinden; birleşik olsaydı tek istek t1+1'den başlardı
    expect(istekler).toHaveLength(2);
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: a.turId } });
    expect(Number(z.sonIslenenMs)).toBeGreaterThan(t1 + 3_600_000); // izleme de kanıtla ilerledi
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } });
    expect(t.durum).toBe('ACIK');
  });

  it('kopuş (S6): işlem kaydı alınamaz → deneme tavanında sonra = VOID; tur ve sefer değişmez, karne kancası yok', async () => {
    const a = await kapat(VSL);
    const t0 = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.turId } });
    const s0 = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: a.seferId } });
    islemKaydi = { getir: async () => null };
    const hat = new MumHatti(svc, bosKaynak, { islemKaydi });
    simdi = VSL.sonuc.t1 + TAZE_MS + 2_000;
    for (let i = 0; i < GERI_DOLUM_DENEME; i++) {
      await hat.tikle(new Date(simdi));
      simdi += ORNEK_DENEME_ARALIGI_MS + 1;
    }
    const z = await prisma.skTrainIzleme.findUniqueOrThrow({ where: { turId: a.turId } });
    expect(z).toMatchObject({ durum: 'VOID', sonra: 'VOID' });
    const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: a.turId } });
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: a.seferId } });
    expect({ durum: t.durum, netP1x: t.netP1x }).toEqual({ durum: t0.durum, netP1x: t0.netP1x });
    expect({ durum: s.durum, bitenTur: s.bitenTur }).toEqual({ durum: s0.durum, bitenTur: s0.bitenTur });
  });
});

describe('E · kararAniKilitte (E3)', () => {
  async function karar(bayrak: boolean) {
    simdi = VSL.giris.zamanMs + 1_000;
    canliFiyat = { sembol: 'BTCUSDT', fiyat: VSL.giris.fiyat, zamanMs: simdi - 500 };
    const { sefer } = await svc.seferAc(UID, 'X12', 'en');
    const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'tp-sl-tur', karar: { req: simdi + 3_600_000, tp: 1e9, sl: 1 } });
    kilitteBayrak = bayrak;
    artanSaat = [];
    await svc.kararVer(UID, tur.id, { karar: { islem: 'kapat' } });
    const saatler = artanSaat;
    artanSaat = null;
    return { saatler, an: kararAnlari[kararAnlari.length - 1]! };
  }

  it('kapalı: karar anı kilitten ÖNCEKİ saat (bugünkü yer, diff 0)', async () => {
    const { saatler, an } = await karar(false);
    expect(an).toBe(saatler[0]);
  });

  it('açık: karar anı kilit ALINDIKTAN sonraki saat', async () => {
    const { saatler, an } = await karar(true);
    expect(saatler.length).toBeGreaterThanOrEqual(2);
    expect(an).toBe(saatler[1]);
    expect(an).toBeGreaterThan(saatler[0]!);
  });
});

describe('N · yapısal nöbet (K2)', () => {
  it('izleme yolu ödül/seri/push kancalarını çağırmaz', () => {
    const kaynak = fs.readFileSync(path.join(KOK, 'src/features/sk-train/tur.service.ts'), 'utf-8');
    const bas = kaynak.indexOf('async izlemeIsle(');
    const son = kaynak.indexOf('async mumlariIsle(');
    expect(bas).toBeGreaterThan(0);
    expect(son).toBeGreaterThan(bas);
    const govde = kaynak
      .slice(bas, son)
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\*|\/\*\*)/.test(l))
      .join('\n');
    expect(govde).toMatch(/karneYaz\(/);
    for (const yasak of ['sonrasi(', 'seferSonu(', 'enIyiKarneyiYaz', 'odulYaz', 'turKapanisi', 'pushIptal', 'yayinla']) expect(govde).not.toContain(yasak);
  });
});
