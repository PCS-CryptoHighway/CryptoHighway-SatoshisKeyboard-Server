/**
 * TRAIN · TS-5 İLERLEME NÖBETİ (2026-10-02, dal `sk-train-ilerleme`) —
 * DERSLER kural 3 · KARAR 9b · 31 · 32 · TRAIN-MIMARI-NOTU §3.4 · §3.9 · §9 D3 D4 D5 D9 D10.
 *
 *  S — SERİ: biten deneyim = `oyuncuKarari ∧ KAPANDI`; VOID · kaçırma ·
 *      kararsız tur · açık tur sayılmaz. Seri günü = KARAR günü (dün karar,
 *      bugün kapanış → dün yazılır); günde bir; geçmiş gün yalnız henüz
 *      sayılmamışsa (sonra oynanmışsa no-op, bugünkü seri bozulmaz);
 *      gelecek gün hata; karar anı yoksa uydurulmaz (hata); tembel kırılma
 *      kaydı o gün sayılınca silinir. Tek seri: `streak-3` görevi aynı sayacı okur.
 *  T — TAMAMLANMA: BITTI ve IFLAS sayılır, VOID/ACIK sayılmaz; tekrar çağrı
 *      aynı sayıyı yazar (satırlardan yeniden sayım); `sonOynama` en geç an.
 *  K — KİLİT: LESSONS serbest; ilk yol açık; sonraki yol önceki yolun
 *      kapanış seferiyle (IFLAS da — kâr şartı yok); VOID açmaz; ustalık
 *      `onKosul` yolunun kapanışıyla; koşul tek satır (EN/TR); yayında dersi
 *      olmayan yol listelenmez, yayında olmayan ders sayılmaz (D10).
 *  H — HOME: bugünün dersi (açık sefer; süre bilinmiyorsa kart yok),
 *      sayaçlar (tek Daily Streak, biten ders, karne ortalaması null),
 *      nabız (bekleyen karne · açık sinyal penceresi); uçlar `{data}` zarfı,
 *      bayrak kapalıyken 404.
 *  İ — İLERLEME: sefer geçmişi, ders başına ilerleme, P02 kişisel süre ≥ 5 ölçüm.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { Prisma } from '@prisma/client';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { skAnlik } from '../../src/features/sk-ilerleme/gorev.service';
import { trainIcerigiOku, type TrainIcerigi } from '../../src/features/sk-train/icerik.yukleyici';
import {
  KISISEL_SURE_ESIGI,
  dersKilidi,
  seferSonu,
  trainHome,
  trainIlerleme,
  trainYollar,
  turKapanisi,
} from '../../src/features/sk-train/ilerleme.service';
import { SK_TRAIN_BAYRAGI } from '../../src/features/sk-train/train.route';
import { HomeDtoSemasi, IlerlemeDtoSemasi, YollarDtoSemasi, zarf } from '../../src/features/sk-train/train.schema';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';
import { gercekSaatte } from '../utils/gercek-saat';

const DAY = 86_400_000;
const IZ = 'UCT88WB1';
/** UTC gece yarısı (koşu anında taze okunur). */
const gun = (fark = 0) => new Date(Math.floor(Date.now() / DAY) * DAY + fark * DAY);
const anahtar = (d: Date) => d.toISOString().slice(0, 10);

let sayac = 0;
const uidler: string[] = [];
async function kullanici(ad: string): Promise<string> {
  sayac += 1;
  const uid = `ts5_${ad}_${String(sayac).padStart(4, '0')}`.padEnd(28, '0');
  await prisma.user.create({
    data: { id: uid, username: uid.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [uid] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  uidler.push(uid);
  return uid;
}

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: Prisma.DbNull },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: Prisma.DbNull },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

let idem = 0;
type Durum = 'BEKLIYOR' | 'ACIK' | 'KAPANDI' | 'KACIRILDI_GECERLI' | 'KACIRILDI_HATA' | 'VOID';
/** Tur makinesinin bıraktığı satır (sefer yanında). */
async function tur(uid: string, o: { dersId?: string; kalip?: string; durum?: Durum; oyuncuKarari?: boolean; kararAni?: Date | null; kapandi?: Date; seferDurum?: 'ACIK' | 'BITTI' | 'IFLAS' | 'VOID'; sinyalId?: string; seferId?: string } = {}) {
  const seferId =
    o.seferId ??
    (await prisma.skTrainSefer.create({
      data: { userId: uid, dersId: o.dersId ?? 'PA1', icerikSurumu: 1, baslangicP1x: 1_000_000n, bakiyeP1x: 1_000_000n, hedefTur: 10, durum: o.seferDurum ?? 'BITTI', bitti: (o.seferDurum ?? 'BITTI') === 'ACIK' ? null : new Date() },
    })).id;
  idem += 1;
  const t = await prisma.skTrainTur.create({
    data: {
      seferId, userId: uid, sira: idem, kalip: o.kalip ?? 'tp-sl-tur', sembol: 'BTCUSDT', aralik: '15m', kararJson: {},
      oyuncuKarari: o.oyuncuKarari ?? true, kararAni: o.kararAni === undefined ? new Date() : o.kararAni,
      durum: o.durum ?? 'KAPANDI', kapandi: o.kapandi ?? new Date(), idemKey: `ts5-${idem}`, sinyalId: o.sinyalId ?? null,
    },
  });
  return { seferId, turId: t.id };
}

/** P02 teklifi (`P02TeklifSemasi`, strict) — kişisel sürenin tetiği `sinyalKapanisMs`. */
const p02Teklif = (sinyalId: string, sinyalKapanisMs: number) => ({
  sinyalId, yon: 'LONG', sinyalMumMs: sinyalKapanisMs - 900_000 + 1, sinyalKapanisMs, kapanis: 60000, seviye: 59900, atr: 120,
  pencereBitisMs: sinyalKapanisMs + 900_000, kesme: 'close', kisiselBitisMs: sinyalKapanisMs + 900_000, bakiyeP1x: 1_000_000, gorulduMs: null,
});

async function sefer(uid: string, dersId: string, durum: 'ACIK' | 'BITTI' | 'IFLAS' | 'VOID', bitti: Date | null = durum === 'ACIK' ? null : new Date()) {
  return prisma.skTrainSefer.create({ data: { userId: uid, dersId, icerikSurumu: 1, baslangicP1x: 1_000_000n, bakiyeP1x: 1_000_000n, hedefTur: 10, durum, bitti } });
}

const ilerleme = (uid: string) => prisma.userMissionProgress.findUnique({ where: { userId: uid } });

// ─── Fikstür içerik: yayında dersler, dört yol, ustalık ─────────────────────
//  yol-a (1): PA1, PA2 · kapanış PA2   yol-b (2): PB1 · kapanış PB1
//  yol-c (3): PC1 TASLAK → listelenmez  yol-d (4): PD1 · kapanış PD1
//  ustalık: onKosul yol-b · PM1
function fikstur(): TrainIcerigi {
  return fiksturKur(
    [['PA1', 'yol-a'], ['PA2', 'yol-a'], ['PB1', 'yol-b'], ['PC1', 'yol-c', false], ['PD1', 'yol-d'], ['PM1', null]],
    // Sıra dosyada karışık: merdiven `sira`ya göre kurulur.
    [['yol-b', 2, ['PB1'], 'PB1', 'B'], ['yol-a', 1, ['PA1', 'PA2'], 'PA2', 'A'], ['yol-c', 3, ['PC1'], 'PC1', 'C'], ['yol-d', 4, ['PD1'], 'PD1', 'D']],
    { onKosul: 'yol-b', dersler: ['PM1'] },
  );
}

type FiksturDers = [id: string, yol: string | null, yayinda?: boolean];
type FiksturYol = [id: string, sira: number, dersler: string[], kapanis: string, harf: string];
function fiksturKur(dersler: FiksturDers[], yollar: FiksturYol[], ustalik: { onKosul: string; dersler: string[] }): TrainIcerigi {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'ts5-ilerleme-'));
  fs.mkdirSync(path.join(k, 'dersler'));
  const ders = (id: string, yol: string | null, yayinda = true) => ({
    id, kavramlar: ['T024'], tur: 'KARAR', kalip: 'tp-sl-tur', yol,
    durum: yayinda ? 'yayinda' : 'taslak', durumTr: yayinda ? 'onayli' : 'pending', icerikSurumu: 1,
    sabitler: { FEE: { deger: 0.001, kaynakIzi: IZ }, IV: { deger: '15m', kaynakIzi: 'MAVJMJWV' }, FEE2: { deger: 0.001, kaynakIzi: IZ } },
    metin: { en: { baslik: `${id} lesson`, vaat: 'v', nasilCalisir: ['n'], sonucCumleleri: {} }, tr: { baslik: `${id} dersi`, vaat: 'v', nasilCalisir: ['n'], sonucCumleleri: {} } },
    sorular: [],
    telif: yayinda ? { skor: 0.01, bayrakli: 0, adIsabeti: 0, olcumTarihi: '2026-10-02' } : { skor: null, bayrakli: null, adIsabeti: null, olcumTarihi: null },
    pilotKaynagi: null,
  });
  const yaz = (d: ReturnType<typeof ders>) => fs.writeFileSync(path.join(k, `dersler/${d.id.toLowerCase()}.json`), JSON.stringify(d));
  dersler.map(([id, y, yayinda]) => ders(id, y, yayinda)).forEach(yaz);
  const yol = (id: string, sira: number, dersler: string[], kapanis: string, harf: string) => ({ id, ad: { en: `Path ${harf}`, tr: `Yol ${harf}` }, sira, dersler, kapanis, rozetId: null });
  fs.writeFileSync(path.join(k, 'index.json'), JSON.stringify({
    surum: 1,
    yollar: yollar.map((y) => yol(...y)),
    ustalik,
  }));
  try {
    return trainIcerigiOku(k);
  } finally {
    fs.rmSync(k, { recursive: true, force: true });
  }
}
let IC: TrainIcerigi;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  IC = fikstur();
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('S · seri (tek Daily Streak, karar günü)', () => {
  it('biten tur bugün → seri 1, gün = karar günü', async () => {
    const u = await kullanici('s1');
    const { turId } = await tur(u);
    const r = await turKapanisi(turId);
    expect(r).toEqual({ sayildi: true, seriGunu: anahtar(gun()), dailyStreak: 1 });
    expect(await ilerleme(u)).toMatchObject({ currentStreak: 1, lastActiveDate: gun() });
  });

  it('sayılmayanlar: VOID · kararsız KAPANDI · kaçırma (iki tür) · açık · bekleyen → seri yok', async () => {
    const u = await kullanici('s2');
    const turlar = [
      await tur(u, { durum: 'VOID' }),
      await tur(u, { durum: 'KAPANDI', oyuncuKarari: false, kararAni: null }),
      await tur(u, { durum: 'KACIRILDI_GECERLI', kararAni: null }),
      await tur(u, { durum: 'KACIRILDI_HATA', kararAni: null }),
      await tur(u, { durum: 'ACIK' }),
      await tur(u, { durum: 'BEKLIYOR', kararAni: null }),
    ];
    for (const t of turlar) await expect(turKapanisi(t.turId)).resolves.toEqual({ sayildi: false });
    expect(await ilerleme(u)).toBeNull();
    expect(await prisma.skTrainIlerleme.count({ where: { userId: u } })).toBe(0);
  });

  it('dün karar, bugün kapanış → DÜN yazılır; bugün kararlı tur → seri 2; görev aynı sayacı okur', async () => {
    const u = await kullanici('s3');
    const a = await tur(u, { kararAni: new Date(gun(-1).getTime() + 23.9 * 3_600_000), kapandi: new Date() });
    await expect(turKapanisi(a.turId)).resolves.toMatchObject({ sayildi: true, seriGunu: anahtar(gun(-1)), dailyStreak: 1 });
    expect(await ilerleme(u)).toMatchObject({ currentStreak: 1, lastActiveDate: gun(-1) });
    const b = await tur(u);
    await expect(turKapanisi(b.turId)).resolves.toMatchObject({ seriGunu: anahtar(gun()), dailyStreak: 2 });
    expect(await ilerleme(u)).toMatchObject({ currentStreak: 2, lastActiveDate: gun() });
    // Görev yazımı mevcut koşula: `streak-3` (streakDays) CH sayacını okur — ikinci sayaç yok.
    expect((await skAnlik(u)).streakDays).toBe(2);
  });

  it('günde bir: aynı gün iki biten tur seriyi bir kez sayar', async () => {
    const u = await kullanici('s4');
    for (let i = 0; i < 2; i++) await turKapanisi((await tur(u)).turId);
    expect(await ilerleme(u)).toMatchObject({ currentStreak: 1, lastActiveDate: gun() });
  });

  it('geçmiş gün sonradan kapanır ama bugün zaten sayıldı → no-op (seri bozulmaz)', async () => {
    const u = await kullanici('s5');
    await turKapanisi((await tur(u)).turId);
    const once = await ilerleme(u);
    const gec = await tur(u, { kararAni: new Date(gun(-1).getTime() + 3_600_000) });
    await expect(turKapanisi(gec.turId)).resolves.toMatchObject({ sayildi: true, dailyStreak: 1 });
    const sonra = await ilerleme(u);
    expect(sonra).toMatchObject({ currentStreak: 1, lastActiveDate: gun(), lastBrokenAt: null });
    expect([sonra!.signalXp, sonra!.currentChainCount, sonra!.totalExecutions]).toEqual([once!.signalXp, once!.currentChainCount, once!.totalExecutions]);
  });

  it('gelecek gün hata; biten turda karar anı yoksa uydurulmaz (hata)', async () => {
    const u = await kullanici('s6');
    const ileri = await tur(u, { kararAni: gun(2) });
    await expect(turKapanisi(ileri.turId)).rejects.toThrow(/gelecek gün/);
    const kararsiz = await tur(u, { kararAni: null });
    await expect(turKapanisi(kararsiz.turId)).rejects.toThrow(/kararAni yok/);
    expect(await ilerleme(u)).toBeNull();
  });

  it('tembel kırılma kaydı (o güne yazılmış) gün sayılınca silinir; seri sürer', async () => {
    const u = await kullanici('s7');
    await prisma.userMissionProgress.create({ data: { userId: u, currentStreak: 4, longestStreak: 4, lastActiveDate: gun(-2), lastBrokenAt: gun(-1), lastBrokenFrom: 4 } });
    const t = await tur(u, { kararAni: new Date(gun(-1).getTime() + 3_600_000) });
    await expect(turKapanisi(t.turId)).resolves.toMatchObject({ seriGunu: anahtar(gun(-1)), dailyStreak: 5 });
    expect(await ilerleme(u)).toMatchObject({ currentStreak: 5, lastActiveDate: gun(-1), lastBrokenAt: null, lastBrokenFrom: null });
  });

  it('P02 (sinyal-seferi, ders sabiti PER_DAY = 5): günün İLK biten turu seriyi yazar — pilotun "5. işlemde seri"si taşınmaz (KARAR 32)', async () => {
    const u = await kullanici('p02');
    const s = await sefer(u, 'P02', 'ACIK');
    for (let i = 1; i <= 5; i++) {
      const sinyal = await prisma.skTrainSinyal.create({
        data: { dersId: 'P02', sembol: 'BTCUSDT', aralik: '15m', mumMs: BigInt(50_000 + i), yon: 'LONG', pencereBitis: new Date(), kuralJson: {} },
      });
      const t = await tur(u, { seferId: s.id, kalip: 'sinyal-seferi', sinyalId: sinyal.id });
      // 1. turda seri yazılır; 2.–5. aynı gün seriyi değiştirmez (günde bir). 5. işlemi beklemek yok.
      await expect(turKapanisi(t.turId)).resolves.toMatchObject({ sayildi: true, seriGunu: anahtar(gun()), dailyStreak: 1 });
      expect(await ilerleme(u)).toMatchObject({ currentStreak: 1, lastActiveDate: gun() });
    }
    // Köprü ders sabitini (PER_DAY …) okumaz: seri kalıptan ve dersten bağımsızdır.
    for (const f of ['ilerleme.service.ts', 'odul.ts']) {
      const kod = fs.readFileSync(path.resolve(__dirname, '../../src/features/sk-train', f), 'utf8');
      expect(kod).not.toMatch(/PER_DAY|sayiSabiti|sabitler\[/);
    }
  });

  it('biten tur dersin son oynamasını yazar (tamamlanma sayacına dokunmaz)', async () => {
    const u = await kullanici('s8');
    const kapandi = new Date(Date.now() - 60_000);
    const t = await tur(u, { dersId: 'PB1', kapandi });
    await turKapanisi(t.turId);
    expect(await prisma.skTrainIlerleme.findUnique({ where: { userId_dersId: { userId: u, dersId: 'PB1' } } })).toMatchObject({ bitenSefer: 0, sonOynama: kapandi });
  });
});

describe('T · tamamlanma (SkTrainIlerleme)', () => {
  it('BITTI ve IFLAS sayılır, VOID/ACIK sayılmaz; tekrar çağrı aynı sayı; sonOynama en geç', async () => {
    const u = await kullanici('t1');
    const t1 = new Date(Date.now() - 3_600_000);
    const t2 = new Date(Date.now() - 60_000);
    const a = await sefer(u, 'PA1', 'BITTI', t1);
    await expect(seferSonu(a.id, {}, IC)).resolves.toEqual({ sayildi: true, bitenSefer: 1 });
    await expect(seferSonu(a.id, {}, IC)).resolves.toEqual({ sayildi: true, bitenSefer: 1 });
    const b = await sefer(u, 'PA1', 'IFLAS', t2);
    await expect(seferSonu(b.id, {}, IC)).resolves.toEqual({ sayildi: true, bitenSefer: 2 });
    const v = await sefer(u, 'PA1', 'VOID');
    await expect(seferSonu(v.id, {}, IC)).resolves.toEqual({ sayildi: false });
    const acik = await sefer(u, 'PA1', 'ACIK');
    await expect(seferSonu(acik.id, {}, IC)).resolves.toEqual({ sayildi: false });
    await seferSonu(a.id, {}, IC); // eski seferin tekrar çağrısı sonOynama'yı geri almaz
    expect(await prisma.skTrainIlerleme.findUniqueOrThrow({ where: { userId_dersId: { userId: u, dersId: 'PA1' } } })).toMatchObject({ bitenSefer: 2, sonOynama: t2 });
  });
});

describe('K · kilit merdiveni (D3 · D4 · KARAR 15/31) + D10', () => {
  it('başlangıç: ilk yol açık, sonraki kilitli (koşul tek satır), yayında dersi olmayan yol yok, ustalık kapalı', async () => {
    const u = await kullanici('k0');
    const r = await trainYollar(u, 'en', IC);
    expect(YollarDtoSemasi.parse(r)).toEqual(r);
    expect(r.yollar.map((y) => [y.id, y.kilitli, y.yayindaki])).toEqual([['yol-a', false, 2], ['yol-b', true, 1], ['yol-d', true, 1]]);
    expect(r.yollar[0]).toMatchObject({ ad: 'Path A', kosul: null, biten: 0, kapanis: 'PA2', rozet: null, dersler: [{ id: 'PA1', oyuncuDurumu: 'acik' }, { id: 'PA2', oyuncuDurumu: 'acik' }] });
    expect(r.yollar[1]!.kosul).toBe('Finish “PA2 lesson” in Path A to open — a loss counts too');
    expect(r.yollar[2]!.kosul).toBe("Opens after Path C closes — its closing campaign isn't live yet");
    expect(r.ustalik).toEqual({ acik: false, kosul: 'Finish “PB1 lesson” in Path B to open — a loss counts too', yayindakiDers: 1 });
    const tr = await trainYollar(u, 'tr', IC);
    expect(tr.yollar[1]!.kosul).toBe('Yol A yolunda “PA2 dersi” seferini bitir — zararla bitmek de sayılır');
    expect(tr.ustalik.kosul).toBe('Yol B yolunda “PB1 dersi” seferini bitir — zararla bitmek de sayılır');
  });

  it('LESSONS serbest: kilitli yolun dersi oynanır; yalnız ustalık dersi kilitli', async () => {
    const u = await kullanici('k1');
    await expect(dersKilidi(u, 'PB1', 'en', IC)).resolves.toEqual({ kilitli: false, kosul: null });
    await expect(dersKilidi(u, 'PD1', 'en', IC)).resolves.toEqual({ kilitli: false, kosul: null });
    await expect(dersKilidi(u, 'PM1', 'en', IC)).resolves.toEqual({ kilitli: true, kosul: 'Finish “PB1 lesson” in Path B to open — a loss counts too' });
  });

  it('yol: kapanış olmayan ders açmaz; kapanış IFLAS da açar (kâr şartı yok); VOID açmaz; ustalık onKosul kapanışıyla', async () => {
    const u = await kullanici('k2');
    const kilitli = async (id: string) => (await trainYollar(u, 'en', IC)).yollar.find((y) => y.id === id)!.kilitli;
    await seferSonu((await sefer(u, 'PA1', 'BITTI')).id, {}, IC);
    expect(await kilitli('yol-b')).toBe(true);
    let r = await trainYollar(u, 'en', IC);
    expect(r.yollar[0]).toMatchObject({ biten: 1, dersler: [{ id: 'PA1', oyuncuDurumu: 'bitti' }, { id: 'PA2', oyuncuDurumu: 'acik' }] });
    await seferSonu((await sefer(u, 'PA2', 'VOID')).id, {}, IC);
    expect(await kilitli('yol-b')).toBe(true);
    await seferSonu((await sefer(u, 'PA2', 'IFLAS')).id, {}, IC);
    expect(await kilitli('yol-b')).toBe(false);
    expect((await trainYollar(u, 'en', IC)).ustalik.acik).toBe(false);
    await seferSonu((await sefer(u, 'PB1', 'VOID')).id, {}, IC);
    expect((await trainYollar(u, 'en', IC)).ustalik.acik).toBe(false);
    await seferSonu((await sefer(u, 'PB1', 'BITTI')).id, {}, IC);
    r = await trainYollar(u, 'en', IC);
    expect(r.ustalik).toEqual({ acik: true, kosul: null, yayindakiDers: 1 });
    await expect(dersKilidi(u, 'PM1', 'en', IC)).resolves.toEqual({ kilitli: false, kosul: null });
    // yol-d: önceki yol (yol-c) yayında değil → kilit dürüstçe sürer.
    expect(r.yollar.find((y) => y.id === 'yol-d')!.kilitli).toBe(true);
    // Açık sefer: ders "devam".
    await sefer(u, 'PA1', 'ACIK');
    expect((await trainYollar(u, 'en', IC)).yollar[0]!.dersler[0]).toEqual({ id: 'PA1', oyuncuDurumu: 'devam' });
  });
});

// ─── K164 (a) + (b) + (d) · DERSLER KARAR 164 (2026-11-16): yol, önceki yolun kapanış seferi bittiyse YA DA kendi
// kapanış seferi bittiyse (BITTI | IFLAS; VOID sayılmaz) açıktır. Ödül / rozet / ustalık ölçütü değişmez; dersler
// serbest; `YolDto` alanları aynı; kilitli kalan yolun koşul cümlesi aynen. Fikstür F2:
//  yol-a (1): PA1, PA2 · kapanış PA2   yol-b (2): PB1, PB2 · kapanış PB2   yol-c (3): PC1 · kapanış PC1
//  ustalık: onKosul yol-b · PM1
describe('K164 · yol kendi kapanış seferiyle de açılır', () => {
  let F2: TrainIcerigi;
  beforeAll(() => {
    F2 = fiksturKur(
      [['PA1', 'yol-a'], ['PA2', 'yol-a'], ['PB1', 'yol-b'], ['PB2', 'yol-b'], ['PC1', 'yol-c'], ['PM1', null]],
      [['yol-a', 1, ['PA1', 'PA2'], 'PA2', 'A'], ['yol-b', 2, ['PB1', 'PB2'], 'PB2', 'B'], ['yol-c', 3, ['PC1'], 'PC1', 'C']],
      { onKosul: 'yol-b', dersler: ['PM1'] },
    );
  });
  const YOL_ALANLARI = ['ad', 'biten', 'dersler', 'id', 'kapanis', 'kilitli', 'kosul', 'rozet', 'sira', 'yayindaki'];
  const yolu = async (u: string, id: string, dil: 'en' | 'tr' = 'en', ic: TrainIcerigi = F2) => {
    const r = await trainYollar(u, dil, ic);
    expect(YollarDtoSemasi.parse(r)).toEqual(r);
    const y = r.yollar.find((x) => x.id === id)!;
    expect(Object.keys(y).sort()).toEqual(YOL_ALANLARI); // sözleşme alanları aynı (d)
    return y;
  };
  const B_KOSUL_EN = 'Finish “PA2 lesson” in Path A to open — a loss counts too';
  const B_KOSUL_TR = 'Yol A yolunda “PA2 dersi” seferini bitir — zararla bitmek de sayılır';
  const USTALIK_KOSUL = 'Finish “PB2 lesson” in Path B to open — a loss counts too';

  it('(1) kendi kapanışı bitmiş + önceki bitmemiş → açık (BITTI ve IFLAS; VOID açmaz); zincir: sonraki yol da açılır (KARAR 31)', async () => {
    const u = await kullanici('k164a');
    await seferSonu((await sefer(u, 'PB2', 'VOID')).id, {}, F2);
    expect(await yolu(u, 'yol-b')).toMatchObject({ kilitli: true, kosul: B_KOSUL_EN, biten: 0 });
    await seferSonu((await sefer(u, 'PB2', 'BITTI')).id, {}, F2);
    expect(await yolu(u, 'yol-b')).toMatchObject({ kilitli: false, kosul: null, biten: 1, yayindaki: 2, dersler: [{ id: 'PB1', oyuncuDurumu: 'acik' }, { id: 'PB2', oyuncuDurumu: 'bitti' }] });
    expect(await yolu(u, 'yol-c')).toMatchObject({ kilitli: false, kosul: null });
    expect(await yolu(u, 'yol-a')).toMatchObject({ kilitli: false, biten: 0 }); // ilk yol her zaman açık; PA2 hâlâ önerilen sıra

    const v = await kullanici('k164a2');
    await seferSonu((await sefer(v, 'PC1', 'IFLAS')).id, {}, F2); // kâr şartı yok
    expect(await yolu(v, 'yol-c')).toMatchObject({ kilitli: false, kosul: null, biten: 1 });
    expect(await yolu(v, 'yol-b')).toMatchObject({ kilitli: true, kosul: B_KOSUL_EN, biten: 0 });

    // Fikstür IC: yol-d'nin öncesi (yol-c) yayında değil — kendi kapanışı (PD1) bitince açılır.
    const w = await kullanici('k164a3');
    expect(await yolu(w, 'yol-d', 'en', IC)).toMatchObject({ kilitli: true, kosul: "Opens after Path C closes — its closing campaign isn't live yet" });
    await seferSonu((await sefer(w, 'PD1', 'BITTI')).id, {}, IC);
    expect(await yolu(w, 'yol-d', 'en', IC)).toMatchObject({ kilitli: false, kosul: null, biten: 1 });
  });

  it('(2) ikisi de bitmemiş, yolun başka dersi bitmiş → kilitli, `biten` gerçek sayı, koşul cümlesi aynen (EN/TR)', async () => {
    const u = await kullanici('k164b');
    await seferSonu((await sefer(u, 'PB1', 'BITTI')).id, {}, F2);
    expect(await yolu(u, 'yol-b')).toMatchObject({ kilitli: true, kosul: B_KOSUL_EN, biten: 1, yayindaki: 2, dersler: [{ id: 'PB1', oyuncuDurumu: 'bitti' }, { id: 'PB2', oyuncuDurumu: 'acik' }] });
    expect((await yolu(u, 'yol-b', 'tr')).kosul).toBe(B_KOSUL_TR);
    // Dersler serbest: kilitli yolun kapanış dersi oynanabilir.
    await expect(dersKilidi(u, 'PB2', 'en', F2)).resolves.toEqual({ kilitli: false, kosul: null });
  });

  it('(3) önceki yolun kapanışı bitmiş → açık (bugünkü kural aynen)', async () => {
    const u = await kullanici('k164c');
    await seferSonu((await sefer(u, 'PA2', 'BITTI')).id, {}, F2);
    expect(await yolu(u, 'yol-b')).toMatchObject({ kilitli: false, kosul: null, biten: 0 });
    expect(await yolu(u, 'yol-c')).toMatchObject({ kilitli: true, kosul: 'Finish “PB2 lesson” in Path B to open — a loss counts too' });
  });

  it('(4) ustalık ve ödül regresyonu: ustalık yalnız onKosul yolunun KAPANIŞIYLA (yolun açık olması değil); sefer sonu aynı', async () => {
    const u = await kullanici('k164d');
    const ust = async () => (await trainYollar(u, 'en', F2)).ustalik;
    // PC1 (yol-c kendi kapanışı) → yol-c açık, ustalık KAPALI.
    expect(await seferSonu((await sefer(u, 'PC1', 'BITTI')).id, {}, F2)).toEqual({ sayildi: true, bitenSefer: 1 });
    expect(await yolu(u, 'yol-c')).toMatchObject({ kilitli: false });
    expect(await ust()).toEqual({ acik: false, kosul: USTALIK_KOSUL, yayindakiDers: 1 });
    // PA2 → yol-b önceki kapanışla AÇIK, ustalık yine KAPALI (onKosul yol-b'nin kapanışı PB2 bitmedi).
    await seferSonu((await sefer(u, 'PA2', 'BITTI')).id, {}, F2);
    expect(await yolu(u, 'yol-b')).toMatchObject({ kilitli: false });
    expect(await ust()).toEqual({ acik: false, kosul: USTALIK_KOSUL, yayindakiDers: 1 });
    await expect(dersKilidi(u, 'PM1', 'en', F2)).resolves.toEqual({ kilitli: true, kosul: USTALIK_KOSUL });
    // PB2 → ustalık açık (bugünkü ölçüt).
    await seferSonu((await sefer(u, 'PB2', 'IFLAS')).id, {}, F2);
    expect(await ust()).toEqual({ acik: true, kosul: null, yayindakiDers: 1 });
    await expect(dersKilidi(u, 'PM1', 'en', F2)).resolves.toEqual({ kilitli: false, kosul: null });
    // Rozet alanı tablodan (bu tabloda yol rozeti yok → null); kilitten bağımsız.
    for (const id of ['yol-a', 'yol-b', 'yol-c']) expect((await yolu(u, id)).rozet).toBeNull();
  });
});

describe('H · GET /home', () => {
  it('bugünün dersi: açık sefer + turu varsa kart (süre gerçek); yoksa null; sayaçlar ve nabız', async () => {
    const u = await kullanici('h1');
    let h = await trainHome(u, 'en', new Date(), IC);
    expect(HomeDtoSemasi.parse(h)).toEqual(h);
    // Açık sefer yok: sıradaki ders PA1 ama süresi (aralık × tur) içerikte yok → kart çizilmez (uydurma süre yok).
    expect(h.bugununDersi).toBeNull();
    expect(h.sayaclar).toEqual({ bitenDers: 0, karneOrtalamasi: null, dailyStreak: 0 });
    expect(h.nabiz).toEqual({ bekleyenKarne: 0, acikSinyal: 0 });
    expect(h.yollar.map((y) => y.id)).toEqual(['yol-a', 'yol-b', 'yol-d']);

    const s = await sefer(u, 'PA2', 'ACIK');
    await tur(u, { seferId: s.id, durum: 'ACIK' });
    await seferSonu((await sefer(u, 'PA1', 'BITTI')).id, {}, IC);
    await turKapanisi((await tur(u, { dersId: 'PB1' })).turId);
    const simdi = new Date();
    const aday = { dersId: 'PA2', sembol: 'BTCUSDT', aralik: '15m', yon: 'LONG', kuralJson: { kural: 'test' } };
    await prisma.skTrainSinyal.create({ data: { ...aday, mumMs: 1n, pencereBitis: new Date(simdi.getTime() + 600_000) } });
    const cevaplanan = await prisma.skTrainSinyal.create({ data: { ...aday, mumMs: 2n, pencereBitis: new Date(simdi.getTime() + 600_000) } });
    await tur(u, { seferId: s.id, durum: 'ACIK', sinyalId: cevaplanan.id });
    await prisma.skTrainSinyal.create({ data: { ...aday, mumMs: 3n, pencereBitis: new Date(simdi.getTime() - 1) } }); // pencere kapandı
    await prisma.skTrainSinyal.create({ data: { ...aday, dersId: 'PB1', mumMs: 4n, pencereBitis: new Date(simdi.getTime() + 600_000) } }); // açık seferi yok

    h = await trainHome(u, 'en', simdi, IC);
    expect(HomeDtoSemasi.parse(h)).toEqual(h);
    expect(h.bugununDersi).toEqual({
      id: 'PA2', baslik: 'PA2 lesson', vaat: 'v', kalip: 'tp-sl-tur', tur: 'KARAR', yol: 'yol-a',
      sure: { aralik: '15m', tur: 10 }, yayma: null, turSuresi: null, bitis: null, okuma: null, bolge: null, tahmin: null, mumSecimi: null, adim: null, itki: null, akis: null, aynaYeri: null, akisKapsam: null, kaynakIzleri: ['MAVJMJWV', IZ], oyuncuDurumu: 'devam', kosul: null, sunucuAcar: false, yeniSeferAcilis: null,
    });
    expect(h.sayaclar).toEqual({ bitenDers: 1, karneOrtalamasi: null, dailyStreak: 1 });
    expect(h.nabiz).toEqual({ bekleyenKarne: 1, acikSinyal: 1 });
    expect((await trainHome(u, 'tr', simdi, IC)).bugununDersi!.baslik).toBe('PA2 dersi');
  });

  it('uçlar: bayrak kapalıyken 404; açıkken {data} zarfı şemaya uyar', async () => {
    const u = await kullanici('h2');
    const al = (y: string) => request(app).get(`/sk/train${y}`).set('Authorization', `Bearer ${createMockAnonToken(u)}`).set('Accept-Language', 'tr');
    await bayrak(SK_KAPI_BAYRAGI, true);
    await bayrak(SK_TRAIN_BAYRAGI, false);
    for (const y of ['/home', '/yollar', '/ilerleme']) expect((await al(y)).status).toBe(404);
    await bayrak(SK_TRAIN_BAYRAGI, true);
    try {
      await turKapanisi((await tur(u)).turId);
      const home = await al('/home');
      expect(home.status).toBe(200);
      expect(zarf(HomeDtoSemasi).parse(home.body)).toEqual(home.body);
      expect(home.body.data.sayaclar.dailyStreak).toBe(1);
      const yollar = await al('/yollar');
      expect(yollar.status).toBe(200);
      expect(zarf(YollarDtoSemasi).parse(yollar.body)).toEqual(yollar.body);
      const il = await al('/ilerleme');
      expect(il.status).toBe(200);
      expect(zarf(IlerlemeDtoSemasi).parse(il.body)).toEqual(il.body);
      expect(il.body.data.seferler).toHaveLength(1);
      for (const y of ['/home', '/yollar', '/ilerleme']) expect((await request(app).post(`/sk/train${y}`).set('Authorization', `Bearer ${createMockAnonToken(u)}`)).status).toBe(404);
    } finally {
      await bayrak(SK_TRAIN_BAYRAGI, false);
    }
  });
});

describe('İ · GET /ilerleme', () => {
  it('kişisel süre: 5. ölçümden önce null, sonra ortalama + medyan (TETİKTEN girişe = 15m kapanışı → giriş kararı, KARAR 14); kararsız tur sayılmaz', async () => {
    const u = await kullanici('i1');
    const s = await sefer(u, 'PA1', 'ACIK');
    const t0 = Date.now() - 3_600_000;
    const ms = [4000, 1000, 9000, 2000, 5000];
    for (let i = 0; i < ms.length; i++) {
      const kapanis = t0 + i * 60_000;
      // Sinyal satırı kapanıştan 5 sn SONRA yazılır (worker MUM_GECIKME); ölçüm satırın yazıldığı andan değil
      // tetikten (kapanış) başlar — /sinyaller kişisel süresi, kesme ve karne gecikmesi ile AYNI sayı (S-train-etiket).
      const sinyal = await prisma.skTrainSinyal.create({
        data: { dersId: 'P02', sembol: 'BTCUSDT', aralik: '15m', mumMs: BigInt(1000 + i), yon: 'LONG', pencereBitis: new Date(), kuralJson: {}, olusturuldu: new Date(kapanis + 5000) },
      });
      const g = await tur(u, { seferId: s.id, kalip: 'sinyal-seferi', durum: 'KAPANDI', sinyalId: sinyal.id, kararAni: new Date(kapanis + ms[i]!) });
      await prisma.skTrainTur.update({ where: { id: g.turId }, data: { kararJson: p02Teklif(sinyal.id, kapanis) } });
      // Oyuncu kararı olmayan (kaçırılmış) sinyal turu ölçüme girmez.
      const k = await tur(u, { seferId: s.id, kalip: 'sinyal-seferi', durum: 'KACIRILDI_GECERLI', oyuncuKarari: false, kararAni: null, sinyalId: sinyal.id });
      await prisma.skTrainTur.update({ where: { id: k.turId }, data: { kararJson: p02Teklif(sinyal.id, kapanis) } });
      const r = await trainIlerleme(u);
      if (i + 1 < KISISEL_SURE_ESIGI) expect(r.kisiselSure).toBeNull();
    }
    const r = await trainIlerleme(u);
    expect(r.kisiselSure).toEqual({ olcum: 5, ortalamaMs: 4200, medyanMs: 4000 });
  });

  it('sefer geçmişi (yeniden eskiye, VOID dahil gerçek kayıt) + ders başına ilerleme', async () => {
    const u = await kullanici('i2');
    const bitti = new Date(Date.now() - 7_200_000);
    const a = await sefer(u, 'PA1', 'BITTI', bitti);
    await prisma.skTrainSefer.update({ where: { id: a.id }, data: { acildi: new Date(Date.now() - 9_000_000), karneJson: { ozet: 'karne' } } });
    await seferSonu(a.id, {}, IC);
    const v = await sefer(u, 'PB1', 'VOID');
    const r = await trainIlerleme(u);
    expect(IlerlemeDtoSemasi.parse(r)).toEqual(r);
    await gercekSaatte(async () => { // Postgres now() ↔ süreç saati: kaydırmada ölçülmez (Blok 136)
      expect(r.seferler.map((s) => [s.id, s.durum])).toEqual([[v.id, 'VOID'], [a.id, 'BITTI']]);
      expect(r.seferler[1]!.karne).toEqual({ ozet: 'karne' });
    });
    expect(r.dersler).toEqual([{ dersId: 'PA1', bitenSefer: 1, enIyiKarne: null, sonOynama: bitti.toISOString() }]);
    expect(r.kisiselSure).toBeNull();
  });
});
