/**
 * EFSANE ÜRETİM KAYNAKLARI — dalga 3 birleşimi (2026-09-29)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * `efsane.kaynaklar.ts` S3-B'de üç `null` kaynakla doğdu; S3-A (KEYS façade)
 * ve M2 (`SkKeyboard`) `sk`ye girince `keys` ve `klavye` bağlandı. Bu dosya
 * ÜRETİM kaynaklarını gerçek DB'de ölçer (fikstür yok):
 *
 *   Q1 KEYS: bakiye `SkWallet.keyUnits`, hareket façade'dan; yetmezse 409
 *      `NO_KEYS` ve hiçbir şey oynamaz; aynı anahtar ikinci kez yazmaz.
 *   Q2 Klavye: devre uygun PAL = kalıcı, ACTIVE, efsaneye dönüşmemiş KEYBOARD;
 *      deneme PAL'i, Master ve başka kademe sayılmaz; yak → `legend`;
 *      efsaneyiDusur → `EMBER` (satır silinmez); oy ağırlığı keysSpent'ten.
 *   Q3 Uçtan uca devir: iki devir `tahtiAl` üretim kaynaklarıyla — KEYS düşer,
 *      PAL Satoshi's Keyboard olur, önceki bekçinin satırı EMBER'e geçer.
 */
import type { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { HttpError } from '../../src/core/types/error';
import { URETIM_KAYNAKLARI } from '../../src/features/sk-efsane/efsane.kaynaklar';
import { tahtiAl } from '../../src/features/sk-efsane/efsane.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { resetDatabase } from '../utils/resetDatabase';

const KEYS = 100_000_000n;
const PRICE = 21_000_000n;
const A = 'sk_efkay_a_00000000000001';
const B = 'sk_efkay_b_00000000000001';
const T0 = new Date('2026-10-05T12:00:00Z');

const keys = URETIM_KAYNAKLARI.keys!;
const klavye = URETIM_KAYNAKLARI.klavye!;
const tx = <T>(f: (t: Prisma.TransactionClient) => Promise<T>): Promise<T> => prisma.$transaction(f);

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: `u_${id.slice(9, 10)}`, email: null, isGuest: false, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date('2026-09-01T00:00:00Z') } });
}

async function klavyeAc(uid: string, g: { tier: 'pal' | 'primal'; kind?: 'KEYBOARD' | 'MASTER'; trial?: boolean; keysSpent?: bigint }) {
  const k = await tx((t) =>
    klavyeYarat(t, uid, {
      kind: g.kind ?? 'KEYBOARD', tier: g.tier, trialEndsAt: g.trial ? new Date(Date.now() + 60_000) : null,
      origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'efsane kaynak testi',
    }),
  );
  if (g.keysSpent) await prisma.skKeyboard.update({ where: { id: k.id }, data: { keysSpent: g.keysSpent.toString() } });
  return k;
}

const hareket = (uid: string, n: bigint, kind: 'SK_VOTE_LOCK' | 'SK_VOTE_RETURN', anahtar: string) => ({
  userId: uid, keyUnits: n, kind, idempotencyKey: `test:efkay:${process.pid}:${anahtar}`, refId: anahtar, description: 'efsane kaynak testi',
});

async function reddi(p: Promise<unknown>): Promise<{ status: number; code?: string }> {
  try {
    await p;
  } catch (e) {
    if (e instanceof HttpError) return { status: e.statusCode, code: e.code };
    throw e;
  }
  throw new Error('reddedilmesi beklenirdi');
}

beforeAll(async () => {
  await resetDatabase();
  for (const id of [A, B]) await hesapAc(id);
  const game = await prisma.game.create({ data: { name: 'gefk', slug: 'gefk', description: 'efsane kaynak', status: 'ACTIVE', icon: '', gameCode: 'GEFK' } });
  for (const [itemCode, name] of [['SK_KEYBOARD', 'Keyboard'], ['SK_MASTER', 'Master']] as const) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'efsane kaynak', imageUrl: '', status: 'ACTIVE' } });
  }
}, 60_000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Q1 · KEYS üretim kaynağı (façade)', () => {
  it('bakiye keyUnits; ekle/düş façade; yetmezse NO_KEYS, bakiye aynı; aynı anahtar ikinci kez yazmaz', async () => {
    expect(await tx((t) => keys.bakiye(t, A))).toBe(0n);
    await tx((t) => keys.ekle(t, hareket(A, KEYS, 'SK_VOTE_RETURN', 'a-ekle')));
    await tx((t) => keys.ekle(t, hareket(A, KEYS, 'SK_VOTE_RETURN', 'a-ekle'))); // tekrar
    expect(await tx((t) => keys.bakiye(t, A))).toBe(KEYS);
    expect(await reddi(tx((t) => keys.dus(t, hareket(A, 2n * KEYS, 'SK_VOTE_LOCK', 'a-fazla'))))).toEqual({ status: 409, code: 'NO_KEYS' });
    expect(await tx((t) => keys.bakiye(t, A))).toBe(KEYS);
    await tx((t) => keys.dus(t, hareket(A, KEYS / 4n, 'SK_VOTE_LOCK', 'a-kilit')));
    expect(await tx((t) => keys.bakiye(t, A))).toBe(KEYS - KEYS / 4n);
    const m = await prisma.economyMutation.findUniqueOrThrow({ where: { idempotencyKey: `test:efkay:${process.pid}:a-kilit` } });
    expect([m.kind, m.deltaKeyUnits]).toEqual(['SK_VOTE_LOCK', -(KEYS / 4n)]);
    expect(await prisma.economyMutation.count({ where: { idempotencyKey: `test:efkay:${process.pid}:a-ekle` } })).toBe(1);
  });
});

describe('Q2 · klavye üretim kaynağı (SkKeyboard)', () => {
  it('PAL sahipleri yalnız kalıcı ACTIVE PAL; yak → legend; düşür → EMBER; ağırlık keysSpent', async () => {
    await klavyeAc(B, { tier: 'pal', trial: true }); // deneme PAL'i sayılmaz
    await klavyeAc(B, { tier: 'pal', kind: 'MASTER' }); // Master sayılmaz
    await klavyeAc(B, { tier: 'primal' }); // başka kademe sayılmaz
    expect(await tx((t) => klavye.palSahipleri(t))).toEqual([]);
    expect(await tx((t) => klavye.pal(t, B))).toBeNull();

    const pal = await klavyeAc(B, { tier: 'pal', keysSpent: 3n * KEYS });
    await klavyeAc(B, { tier: 'primal', keysSpent: KEYS });
    expect(await tx((t) => klavye.palSahipleri(t))).toEqual([B]);
    expect(await tx((t) => klavye.pal(t, B))).toEqual({ keyboardId: pal.id, serial: pal.serial });
    expect(await tx((t) => klavye.forgeKeyUnits(t, B))).toBe(4n * KEYS);

    expect(await tx((t) => klavye.yak(t, B, pal.id))).toEqual({ serial: pal.serial });
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: pal.id } })).legend).toBe(true);
    expect(await tx((t) => klavye.palSahipleri(t))).toEqual([]); // bir daha PAL sayılmaz
    expect(await reddi(tx((t) => klavye.yak(t, B, pal.id)))).toEqual({ status: 409, code: 'PAL_REQUIRED' });
    expect(await tx((t) => klavye.forgeKeyUnits(t, B))).toBe(4n * KEYS); // yanan PAL'in forge KEYS'i dâhil

    await tx((t) => klavye.efsaneyiDusur(t, B));
    const son = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: pal.id } });
    expect([son.status, son.legend]).toEqual(['EMBER', true]); // silinmez, kaybedilir
    expect(await tx((t) => klavye.forgeKeyUnits(t, B))).toBe(KEYS); // kaybedilenin ağırlığı düşer
  });
});

describe('Q3 · devir üretim kaynaklarıyla uçtan uca', () => {
  it('ilk devir boş tahttan; ikinci devir kalkansız bekçiden — KEYS düşer, önceki efsane EMBER', async () => {
    await prisma.skWallet.update({ where: { userId: A }, data: { keyUnits: PRICE } });
    await prisma.skWallet.update({ where: { userId: B }, data: { keyUnits: PRICE } });
    const palA = await klavyeAc(A, { tier: 'pal' });
    const palB = await klavyeAc(B, { tier: 'pal' });

    const r1 = await tahtiAl(A, undefined, T0);
    expect([r1.no, r1.fromNo, r1.palSerial]).toEqual([1, null, palA.serial]);
    expect((await prisma.skWallet.findUniqueOrThrow({ where: { userId: A } })).keyUnits).toBe(0n);
    expect((await prisma.skKeyboard.findUniqueOrThrow({ where: { id: palA.id } })).legend).toBe(true);

    const r2 = await tahtiAl(B, palB.id, new Date(T0.getTime() + 60_000));
    expect([r2.no, r2.fromNo, r2.palSerial]).toEqual([2, 1, palB.serial]);
    expect((await prisma.skWallet.findUniqueOrThrow({ where: { userId: B } })).keyUnits).toBe(0n);
    const eskiA = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: palA.id } });
    expect([eskiA.status, eskiA.legend]).toEqual(['EMBER', true]);
    const yeniB = await prisma.skKeyboard.findUniqueOrThrow({ where: { id: palB.id } });
    expect([yeniB.status, yeniB.legend]).toEqual(['ACTIVE', true]);
    const bekciler = await prisma.skKeeper.findMany({ orderBy: { no: 'asc' }, select: { no: true, userId: true, status: true } });
    expect(bekciler).toEqual([
      { no: 1, userId: A, status: 'HANDED' },
      { no: 2, userId: B, status: 'ACTIVE' },
    ]);
  });
});
