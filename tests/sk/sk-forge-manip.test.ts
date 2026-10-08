/**
 * QUANTUM REFORGE MALZEMESİ · AÇIK MANİPÜLASYON POZİSYONU (Blok 89, 2026-10-08)
 *
 * Blok 83 ölçtü, kapsam dışı bıraktı: efsane olmayan, deneme olmayan bir klavye
 * forge'da aynı-eşya malzemesi olarak harcanınca (`CONSUMED`) o klavyeyle açılmış
 * manipülasyon pozisyonu AÇIK kalıyordu. Malzeme kapısı (`MATERIAL_IN_USE`) yalnız
 * terminal pozisyonuna (`ActiveMission.keyboardRef`) bakıyordu; manip pozisyonu
 * `SkManipPosition.keyboardId`de durur (KARAR 75 b).
 *
 * ⓘ `forge.copy` yazılı kuralı: "A copy that carries an open position can’t be
 * used." — manip pozisyonu da açık pozisyondur; kural tek anlamlı (karar DURUM'da).
 *
 * ═══ NE ÖLÇER (gerçek DB, gerçek bağlama + gerçek manip açılışı) ══════════
 *  FMP1 — kuşanılı kopyayla manip pozisyonu açılır; kotasyon kopyayı
 *         `openPosition: true` işaretler, `blocker: MATERIAL_IN_USE`; vuruş 409
 *         `MATERIAL_IN_USE` + ⓘ cümlesi; hiçbir şey yazılmaz (kopya ACTIVE,
 *         pozisyon OPEN, bedel/zar/defter yok).
 *  FMP2 — oyuncu pozisyonu kendisi kapatınca aynı kopya harcanır (kapı yalnız
 *         açık pozisyona); hiçbir OPEN manip pozisyonu harcanmış klavyede kalmaz.
 *  FMP3 — yarış: pozisyon kotasyondan SONRA, kopya harcanmadan önce doğarsa
 *         (manip açılışı klavye satırını FOR SHARE tutarken) vuruş satır kilidini
 *         alınca yeniden bakar → 409 `MATERIAL_IN_USE`, kopya ACTIVE kalır.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_FORGE_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import type { Tier } from '../../src/features/sk-klavye/keyboard.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import { pozisyonAc, pozisyonKapat } from '../../src/features/sk-piyasa/manip.service';
import { SK_LAUNCH_BAYRAGI, SK_MANIP_BAYRAGI } from '../../src/features/sk-piyasa/piyasa.route';
import { AKIS_ANAHTARI, lansmanYap } from '../../src/features/sk-piyasa/piyasa.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const KURUCU = 'sk_fmanip_kurucu_0000000001';
const M = 'sk_fmanip_malzeme_000000001';
const Y = 'sk_fmanip_yaris_00000000001';
const epostaOf = (uid: string) => `${uid.replace(/_/g, '.')}@test.local`;
const auth = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const lansmanlar: string[] = [];

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: null as never },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload: null as never },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function kullanici(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: epostaOf(id), identities: { email: [epostaOf(id)] }, provider: 'password', platform: 'IOS', isVerified: true, status: 'ACTIVE', birthDate: new Date('1990-01-01') },
  });
}

/** Gerçek bağlama yolu: h.34 paketi + G4 kiti (gold · Copy/Boost · Standard +0 kuşanılı · Master). */
async function bagla(uid: string) {
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, epostaOf(uid), true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

/** Lansman kurucusu (manip enstrümanı gerçek lansman). */
async function kurucuAc(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 1_000, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({ userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 300_000 * 100, idempotencyKey: `test:sk-fmanip:${process.pid}:${id}`, pool: 'MAIN' });
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date('2026-09-01T00:00:00Z'), keyUnits: 21_000_000n } });
}

const ver = async (uid: string, itemCode: string, n: number) =>
  prisma.$transaction((tx) => addUserItemByCode(tx, uid, itemCode, n, 0, 'EARNED', 'UNKNOWN'));

async function klavyeAc(uid: string, tier: Tier, plus: number) {
  return prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus, trialEndsAt: null, origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'test' }),
  );
}

/** Tek kuşanılı klavye kuralı: önce öteki çıkar. */
async function kusan(uid: string, id: string) {
  await prisma.skKeyboard.updateMany({ where: { userId: uid, equipped: true }, data: { equipped: false } });
  await prisma.skKeyboard.update({ where: { id }, data: { equipped: true } });
}

let tickerNo = 0;
async function lansman(): Promise<string> {
  const l = await lansmanYap(KURUCU, { name: 'Forge manip', ticker: `FMP${++tickerNo}`, devBuy: 0, antiSniper: false, vestPct: 0 }, new Date());
  lansmanlar.push(l.id);
  return l.id;
}

async function durum(uid: string) {
  const esya = async (kod: string) =>
    (await prisma.userItem.findFirst({ where: { userId: uid, level: 0, item: { itemCode: kod } } }))?.quantity ?? 0;
  return {
    gold: await esya('GOLD'),
    copy: await esya('REFINEMENT_COPY_SCROLL'),
    boost: await esya('REFINEMENT_BOOST_SCROLL'),
    roll: await prisma.skRoll.count({ where: { userId: uid } }),
    log: await prisma.skForgeLog.count({ where: { userId: uid } }),
    gecit: await prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_FORGE_COST' } }),
    klavyeler: (await prisma.skKeyboard.findMany({ where: { userId: uid }, orderBy: { serial: 'asc' }, select: { serial: true, status: true, equipped: true } }))
      .map((k) => `${k.serial}:${k.status}:${k.equipped}`)
      .join(','),
  };
}

/** Harcanmış (`CONSUMED`) klavyede OPEN manip pozisyonu — değişmez: hep 0. */
const yetimPozisyon = async () => {
  const acik = await prisma.skManipPosition.findMany({ where: { status: 'OPEN', userId: { in: [M, Y] } }, select: { keyboardId: true } });
  const ids = acik.map((p) => p.keyboardId).filter((x): x is string => x != null);
  return prisma.skKeyboard.count({ where: { id: { in: ids }, status: 'CONSUMED' } });
};

let sayac = 0;
const yeniKimlik = () => `fmanip-${Date.now().toString(36)}-${(sayac++).toString(36).padStart(4, '0')}`;
const vurus = (uid: string, body: { keyboardId: string; materialId: string }) =>
  request(app)
    .post('/sk/forge/strike')
    .set('Authorization', auth(uid))
    .send({ strikeId: yeniKimlik(), keyboardId: body.keyboardId, boost: true, copy: false, materialId: body.materialId });
const onizle = (uid: string, keyboardId: string, materialId: string) =>
  request(app).get(`/sk/forge/preview/${keyboardId}?boost=1&copy=0&material=${materialId}`).set('Authorization', auth(uid));

/** Kit Master'ı +1: klavyenin ilk adımı açılsın. */
async function masterHazirla(uid: string) {
  const e = await request(app).get('/sk/forge/items').set('Authorization', auth(uid));
  const master = e.body.masters[0].id;
  const r = await request(app).post('/sk/forge/strike').set('Authorization', auth(uid)).send({ strikeId: yeniKimlik(), keyboardId: master, boost: true, copy: true });
  expect([r.status, r.body.item?.plus]).toEqual([201, 1]);
  await ver(uid, 'REFINEMENT_BOOST_SCROLL', 5);
  await ver(uid, 'GOLD', 2_000);
}

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  await seed();
  await seedGames();
  await seedCategories();
  await seedItems();
  await seedMasterItems();
  await kurucuAc(KURUCU);
  for (const id of [M, Y]) await kullanici(id);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  await bayrak(SK_FORGE_BAYRAGI, true);
  await bayrak(SK_LAUNCH_BAYRAGI, true);
  await bayrak(SK_MANIP_BAYRAGI, true);
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
  for (const id of [M, Y]) await bagla(id);
  for (const id of [M, Y]) await masterHazirla(id);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) {
    for (const id of lansmanlar) await redisClient.del(AKIS_ANAHTARI(id));
    await redisClient.close();
  }
  await prisma.$disconnect();
});

describe('Quantum Reforge malzemesi · açık manip pozisyonu (Blok 89)', () => {
  let hedef = '';
  let kopya = '';
  let pozisyon = '';

  it('FMP1 · manip pozisyonlu kopya: kotasyon MATERIAL_IN_USE, vuruş 409, yazım yok', async () => {
    hedef = (await klavyeAc(M, 'standard', 0)).id;
    kopya = (await klavyeAc(M, 'standard', 0)).id;
    await kusan(M, kopya);
    const inst = await lansman();
    const p = await pozisyonAc(M, inst, { side: 'long', margin: 100 });
    pozisyon = p.id;
    expect(p.keyboard?.id).toBe(kopya); // vakum: pozisyon gerçekten bu kopyayla açıldı
    expect(await prisma.activeMission.count({ where: { userId: M, keyboardRef: kopya } })).toBe(0); // terminal pozisyonu YOK

    const o = await onizle(M, hedef, kopya);
    expect(o.status).toBe(200);
    expect(o.body.copies.find((c: { id: string }) => c.id === kopya)).toMatchObject({ openPosition: true });
    expect(o.body.blocker).toBe('MATERIAL_IN_USE');
    expect(o.body.blockerText).toEqual({ en: 'That copy carries an open position.', tr: 'O kopyada açık bir pozisyon var.' });

    const once = await durum(M);
    const r = await vurus(M, { keyboardId: hedef, materialId: kopya });
    expect([r.status, r.body.code, r.body.message]).toEqual([409, 'MATERIAL_IN_USE', 'That copy carries an open position.']);
    // KARAR 85 (d): vuruş reddi önizlemenin cümlesini gövdede taşır (`details`, istemciye açık).
    expect(r.body.details).toEqual({ blocker: 'MATERIAL_IN_USE', ...o.body.blockerText });
    expect(await durum(M)).toEqual(once);
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kopya } })).toMatchObject({ status: 'ACTIVE', equipped: true });
    expect((await prisma.skManipPosition.findUniqueOrThrow({ where: { id: pozisyon } })).status).toBe('OPEN');
  });

  it('FMP2 · pozisyon kapanınca aynı kopya harcanır; harcanmış klavyede açık manip pozisyonu yok', async () => {
    await pozisyonKapat(M, pozisyon);
    const o = await onizle(M, hedef, kopya);
    expect(o.body.copies.find((c: { id: string }) => c.id === kopya)).toMatchObject({ openPosition: false });
    expect(o.body.blocker).toBeNull();
    const r = await vurus(M, { keyboardId: hedef, materialId: kopya });
    expect(r.status).toBe(201);
    expect(r.body.log).toMatchObject({ copy: false, materialKeyboardId: kopya });
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kopya } })).toMatchObject({ status: 'CONSUMED', equipped: false });
    expect(await yetimPozisyon()).toBe(0);
  });

  it('FMP3 · yarış: pozisyon kotasyondan sonra, harcamadan önce doğarsa vuruş kilit altında yeniden bakar → 409', async () => {
    const yHedef = (await klavyeAc(Y, 'standard', 0)).id;
    const yKopya = (await klavyeAc(Y, 'standard', 0)).id;
    await kusan(Y, yKopya);
    const inst = await lansman();
    const once = await durum(Y);

    // Manip açılışının kilit deseni (`kusanilmisKilitli`: kuşanılı satır FOR SHARE) ve
    // yazdığı satır; işlem açık tutulur, vuruş kotasyonu geçip satır kilidinde beklesin.
    let birak!: () => void;
    const kapi = new Promise<void>((r) => { birak = r; });
    const tutucu = prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM "SkKeyboard" WHERE "userId" = ${Y} AND equipped FOR SHARE`;
      await tx.skManipPosition.create({
        data: { id: `fmp3-${Date.now()}`, instrument: inst, userId: Y, side: 'long', marginP1x: 10_000, leverage: 1, qty: 1, entry: 1, liq: 0.1, gold: 0, keyboardId: yKopya, openKey: `${Y}:${inst}`, openedAt: new Date() },
      });
      await kapi;
    }, { timeout: 20_000 });

    const vurusSozu = vurus(Y, { keyboardId: yHedef, materialId: yKopya }).then((r) => r);
    // Vuruş kopya satırının kilidinde beklemeye düşene dek bekle (kotasyon geçti demek).
    let bekliyor = false;
    for (let i = 0; i < 100 && !bekliyor; i++) {
      const [s] = await prisma.$queryRaw<{ n: bigint }[]>`
        SELECT count(*)::bigint AS n FROM pg_stat_activity
        WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE '%UPDATE%SkKeyboard%'`;
      bekliyor = Number(s.n) > 0;
      if (!bekliyor) await new Promise((r) => setTimeout(r, 50));
    }
    expect(bekliyor).toBe(true); // vakum: vuruş gerçekten kotasyonu geçip harcamada bekledi
    birak();
    await tutucu;
    const r = await vurusSozu;

    expect([r.status, r.body.code]).toEqual([409, 'MATERIAL_IN_USE']);
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: yKopya } })).toMatchObject({ status: 'ACTIVE' });
    const { klavyeler, ...gerisi } = await durum(Y);
    const { klavyeler: onceK, ...onceGerisi } = once;
    expect(gerisi).toEqual(onceGerisi);
    expect(klavyeler).toBe(onceK);
    expect(await yetimPozisyon()).toBe(0);
  }, 60_000);
});
