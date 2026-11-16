/**
 * QUANTUM REFORGE KEYS + AYNI EŞYA + PAKET KEYS + HEDİYE PAKETİ — GERÇEK DB (S2-k, 2026-10-02)
 * Denetim `DENETIM-EKSILTME-2026-10-01.json` › S2-k; prototip `screens/forge/Recipe.tsx`
 * (KEYS satırı, malzeme düğmeleri, kayıp beyanı) · `store/forgeRules.ts` · `store/store.ts`
 * (`forgeStrike`, `openPack({ gift })`) · `sim/packs.ts` (KEYS 1,5 / 2,5).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  FK1 — Standard +10 → Paragon dönüşümü KEYS ister: KEYS yokken 409 NO_KEYS +
 *        dürüst cümle (bedel, bakiye, tek kaynak), hiçbir şey yazılmaz; KEYS
 *        gelince vuruş `deltaKeyUnits` ile TAM bedeli düşer; `costKeys` ve
 *        `keysSpent` gerçek; eşya Paragon +0.
 *  FK2 — Başarısız dönüşümde de KEYS harcanır (prototip `upgrade`), eşya yanmaz.
 *  FM1 — Aynı eşya malzemesi: aday listesi (yalnız aynı kademe +, kalıcı klavye),
 *        kotasyonda kayıp beyanı; vuruş Copy Scroll'a dokunmaz, kopya CONSUMED,
 *        envanterden düşer, bataryası ve kuşanması hayatta kalana geçer; defter
 *        `materialKeyboardId` taşır; aynı strikeId başka malzemeyle 409.
 *  FM2 — Malzeme engelleri: özdeş değil · deneme · harcanmış kopya · Master'a
 *        kopya yok · açık pozisyonlu kopya MATERIAL_IN_USE.
 *  PK1 — Paket KEYS: katalogda üçüncü sütun; KEYS yokken 409 INSUFFICIENT_KEYS,
 *        yazım yok; KEYS ile açılış fiyat + zincir ücretini keyUnits'ten düşer,
 *        geri alım %85'i (prototip yuvarlaması) geri verir.
 *  PG1 — Hediye paketi: katalogda `gift.available`; ücretsiz Cosmetic Pack, gold
 *        oynamaz; aynı openingId aynı cevap; ikinci hediye 409 GIFT_PACK_USED;
 *        Scroll'da 400; geri alım 170 gold; eşzamanlı iki hediye → tek açılış.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { SK_CUZDAN_BAYRAGI, SK_FORGE_BAYRAGI, SK_PAKET_BAYRAGI } from '../../src/features/sk/sk.kimlikli.route';
import { FORGE_PARAMS, KAYIP_BEYANI } from '../../src/features/sk-forge/engel.rules';
import { rollBps } from '../../src/features/sk-klavye/dice.rules';
import { nextStep, stepCost } from '../../src/features/sk-klavye/forge.rules';
import type { Tier } from '../../src/features/sk-klavye/keyboard.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import * as kesimKaynak from '../../src/features/sk-kesim/kesim.kaynak';
import { addUserItemByCode, getUserItems } from '../../src/features/user/item/user.item.service';
import { createMockAnonToken, createMockIdToken } from '../../src/test-support/firebase-auth.mock';
import { seedCategories, seedGames, seedItems, seedMasterItems } from '../../src/seed/start';
import { seed } from '../seed/seed.start';
import { resetDatabase } from '../utils/resetDatabase';

const K = 'sk_fkeys_keys_00000000000001';
const M = 'sk_fkeys_malzeme_000000000001';
const P = 'sk_fkeys_paket_0000000000001';
const H = 'sk_fkeys_hediye_000000000001';
const HY = 'sk_fkeys_hediye_yaris_0000001';
const epostaOf = (uid: string) => `${uid.replace(/_/g, '.')}@test.local`;
const auth = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;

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
    data: {
      id,
      username: id.slice(0, 20),
      email: epostaOf(id),
      identities: { email: [epostaOf(id)] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
      birthDate: new Date('1990-01-01'),
    },
  });
}

/** Gerçek bağlama yolu: h.34 paketi + G4 kiti (gold 300 · 3 Copy/1 Boost · klavye · Master). */
async function bagla(uid: string) {
  const r = await request(app)
    .post('/sk/wallet/link')
    .set('Authorization', `Bearer ${createMockIdToken(uid, epostaOf(uid), true, 'apple.com')}`)
    .send({ provider: 'APPLE' });
  expect(r.status).toBe(201);
}

const ver = async (uid: string, itemCode: string, n: number) =>
  prisma.$transaction((tx) => addUserItemByCode(tx, uid, itemCode, n, 0, 'EARNED', 'UNKNOWN'));

let keysSayac = 0;
/** KEYS'in tek gerçek kaynağının geçidi (kesim ödülü türü; GAMEPLAY). */
async function keysVer(uid: string, units: bigint) {
  await applyMutation({
    userId: uid,
    kind: 'SK_CUTOFF_REWARD',
    source: 'GAMEPLAY',
    deltaKeyUnits: units,
    idempotencyKey: `test-sk-forge-keys:${uid}:${keysSayac++}`,
  });
}
const keyUnits = async (uid: string) => (await prisma.skWallet.findUniqueOrThrow({ where: { userId: uid } })).keyUnits;

async function klavyeAc(uid: string, g: { kind?: 'KEYBOARD' | 'MASTER'; tier: Tier; plus: number; trial?: boolean }) {
  return prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, {
      kind: g.kind ?? 'KEYBOARD',
      tier: g.tier,
      plus: g.plus,
      trialEndsAt: g.trial ? new Date(Date.now() + 3_600_000) : null,
      origin: 'EARNED',
      acquisition: 'UNKNOWN',
      sourceLabel: 'test',
    }),
  );
}

async function durum(uid: string) {
  const esya = async (kod: string) =>
    (await prisma.userItem.findFirst({ where: { userId: uid, level: 0, item: { itemCode: kod } } }))?.quantity ?? 0;
  return {
    gold: await esya('GOLD'),
    copy: await esya('REFINEMENT_COPY_SCROLL'),
    boost: await esya('REFINEMENT_BOOST_SCROLL'),
    keyUnits: (await keyUnits(uid)).toString(),
    roll: await prisma.skRoll.count({ where: { userId: uid } }),
    log: await prisma.skForgeLog.count({ where: { userId: uid } }),
    gecit: await prisma.economyMutation.count({ where: { userId: uid, kind: 'SK_FORGE_COST' } }),
    klavyeler: (await prisma.skKeyboard.findMany({ where: { userId: uid }, orderBy: { serial: 'asc' }, select: { tier: true, plus: true, status: true } }))
      .map((k) => `${k.tier}+${k.plus}:${k.status}`)
      .join(','),
  };
}

let sayac = 0;
const yeniKimlik = () => `fkeys-${Date.now().toString(36)}-${(sayac++).toString(36).padStart(4, '0')}`;
const vurus = (uid: string, body: { keyboardId: string; boost: boolean; copy?: boolean; materialId?: string | null; strikeId?: string }) =>
  request(app)
    .post('/sk/forge/strike')
    .set('Authorization', auth(uid))
    .send({ strikeId: body.strikeId ?? yeniKimlik(), keyboardId: body.keyboardId, boost: body.boost, copy: body.copy ?? true, ...(body.materialId !== undefined ? { materialId: body.materialId } : {}) });
const onizle = (uid: string, keyboardId: string, q = '') =>
  request(app).get(`/sk/forge/preview/${keyboardId}${q}`).set('Authorization', auth(uid));

/** Oyuncu tohumunu değiştirerek sıradaki atışı koşula uyan tohumu bul (sır yalnız TEST tarafında okunur). */
async function tohumBul(uid: string, kosul: (bps: number) => boolean): Promise<number> {
  for (let i = 0; i < 300; i++) {
    const s = await prisma.skSeed.findFirstOrThrow({ where: { userId: uid, revealedAt: null } });
    const w = await prisma.skWallet.findUniqueOrThrow({ where: { userId: uid } });
    const bps = rollBps(s.serverSeed, w.clientSeed!, s.nonceCount);
    if (kosul(bps)) return bps;
    const hex = (i + 1).toString(16).padStart(8, '0') + 'cd';
    const r = await request(app).post('/sk/forge/client-seed').set('Authorization', auth(uid)).send({ clientSeed: hex });
    expect(r.status).toBe(200);
  }
  throw new Error('uygun tohum bulunamadı');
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
  for (const id of [K, M, P, H, HY]) await kullanici(id);
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_CUZDAN_BAYRAGI, true);
  await bayrak(SK_FORGE_BAYRAGI, true);
  await bayrak(SK_PAKET_BAYRAGI, true);
  for (const id of [K, M, P, H, HY]) await bagla(id);
}, 120_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('Quantum Reforge KEYS (S2-k)', () => {
  const donusum = stepCost(nextStep({ tier: 'standard', plus: 10 }), FORGE_PARAMS);

  it('FK1 · KEYS yokken 409 NO_KEYS + dürüst cümle, yazım yok; KEYS gelince tam bedel düşer, keysSpent/costKeys gerçek', async () => {
    expect(donusum.key).toBeGreaterThan(0); // vakum: dönüşüm gerçekten KEYS ister
    const kb = await klavyeAc(K, { tier: 'standard', plus: 10 });
    await klavyeAc(K, { kind: 'MASTER', tier: 'paragon', plus: 0 });

    const o = await onizle(K, kb.id, '?boost=1');
    expect(o.status).toBe(200);
    expect(o.body).toMatchObject({
      step: { type: 'transform', from: { tier: 'standard', plus: 10 }, to: { tier: 'paragon', plus: 0 }, index: 10 },
      cost: { gold: donusum.gold, usd: donusum.usd * 100, keys: donusum.key },
      blocker: 'NO_KEYS',
      balances: { keys: 0 },
      failNote: KAYIP_BEYANI,
    });
    const keysMetni = `${(donusum.key / 1e8).toFixed(4)} KEYS`;
    // Onay 290 (3b): mod adı Craft → Ranked (plan § 0.3 «Canlı dil»); cümlenin geri kalanı aynı.
    // KARAR 55 (f): hiçbir KEYS kulvarı takılı değil → kaynak satırı "henüz ödemiyor"; bedel yine gösterilir.
    expect(o.body.blockerText.en).toBe(
      `This step needs ${keysMetni}. You have 0.0000 KEYS. Ranked ranking doesn't pay KEYS yet; KEYS can't be bought.`,
    );
    // KARAR 52 (i): TR cümlede KEYS TR ayracıyla (`0,6723 KEYS`).
    expect(o.body.blockerText.tr).toContain(`Bu adım ${keysMetni.replace('.', ',')} ister. Sende 0,0000 KEYS var.`);
    expect(JSON.stringify(o.body)).not.toMatch(/not in the game|aren’t in the game|NFT|mint/i);

    const once = await durum(K);
    const r = await vurus(K, { keyboardId: kb.id, boost: true });
    expect([r.status, r.body.code]).toEqual([409, 'NO_KEYS']);
    expect(await durum(K)).toEqual(once);

    await keysVer(K, BigInt(donusum.key) + 5n);
    const s = await vurus(K, { keyboardId: kb.id, boost: true });
    expect(s.status).toBe(201);
    expect(s.body.success).toBe(true);
    expect(s.body.item).toMatchObject({ id: kb.id, tier: 'paragon', plus: 0, name: "Satoshi's Keyboard Paragon +0" });
    expect(s.body.log.cost).toEqual({ gold: donusum.gold, usd: donusum.usd * 100, keys: donusum.key });
    expect(await keyUnits(K)).toBe(5n);
    const satir = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kb.id } });
    expect(satir.keysSpent.toFixed(0)).toBe(String(donusum.key));
    const log = await prisma.skForgeLog.findUniqueOrThrow({ where: { userId_strikeId: { userId: K, strikeId: s.body.log.id } } });
    expect(log.costKeys.toFixed(0)).toBe(String(donusum.key));
    const gecit = await prisma.economyMutation.findFirstOrThrow({ where: { userId: K, kind: 'SK_FORGE_COST', refId: s.body.log.id } });
    expect(gecit.deltaKeyUnits).toBe(-BigInt(donusum.key));
  });

  it('FK2 · başarısız dönüşümde KEYS yine harcanır, eşya yanmaz', async () => {
    const kb = await klavyeAc(K, { tier: 'standard', plus: 10 });
    await ver(K, 'REFINEMENT_COPY_SCROLL', 5);
    await keysVer(K, BigInt(donusum.key));
    const kotu = await tohumBul(K, (b) => b >= 5_000); // dönüşüm şansı %50
    const once = await durum(K);
    const r = await vurus(K, { keyboardId: kb.id, boost: false });
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({ success: false, roll: { bps: kotu }, item: { tier: 'standard', plus: 10 } });
    const sonra = await durum(K);
    expect(BigInt(once.keyUnits) - BigInt(sonra.keyUnits)).toBe(BigInt(donusum.key));
    expect(sonra.copy).toBe(once.copy - 1);
    const satir = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kb.id } });
    expect(satir.keysSpent.toFixed(0)).toBe(String(donusum.key));
  }, 60_000);
});

describe('Quantum Reforge aynı eşya malzemesi (S2-k)', () => {
  let kit: { keyboard: string; master: string };
  beforeAll(async () => {
    const e = await request(app).get('/sk/forge/items').set('Authorization', auth(M));
    kit = { keyboard: e.body.keyboards[0].id, master: e.body.masters[0].id };
    // Master +1: klavyenin ilk adımı açılsın.
    expect((await vurus(M, { keyboardId: kit.master, boost: true })).body.item.plus).toBe(1);
    await ver(M, 'REFINEMENT_BOOST_SCROLL', 5);
  });

  it('FM1 · kotasyon adayları + beyan; vuruş kopyayı harcar, Copy Scroll dokunulmaz; batarya + kuşanma geçer', async () => {
    const hayatta = await klavyeAc(M, { tier: 'standard', plus: 0 });
    const farkli = await klavyeAc(M, { tier: 'standard', plus: 1 });
    const deneme = await klavyeAc(M, { tier: 'standard', plus: 0, trial: true });
    const kopyaSatiri = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kit.keyboard } });
    expect(kopyaSatiri.equipped).toBe(true); // kitin klavyesi kuşanılı doğar

    const o = await onizle(M, hayatta.id, `?copy=0&material=${kit.keyboard}`);
    expect(o.status).toBe(200);
    expect(o.body.blocker).toBeNull();
    expect(o.body.material).toEqual({ type: 'item', keyboardId: kit.keyboard });
    expect(o.body.copies).toEqual([
      { id: kit.keyboard, tier: 'standard', plus: 0, serial: kopyaSatiri.serial, equipped: true, openPosition: false },
    ]);
    expect(o.body.copies.map((c: { id: string }) => c.id)).not.toContain(farkli.id);
    expect(o.body.copies.map((c: { id: string }) => c.id)).not.toContain(deneme.id);
    expect(o.body.failNote).toEqual({ en: 'On failure the item never burns. Materials are used up, costs are spent.', tr: KAYIP_BEYANI.tr });
    expect((await onizle(M, hayatta.id)).body.material).toEqual({ type: 'copy' });

    const once = await durum(M);
    const kimlik = yeniKimlik();
    const r = await vurus(M, { keyboardId: hayatta.id, boost: true, copy: false, materialId: kit.keyboard, strikeId: kimlik });
    expect(r.status).toBe(201);
    expect(r.body.success).toBe(true);
    expect(r.body.log).toMatchObject({ copy: false, materialKeyboardId: kit.keyboard, toPlus: 1 });
    expect(r.body.item).toMatchObject({ id: hayatta.id, plus: 1, equipped: true, batteryPlay: 6, batteryRanked: 6 });
    const sonra = await durum(M);
    expect(sonra.copy).toBe(once.copy); // Copy Scroll'a dokunulmadı
    expect(sonra.boost).toBe(once.boost - 1);

    const kopya = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kit.keyboard } });
    expect(kopya).toMatchObject({ status: 'CONSUMED', equipped: false });
    expect((await prisma.userItem.findUniqueOrThrow({ where: { id: kopya.userItemId } })).quantity).toBe(0);
    const items = await request(app).get('/sk/forge/items').set('Authorization', auth(M));
    expect(items.body.keyboards.map((k: { id: string }) => k.id)).not.toContain(kit.keyboard);
    const envanter = (await getUserItems({ query: { limit: 100 } } as never, M)) as { data: Array<{ id: string }> };
    expect(envanter.data.map((x) => x.id)).not.toContain(kopya.userItemId);

    // Aynı strikeId: aynı malzeme aynı cevap; başka malzeme 409.
    const tekrar = await vurus(M, { keyboardId: hayatta.id, boost: true, copy: false, materialId: kit.keyboard, strikeId: kimlik });
    expect([tekrar.status, tekrar.body.log.id]).toEqual([200, kimlik]);
    const baska = await vurus(M, { keyboardId: hayatta.id, boost: true, copy: false, materialId: farkli.id, strikeId: kimlik });
    expect([baska.status, baska.body.code]).toEqual([409, 'STRIKE_ID_REUSED']);
    const scroll = await vurus(M, { keyboardId: hayatta.id, boost: true, copy: true, strikeId: kimlik });
    expect([scroll.status, scroll.body.code]).toEqual([409, 'STRIKE_ID_REUSED']);
  });

  it('FM2 · özdeş değil · deneme · harcanmış · Master · açık pozisyon → kod, yazım yok', async () => {
    const hedef = await klavyeAc(M, { tier: 'standard', plus: 0 });
    const farkli = await klavyeAc(M, { tier: 'standard', plus: 1 });
    const deneme = await klavyeAc(M, { tier: 'standard', plus: 0, trial: true });
    const once = await durum(M);
    for (const [materialId, kod] of [
      [farkli.id, 'MATERIAL_NOT_IDENTICAL'],
      [deneme.id, 'MATERIAL_NOT_IDENTICAL'],
      [kit.keyboard, 'MATERIAL_NOT_IDENTICAL'], // FM1'de harcandı (CONSUMED)
      [hedef.id, 'MATERIAL_NOT_IDENTICAL'], // kendisi
      ['yok-boyle-bir-klavye', 'MATERIAL_NOT_IDENTICAL'],
    ] as const) {
      const r = await vurus(M, { keyboardId: hedef.id, boost: true, copy: false, materialId });
      expect([materialId, r.status, r.body.code]).toEqual([materialId, 409, kod]);
    }
    const bos = await vurus(M, { keyboardId: hedef.id, boost: true, copy: false });
    expect([bos.status, bos.body.code]).toEqual([409, 'MATERIAL_REQUIRED']);
    expect(bos.body.message).toBe('Every strike needs an identical item or a Copy Scroll.');
    // Master'a kopya yok (prototip yalnız klavyede listeler).
    const mo = await onizle(M, kit.master, `?copy=0&material=${hedef.id}`);
    expect([mo.body.copies, mo.body.blocker]).toEqual([[], 'MATERIAL_NOT_IDENTICAL']);

    // Açık pozisyonlu kopya: aday listede işaretli, seçilirse MATERIAL_IN_USE.
    const pozisyonlu = await klavyeAc(M, { tier: 'standard', plus: 0 });
    await prisma.activeMission.create({
      data: {
        userId: M,
        symbol: 'BTCUSDT',
        side: 'ATTACK',
        deploymentIndex: 60_000,
        energyP1x: 1_000,
        baseEnergy: 100,
        status: 'OPEN',
        keyboardRef: pozisyonlu.id,
      } as never,
    });
    const p = await onizle(M, hedef.id, `?copy=0&material=${pozisyonlu.id}`);
    expect(p.body.blocker).toBe('MATERIAL_IN_USE');
    expect(p.body.copies.find((c: { id: string }) => c.id === pozisyonlu.id)).toMatchObject({ openPosition: true });
    const pr = await vurus(M, { keyboardId: hedef.id, boost: true, copy: false, materialId: pozisyonlu.id });
    expect([pr.status, pr.body.code, pr.body.message]).toEqual([409, 'MATERIAL_IN_USE', 'That copy carries an open position.']);
    const { klavyeler, ...gerisi } = await durum(M);
    const { klavyeler: onceKlavyeler, ...onceGerisi } = once;
    expect(gerisi).toEqual(onceGerisi);
    expect(klavyeler.startsWith(onceKlavyeler)).toBe(true); // yalnız yeni açılan pozisyonlu klavye eklendi
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: pozisyonlu.id } })).status).toBe('ACTIVE');
  });
});

describe('Paket KEYS + hediye paketi (S2-k)', () => {
  const ac = (uid: string, body: Record<string, unknown>) =>
    request(app).post('/sk/packs/open').set('Authorization', auth(uid)).send(body);

  it('PK1 · KEYS sütunu; KEYS yokken 409 yazımsız; KEYS ile açılış ve %85 geri alım keyUnits', async () => {
    // KARAR 55: KEYS kazanılabilir hâl (yüklem mock; sahibi sk-craft-kulvar). Yanlışken
    // katalogda `keys` yok ve `POST … keys` 409 PACK_CURRENCY_CLOSED (sk-keys-paket KY1).
    const spy = jest.spyOn(kesimKaynak, 'keysKazanilir').mockResolvedValue(true);
    try {
      await pk1();
    } finally {
      spy.mockRestore();
    }
  });

  async function pk1() {
    const k = await request(app).get('/sk/packs').set('Authorization', auth(P));
    expect(k.status).toBe(200);
    expect(k.body[0]).toMatchObject({ id: 'scroll', price: { keys: 150_000_000 }, chainFee: { keys: 1_000_000 }, buyback: { keys: 127_000_000 }, gift: null });
    expect(k.body[1]).toMatchObject({ id: 'cosmetic', price: { keys: 250_000_000 }, chainFee: { keys: 1_000_000 }, buyback: { keys: 213_000_000 } });

    const r0 = await ac(P, { openingId: 'fkeys-pk1-0001', packId: 'scroll', currency: 'keys' });
    expect([r0.status, r0.body.code]).toEqual([409, 'INSUFFICIENT_KEYS']);
    expect(await prisma.skPackOpening.count({ where: { userId: P } })).toBe(0);
    expect(await prisma.skRoll.count({ where: { userId: P } })).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: P, kind: 'SK_PACK_OPEN' } })).toBe(0);

    await keysVer(P, 200_000_000n);
    const r = await ac(P, { openingId: 'fkeys-pk1-0002', packId: 'scroll', currency: 'keys' });
    expect(r.status).toBe(201);
    expect(r.body.opening).toMatchObject({ currency: 'keys', gift: false, price: 150_000_000, chainFee: 1_000_000, buybackAmount: 127_000_000 });
    expect(r.body.balances.keyUnits).toBe(49_000_000);
    expect(await keyUnits(P)).toBe(49_000_000n);
    const acilis = await prisma.economyMutation.findFirstOrThrow({ where: { userId: P, kind: 'SK_PACK_OPEN', refId: 'fkeys-pk1-0002' } });
    expect(acilis.deltaKeyUnits).toBe(-151_000_000n);

    const g = await request(app).post('/sk/packs/fkeys-pk1-0002/sell-back').set('Authorization', auth(P));
    expect(g.status).toBe(200);
    expect(g.body).toMatchObject({ refund: 127_000_000, currency: 'keys', balances: { keyUnits: 176_000_000 } });
    expect(await keyUnits(P)).toBe(176_000_000n);
  }

  it('PG1 · hediye paketi: ücretsiz, bir kez, idempotent; Scroll 400; geri alım 170 gold', async () => {
    const k0 = await request(app).get('/sk/packs').set('Authorization', auth(H));
    expect(k0.body[1].gift).toEqual({ available: true, valueGold: 200, buyback: 170 });
    const goldOnce = (await prisma.userItem.findFirstOrThrow({ where: { userId: H, level: 0, item: { itemCode: 'GOLD' } } })).quantity;

    const sc = await ac(H, { openingId: 'fkeys-pg1-scroll', packId: 'scroll', gift: true });
    expect([sc.status, sc.body.code]).toEqual([400, 'GIFT_PACK_COSMETIC_ONLY']);

    const r = await ac(H, { openingId: 'fkeys-pg1-0001', packId: 'cosmetic', gift: true });
    expect(r.status).toBe(201);
    expect(r.body.opening).toMatchObject({ gift: true, currency: 'gold', price: 0, chainFee: 0, buybackAmount: 170 });
    expect(r.body.opening.reward.type).toBe('cosmetic');
    expect(r.body.balances.gold).toBe(goldOnce);
    expect((await prisma.skWallet.findUniqueOrThrow({ where: { userId: H } })).giftPackOpenedAt).not.toBeNull();

    const ayni = await ac(H, { openingId: 'fkeys-pg1-0001', packId: 'cosmetic', gift: true });
    expect([ayni.status, ayni.body.opening.id]).toEqual([200, 'fkeys-pg1-0001']);
    const ikinci = await ac(H, { openingId: 'fkeys-pg1-0002', packId: 'cosmetic', gift: true });
    expect([ikinci.status, ikinci.body.code]).toEqual([409, 'GIFT_PACK_USED']);
    expect(await prisma.skPackOpening.count({ where: { userId: H, gift: true } })).toBe(1);
    expect((await request(app).get('/sk/packs').set('Authorization', auth(H))).body[1].gift.available).toBe(false);

    const geri = await request(app).post('/sk/packs/fkeys-pg1-0001/sell-back').set('Authorization', auth(H));
    expect(geri.status).toBe(200);
    expect(geri.body).toMatchObject({ refund: 170, currency: 'gold', balances: { gold: goldOnce + 170 } });
  });

  it('PG2 · eşzamanlı iki hediye isteği (farklı openingId) → tek açılış', async () => {
    const cevaplar = await Promise.all([
      ac(HY, { openingId: 'fkeys-pg2-0001', packId: 'cosmetic', gift: true }),
      ac(HY, { openingId: 'fkeys-pg2-0002', packId: 'cosmetic', gift: true }),
    ]);
    expect(cevaplar.map((c) => c.status).sort()).toEqual([201, 409]);
    expect(cevaplar.find((c) => c.status === 409)!.body.code).toBe('GIFT_PACK_USED');
    expect(await prisma.skPackOpening.count({ where: { userId: HY } })).toBe(1);
  });
});
