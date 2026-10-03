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
 *   Q4 DERSLER KARAR 28: kaybedilen Satoshi's Keyboard deneme DEĞİLDİR —
 *      forge `LEGEND_LOST` (TRIAL değil), DTO `legend`/`lost`/`lostToKeeperNo`
 *      ve ad "Satoshi's Keyboard"; devirde yeni bekçi onu kuşanır, kaybeden
 *      kendi kalıcı klavyesini (seri no'su en küçük, deneme değil) kuşanır.
 *   Q5 DERSLER KARAR 47: malzeme olarak harcanan kopya (`CONSUMED`) oy
 *      ağırlığına girmez; KEYS'i hayatta kalana taşınmaz (o satırın
 *      `keysSpent`i aynı kalır), harcanan satır defter için kalır.
 */
import type { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { HttpError } from '../../src/core/types/error';
import { URETIM_KAYNAKLARI } from '../../src/features/sk-efsane/efsane.kaynaklar';
import { tahtiAl } from '../../src/features/sk-efsane/efsane.service';
import { esyalar, onizleme, vur } from '../../src/features/sk-forge/forge.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { resetDatabase } from '../utils/resetDatabase';

const KEYS = 100_000_000n;
const PRICE = 21_000_000n;
const A = 'sk_efkay_a_00000000000001';
const B = 'sk_efkay_b_00000000000001';
const C = 'sk_efkay_c_00000000000001';
const D = 'sk_efkay_d_00000000000001';
const E = 'sk_efkay_e_00000000000001';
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

async function klavyeAc(uid: string, g: { tier: 'pal' | 'primal' | 'standard'; kind?: 'KEYBOARD' | 'MASTER'; trial?: boolean; keysSpent?: bigint; equipped?: boolean }) {
  const k = await tx((t) =>
    klavyeYarat(t, uid, {
      kind: g.kind ?? 'KEYBOARD', tier: g.tier, trialEndsAt: g.trial ? new Date(Date.now() + 60_000) : null, equipped: g.equipped,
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
  for (const id of [A, B, C, D, E]) await hesapAc(id);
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

describe('Q4 · KARAR 28 — kaybedilen Satoshi\'s Keyboard (üretim kaynaklarıyla)', () => {
  const kusanili = async (uid: string) =>
    (await prisma.skKeyboard.findMany({ where: { userId: uid, equipped: true }, select: { serial: true } })).map((k) => k.serial);

  it('devir kuşandırır; kayıp kendi kalıcı klavyesini kuşandırır; DTO ve forge LOST\'u denemeden ayırır', async () => {
    // Q3 sonu: B bekçi No. 2, palB kuşanılı (yak kuşandırır).
    expect(await prisma.skKeyboard.findFirstOrThrow({ where: { userId: B, legend: true, status: 'ACTIVE' } })).toMatchObject({ equipped: true });

    // C: seri 1 DENEME (kuşanılı), 2 Standard, 3 PAL, 4 Standard.
    const denemeC = await klavyeAc(C, { tier: 'standard', trial: true, equipped: true });
    const kendiC = await klavyeAc(C, { tier: 'standard' });
    const palC = await klavyeAc(C, { tier: 'pal' });
    await klavyeAc(C, { tier: 'standard' });
    const palD = await klavyeAc(D, { tier: 'pal' });
    for (const u of [C, D]) await prisma.skWallet.update({ where: { userId: u }, data: { keyUnits: PRICE } });

    // (4) C devralır: Satoshi's Keyboard kuşanılır, deneme çıkar. (3) B kaybeder:
    // kendi en küçük seri no'lu kalıcı ACTIVE KEYBOARD'u (#3 primal; #1 deneme, #2 Master sayılmaz).
    const r3 = await tahtiAl(C, palC.id, new Date(T0.getTime() + 120_000));
    expect([r3.no, r3.fromNo]).toEqual([3, 2]);
    expect(await kusanili(C)).toEqual([palC.serial]);
    expect(await kusanili(B)).toEqual([3]);

    // D devralır: C kaybeder, kuşanılı olan düştü → deneme #1 DEĞİL, kendi #2.
    const r4 = await tahtiAl(D, palD.id, new Date(T0.getTime() + 180_000));
    expect([r4.no, r4.fromNo]).toEqual([4, 3]);
    expect(await kusanili(D)).toEqual([palD.serial]);
    expect(await kusanili(C)).toEqual([kendiC.serial]);
    expect(denemeC.serial).toBeLessThan(kendiC.serial);

    // (2) DTO: bekçinin klavyesi ve kaybedilen klavye aynı adla, ama durum ayrı.
    const esD = (await esyalar(D)).keyboards.find((k) => k.id === palD.id)!;
    expect(esD).toMatchObject({ name: "Satoshi's Keyboard", legend: true, lost: false, lostToKeeperNo: null, status: 'ACTIVE', equipped: true });
    const esC = await esyalar(C);
    expect(esC.keyboards.find((k) => k.id === palC.id)).toMatchObject({
      name: "Satoshi's Keyboard", legend: true, lost: true, lostToKeeperNo: 4, status: 'EMBER', equipped: false, trialEndsAt: null,
    });
    const esB = (await esyalar(B)).keyboards;
    expect(esB.filter((k) => k.lost).map((k) => [k.serial, k.lostToKeeperNo])).toEqual([[4, null], [6, 3]]); // Q2'nin elle düşürdüğü #4'ün bekçi kaydı yok → no uydurulmaz
    expect(esB.find((k) => k.serial === 1)).toMatchObject({ legend: false, lost: false, name: "Satoshi's Keyboard Primal Ancient Legendary" }); // deneme PAL'i

    // Biten deneme hâlâ deneme: `!legend && EMBER`.
    await prisma.skKeyboard.update({ where: { id: denemeC.id }, data: { status: 'EMBER', trialEndsAt: new Date(T0.getTime() - 1) } });
    const denemeDto = (await esyalar(C)).keyboards.find((k) => k.id === denemeC.id)!;
    expect([denemeDto.legend, denemeDto.lost, denemeDto.lostToKeeperNo]).toEqual([false, false, null]);

    // (1) forge: kaybedilen → LEGEND_LOST, biten deneme → TRIAL.
    const onKayip = await onizleme(C, palC.id, false, true);
    expect(onKayip.blocker).toBe('LEGEND_LOST');
    expect(onKayip.blockerText!.en).toMatch(/lost to the next keeper/);
    expect((await onizleme(C, denemeC.id, false, true)).blocker).toBe('TRIAL');
    expect(await reddi(vur(C, { keyboardId: palC.id, strikeId: 'efkay-lost-0001', boost: false, copy: true }))).toEqual({ status: 409, code: 'LEGEND_LOST' });
    expect(await prisma.skForgeLog.count({ where: { userId: C } })).toBe(0);
  });
});

describe('Q5 · KARAR 47 — harcanan kopyanın KEYS\'i ağırlıkta yok', () => {
  it('iki aynı klavye, biri malzeme → ağırlık yalnız hayatta kalanın keysSpent\'i; taşınmaz', async () => {
    const hayatta = await klavyeAc(E, { tier: 'primal', keysSpent: 2n * KEYS });
    const kopya = await klavyeAc(E, { tier: 'primal', keysSpent: 3n * KEYS });
    expect(await tx((t) => klavye.forgeKeyUnits(t, E))).toBe(5n * KEYS);

    // Aynı-eşya malzemesi: forge `kopyayiHarca`nın yazdığı (kopya CONSUMED, kuşanma çıkar).
    await prisma.skKeyboard.update({ where: { id: kopya.id }, data: { status: 'CONSUMED', equipped: false } });

    expect(await tx((t) => klavye.forgeKeyUnits(t, E))).toBe(2n * KEYS);
    const [h, k] = await Promise.all([hayatta.id, kopya.id].map((id) => prisma.skKeyboard.findUniqueOrThrow({ where: { id } })));
    expect(h.keysSpent.toFixed(0)).toBe((2n * KEYS).toString()); // taşınmadı
    expect([k.status, k.keysSpent.toFixed(0)]).toEqual(['CONSUMED', (3n * KEYS).toString()]); // satır ve değer kalır
  });
});
