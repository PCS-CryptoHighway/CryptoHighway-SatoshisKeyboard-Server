/**
 * Efsane #8 · taht kaybında açık pozisyon (2026-10-02)
 *
 * Server DURUM açık istisnalar #8: S2-b' terminal yuvasını gerçek klavyeye
 * bağladı; bekçi Satoshi's Keyboard'la pozisyon açabilir. Taht el değiştirince
 * o klavye LOST olur (DERSLER KARAR 28) ve açık pozisyonu kapanır (prototip
 * `loseThrone`) — kayıp ANININ tikiyle, gerçek PnL ve gerçek maliyetle
 * (KARAR 3 + 10), `pozisyonuKapat` tek yolundan (ödeme + imza).
 *
 * ═══ NE ÖLÇER (gerçek DB, üretim kaynaklarıyla `tahtiAl`) ════════════════
 *  E1 — devirden hemen sonra kaybedilen klavyedeki açık pozisyon `legend-lost`
 *       ile KAYIP ANININ tikiyle kapanır (şimdiki tik kullanılmaz), kapanış
 *       saati kayıp anı, ödenir (cüzdan farkı = ödeme), imzalanır, maliyet
 *       gerçek; defterde reason `legend-lost`. Aynı bekçinin BAŞKA klavyede
 *       açtığı pozisyon AÇIK kalır (S2-b' "pozisyon açıldığı klavyede kalır").
 *  E2 — zarardaki pozisyonun zararı silinmez (ödeme < teminat; KARAR 10).
 *       Kayıp anında fiyat yoksa pozisyon AÇIK kalır; gözcü nabzı ilk canlı
 *       tikte o anla kapatır.
 *  E3 — tekrar: ikinci süpürme ve ikinci çağrı hiçbir şeyi iki kez ödemez.
 *  E4 — bekçi olmayan / ilk devir: boş tahttan devir hiçbir pozisyona dokunmaz.
 *  E5 — devir sonrası adım düşerse gözcü nabzı SONRADAN aynı sonucu yazar:
 *       fiyat ve saat yine kayıp anınınki (süpürme anının tiki kullanılmaz).
 *
 * ⚠ CANLI ANAHTARA YAZILMAZ: tikler süreç başına test önekine (`sk-terminal.test` kalıbı).
 */
import { generateKeyPairSync } from 'crypto';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { applyMutation } from '../../src/features/memoryCore/economy.service';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import type { MarketId } from '../../src/features/sk-cekirdek/sk.config';
import { tahtiAl } from '../../src/features/sk-efsane/efsane.service';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { SK_TERMINAL_KLAVYE_BAYRAGI } from '../../src/features/sk-klavye/kusanma.service';
import * as efsaneKapanis from '../../src/features/sk-terminal/terminal.efsane';
import { efsaneKaybindaKapat } from '../../src/features/sk-terminal/terminal.efsane';
import { terminalFiyatKaynagi } from '../../src/features/sk-terminal/terminal.fiyat';
import { TerminalGozcusu } from '../../src/features/sk-terminal/terminal.gozcu';
import { imzaAnahtariniKur } from '../../src/features/sk-terminal/terminal.imza';
import { SK_TERMINAL_BAYRAGI } from '../../src/features/sk-terminal/terminal.route';
import { islemler, pozisyonAc } from '../../src/features/sk-terminal/terminal.service';
import { resetDatabase } from '../utils/resetDatabase';

jest.mock('../../src/features/sk-terminal/terminal.fiyat', () => {
  const gercek = jest.requireActual('../../src/features/sk-terminal/terminal.fiyat');
  return {
    ...gercek,
    terminalFiyatKaynagi: (r?: unknown) => gercek.terminalFiyatKaynagi(r, `test:sk-efkayip:${process.pid}`),
  };
});
const ONEK = `test:sk-efkayip:${process.pid}`;
const kaynak = terminalFiyatKaynagi();
const DK = 60_000;
const PRICE = 21_000_000n; // 0,21 KEYS (keyUnits)

const A = 'sk_efkayip_a_000000000001';
const B = 'sk_efkayip_b_000000000001';
const C = 'sk_efkayip_c_000000000001';
const D = 'sk_efkayip_d_000000000001';
let anahtarNo = 0;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
  await prisma.$transaction((tx) => addUserItemByCode(tx, id, 'GOLD', 1_000, 0, 'EARNED', 'UNKNOWN'));
  await applyMutation({
    userId: id, kind: 'GENERIC_REWARD', source: 'GAMEPLAY', deltaP1x: 1_000 * 100,
    idempotencyKey: `test:sk-efkayip:${process.pid}:${id}:${++anahtarNo}`, pool: 'MAIN',
  });
  await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: new Date('2026-09-01T00:00:00Z'), keyUnits: PRICE } });
}

async function klavye(uid: string, tier: 'pal' | 'standard') {
  return prisma.$transaction((tx) =>
    klavyeYarat(tx, uid, { kind: 'KEYBOARD', tier, plus: 0, equipped: false, trialEndsAt: null, origin: 'EARNED', acquisition: 'UNKNOWN' }),
  );
}

/** Tek kuşanılı klavye kuralı: önce öteki çıkar. */
async function kusan(uid: string, id: string) {
  await prisma.skKeyboard.updateMany({ where: { userId: uid, equipped: true }, data: { equipped: false } });
  await prisma.skKeyboard.update({ where: { id }, data: { equipped: true } });
}

async function tikYaz(sym: MarketId, price: number, at: number) {
  const k = `${ONEK}:${sym}:1s`;
  await redisClient.zAdd(k, { score: at, value: `${at}:${price}` });
  await redisClient.pExpire(k, 600_000);
}

async function p1x(uid: string): Promise<number> {
  const m = await prisma.memoryCore.findUniqueOrThrow({ where: { userId: uid }, select: { p1xBalance: true } });
  return Number(m.p1xBalance);
}

const govde = (marketId: MarketId, side: 'long' | 'short', margin: number, key: string) =>
  ({ marketId, side, margin, mode: 'fun' as const, clientKey: key });

const satir = (id: string) => prisma.activeMission.findUniqueOrThrow({ where: { id } });

const T = Date.now() - 50 * DK; // zaman çizgisi (ZSET tikleri geçmişte okunur)
let legendA = '';
let kendiA = '';
let posLegendA = '';
let posKendiA = '';
let odemeOncesiA = 0;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  const game = await prisma.game.create({
    data: { name: 'gek', slug: 'gek', description: 'efsane kaybı test', status: 'ACTIVE', icon: '', gameCode: 'GEK' },
  });
  for (const [name, itemCode] of [['Gold', 'GOLD'], ['SK Keyboard', 'SK_KEYBOARD'], ['SK Master', 'SK_MASTER']]) {
    await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'efsane kaybı test', imageUrl: '', status: 'ACTIVE' } });
  }
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_TERMINAL_BAYRAGI, true);
  await bayrak(SK_TERMINAL_KLAVYE_BAYRAGI, true);
  const k = generateKeyPairSync('ed25519');
  imzaAnahtariniKur(k.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  for (const u of [A, B, C, D]) await hesapAc(u);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) for (const s of ['BTC', 'ETH', 'SOL', 'JUP']) await redisClient.del(`${ONEK}:${s}:1s`);
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('E4 · ilk devir (boş taht) hiçbir pozisyona dokunmaz', () => {
  it('A Satoshi\'s Keyboard\'u alır ve kuşanır; kayıp yok', async () => {
    kendiA = (await klavye(A, 'standard')).id;
    legendA = (await klavye(A, 'pal')).id;
    const r = await tahtiAl(A, legendA, new Date(T));
    expect([r.no, r.fromNo]).toEqual([1, null]);
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: legendA } })).toMatchObject({ legend: true, status: 'ACTIVE', equipped: true });
    expect(await prisma.activeMission.count({ where: { closeReason: 'LEGEND_LOST' } })).toBe(0);
  });
});

describe('E1 · kayıp anının tikiyle legend-lost; başka klavyedeki pozisyon açık kalır', () => {
  it('kapanır, ödenir, imzalanır, maliyet gerçek; kaybeden kendi klavyesini kuşanır', async () => {
    // A, Satoshi's Keyboard'la BTC long açar; sonra kendi klavyesine geçip ETH long açar (K-a).
    await tikYaz('BTC', 100_000, T + 5 * DK);
    posLegendA = (await pozisyonAc(A, govde('BTC', 'long', 10, 'e1-legend-000001'), kaynak, new Date(T + 5 * DK))).dto.id;
    expect((await satir(posLegendA)).keyboardRef).toBe(legendA);
    await kusan(A, kendiA);
    await tikYaz('ETH', 3_000, T + 6 * DK);
    posKendiA = (await pozisyonAc(A, govde('ETH', 'long', 10, 'e1-kendi-0000001'), kaynak, new Date(T + 6 * DK))).dto.id;
    expect((await satir(posKendiA)).keyboardRef).toBe(kendiA);
    await kusan(A, legendA);

    // B devralır (kalkansız gün). Kayıp anının tiki 101.000; şimdiki tik 90.000 KULLANILMAZ.
    const kayip = T + 10 * DK;
    await tikYaz('BTC', 101_000, kayip - 1_000);
    await tikYaz('BTC', 90_000, Date.now());
    await tikYaz('ETH', 3_100, kayip - 1_000);
    const palB = await klavye(B, 'pal');
    odemeOncesiA = await p1x(A);

    const r = await tahtiAl(B, palB.id, new Date(kayip));
    expect([r.no, r.fromNo]).toEqual([2, 1]);

    const s = await satir(posLegendA);
    expect(s.status).toBe('CLOSED');
    expect(s.closeReason).toBe('LEGEND_LOST');
    expect(Number(s.closePrice)).toBe(101_000);
    expect(s.closedAt?.getTime()).toBe(kayip);
    expect(s.signature).not.toBeNull();
    expect(Number(s.costCloseP1x)).toBeGreaterThan(0); // ücret affı yok
    expect(Number(s.craftedP1x)).toBeGreaterThan(0); // kâr gerçek: ödeme > teminat
    expect(await p1x(A)).toBe(odemeOncesiA + Number(s.payoutP1x));
    const kart = (await islemler(A, undefined, 10)).items.find((i) => i.id === posLegendA)!;
    expect([kart.reason, kart.source]).toEqual(['legend-lost', 'terminal']);

    // Başka klavyedeki pozisyon AÇIK kalır; kaybedilen klavye LOST, kendi klavye kuşanılı.
    expect((await satir(posKendiA)).status).toBe('OPEN');
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: legendA } })).toMatchObject({ legend: true, status: 'EMBER', equipped: false });
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: kendiA } })).toMatchObject({ equipped: true });
  });
});

describe('E2 · zarar silinmez; kayıp anında fiyat yoksa gözcü ilk canlı tikte kapatır', () => {
  it('fiyatsız kayıpta açık kalır → gözcü nabzı o anla kapatır, ödeme < teminat', async () => {
    const legendB = (await prisma.skKeyboard.findFirstOrThrow({ where: { userId: B, legend: true, status: 'ACTIVE' } })).id;
    await tikYaz('SOL', 200, T + 12 * DK);
    const pos = (await pozisyonAc(B, govde('SOL', 'long', 10, 'e2-legend-000001'), kaynak, new Date(T + 12 * DK))).dto.id;
    expect((await satir(pos)).keyboardRef).toBe(legendB);

    // C devralır; SOL'un kayıp anında tiki YOK (son tik 8 dk önce, bayat) → açık kalır.
    const kayip = T + 20 * DK;
    const palC = await klavye(C, 'pal');
    await tahtiAl(C, palC.id, new Date(kayip));
    expect((await satir(pos)).status).toBe('OPEN');
    expect(await prisma.skKeyboard.findUniqueOrThrow({ where: { id: legendB } })).toMatchObject({ status: 'EMBER' });

    const g = new TerminalGozcusu();
    g.ekle({ ...(await satir(pos)) });
    expect(await g.denemeTara(Date.now())).toBe(0); // hâlâ fiyat yok
    expect((await satir(pos)).status).toBe('OPEN');

    const simdi = Date.now();
    await tikYaz('SOL', 199.8, simdi); // zararda (250×: −0,1% → teminatın ~%25'i)
    const once = await p1x(B);
    expect(await g.denemeTara(simdi)).toBe(1);
    const s = await satir(pos);
    expect([s.status, s.closeReason, Number(s.closePrice), s.closedAt?.getTime()]).toEqual(['CLOSED', 'LEGEND_LOST', 199.8, simdi]);
    expect(s.closedAt!.getTime()).toBeGreaterThan(kayip);
    expect(Number(s.craftedP1x)).toBeLessThan(0); // zarar silinmedi (KARAR 10)
    expect(await p1x(B)).toBe(once + Number(s.payoutP1x));
    expect(s.signature).not.toBeNull();
  });
});

describe('E3 · tekrar iki kez ödemez', () => {
  it('ikinci süpürme ve ikinci çağrı 0; bakiye aynı', async () => {
    const a0 = await p1x(A);
    const b0 = await p1x(B);
    expect(await efsaneKaybindaKapat(new Date(), {}, kaynak)).toBe(0);
    expect(await efsaneKaybindaKapat(new Date(), { uid: A }, kaynak)).toBe(0);
    expect([await p1x(A), await p1x(B)]).toEqual([a0, b0]);
    expect(await prisma.activeMission.count({ where: { closeReason: 'LEGEND_LOST' } })).toBe(2);
    expect((await satir(posKendiA)).status).toBe('OPEN'); // kendi klavyesindeki hâlâ açık
  });
});

describe('E5 · devir sonrası adım düşerse gözcü sonradan aynı sonucu yazar', () => {
  it('süpürme anının tiki değil, kayıp anının tiki ve saati', async () => {
    const legendC = (await prisma.skKeyboard.findFirstOrThrow({ where: { userId: C, legend: true, status: 'ACTIVE' } })).id;
    await tikYaz('JUP', 0.5, T + 22 * DK);
    const pos = (await pozisyonAc(C, govde('JUP', 'short', 10, 'e5-legend-000001'), kaynak, new Date(T + 22 * DK))).dto.id;
    expect((await satir(pos)).keyboardRef).toBe(legendC);

    // D devralır; devir sonrası kapanış adımı bir kez düşer (ör. süreç kesildi).
    const kayip = T + 30 * DK;
    await tikYaz('JUP', 0.499, kayip - 1_000);
    const palD = await klavye(D, 'pal');
    const casus = jest.spyOn(efsaneKapanis, 'efsaneKaybindaKapat').mockResolvedValueOnce(0);
    await tahtiAl(D, palD.id, new Date(kayip));
    casus.mockRestore();
    expect((await satir(pos)).status).toBe('OPEN');

    const simdi = Date.now();
    await tikYaz('JUP', 0.6, simdi); // süpürme anının tiki: KULLANILMAZ
    const g = new TerminalGozcusu();
    g.ekle({ ...(await satir(pos)) });
    expect(await g.denemeTara(simdi)).toBe(1);
    const s = await satir(pos);
    expect([s.status, s.closeReason, Number(s.closePrice), s.closedAt?.getTime()]).toEqual(['CLOSED', 'LEGEND_LOST', 0.499, kayip]);
    expect(s.signature).not.toBeNull();
  });
});
