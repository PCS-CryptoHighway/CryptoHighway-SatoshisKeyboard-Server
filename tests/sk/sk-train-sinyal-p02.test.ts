/**
 * TRAIN · TS-2b · `sinyal.service.ts` (DB) — P02 global sinyal, teklif, görüldü, GET /sinyaller.
 * TRAIN-MIMARI-NOTU §3.2 · §3.4 · §3.6 · §3.8 · DERSLER KARAR 12 · 14.
 *
 *  Y — kapanışta: global sinyal mum başına bir (yeniden koşu no-op); uygun her
 *      ACIK P02 seferine BEKLIYOR teklif (işlem yok); açık/bekleyen turu olan,
 *      bugün 5 giren, başka ders, biten sefer → teklif yok; aynı sinyal iki kez
 *      teklif edilmez (idemKey); canlı fiyat bayatsa sinyal kayıtlı, teklif yok;
 *      kişisel süre + kesme seferler arası geçmişten (pilot S.lags / S.cut).
 *  G — GET /sinyaller: yalnız pencere içi; görüldü damgası bir kez ve yalnız
 *      pencere içinde; karar kartı sayıları kalıbın önizlemesi; DTO şemaya uyar.
 *  S — sözleşme: DB'deki damga kalıba ulaşır → pencere sonu "hata"; okunmayan
 *      → "geçerli".
 *  R — rota: bayrak kapalı 404, testçiye açık 200 `{ data: [...] }`.
 *
 * Mumlar gerçek (vektör `p02.json`, Binance geçmiş klines).
 */
import { Prisma } from '@prisma/client';
import fs from 'fs';
import path from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import type { Mum } from '../../src/features/market/klines.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import type { CanliFiyat } from '../../src/features/sk-train/kalip.arayuz';
import {
  P02_SABITLERI,
  bugunGirilenSay,
  girisOnizlemesi,
  p02Ayari,
  sinyalBul,
  sinyalSeferiKalibi,
  teklifKarari,
  utcGunAraligi,
  type P02Teklifi,
} from '../../src/features/sk-train/kalip/sinyal-seferi';
import {
  AcikSinyalDtoSemasi,
  acikSinyaller,
  p02KapanistaIsle,
  type TrainSinyalBildirimi,
} from '../../src/features/sk-train/sinyal.service';
import { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import { zarf } from '../../src/features/sk-train/train.schema';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

type Satir = [number, number, number, number, number, number];
const V = JSON.parse(fs.readFileSync(path.join(__dirname, 'train/vektorler/p02.json'), 'utf-8')) as {
  mum15m: Satir[]; mum1m: Satir[];
  kural: { sinyaller: Array<{ t: number; side: 'LONG' | 'SHORT'; close: number; level: number; deadline: number; atrWilder: number }> };
};
const mum = ([openTime, open, high, low, close, closeTime]: Satir): Mum => ({ openTime, open, high, low, close, volume: 0, closeTime });
const M15 = V.mum15m.map(mum);
const M1 = V.mum1m.map(mum);
const A = p02Ayari(P02_SABITLERI);
const pencere = (kapanis: number) => {
  const i = M15.findIndex((m) => m.closeTime === kapanis);
  return M15.slice(i - 119, i + 1);
};
const S0 = V.kural.sinyaller[0]!;
const S1 = V.kural.sinyaller[1]!;
const SIMDI = S0.t + 5000;
const taze = (k: number): CanliFiyat => ({ sembol: 'BTCUSDT', fiyat: V.kural.sinyaller.find((s) => s.t === k)!.close, zamanMs: k + 1 });

const U = { teklif: 'p02_u1_teklif', bekleyen: 'p02_u2_bekleyen', bes: 'p02_u3_gunde5', p01: 'p02_u4_p01', bitti: 'p02_u5_bitti', gecmis: 'p02_u6_gecmis' };

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
}
const seferAc = (userId: string, dersId = 'P02', durum: 'ACIK' | 'BITTI' = 'ACIK') =>
  prisma.skTrainSefer.create({ data: { userId, dersId, icerikSurumu: 1, baslangicP1x: BigInt(A.startP1x), bakiyeP1x: BigInt(A.startP1x), hedefTur: A.total, durum } });

/** Geçmiş GİRİLMİŞ P02 turu (gerçek bir önceki sinyalin teklifiyle). */
async function gecmisGiris(userId: string, seferId: string, sira: number, gecikmeMs: number, sonuc: Prisma.InputJsonObject | null, kararAni?: Date) {
  const s = sinyalBul(P02_SABITLERI, pencere(S1.t), S1.t + 5000)!;
  const teklif = teklifKarari(P02_SABITLERI, { ...s, sinyalId: `eski-${sira}` }, { kesme: 'close', lags: [], bakiyeP1x: A.startP1x });
  return prisma.skTrainTur.create({
    data: {
      seferId, userId, sira, kalip: 'sinyal-seferi', durum: sonuc ? 'KAPANDI' : 'ACIK', sembol: 'BTCUSDT', aralik: '1m', kararJson: teklif,
      sonucJson: sonuc ?? Prisma.DbNull, oyuncuKarari: true, kararAni: kararAni ?? new Date(teklif.sinyalKapanisMs + gecikmeMs), idemKey: `gecmis-${userId}-${sira}`,
    },
  });
}

describe('TS-2b · P02 sinyal servisi (DB)', () => {
  const bildirimler: TrainSinyalBildirimi[] = [];
  const bildirici = { sinyalPenceresiAcildi: async (b: TrainSinyalBildirimi) => { bildirimler.push(b); } };
  const seferId: Record<string, string> = {};

  beforeAll(async () => {
    if (!redisClient.isOpen) await redisClient.connect();
    await resetDatabase();
    for (const id of Object.values(U)) await kullanici(id);
    seferId.teklif = (await seferAc(U.teklif)).id;
    seferId.bekleyen = (await seferAc(U.bekleyen)).id;
    seferId.bes = (await seferAc(U.bes)).id;
    seferId.p01 = (await seferAc(U.p01, 'P01')).id;
    seferId.bitti = (await seferAc(U.bitti, 'P02', 'BITTI')).id;
    // U2: zaten bekleyen bir teklifi var.
    await gecmisGiris(U.bekleyen, seferId.bekleyen, 1, 60000, null).then((t) => prisma.skTrainTur.update({ where: { id: t.id }, data: { durum: 'BEKLIYOR', oyuncuKarari: false, kararAni: null } }));
    // U3: bugün (sinyal günü, UTC) 5 işlem girdi.
    const gun = new Date(`${new Date(SIMDI).toISOString().slice(0, 10)}T00:30:00Z`);
    for (let k = 1; k <= 5; k++) await gecmisGiris(U.bes, seferId.bes, k, 60000, { riskYuzde: 2, kesme: null }, new Date(gun.getTime() + k * 60000));
    // U6: önceki (biten) seferde 5 giriş, her biri ~4 dk gecikme (sıra için +k ms); son girişte kesme x2 ve risk 7,5.
    const eski = await seferAc(U.gecmis, 'P02', 'BITTI');
    for (let k = 1; k <= 5; k++) await gecmisGiris(U.gecmis, eski.id, k, 240000 + k, { riskYuzde: k === 5 ? 7.5 : 2, kesme: k === 5 ? 'x2' : null });
    seferId.gecmis = (await seferAc(U.gecmis)).id;
  }, 120_000);

  afterAll(async () => {
    if (redisClient.isOpen) await redisClient.close();
    await prisma.$disconnect();
  });

  const isle = (kapanis: number, canli: CanliFiyat | null, simdi = kapanis + 5000) =>
    p02KapanistaIsle({ dersId: 'P02', sabitler: P02_SABITLERI, mumlar15m: pencere(kapanis), simdiMs: simdi, canli, bildirici });

  it('Y · kapanış: global sinyal + yalnız uygun seferlere BEKLIYOR teklif (işlem yok) + tek bildirim', async () => {
    const r = await isle(S0.t, taze(S0.t));
    expect(r.sinyal).toMatchObject({ dersId: 'P02', sembol: 'BTCUSDT', aralik: '15m', yon: S0.side, mumMs: BigInt(S0.t - A.ivMs + 1), pencereBitis: new Date(S0.deadline) });
    expect((r.sinyal!.kuralJson as Record<string, unknown>)).toMatchObject({ atr: S0.atrWilder, seviye: S0.level, kapanis: S0.close, atrTanimi: 'wilder' });
    expect(new Set(r.teklifler.map((t) => t.userId))).toEqual(new Set([U.teklif, U.gecmis]));
    expect(r.atlanan).toEqual({ canliYok: false, uygunDegil: 2, zatenTeklif: 0 });
    const tur = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: seferId.teklif }, include: { dolumlar: true } });
    const beklenen = teklifKarari(P02_SABITLERI, { ...sinyalBul(P02_SABITLERI, pencere(S0.t), SIMDI)!, sinyalId: r.sinyal!.id }, { kesme: 'close', lags: [], bakiyeP1x: A.startP1x });
    expect([tur.durum, tur.oyuncuKarari, tur.kararAni, tur.sira, tur.aralik, tur.kalip, tur.dolumlar.length, tur.sinyalId, tur.idemKey]).toEqual([
      'BEKLIYOR', false, null, 1, '1m', 'sinyal-seferi', 0, r.sinyal!.id, `sinyal-seferi:${seferId.teklif}:${r.sinyal!.id}`,
    ]);
    expect(tur.kararJson).toEqual(beklenen);
    expect(beklenen.kisiselBitisMs).toBe(S0.deadline); // 5 ölçümden önce: bir sonraki 15m kapanışı
    expect(bildirimler.map((b) => [b.userId, b.yon, b.kisiselBitis.getTime()]).sort()).toEqual(
      [[U.gecmis, S0.side, S0.t + 8 * 60000], [U.teklif, S0.side, S0.deadline]].sort(),
    );
    // Diğerleri: U2 (bekleyen) ve U3 (günde 5) yeni tur almadı; P01 ve biten sefer hiç bakılmadı.
    expect(await prisma.skTrainTur.count({ where: { seferId: { in: [seferId.p01, seferId.bitti] } } })).toBe(0);
    expect(await prisma.skTrainTur.count({ where: { seferId: seferId.bes, durum: 'BEKLIYOR' } })).toBe(0);
  });

  it('Y · kişisel süre + kesme seferler arası (5 × 4 dk, x2 → 8 dk); bakiye anlık', async () => {
    const t = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: seferId.gecmis } });
    const k = t.kararJson as P02Teklifi;
    expect([k.kesme, k.kisiselBitisMs - k.sinyalKapanisMs, k.bakiyeP1x, k.gorulduMs]).toEqual(['x2', 8 * 60000, A.startP1x, null]);
  });

  it('Y · yeniden koşu no-op; aynı sinyal aynı sefere ikinci kez teklif edilmez (idemKey)', async () => {
    const sinyalSayisi = await prisma.skTrainSinyal.count();
    const once = bildirimler.length;
    const r = await isle(S0.t, taze(S0.t));
    expect([await prisma.skTrainSinyal.count(), r.teklifler.length, r.atlanan.uygunDegil, bildirimler.length]).toEqual([sinyalSayisi, 0, 4, once]);
    // Teklif kaçırılmış olsa bile (uygun hâle gelse bile) AYNI sinyal yeniden teklif edilmez.
    await prisma.skTrainTur.updateMany({ where: { seferId: seferId.teklif }, data: { durum: 'KACIRILDI_GECERLI' } });
    const r2 = await isle(S0.t, taze(S0.t));
    expect([r2.teklifler.length, r2.atlanan.zatenTeklif, bildirimler.length]).toEqual([0, 1, once]);
    await prisma.skTrainTur.updateMany({ where: { seferId: seferId.teklif }, data: { durum: 'BEKLIYOR' } });
  });

  it('Y · canlı fiyat bayat → sinyal kayıtlı, teklif yok (pilot: çevrimdışıyken işlem açılmaz)', async () => {
    const r = await isle(S1.t, { ...taze(S1.t), zamanMs: S1.t + 5000 - TAZE_MS - 1 });
    expect([r.sinyal?.mumMs, r.teklifler.length, r.atlanan.canliYok]).toEqual([BigInt(S1.t - A.ivMs + 1), 0, true]);
    expect(await isle(S1.t, null)).toMatchObject({ teklifler: [], atlanan: { canliYok: true } });
  });

  it('Y · kural sinyal vermeyen kapanış hiçbir şey yazmaz', async () => {
    const sessiz = M15.find((m) => m.closeTime > S0.t && !V.kural.sinyaller.some((s) => s.t === m.closeTime))!;
    const n = await prisma.skTrainSinyal.count();
    expect(await isle(sessiz.closeTime, taze(S0.t), sessiz.closeTime + 5000)).toMatchObject({ sinyal: null, teklifler: [] });
    expect(await prisma.skTrainSinyal.count()).toBe(n);
  });

  it('G · açık pencereler: görüldü bir kez, yalnız pencere içinde; DTO + karar kartı sayıları', async () => {
    const fiyat: CanliFiyat = { sembol: 'BTCUSDT', fiyat: S0.close + 12.5, zamanMs: S0.t + 60000 };
    const ayar = { fiyatOku: async () => fiyat, sabitlerGetir: () => P02_SABITLERI };
    const l = await acikSinyaller(U.teklif, S0.t + 61000, ayar);
    expect(l).toHaveLength(1);
    const d = AcikSinyalDtoSemasi.parse(l[0]);
    const k = (await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: seferId.teklif } })).kararJson as P02Teklifi;
    expect(k.gorulduMs).toBe(S0.t + 61000);
    expect([d.tur.durum, d.sinyal.yon, d.kisiselBitis, d.kalanMs, d.kesme, d.bakiyeP1x, d.canli?.fiyat]).toEqual([
      'BEKLIYOR', S0.side, new Date(S0.deadline).toISOString(), S0.deadline - (S0.t + 61000), 'close', A.startP1x, fiyat.fiyat,
    ]);
    expect(d.risk).toEqual({ min: 0.5, max: 50, adim: 0.5, cipler: A.chips, son: A.risk0 });
    expect(d.onizleme).toEqual(A.chips.map((r) => girisOnizlemesi(P02_SABITLERI, k, r, fiyat.fiyat)));
    expect([d.kesmeSecenekleri, d.olcum]).toEqual([[], { n: 0, gereken: 5 }]);
    // S-train-etiket: 5 ölçümden önce kişisel süre YOK (null; istemci "—"), sayı uydurulmaz.
    expect(d.kisiselSure).toBeNull();
    // İkinci okuma ilk damgayı ezmez.
    await acikSinyaller(U.teklif, S0.t + 120000, ayar);
    expect(((await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: seferId.teklif } })).kararJson as P02Teklifi).gorulduMs).toBe(S0.t + 61000);
    // U6: son risk 7,5 çiplere eklenir; kişisel sınır seçenekleri açık (5 ölçüm).
    const g = await acikSinyaller(U.gecmis, S0.t + 30000, { ...ayar, fiyatOku: async () => null });
    expect([g[0]!.risk?.son, g[0]!.onizleme, g[0]!.canli, g[0]!.kesmeSecenekleri.map((o) => o.dakika), g[0]!.olcum.n]).toEqual([7.5, null, null, [6, 8, 10], 5]);
    // S-train-etiket: kişisel süre = tetikten (15m kapanışı) girişe, kesmeyle AYNI ölçüm (5 × 240000+k ms).
    expect(g[0]!.kisiselSure).toEqual({ olcum: 5, ortalamaMs: 240003, medyanMs: 240003 });
  });

  it('G · ders sabitleri okunamazsa risk/gereken/kişisel süre UYDURULMAZ (null; eskiden 0 basıyordu)', async () => {
    const g = await acikSinyaller(U.gecmis, S0.t + 30000, { fiyatOku: async () => null, sabitlerGetir: () => null });
    expect(g).toHaveLength(1);
    const d = AcikSinyalDtoSemasi.parse(g[0]);
    expect([d.risk, d.olcum, d.kisiselSure, d.kesmeSecenekleri, d.onizleme]).toEqual([null, { n: 5, gereken: null }, null, [], null]);
  });

  it('G · pencere dolduktan sonra liste boş ve damga yazılmaz', async () => {
    const t = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: seferId.gecmis } });
    await prisma.$executeRaw`UPDATE "SkTrainTur" SET "kararJson" = jsonb_set("kararJson", '{gorulduMs}', 'null'::jsonb) WHERE id = ${t.id}`;
    const bitis = (t.kararJson as P02Teklifi).kisiselBitisMs;
    expect(await acikSinyaller(U.gecmis, bitis, { fiyatOku: async () => null, sabitlerGetir: () => P02_SABITLERI })).toEqual([]);
    expect(((await prisma.skTrainTur.findUniqueOrThrow({ where: { id: t.id } })).kararJson as P02Teklifi).gorulduMs).toBeNull();
  });

  it('S · DB damgası kalıba ulaşır: okunan teklif pencere sonunda "hata", okunmayan "geçerli"', async () => {
    for (const [sid, beklenen] of [[seferId.teklif, 'KACIRILDI_HATA'], [seferId.gecmis, 'KACIRILDI_GECERLI']] as const) {
      const t = await prisma.skTrainTur.findFirstOrThrow({ where: { seferId: sid } });
      const teklif = sinyalSeferiKalibi.dogrula(P02_SABITLERI, t.kararJson);
      const adim = sinyalSeferiKalibi.ilerlet(
        P02_SABITLERI,
        { kalip: 'sinyal-seferi', durum: 'BEKLIYOR', sembol: t.sembol, aralik: t.aralik, karar: teklif, durumVerisi: { giris: null }, acilisMumMs: null, sonIslenenMumMs: null, dolumlar: [], oyuncuKarari: false },
        M1.filter((m) => m.openTime > teklif.sinyalKapanisMs && m.closeTime <= teklif.kisiselBitisMs),
      );
      expect([adim.durum, adim.dolumlar.length]).toEqual([beklenen, 0]);
    }
  });

  describe('R · GET /sk/train/sinyaller', () => {
    const tok = `Bearer ${createMockAnonToken(U.teklif)}`;
    async function bayrak(key: string, enabled: boolean, allowUserIds?: string[]) {
      const payload = allowUserIds ? { allowUserIds } : Prisma.DbNull;
      await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100, payload }, create: { key, enabled, rolloutPercent: 100, description: 'test', payload } });
      try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
    }

    it('bayrak kapalı 404; testçiye açık 200 { data } (pencere içi teklif, şemaya uyar)', async () => {
      await bayrak(SK_KAPI_BAYRAGI, true);
      await bayrak(SK_TRAIN_BAYRAGI, false);
      expect((await request(app).get('/sk/train/sinyaller').set('Authorization', tok)).status).toBe(404);
      await bayrak(SK_TRAIN_BAYRAGI, false, [U.teklif]);
      const simdi = jest.spyOn(Date, 'now').mockReturnValue(S0.t + 200000);
      try {
        const r = await request(app).get('/sk/train/sinyaller').set('Authorization', tok);
        expect(r.status).toBe(200);
        const veri = zarf(AcikSinyalDtoSemasi.array()).parse(r.body).data;
        // İçerikte P02 dersi henüz yok (TS-3) → önizleme ve risk sayıları gönderilmez (uydurma yok); canlı fiyat kendi Redis'imizde yok → null.
        expect(veri.map((x) => [x.tur.sinyalId, x.canli, x.onizleme, x.kalanMs])).toEqual([[x0(veri), null, null, S0.deadline - (S0.t + 200000)]]);
      } finally {
        simdi.mockRestore();
        await bayrak(SK_TRAIN_BAYRAGI, false);
      }
    });
  });

  it('Blok 542-b · günde 5 sınırı UTC gün aralığı [00:00, ertesi 00:00): dünün son ms\'i ve yarının 00:00\'ı sayılmaz, bugünün 00:00\'ı sayılır (açık karne `bugun` aynı fonksiyondan)', async () => {
    const gun = utcGunAraligi(SIMDI);
    const sinir = { dort: 'p02_u7_sinir4', bes: 'p02_u8_sinir5' };
    for (const id of Object.values(sinir)) await kullanici(id);
    const dort = (await seferAc(sinir.dort)).id;
    const bes = (await seferAc(sinir.bes)).id;
    const anlar = (ek: number) => [gun.basMs + 60_000, gun.basMs + 120_000, gun.basMs + 180_000, gun.basMs + 240_000, ek];
    for (const [k, an] of [...anlar(gun.basMs - 1), gun.bitisMs].entries()) await gecmisGiris(sinir.dort, dort, k + 1, 0, { riskYuzde: 2, kesme: null }, new Date(an));
    for (const [k, an] of anlar(gun.basMs).entries()) await gecmisGiris(sinir.bes, bes, k + 1, 0, { riskYuzde: 2, kesme: null }, new Date(an));
    expect(bugunGirilenSay([...anlar(gun.basMs - 1), gun.bitisMs], SIMDI)).toBe(4);
    expect(bugunGirilenSay(anlar(gun.basMs), SIMDI)).toBe(5);
    const r = await isle(S0.t, taze(S0.t));
    expect(r.teklifler.map((t) => t.userId)).toEqual([sinir.dort]);
    expect(await prisma.skTrainTur.count({ where: { seferId: bes, durum: 'BEKLIYOR' } })).toBe(0);
  });
});

const x0 = (v: Array<{ sinyal: { id: string } }>) => v[0]?.sinyal.id;
