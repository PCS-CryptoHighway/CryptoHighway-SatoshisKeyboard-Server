/**
 * TRAIN · 4c S-P04-SURE (2026-11-02) — yarım kalan P04 turu: son çizimden 7 gün tek dönüş zili, 14 gün SURESI_DOLDU.
 * Plan `P04-SURE-TASLAK-2026-11-02.md` (karar P09-PLAN :424, KARAR 16; kural P09 d1 ile aynı, ortak çekirdek
 * `kalip/sure.tavani.ts` — P09 bayt bayt aynı: `sk-train-sure` değişmeden yeşil).
 *
 *  S — saf: sabitler (p04.json, kaynak izi SZGMA4E6) · `bolgeSureDurumu` sınırları / çapa son ÇİZİM / `wait`·`eval`de null ·
 *      kanca (zil kapanıştan önce; `bolge:*` olayları) · karne sebep satırı · `sureSonucu` = KAPANDI sonucu biçimi
 *  D — DB, gerçek P04 vektörü (`kirildi-destek`), gerçek `bildir` + gerçek `ilerleme.service`:
 *      bayrak kapalıyken yazım 0 · 7. gün tek satır · 14. gün tur + sefer SURESI_DOLDU, ödülsüz · **karne bölgeyi
 *      taşır** (P04 karnesi turun SONUCUNDAN okur — KARAR 10) · tek kapanış zili · yeni sefer hemen (KARAR 139 yok) ·
 *      ders koşulu (KARAR 48, ROZET_SEFER = 5) SURESI_DOLDU'yu saymaz · sabitlerden önce açılmış tur da kapanır
 */
import fs from 'fs';
import path from 'path';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { bildir } from '../../src/features/sk-train/bildirim';
import { trainIcerigiOku } from '../../src/features/sk-train/icerik.yukleyici';
import { seferSonu, trainIlerleme } from '../../src/features/sk-train/ilerleme.service';
import type { CanliFiyat, DersSabitleri } from '../../src/features/sk-train/kalip.arayuz';
import { trainKalipKaydi } from '../../src/features/sk-train/kalip.kayit';
import { bolgeSureDurumu, bolgeSureSabitleri, bolgeTurKarnesi, type Bolge } from '../../src/features/sk-train/kalip/bolge';
import { MUM_GECIKME_MS, MumHatti, type MumKaynagi } from '../../src/features/sk-train/mum.service';
import { IlerlemeDtoSemasi, SeferDtoSemasi } from '../../src/features/sk-train/train.schema';
import { SK_TRAIN_SURE_TAVANI_BAYRAGI, TurServisi, motorOku, type TurOrtami } from '../../src/features/sk-train/tur.service';
import { resetDatabase } from '../utils/resetDatabase';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Herhangi = any;
const KOK = path.join(__dirname, '../..');
const oku = (f: string): Herhangi => JSON.parse(fs.readFileSync(path.join(KOK, f), 'utf8'));
const mum = (r: (number | string)[]): Mum => ({ openTime: +r[0]!, open: +r[1]!, high: +r[2]!, low: +r[3]!, close: +r[4]!, volume: r.length > 6 ? +r[5]! : 0, closeTime: +r[r.length - 1]! });
const V4 = oku('tests/sk/train/vektorler/p04.json');
const S: DersSabitleri = oku('src/content/sk/train/dersler/p04.json').sabitler;
const T = bolgeSureSabitleri(S);
const M1: Mum[] = V4.mumlar1m.map(mum);
const M5: Mum[] = V4.mumlar5m.map(mum);
const GUN = 86_400_000;
const DK = 60_000;
const bolgeEki = trainKalipKaydi().find((k) => k.id === 'bolge')!;
const bolge = (ek: Partial<Bolge>): Bolge => ({ id: 'b', n: 1, round: 1, y0: 100, y1: 110, side: 'S', atr: 10, lockT: 1_000_000, lockP: 120, wAtr: 1, dAtr: 1, turns: 0, st: 'broken', resT: 1_000_000 + 3_600_000, ...ek }) as Bolge;

// ═══ S · saf ══════════════════════════════════════════════════════════════════

describe('S · P04 süre sabitleri · kural · kanca · karne · sonuç (saf)', () => {
  it('sabitler p04.json\'da kaynak izli (SZGMA4E6): 7 gün · 14 gün; `bolgeSabitleri` bunları istemez', () => {
    expect([T.IDLE_BELL_MS / GUN, T.IDLE_CLOSE_MS / GUN]).toEqual([7, 14]);
    expect([S.IDLE_BELL_MS!.kaynakIzi, S.IDLE_CLOSE_MS!.kaynakIzi]).toEqual(['SZGMA4E6', 'SZGMA4E6']);
    const { IDLE_CLOSE_MS: _c, ...eksik } = S;
    expect(() => bolgeSureSabitleri(eksik)).toThrow();
  });
  it('bolgeSureDurumu: sınırlar −1 ms / tam an; çapa son ÇİZİM (resT değil, ilk çizim değil); wait/eval varken ve bölgesiz turda null', () => {
    const z = bolge({});
    const d = (ms: number, zs: Bolge[] = [z]) => bolgeSureDurumu(T, zs, z.lockT + ms);
    expect([d(T.IDLE_BELL_MS - 1)!.hatirlat, d(T.IDLE_BELL_MS)!.hatirlat, d(T.IDLE_CLOSE_MS - 1)!.kapat, d(T.IDLE_CLOSE_MS)!.kapat]).toEqual([false, true, false, true]);
    const iki = [z, bolge({ id: 'c', n: 2, lockT: z.lockT + GUN, st: 'held' })];
    expect(d(T.IDLE_CLOSE_MS, iki)).toEqual({ sonKilitMs: z.lockT + GUN, adet: 2, hatirlat: true, kapat: false });
    for (const st of ['wait', 'eval'] as const) expect(d(30 * GUN, [z, bolge({ id: 'a', st })])).toBeNull();
    expect(bolgeSureDurumu(T, [], 30 * GUN)).toBeNull();
    for (const st of ['held', 'flat', 'expired', 'void'] as const) expect(d(T.IDLE_CLOSE_MS, [bolge({ st })])!.kapat).toBe(true);
  });
  it('sureTavani: 7–14 gün yalnız dönüş zili (`bolge:hatirlat:<son çizim>`), 14. günde yalnız kapanış (`bolge:sureDoldu`)', () => {
    const z = bolge({});
    const k = (ms: number) => bolgeEki.sureTavani!(S, { bolgeler: [z] }, z.lockT + ms);
    expect(k(T.IDLE_BELL_MS - 1)).toBeNull();
    expect(k(T.IDLE_BELL_MS)).toEqual({
      kapanis: null,
      zil: {
        olay: `bolge:hatirlat:${z.lockT}`, anMs: z.lockT + T.IDLE_BELL_MS, veri: { adet: '1', sonKilitMs: String(z.lockT) },
        cumle: { anahtar: 'train:p04.sure.hatirlat', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 7, ondalik: 0 } } },
      },
    });
    const son = k(T.IDLE_CLOSE_MS)!;
    expect(son.zil).toBeNull();
    expect(son.kapanis).toMatchObject({ olay: 'bolge:sureDoldu', cumle: { anahtar: 'train:p04.sure.kapandi', degerler: { p1: { deger: 1 }, p2: { deger: 14 } } } });
  });
  it('sureSonucu = KAPANDI sonucunun biçimi (tur karnesi + bolgeKayitlari); karne SURESI_DOLDU\'da sebep satırı, öteki seferlerde yok', () => {
    const zs = [bolge({})];
    expect(bolgeEki.sureSonucu!(S, { bolgeler: zs })).toEqual({ ...bolgeTurKarnesi(zs), bolgeKayitlari: zs });
    const tur = { durum: 'SURESI_DOLDU', oyuncuKarari: true, netP1x: 0, ucretP1x: 0, sonuc: { ...bolgeTurKarnesi(zs), bolgeKayitlari: zs }, kararAniMs: null } as Herhangi;
    const g = (durum: string) => bolgeEki.karne!(S, { dersId: 'P04', durum, baslangicP1x: 0, turlar: [tur], dersTurlari: [tur] } as Herhangi) as Herhangi;
    expect(g('SURESI_DOLDU').tur).toMatchObject({
      cizilen: 1, bolgeler: [{ st: 'broken' }],
      sureSatiri: { anahtar: 'train:p04.sure.kapandi', degerler: { p1: { tur: 'sayi', deger: 1, ondalik: 0 }, p2: { tur: 'sayi', deger: 14, ondalik: 0 } } },
    });
    expect(g('BITTI').tur).not.toHaveProperty('sureSatiri');
    expect(bolgeEki.kosulTuttu!(S, [], { bitenSefer: 5 })).toBe(true); // KARAR 48: 5. BITTI|IFLAS'ta tutar
    expect(bolgeEki.kosulTuttu!(S, [], { bitenSefer: 4 })).toBe(false);
  });
});

// ═══ D · DB ═══════════════════════════════════════════════════════════════════

const UID = 'sk_train_sure_p04_oyuncu_01';
const ICERIK = trainIcerigiOku();
let simdi = 0;
let canli: CanliFiyat | null = null;
let bayrakAcik = false;
const kapanislar: string[] = [];
const seferSonlari: Array<{ sc: { kosulTuttu?: boolean }; sonuc: unknown }> = [];
const kaynak: MumKaynagi = {
  async getir(_s, aralik, bas, limit) {
    const dizi = aralik === '1m' ? M1 : aralik === '5m' ? M5 : [];
    return dizi.filter((m) => m.openTime >= bas && m.closeTime < simdi).slice(0, limit);
  },
};
function kur() {
  const ortam: TurOrtami = {
    db: prisma,
    saat: () => simdi,
    tazeMs: TAZE_MS,
    canli: { son: async () => canli },
    kaliplar: trainKalipKaydi,
    icerik: () => ICERIK,
    bildir: (b, an) => bildir(b, an, { tercih: async () => true, cihazlar: async () => [{ id: 'cihaz-sure-p04', locale: 'en-US', timezone: 'Etc/UTC' }] }),
    pushIptal: async () => undefined,
    yayinla: async () => undefined,
    kancalar: {
      kaynak: 'test',
      turKapanisi: async (id: string) => void kapanislar.push(id),
      seferSonu: async (id: string, sc: { kosulTuttu?: boolean }) => void seferSonlari.push({ sc, sonuc: await seferSonu(id, sc, ICERIK) }),
    },
    islemKaydi: { getir: async () => null },
    mumlar: kaynak,
    derinlik: async () => ({ durum: 'OFFLINE', sebep: 'BAG' }),
    uyu: async (ms) => void (simdi += ms),
    rastgele: () => 0.5,
    bayrak: async (k: string) => k === SK_TRAIN_SURE_TAVANI_BAYRAGI && bayrakAcik,
  };
  const svc = new TurServisi(ortam);
  return { svc, hat: new MumHatti(svc, kaynak) };
}
const cizim = V4.cizimler.find((x: Herhangi) => x.id === 'kirildi-destek');
const tik = async (hat: MumHatti, ms: number) => {
  simdi = ms;
  await hat.tikle(new Date(ms));
};
/** `kirildi-destek` çiz (gerçek kilit anı `sk-train-541` ile aynı), kırılana dek dakika dakika yürü → tur uyur. */
async function bolgeUyusun(hat: MumHatti, svc: TurServisi) {
  simdi = Math.max(cizim.kilitMs, Math.floor(cizim.kilitMs / 300_000) * 300_000 + MUM_GECIKME_MS);
  canli = { sembol: 'BTCUSDT', fiyat: cizim.kilitFiyat, zamanMs: simdi };
  const { sefer } = await svc.seferAc(UID, 'P04', 'en');
  const { tur } = await svc.turAc(UID, sefer.id, { kalip: 'bolge', karar: { cizim: cizim.cizim } }, 'z-1');
  for (let t = Math.ceil(simdi / DK) * DK + 6_000; t <= cizim.beklenen.son.resT + 11 * DK; t += 10 * DK) await tik(hat, t);
  const zs = (motorOku((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: tur.id } })).sonucJson).durumVerisi as Herhangi).bolgeler as Bolge[];
  expect(zs.map((z) => z.st)).toEqual([cizim.beklenen.son.st]);
  return { seferId: sefer.id, turId: tur.id, lockT: zs[0]!.lockT };
}
const durumlar = async (turId: string) => {
  const t = await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId }, include: { sefer: true } });
  return { tur: t.durum, sefer: t.sefer.durum, kapatan: t.kapatan, bitenTur: t.sefer.bitenTur };
};
const ziller = async () => (await prisma.notificationDelivery.findMany({ where: { userId: UID }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })).filter((z) => /:bolge:(hatirlat|sureDoldu)/.test(z.dedupeKey ?? ''));
const xmin = async (id: string) => (await prisma.$queryRaw<{ x: string }[]>`SELECT xmin::text AS x FROM "SkTrainTur" WHERE id = ${id}`)[0]!.x;
/** KARAR 48 sayımı için önceki bitmiş P04 seferleri (durum satırı; oyuncu geçmişi fikstürü). */
async function bitmisSeferler(n: number) {
  simdi = cizim.kilitMs - GUN;
  canli = { sembol: 'BTCUSDT', fiyat: cizim.kilitFiyat, zamanMs: simdi };
  for (let i = 0; i < n; i++) {
    const { sefer } = await kur().svc.seferAc(UID, 'P04', 'en');
    await prisma.skTrainSefer.update({ where: { id: sefer.id }, data: { durum: 'BITTI', bitti: new Date(cizim.kilitMs - (i + 1) * GUN) } });
  }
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
    data: { id: UID, username: 'trsurep4_01', email: null, isGuest: true, identities: { anonymous: [UID] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  kapanislar.length = 0;
  seferSonlari.length = 0;
  bayrakAcik = false;
}, 60_000);

describe('D · P04 DB uçtan uca (gerçek mumlar, gerçek bildir, gerçek ilerleme.service)', () => {
  it('bayrak kapalı: 15. günde yazım 0, zil 0, tur/sefer ACIK', async () => {
    const { svc, hat } = kur();
    const { turId, lockT } = await bolgeUyusun(hat, svc);
    const x0 = await xmin(turId);
    await tik(hat, lockT + 8 * GUN);
    await tik(hat, lockT + 15 * GUN);
    expect([(await ziller()).length, await xmin(turId), await durumlar(turId)]).toEqual([0, x0, { tur: 'ACIK', sefer: 'ACIK', kapatan: null, bitenTur: 0 }]);
  }, 180_000);

  it('7. gün tek zil (tekrar + yeniden başlatma) · 14. gün SURESI_DOLDU ödülsüz · karne BÖLGEYİ taşır · tek kapanış zili · yeni sefer hemen', async () => {
    bayrakAcik = true;
    const { svc, hat } = kur();
    const { seferId, turId, lockT } = await bolgeUyusun(hat, svc);
    await tik(hat, lockT + T.IDLE_BELL_MS - DK);
    expect(await ziller()).toHaveLength(0);
    await tik(hat, lockT + T.IDLE_BELL_MS + 1_000);
    await tik(hat, lockT + T.IDLE_BELL_MS + 61_000);
    await kur().hat.tikle(new Date(lockT + T.IDLE_BELL_MS + 120_000)); // yeniden başlatma
    expect((await ziller()).map((z) => [z.dedupeKey, z.body, z.deviceTokenId])).toEqual([
      [`train:${UID}:tur:${turId}:bolge:hatirlat:${lockT}`, 'Zones drawn: 1/3. Draw a new zone, or this round closes in 7 days with no streak.', null],
    ]);
    await tik(hat, lockT + T.IDLE_CLOSE_MS - 1_000);
    expect((await durumlar(turId)).tur).toBe('ACIK');
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect(await durumlar(turId)).toEqual({ tur: 'SURESI_DOLDU', sefer: 'SURESI_DOLDU', kapatan: 'SUNUCU', bitenTur: 0 });
    expect([kapanislar, seferSonlari.map((x) => x.sonuc)]).toEqual([[], [{ sayildi: false }]]);
    expect(await prisma.skTrainIlerleme.findMany({ where: { userId: UID } })).toEqual([]);
    expect(JSON.stringify(IlerlemeDtoSemasi.parse(await trainIlerleme(UID)))).toContain('"durum":"SURESI_DOLDU"');
    // KARAR 10: oyuncunun gerçek bölgesi karnede (P04 karnesi turun SONUCUNDAN okur) + sunucunun sebep satırı
    const s = await prisma.skTrainSefer.findUniqueOrThrow({ where: { id: seferId } });
    expect((s.karneJson as Herhangi).tur).toMatchObject({ cizilen: 1, bolgeler: [{ st: cizim.beklenen.son.st }], sureSatiri: { anahtar: 'train:p04.sure.kapandi' } });
    const sonuc = (await prisma.skTrainTur.findUniqueOrThrow({ where: { id: turId } })).sonucJson as Herhangi;
    expect([sonuc.bolgeKayitlari?.length, sonuc.suresiDoldu]).toEqual([1, { olay: 'bolge:sureDoldu' }]);
    expect((await ziller()).map((z) => [z.dedupeKey, z.body])).toEqual([
      [`train:${UID}:tur:${turId}:bolge:hatirlat:${lockT}`, 'Zones drawn: 1/3. Draw a new zone, or this round closes in 7 days with no streak.'],
      [`train:${UID}:tur:${turId}:bolge:sureDoldu`, 'Round closed with 1/3 zones: no new zone for 14 days. No streak.'],
    ]);
    const dto = SeferDtoSemasi.parse(await svc.sefer(UID, seferId));
    expect([dto.durum, dto.turlar.map((t) => t.durum)]).toEqual(['SURESI_DOLDU', ['SURESI_DOLDU']]);
    canli = { sembol: 'BTCUSDT', fiyat: cizim.kilitFiyat, zamanMs: simdi };
    expect((await svc.seferAc(UID, 'P04', 'en')).yeni).toBe(true); // KARAR 139 beklemesi P04'te yok
  }, 240_000);

  it('ders koşulu (KARAR 48, ROZET_SEFER = 5): 5 bitmiş seferden sonra süresi dolan sefer koşulu TUTMAZ; BITTI|IFLAS sayımı 5 kalır (SURESI_DOLDU girmez)', async () => {
    bayrakAcik = true;
    await bitmisSeferler(5);
    const { svc, hat } = kur();
    const { turId, lockT } = await bolgeUyusun(hat, svc);
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect((await durumlar(turId)).sefer).toBe('SURESI_DOLDU');
    expect(seferSonlari).toEqual([{ sc: { kosulTuttu: false }, sonuc: { sayildi: false } }]); // bitenSefer 5 = ROZET_SEFER ama sayılmaz
    expect(await prisma.skTrainSefer.count({ where: { userId: UID, dersId: 'P04', durum: { in: ['BITTI', 'IFLAS'] } } })).toBe(5); // SURESI_DOLDU sayıma girmez
  }, 240_000);

  it('sabitlerden ÖNCE açılmış P04 turu (kopyasında IDLE_* yok) dersin güncel sabitiyle 14. günde kapanır', async () => {
    bayrakAcik = true;
    const { svc, hat } = kur();
    const { turId, lockT } = await bolgeUyusun(hat, svc);
    await prisma.$executeRaw`UPDATE "SkTrainTur" SET "sonucJson" = jsonb_set("sonucJson", '{_motor,sabitler}', ("sonucJson"->'_motor'->'sabitler') - 'IDLE_BELL_MS' - 'IDLE_CLOSE_MS') WHERE id = ${turId}`;
    await tik(hat, lockT + T.IDLE_CLOSE_MS + 1_000);
    expect(await durumlar(turId)).toEqual({ tur: 'SURESI_DOLDU', sefer: 'SURESI_DOLDU', kapatan: 'SUNUCU', bitenTur: 0 });
  }, 180_000);
});
