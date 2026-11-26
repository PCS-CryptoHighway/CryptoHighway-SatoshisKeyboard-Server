/**
 * `/sk/legend` · `/sk/council` · `/sk/vote` · `/sk/hall` (M3 · S3-B, 2026-09-28)
 *
 * Sözleşme: `M3-MIMARI-NOTU.md` §4.1 sk-efsane · §5.8 · §9 D6–D8. DTO anahtar
 * kümeleri G10'da BİREBİR ölçülür (iOS I4-C `SKEfsaneServisi` buradan okur).
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  G1 — KAPALI DOĞAR: `SK_LEGEND_ENABLED` kapalıyken dört yol 404; cron'lar
 *       modül kapalıyken HİÇBİR satır yazmaz (sezon başlamaz).
 *  G2 — BOŞ TAHT (üretim kaynakları: KEYS/PAL kurulu değil): bekçi null,
 *       bedel 21.000.000 key + kalkan kuralı görünür, kayıt boş, devir
 *       `NO_KEYS` (satır yok), kalkan satın alınamaz (409).
 *  G3 — DOLU TAHT (fikstür kaynaklar): ilk devir → Keeper No. 1, 0,21 KEYS
 *       düşer, PAL yanar; ikinci devir → No. 2, eskisi HANDED + efsaneyi
 *       kaybeder; zincir kesintisiz (prototip m4 vektörü gerçek satırlarda).
 *  G4 — KALKAN: yalnız kesimin Craft ödülünden, ≤ 1 KEYS, aynı kesim iki kez
 *       kesmez; kalkanlı bekçiden alınamaz (`KEEPER_PROTECTED`); koşullar
 *       tek tek (`WALLET_REQUIRED` · `NOT_PAL_OWNER` · `NO_KEYS`).
 *  G5 — BOŞ KONSEY: 21 boş koltuk + koşul; fotoğraf yazmaz.
 *  G6 — DOLU KONSEY: gerçek hesaplar, CH serisi; bayat seri 0; 21'den
 *       fazlası bekleme listesi; fotoğraf bir kez; ertesi gün kırılan seri
 *       koltuğu devreder (prototip m4 vektörü gerçek satırlarda).
 *  G7 — OY: öneri yoksa boş hafta; öneri `kararRef` ister; ağırlıksız oy
 *       `NO_WEIGHT`; ağırlık = forge + kilit (+ bekçinin 0,21'i); kilit KEYS
 *       düşer; ikinci oy / süresi geçmiş oy reddedilir.
 *  G8 — KAPANIŞ: sayım dondurulur, kazanan + pay, kilit BİR KEZ iade;
 *       beraberlikte kazanan yok; sonuç sayfası tavsiye dili taşır.
 *  G9 — SEZON: ilk okuma Sezon 1'i UTC gün başında açar; kaynak yokken
 *       şampiyonsuz kapanır ve nedeni yazılır; kaynakla gerçek şampiyon;
 *       kaçan sezonlar sırayla kapanır.
 *  G10 — DTO anahtar kümeleri birebir.
 */
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { HttpError } from '../../src/core/types/error';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import {
  efsaneyiOku,
  hallOku,
  kalkanUygula,
  konseyFotografi,
  konseyiOku,
  koltugumuOku,
  oneriYaz,
  oySonuclari,
  oyVer,
  oylariKapat,
  oylariOku,
  sezonDevri,
  SK_EFSANE_BAYRAGI,
  tahtiAl,
} from '../../src/features/sk-efsane/efsane.service';
import type { EfsaneKaynaklari, KeysHareketi } from '../../src/features/sk-efsane/efsane.kaynaklar';
import { chainIntact } from '../../src/features/sk-efsane/efsane.rules';
import { processSkCouncilSnapshot, processSkSeasonRoll, processSkVoteSettle } from '../../src/jobs/sk-efsane.job';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const DAY = 86_400_000;
const KEYS = 100_000_000n;
const PRICE = 21_000_000n;
/** Pazartesi öğlen — oy haftası 2026-10-05 00:00 UTC'de açılır. */
const T0 = new Date('2026-10-05T12:00:00Z');
const gun = (n: number, t = T0) => new Date(t.getTime() + n * DAY);

const A = 'sk_efsane_a_00000000000001';
const B = 'sk_efsane_b_00000000000001';
const C = 'sk_efsane_c_00000000000001';
const D = 'sk_efsane_d_00000000000001'; // hesabı bağlı değil

/** Görünen ad: önek düşer (tekil kalır). */
const ad = (id: string) => `u_${id.replace('sk_efsane_', '')}`;
const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const anahtarlar = (o: object) => Object.keys(o).sort();

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100 },
    create: { key, enabled, rolloutPercent: 100, description: 'test' },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string, bagli = true) {
  await prisma.user.create({
    data: {
      id,
      username: ad(id),
      email: null,
      isGuest: !bagli,
      identities: { anonymous: [id] },
      provider: 'anonymous',
      platform: 'IOS',
      isVerified: false,
      status: 'ACTIVE',
      birthDate: new Date('2000-01-01'),
    },
  });
  if (bagli) await prisma.skWallet.create({ data: { userId: id, provider: 'APPLE', connectedAt: gun(-30) } });
}

async function seri(uid: string, streak: number, sonGun: Date) {
  await prisma.userMissionProgress.upsert({
    where: { userId: uid },
    update: { currentStreak: streak, lastActiveDate: sonGun },
    create: { userId: uid, currentStreak: streak, lastActiveDate: sonGun },
  });
}

// ── FİKSTÜR KAYNAKLAR (test çifti; üretimde M3-A / M2 doldurur) ─────────────

type Defter = { bakiye: Map<string, bigint>; hareket: KeysHareketi[]; yanan: string[]; dusen: string[] };

function fikstur(o: { keys?: Record<string, bigint>; pal?: Record<string, number[]>; forge?: Record<string, bigint>; sampiyon?: boolean; kismi?: boolean } = {}) {
  const d: Defter = { bakiye: new Map(Object.entries(o.keys ?? {})), hareket: [], yanan: [], dusen: [] };
  const pal = new Map(Object.entries(o.pal ?? {}).map(([u, s]) => [u, [...s]]));
  const goruldu = new Set<string>();
  const k: EfsaneKaynaklari = {
    keys: {
      bakiye: async (_tx, u) => d.bakiye.get(u) ?? 0n,
      dus: async (_tx, h) => {
        if (goruldu.has(h.idempotencyKey)) return;
        const b = d.bakiye.get(h.userId) ?? 0n;
        if (b < h.keyUnits) throw new HttpError(409, 'no keys', undefined, 'NO_KEYS');
        goruldu.add(h.idempotencyKey);
        d.bakiye.set(h.userId, b - h.keyUnits);
        d.hareket.push(h);
      },
      ekle: async (_tx, h) => {
        if (goruldu.has(h.idempotencyKey)) return;
        goruldu.add(h.idempotencyKey);
        d.bakiye.set(h.userId, (d.bakiye.get(h.userId) ?? 0n) + h.keyUnits);
        d.hareket.push(h);
      },
    },
    klavye: {
      palSahipleri: async () => [...pal.entries()].filter(([, s]) => s.length > 0).map(([u]) => u),
      pal: async (_tx, u) => {
        const s = pal.get(u)?.[0];
        return s == null ? null : { keyboardId: `kb-${u}-${s}`, serial: s };
      },
      yak: async (_tx, u) => {
        const s = pal.get(u)!.shift()!;
        d.yanan.push(`${u}#${s}`);
        return { serial: s };
      },
      efsaneyiDusur: async (_tx, u) => {
        d.dusen.push(u);
      },
      forgeKeyUnits: async (_tx, u) => o.forge?.[u] ?? 0n,
    },
    sampiyon: o.sampiyon
      ? {
          tamKostu: async () => !o.kismi,
          sezon: async () => [
            { lane: 'tradeAvg', rank: 1, userId: A, score: 12.5 },
            { lane: 'account', rank: 1, userId: B, score: 41.2 },
          ],
        }
      : null,
  };
  return { k, d, pal };
}

const URETIM: EfsaneKaynaklari = { keys: null, klavye: null, sampiyon: null };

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
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const id of [A, B, C]) await hesapAc(id);
  await hesapAc(D, false);
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 60_000);

afterAll(async () => {
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('S3-B efsane · konsey · oy · hall', () => {
  it('G1 · kapalı doğar: dört yol 404; cron modül kapalıyken hiçbir şey yazmaz', async () => {
    await bayrak(SK_EFSANE_BAYRAGI, false);
    for (const [m, yol] of [
      ['get', '/sk/legend'],
      ['post', '/sk/legend/claim'],
      ['post', '/sk/legend/shield'],
      ['get', '/sk/council'],
      ['get', '/sk/council/me'],
      ['get', '/sk/vote'],
      ['post', '/sk/vote'],
      ['get', '/sk/vote/results'],
      ['get', '/sk/hall'],
    ] as const) {
      const r = await request(app)[m](yol).set('Authorization', tok(A)).send({});
      expect({ yol, status: r.status }).toEqual({ yol, status: 404 });
    }
    expect(await processSkSeasonRoll()).toBeNull();
    expect(await processSkCouncilSnapshot()).toBeNull();
    expect(await processSkVoteSettle()).toBeNull();
    expect(await prisma.skSeason.count()).toBe(0);
    await bayrak(SK_EFSANE_BAYRAGI, true);
  });

  it('G2 · boş taht: bekçi yok, bedel ve kural görünür; PAL yoksa devir NOT_PAL_OWNER, kaynaksız yol NO_KEYS; kalkan satın alınamaz', async () => {
    const r = await request(app).get('/sk/legend').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(r.body.keeper).toBeNull();
    expect(r.body.record).toEqual([]);
    expect(r.body.price).toEqual({ keyUnits: 21_000_000, keys: 0.21 });
    expect(r.body.shield).toMatchObject({ maxKeyUnits: 100_000_000, source: 'craft-reward' });
    // Dalga 3: üretim kaynakları bağlı (KEYS façade + M2 SkKeyboard) — A'nın PAL'i yok, KEYS'i 0.
    expect(r.body.claim).toMatchObject({ block: 'NOT_PAL_OWNER', canClaim: false, haveKeyUnits: 0 });
    expect(r.body.claim.reason).toBe('A Primal Ancient Legendary keyboard is needed.');
    expect(r.body.claim.reasonText).toEqual({ en: 'A Primal Ancient Legendary keyboard is needed.', tr: 'Bir Primal Ancient Legendary klavye gerekir.' });
    expect(r.body.sources).toEqual({ keys: true, keyboards: true });
    expect(r.body.nextCutoffAt).toMatch(/T00:00:00\.000Z$/);
    // Kaynaksız yol (S3-B'nin doğduğu hâl) aynen: KEYS yok → NO_KEYS, bakiye ölçülmedi.
    const bos = await efsaneyiOku(A, T0, URETIM);
    expect(bos.claim).toMatchObject({ block: 'NO_KEYS', canClaim: false, haveKeyUnits: null });
    expect(bos.claim.reason).toBe('Closed right now');
    expect(bos.claim.reasonText).toEqual({ en: 'Closed right now', tr: 'Şu an kapalı' }); // #531: iOS kabuk.kapi.ipucu bytes
    expect(bos.sources).toEqual({ keys: false, keyboards: false });

    const c = await request(app).post('/sk/legend/claim').set('Authorization', tok(A)).send({});
    expect([c.status, c.body.code]).toEqual([409, 'NOT_PAL_OWNER']);
    expect(c.body.message).toBe('A Primal Ancient Legendary keyboard is needed.'); // EN = details.en
    // KARAR 85 (d): gerekçe EN + TR gövdede, `claim.reasonText` ile aynı fonksiyondan.
    expect(c.body.details).toMatchObject({ reason: 'NOT_PAL_OWNER', en: c.body.message, tr: 'Bir Primal Ancient Legendary klavye gerekir.' });
    const s = await request(app).post('/sk/legend/shield').set('Authorization', tok(A)).send({});
    expect([s.status, s.body.code]).toEqual([409, 'SHIELD_FROM_CRAFT_ONLY']);
    expect(await prisma.skKeeper.count()).toBe(0);
  });

  it('G3 · dolu taht: iki gerçek devir, eskisi HANDED ve efsaneyi kaybeder, zincir kesintisiz', async () => {
    const { k, d } = fikstur({ keys: { [A]: KEYS, [B]: PRICE }, pal: { [A]: [17], [B]: [42, 43] } });

    const g1 = await efsaneyiOku(A, T0, k);
    expect(g1.claim).toMatchObject({ block: null, canClaim: true, haveKeyUnits: 100_000_000 });

    const a = await tahtiAl(A, undefined, T0, k);
    expect(a).toMatchObject({ no: 1, paidKeyUnits: 21_000_000, palSerial: 17, fromNo: null });
    expect(d.bakiye.get(A)).toBe(KEYS - PRICE);
    expect(d.yanan).toEqual([`${A}#17`]);
    expect(d.hareket.map((h) => [h.kind, h.idempotencyKey])).toEqual([['SK_LEGEND_CLAIM', 'sk-legend-claim:1']]);

    // A kalkansız; B ertesi gün alır
    const b = await tahtiAl(B, undefined, gun(1), k);
    expect(b).toMatchObject({ no: 2, palSerial: 42, fromNo: 1 });
    expect(d.bakiye.get(B)).toBe(0n);
    expect(d.dusen).toEqual([A]);

    const satir = await prisma.skKeeper.findMany({ orderBy: { no: 'asc' } });
    expect(satir.map((s) => [s.no, s.userId, s.status])).toEqual([
      [1, A, 'HANDED'],
      [2, B, 'ACTIVE'],
    ]);
    expect(chainIntact(satir.map((s) => ({ no: s.no, since: s.since.getTime(), until: s.until?.getTime() ?? null })))).toBe(true);

    const g = await efsaneyiOku(C, gun(3), k);
    expect(g.keeper).toMatchObject({ no: 2, daysHeld: 2, protected: false, you: false });
    expect(g.record.map((x) => x.no)).toEqual([2, 1]);
    expect(g.record[1]).toMatchObject({ no: 1, daysHeld: 1, palSerial: 17 });
    expect(g.record[0]!.how).toMatch(/Claimed from Keeper No\. 1/);
  });

  it('G4 · kalkan yalnız Craft ödülünden; kalkanlı bekçiden alınamaz; koşullar tek tek', async () => {
    const { k, d } = fikstur({ keys: { [C]: KEYS, [A]: KEYS }, pal: { [C]: [77], [A]: [] } });
    const kesim = new Date('2026-10-09T00:00:00Z');
    // bekçi B: ödül 5 KEYS → kalkan 1 KEYS, ertesi kesime dek
    const fee = await prisma.$transaction((tx) => kalkanUygula(tx, { userId: B, cutoffAt: kesim, craftRewardKeyUnits: 5n * KEYS }));
    expect(fee).toBe(KEYS);
    expect(await prisma.$transaction((tx) => kalkanUygula(tx, { userId: B, cutoffAt: kesim, craftRewardKeyUnits: 5n * KEYS }))).toBe(0n);
    expect(await prisma.$transaction((tx) => kalkanUygula(tx, { userId: A, cutoffAt: kesim, craftRewardKeyUnits: 5n * KEYS }))).toBe(0n); // bekçi değil
    const bk = await prisma.skKeeper.findFirstOrThrow({ where: { status: 'ACTIVE' } });
    expect(bk.protectedUntil?.toISOString()).toBe('2026-10-10T00:00:00.000Z');
    expect(bk.shieldKeyUnits).toBe(KEYS);

    const icinde = new Date('2026-10-09T08:00:00Z');
    expect(await reddi(tahtiAl(C, undefined, icinde, k))).toEqual({ status: 409, code: 'KEEPER_PROTECTED' });
    expect((await efsaneyiOku(C, icinde, k)).keeper).toMatchObject({ protected: true, protectedUntil: '2026-10-10T00:00:00.000Z' });
    expect(await reddi(tahtiAl(D, undefined, icinde, k))).toEqual({ status: 409, code: 'WALLET_REQUIRED' });

    // ertesi kesimde ödül yok → kalkan yok
    const kesim2 = new Date('2026-10-10T00:00:00Z');
    expect(await prisma.$transaction((tx) => kalkanUygula(tx, { userId: B, cutoffAt: kesim2, craftRewardKeyUnits: 0n }))).toBe(0n);
    const sonra = new Date('2026-10-10T06:00:00Z');
    expect(await reddi(tahtiAl(A, undefined, sonra, k))).toEqual({ status: 409, code: 'NOT_PAL_OWNER' });
    d.bakiye.set(C, PRICE - 1n);
    expect(await reddi(tahtiAl(C, undefined, sonra, k))).toEqual({ status: 409, code: 'NO_KEYS' });
    d.bakiye.set(C, PRICE);
    expect(await tahtiAl(C, undefined, sonra, k)).toMatchObject({ no: 3, fromNo: 2 });
    // ödül 1 KEYS'ten azsa hepsi alınır (protectionFor)
    const kesim3 = new Date('2026-10-11T00:00:00Z');
    expect(await prisma.$transaction((tx) => kalkanUygula(tx, { userId: C, cutoffAt: kesim3, craftRewardKeyUnits: 30_000_000n }))).toBe(30_000_000n);
  });

  it('G5 · boş konsey: 21 boş koltuk + koşul, fotoğraf yazmaz', async () => {
    // Dalga 3: klavye kaynağı bağlı — konsey açık, PAL sahibi yok → 21 boş koltuk + koltuk koşulu.
    const r = await request(app).get('/sk/council').set('Authorization', tok(A));
    expect(r.status).toBe(200);
    expect(r.body.available).toBe(true);
    expect(r.body.seats).toHaveLength(21);
    expect(r.body.seats.every((s: { empty: boolean }) => s.empty)).toBe(true);
    expect(r.body.filled).toBe(0);
    expect(r.body.condition).toBe('A seat needs a Primal Ancient Legendary keyboard and an unbroken Daily Streak.');
    const me = await request(app).get('/sk/council/me').set('Authorization', tok(A));
    expect(me.body).toMatchObject({ available: true, eligible: false });
    expect(await konseyFotografi(T0)).toEqual({ ok: true, yazilan: 0 });
    // Kaynaksız yol aynen: konsey kapalı, koşul «Closed right now» (#531), fotoğraf NOT_AVAILABLE.
    const kapali = await konseyiOku(A, T0, URETIM);
    expect([kapali.available, kapali.filled, kapali.seats.length]).toEqual([false, 0, 21]);
    expect(kapali.condition).toBe('Closed right now');
    expect(await koltugumuOku(A, T0, URETIM)).toMatchObject({ available: false, eligible: false });
    expect(await konseyFotografi(T0, URETIM)).toEqual({ ok: true, yazilan: 0, sebep: 'NOT_AVAILABLE' });
    expect(await prisma.skCouncilSeat.count()).toBe(0);
  });

  it('G6 · dolu konsey: gerçek seriler, bayat seri 0, bekleme listesi, fotoğraf bir kez, kırılan seri koltuğu devreder', async () => {
    const sahipler: string[] = [];
    for (let i = 0; i < 24; i++) {
      const id = `sk_efsane_pal_${String(i).padStart(10, '0')}`;
      await hesapAc(id);
      sahipler.push(id);
      await seri(id, 200 - i * 5, gun(0));
    }
    await seri(sahipler[1]!, 999, gun(-3)); // bayat: 3 gün önce → 0, koltuk yok
    await seri(A, 1, gun(0)); // A: PAL'siz, seri var → koltuk yok
    const { k } = fikstur({ pal: Object.fromEntries(sahipler.map((s, i) => [s, [100 + i]])) });

    const r = await konseyiOku(sahipler[0]!, T0, k);
    expect(r.available).toBe(true);
    expect(r.filled).toBe(21);
    expect(r.seats[0]).toMatchObject({ seat: 1, empty: false, streak: 200, you: true });
    expect(r.seats.some((s) => !s.empty && s.handle === ad(sahipler[1]!))).toBe(false);
    expect(r.waitlist).toHaveLength(2); // 24 − 1 bayat − 21
    expect(await koltugumuOku(A, T0, k)).toMatchObject({ eligible: false, reason: expect.stringMatching(/Primal Ancient Legendary/) });
    expect(await koltugumuOku(sahipler[2]!, T0, k)).toMatchObject({ eligible: true, rank: 2, seated: true, streak: 190 });

    expect(await konseyFotografi(T0, k)).toEqual({ ok: true, yazilan: 21 });
    expect(await konseyFotografi(T0, k)).toEqual({ ok: true, yazilan: 0 }); // aynı gün ikinci kez yazmaz

    // ertesi gün 3. koltuktaki sahibin serisi kırılır (son eylem 2 gün önce)
    await seri(sahipler[3]!, 185, gun(-1));
    for (const s of sahipler.filter((_, i) => i !== 1 && i !== 3)) await seri(s, 200, gun(1));
    expect((await konseyFotografi(gun(1), k)).yazilan).toBe(21);
    const r2 = await konseyiOku(A, gun(1), k);
    const kaybeden = ad(sahipler[3]!);
    expect(r2.seats.some((s) => !s.empty && s.handle === kaybeden)).toBe(false);
    expect(r2.changes.length).toBeGreaterThan(0);
    for (const c of r2.changes) {
      expect(c.lost).toBe(kaybeden);
      expect(r2.seats.some((s) => !s.empty && s.handle === c.to)).toBe(true);
    }
  });

  it('G7 · oy: boş hafta, kararRef şart, ağırlıksız oy yok, ağırlık = forge + kilit (+ bekçi), tek oy', async () => {
    const bos = await oylariOku(A, T0, URETIM);
    expect(bos).toMatchObject({ empty: true, message: 'No proposal this week.', proposals: [] });
    expect(bos.week).toEqual({ opensAt: '2026-10-05T00:00:00.000Z', endsAt: '2026-10-12T00:00:00.000Z' });

    const girdi = {
      topic: 'module' as const,
      title: 'Which Play module is polished next',
      appliedBy: 'promise' as const,
      kararRef: 'Reader KARARI 2026-10-04 (test)',
      weekOf: T0,
      options: [
        { key: 'lfa', label: 'Laser Focus Again', detail: 'More item powers.' },
        { key: 'merge-fall', label: 'Merge Fall', detail: 'A weekly speed ladder.' },
      ],
    };
    expect(await reddi(oneriYaz({ ...girdi, kararRef: '  ' }))).toEqual({ status: 400, code: 'KARAR_REF_REQUIRED' });
    const { id: pid } = await oneriYaz(girdi);
    const p = await prisma.skProposal.findUniqueOrThrow({ where: { id: pid }, include: { options: { orderBy: { order: 'asc' } } } });
    expect(p.authoredBy).toBe('reader');
    const [lfa, mf] = p.options;

    // üretim kaynakları: KEYS/klavye yok → ağırlık 0 → oy yok; kilit istenirse NO_KEYS
    expect(await reddi(oyVer(A, lfa!.id, 0, T0, URETIM))).toEqual({ status: 409, code: 'NO_WEIGHT' });
    expect(await reddi(oyVer(A, lfa!.id, 1_000, T0, URETIM))).toEqual({ status: 409, code: 'NO_KEYS' });

    const { k, d } = fikstur({ keys: { [A]: 3n * KEYS, [B]: KEYS }, forge: { [A]: 2n * KEYS } });
    const va = await oyVer(A, lfa!.id, Number(KEYS), T0, k);
    expect(va).toMatchObject({ weightKeyUnits: 300_000_000, lockedKeyUnits: 100_000_000, lockedUntil: '2026-10-12T00:00:00.000Z' });
    expect(d.bakiye.get(A)).toBe(2n * KEYS);
    expect(await reddi(oyVer(A, mf!.id, 0, T0, k))).toEqual({ status: 409, code: 'ALREADY_VOTED' });
    expect(await reddi(oyVer(B, mf!.id, Number(2n * KEYS), T0, k))).toEqual({ status: 409, code: 'NO_KEYS' });
    // C bugünkü bekçi (G4): forge 0 + devir bedeli 0,21 KEYS
    const vc = await oyVer(C, mf!.id, 0, T0, k);
    expect(vc.weightKeyUnits).toBe(21_000_000);
    const vb = await oyVer(B, mf!.id, Number(KEYS), T0, k);
    expect(vb.weightKeyUnits).toBe(100_000_000);
    expect(await reddi(oyVer(D, lfa!.id, 0, gun(7), k))).toEqual({ status: 409, code: 'VOTE_CLOSED' });

    const acik = await oylariOku(A, T0, k);
    expect(acik.proposals[0]!.options.map((o) => [o.key, o.weightKeyUnits, o.voters])).toEqual([
      ['lfa', 300_000_000, 1],
      ['merge-fall', 121_000_000, 2],
    ]);
    expect(acik.proposals[0]!.myVote).toMatchObject({ optionId: lfa!.id, lockedKeyUnits: 100_000_000 });
    expect(acik.myWeight).toEqual({ forgeKeyUnits: 200_000_000, keysAvailable: true, keyboardsAvailable: true });
  });

  it('G8 · kapanış: sayım dondurulur, kilitler bir kez döner, beraberlikte kazanan yok, sonuç tavsiye', async () => {
    const { k, d } = fikstur({ keys: { [A]: 2n * KEYS, [B]: 0n } });
    // beraberlik önerisi (aynı hafta, başka konu)
    const { id: tid } = await oneriYaz({
      topic: 'theme', title: 'Season theme', appliedBy: 'promise', kararRef: 'Reader KARARI (test)', weekOf: T0,
      options: [{ key: 'x', label: 'X', detail: 'x' }, { key: 'y', label: 'Y', detail: 'y' }],
    });
    const t = await prisma.skProposalOption.findMany({ where: { proposalId: tid }, orderBy: { order: 'asc' } });
    const k2 = fikstur({ keys: { [A]: KEYS, [B]: KEYS } }).k;
    await oyVer(A, t[0]!.id, Number(KEYS), T0, k2);
    await oyVer(B, t[1]!.id, Number(KEYS), T0, k2);

    const kapanis = new Date('2026-10-12T00:00:01Z');
    // kilitler k'ye değil k2'ye yazıldı; iade eden kaynak aynı arayüz — iade anahtarı oy kimliğidir
    const r1 = await oylariKapat(kapanis, k);
    expect(r1.kapanan).toBe(2);
    expect(r1.iade).toBe(4); // G7: A, B · G8: A, B
    const r2 = await oylariKapat(kapanis, k);
    expect(r2).toEqual({ kapanan: 0, iade: 0 });
    expect(d.hareket.filter((h) => h.kind === 'SK_VOTE_RETURN')).toHaveLength(4);
    expect(d.bakiye.get(A)).toBe(2n * KEYS + 2n * KEYS);

    const s = await oySonuclari(A, kapanis, k);
    expect(s.advisory).toMatch(/company's call/);
    const modul = s.results.find((x) => x.topic === 'module')!;
    expect(modul).toMatchObject({ voters: 3, totalWeightKeyUnits: 421_000_000, tie: false });
    expect(modul.winner).toMatchObject({ label: 'Laser Focus Again' });
    expect(modul.winner!.share).toBeCloseTo(300 / 421, 6);
    const tema = s.results.find((x) => x.topic === 'theme')!;
    expect(tema).toMatchObject({ tie: true, winner: null, voters: 2 });

    // sonuç hesap silinse de değişmez (dondurulmuş sayım)
    const once = JSON.stringify((await oySonuclari(A, kapanis, k)).results);
    expect(once).toBe(JSON.stringify(s.results));
  });

  it('G9 · sezon: ilk okuma Sezon 1; kaynak yokken şampiyonsuz kapanır; kaynakla gerçek şampiyon; kaçan sezonlar sırayla', async () => {
    const h0 = await hallOku(A, T0, URETIM);
    expect(h0.live).toMatchObject({ no: 1, from: '2026-10-05T00:00:00.000Z', to: '2026-12-04T00:00:00.000Z', daysLeft: 60 });
    expect(h0.message).toBe('Season in progress · no champions yet.');
    expect(h0.seasons).toEqual([]);

    // 61. gün: kaynak yok → şampiyonsuz kapanır, nedeni yazılır; Sezon 2 açılır
    expect(await sezonDevri(gun(61), URETIM)).toEqual({ acilan: 1, kapanan: 1 });
    const h1 = await hallOku(A, gun(61), URETIM);
    expect(h1.live).toMatchObject({ no: 2, from: '2026-12-04T00:00:00.000Z' });
    expect(h1.seasons).toEqual([expect.objectContaining({ no: 1, note: expect.stringMatching(/no champion was written/), champions: [] })]);

    // 60 gün × 2 atlanır: Sezon 2 ve 3 kaynakla sırayla kapanır, Sezon 4 canlı
    const { k } = fikstur({ sampiyon: true });
    expect(await sezonDevri(gun(185), k)).toEqual({ acilan: 2, kapanan: 2 });
    const h2 = await hallOku(B, gun(185), k);
    expect(h2.live?.no).toBe(4);
    expect(h2.seasons.map((s) => s.no)).toEqual([3, 2, 1]);
    expect(h2.seasons[0]!.champions).toEqual([
      { lane: 'account', rank: 1, handle: ad(B), score: 41.2, you: true },
      { lane: 'tradeAvg', rank: 1, handle: ad(A), score: 12.5, you: false },
    ]);
    expect(h2.message).toBeNull();
  });

  it('G10 · DTO anahtar kümeleri birebir (iOS I4-C sözleşmesi)', async () => {
    // Uçlar "şimdi"yi parametre almaz: HTTP okuması fikstürün kendi anında (T0 + 4 gün) — gerçek
    // saatte değil (Blok 136). Gerçek saat G9'un canlı sezonunu (T0 + 185 gün) geçince `/sk/hall`
    // aradaki sezonları açıyor, G11'in T0 + 245 günlük devri boş dönüyordu (2027-06-07'den sonra kırmızı).
    jest.useFakeTimers({
      now: gun(4),
      doNotFake: ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'],
    });
    try {
      const lg = await request(app).get('/sk/legend').set('Authorization', tok(A));
      expect(anahtarlar(lg.body)).toEqual(['claim', 'keeper', 'nextCutoffAt', 'price', 'record', 'shield', 'sources']);
      expect(anahtarlar(lg.body.keeper)).toEqual(['daysHeld', 'handle', 'how', 'no', 'palSerial', 'protected', 'protectedUntil', 'since', 'until', 'you']);
      expect(anahtarlar(lg.body.record[0])).toEqual(['daysHeld', 'handle', 'how', 'no', 'palSerial', 'since', 'until', 'you']);
      // Blok 113 (KARAR 79 F-1): + reasonText {en, tr} — `reason` EN olarak kalır.
      expect(anahtarlar(lg.body.claim)).toEqual(['block', 'canClaim', 'haveKeyUnits', 'needKeyUnits', 'reason', 'reasonText', 'requirements']);
      expect(anahtarlar(lg.body.claim.requirements)).toEqual(['keys', 'pal', 'shieldDown', 'wallet']);

      const co = await request(app).get('/sk/council').set('Authorization', tok(A));
      expect(anahtarlar(co.body)).toEqual(['available', 'changes', 'condition', 'filled', 'seats', 'waitlist']);
      expect(anahtarlar(co.body.seats[0])).toEqual(['empty', 'seat']);
      const me = await request(app).get('/sk/council/me').set('Authorization', tok(A));
      expect(anahtarlar(me.body)).toEqual(['available', 'condition', 'eligible', 'reason']);

      const vo = await request(app).get('/sk/vote').set('Authorization', tok(A));
      expect(anahtarlar(vo.body)).toEqual(['advisory', 'empty', 'message', 'myWeight', 'proposals', 'week']);
      const vr = await request(app).get('/sk/vote/results').set('Authorization', tok(A));
      expect(anahtarlar(vr.body)).toEqual(['advisory', 'results']);
      expect(anahtarlar(vr.body.results[0])).toEqual(['endsAt', 'id', 'kararRef', 'options', 'tie', 'title', 'topic', 'totalWeightKeyUnits', 'voters', 'weekStart', 'winner', 'appliedBy'].sort());
      const post = await request(app).post('/sk/vote').set('Authorization', tok(A)).send({ optionId: 'yok' });
      expect([post.status, post.body.code]).toEqual([404, 'OPTION_NOT_FOUND']);
      const kotu = await request(app).post('/sk/vote').set('Authorization', tok(A)).send({ optionId: 'x', lockKeyUnits: -1 });
      expect(kotu.status).toBe(400);

      const ha = await request(app).get('/sk/hall').set('Authorization', tok(A));
      expect(anahtarlar(ha.body)).toEqual(['lanes', 'live', 'message', 'seasons']);
      expect(anahtarlar(ha.body.seasons[0])).toEqual(['champions', 'from', 'no', 'note', 'to']);
      expect(anahtarlar(ha.body.seasons[0].champions[0])).toEqual(['handle', 'lane', 'rank', 'score', 'you']);
    } finally {
      jest.useRealTimers();
    }
  });

  it('G11 · KARAR 28 (d): kulvarlar sezonun yalnız bir kısmında koştuysa şampiyonsuz kapanır, not bunu söyler', async () => {
    const kismi = fikstur({ sampiyon: true, kismi: true });
    expect(await sezonDevri(gun(245), kismi.k)).toEqual({ acilan: 1, kapanan: 1 });
    const h = await hallOku(B, gun(245), kismi.k);
    expect(h.live?.no).toBe(5);
    expect(h.seasons[0]).toMatchObject({ no: 4, champions: [], note: 'The ranked lanes ran for part of this season, so no champion was written.' });
    // kaynak yok notu ayrı cümle olarak kalır; tam koşan sezonun şampiyonları yerinde
    expect(h.seasons.find((s) => s.no === 1)!.note).toBe('The ranked lanes were not running this season, so no champion was written.');
    expect(h.seasons.find((s) => s.no === 3)!.champions).toHaveLength(2);
    expect(await prisma.skChampion.count({ where: { season: { no: 4 } } })).toBe(0);
  });
});
