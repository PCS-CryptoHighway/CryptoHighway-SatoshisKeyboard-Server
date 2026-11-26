/**
 * `/sk/sunum/*` — Presenter sunucusu (M5 · S6-c, 2026-10-01; `M5-MIMARI-NOTU.md` §3 · §6 · §8 D2 D3)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  P1 — KAPALI DOĞAR: `SK_PRESENTER_ENABLED` tohumda kapalı; şemsiye kapalı → 404.
 *  P2 — ROLSÜZ 404: bayrak açık (allowlist), ADMIN rolü yok → üç uç 404.
 *  P3 — BAYRAKSIZ 404: ADMIN rolü var, bayrak kapalı / allowlist dışı → 404;
 *       ikisi birden → 200 (SUPER_ADMIN da geçer). Cevap anahtar kümesi sabit.
 *  P4 — ÜRETİM: `NODE_ENV=production` (ve fail-closed: boş, `prod`, yazım
 *       hatası) → saat/zorla 403 `PRESENTER_PRODUCTION`, durumda saat/zorla
 *       YOK, `zorlaTurleri` boş, ofset 0; satır doğmaz. `staging` açık.
 *  P5 — KUM HAVUZU: üretim dışı ama kum havuzu dışı hesap → 403 `SANDBOX_ONLY`,
 *       güç listesinde saat/zorla yok; satır doğmaz.
 *  P6 — `GET /sk/time` OFSETİ yalnız üretim dışı: kurulan ofset uygulanır;
 *       üretimde bellekte değer olsa da 0; arena ve kesim saati kaymaz; gövde
 *       tavanı ve tamsayı kuralı 400 (kapıdan SONRA).
 *  P7 — `SkSunumKaydi`: her saat ve her zorlama BİR satır; sonuç gerçek
 *       kuraldan (tohumdan yeniden hesaplanır); eşya/para yazılmaz; bilinmeyen
 *       tür 400 ve satırsız.
 *  P8 — DIŞLAMA: kum havuzu hesabı M3 kesim (canlı board · `boards/me` ·
 *       donan sıra · ödeme) ve M4 board (LFK · Merge Fall) okumasında yok;
 *       oyunun kendi satırları yerinde.
 *  P9 — GÖÇ yalnız ekler (`schema_add_only`): DROP/RENAME/ALTER COLUMN/veri
 *       yazımı yok, mevcut tabloya sütun yok, idempotent kalıp, taban aynası.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import request from 'supertest';

import app from '../../src/app';
import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { PHASE_FLAG_SEED, seedPhaseFlags } from '../../src/features/configuration/feature-flag.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { arenaSimdi } from '../../src/features/sk-arena/arena.saat';
import { lfkBoard, mergeFallBoard } from '../../src/features/sk-arena/board.reader';
import { rollDrop } from '../../src/features/sk-arena/lfa.rules';
import { SK_KESIM_BAYRAGI } from '../../src/features/sk-kesim/kesim.route';
import { DAY_MS, utcMidnight } from '../../src/features/sk-kesim/kesim.rules';
import { simdi as kesimSimdi } from '../../src/features/sk-kesim/kesim.saat';
import { bagimliliklariKur, bagimliliklariSifirla, kesimTik } from '../../src/features/sk-kesim/kesim.service';
import { disla } from '../../src/features/sk-sunum/sunum.kumHavuzu';
import { sunumSaatOfsetiMs } from '../../src/features/sk-sunum/sunum.saat';
import { SK_PRESENTER_BAYRAGI, TEMEL_GUCLER, ZORLA_TURLERI } from '../../src/features/sk-sunum/sunum.service';
import { createMockAnonToken } from '../../src/test-support/firebase-auth.mock';
import { resetDatabase } from '../utils/resetDatabase';

const ADMIN = 'sk_sunum_admin_kum_00000001'; // ADMIN + kum havuzu
const ADMIN2 = 'sk_sunum_admin_dis_00000001'; // ADMIN, kum havuzu dışı
const SUPER = 'sk_sunum_super_admin_000001'; // SUPER_ADMIN (allowlist'te)
const OYUNCU = 'sk_sunum_oyuncu_a_00000001'; // rolsüz
const OYUNCU_B = 'sk_sunum_oyuncu_b_00000001';

const tok = (uid: string) => `Bearer ${createMockAnonToken(uid)}`;
const al = (uid: string, yol: string) => request(app).get(yol).set('Authorization', tok(uid));
const gonder = (uid: string, yol: string, govde: object = {}) => request(app).post(yol).set('Authorization', tok(uid)).send(govde);

const DURUM_ANAHTARLARI = ['acik', 'kumHavuzu', 'roller', 'saatOfsetMs', 'sunucuOrtami', 'guc', 'zorlaTurleri'].sort();
const UC_YOL = ['GET /sk/sunum/durum', 'POST /sk/sunum/saat', 'POST /sk/sunum/zorla/relic'] as const;
const ucuCagir = (uid: string, uc: (typeof UC_YOL)[number]) => {
  const [yontem, yol] = uc.split(' ') as ['GET' | 'POST', string];
  return yontem === 'GET' ? al(uid, yol) : gonder(uid, yol, { ofsetMs: 60_000 });
};

const ORIJINAL_ORTAM = process.env.NODE_ENV;
async function ortamda<T>(ortam: string | undefined, f: () => Promise<T>): Promise<T> {
  if (ortam === undefined) delete process.env.NODE_ENV;
  else process.env.NODE_ENV = ortam;
  try {
    return await f();
  } finally {
    process.env.NODE_ENV = ORIJINAL_ORTAM;
  }
}

async function bayrak(key: string, enabled: boolean, allowUserIds?: string[]) {
  const payload = allowUserIds ? { allowUserIds } : undefined;
  await prisma.featureFlag.upsert({
    where: { key },
    update: { enabled, rolloutPercent: 100, payload: payload ?? undefined },
    create: { key, enabled, rolloutPercent: 100, description: 'test', payload },
  });
  try { await redisClient.del('feature-flags:all'); } catch { /* cache soft-dep */ }
}

async function hesapAc(id: string) {
  await prisma.user.create({
    data: { id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] }, provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01') },
  });
  await createMemoryCore(id);
}

async function rolVer(uid: string, ad: string) {
  const rol = await prisma.role.upsert({ where: { name: ad }, update: {}, create: { name: ad, status: 'ACTIVE' } });
  await prisma.userRole.create({ data: { userId: uid, roleId: rol.id } });
}

async function arcadeSonuc(uid: string, profit: number, settledAt: Date) {
  const lockAt = new Date(settledAt.getTime() - 60_000);
  const id = `BTC-1m-${lockAt.getTime()}-${uid.slice(-6)}`;
  await prisma.skArcadeRound.upsert({
    where: { id },
    update: {},
    create: { id, market: 'BTC', roundMs: 60_000, openAt: new Date(lockAt.getTime() - 60_000), lockAt, closeAt: settledAt, status: 'SETTLED', lockPrice: 100, closePrice: 101, poolUp: 10, poolDown: 10, lockedAt: lockAt, settledAt },
  });
  await prisma.skArcadeEntry.create({
    data: { roundId: id, userId: uid, side: 'up', stake: 10, entryGold: 1, outcome: profit >= 0 ? 'win' : 'loss', payout: 10 + profit, profit, jackpot: false, settledAt },
  });
}

const kayitSayisi = () => prisma.skSunumKaydi.count();
const sifirla = () => gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 0 });

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await redisClient.del('feature-flags:all');
  await resetDatabase();
  for (const id of [ADMIN, ADMIN2, SUPER, OYUNCU, OYUNCU_B]) await hesapAc(id);
  await rolVer(ADMIN, 'ADMIN');
  await rolVer(ADMIN2, 'ADMIN');
  await rolVer(SUPER, 'SUPER_ADMIN');
  await prisma.skKumHavuzu.create({ data: { userId: ADMIN, note: 'S6-c test: presenter sahne hesabı' } });
  await bayrak(SK_KAPI_BAYRAGI, true);
  await bayrak(SK_PRESENTER_BAYRAGI, false, [ADMIN, ADMIN2, SUPER, OYUNCU]);
}, 60_000);

afterAll(async () => {
  process.env.NODE_ENV = ORIJINAL_ORTAM;
  await sifirla().catch(() => undefined);
  bagimliliklariSifirla();
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('P1 · kapalı doğar', () => {
  it('tohum kapalı + "KAPALI DOĞAR"; satır yokken ve şemsiye kapalıyken 404', async () => {
    const tohum = PHASE_FLAG_SEED.find((f) => f.key === SK_PRESENTER_BAYRAGI);
    expect(tohum?.description).toMatch(/KAPALI DOĞAR/);
    const bugunku = await prisma.featureFlag.findUnique({ where: { key: SK_PRESENTER_BAYRAGI } });
    await prisma.featureFlag.delete({ where: { key: SK_PRESENTER_BAYRAGI } });
    await redisClient.del('feature-flags:all');
    await seedPhaseFlags();
    const dogan = await prisma.featureFlag.findUnique({ where: { key: SK_PRESENTER_BAYRAGI } });
    expect(dogan).toMatchObject({ enabled: false, payload: null });
    for (const uc of UC_YOL) expect((await ucuCagir(ADMIN, uc)).status).toBe(404);
    // allowlist'i geri koy
    await bayrak(SK_PRESENTER_BAYRAGI, false, (bugunku?.payload as { allowUserIds: string[] }).allowUserIds);
    expect((await al(ADMIN, '/sk/sunum/durum')).status).toBe(200);
    await bayrak(SK_KAPI_BAYRAGI, false);
    for (const uc of UC_YOL) expect((await ucuCagir(ADMIN, uc)).status).toBe(404);
    await bayrak(SK_KAPI_BAYRAGI, true);
    expect(await kayitSayisi()).toBe(0);
  });
});

describe('P2 · rolsüz 404', () => {
  it('bayrak bu kullanıcı için açık ama ADMIN yok → üç uç 404, gövde presenter demez', async () => {
    for (const uc of UC_YOL) {
      const r = await ucuCagir(OYUNCU, uc);
      expect(r.status).toBe(404);
      expect(JSON.stringify(r.body)).not.toMatch(/sunum|presenter|PRESENTER|SANDBOX/i);
    }
    // bayrak DÜNYA için açık olsa da rolsüz hesap görmez
    await bayrak(SK_PRESENTER_BAYRAGI, true, [ADMIN, ADMIN2, SUPER, OYUNCU]);
    for (const uc of UC_YOL) expect((await ucuCagir(OYUNCU_B, uc)).status).toBe(404);
    await bayrak(SK_PRESENTER_BAYRAGI, false, [ADMIN, ADMIN2, SUPER, OYUNCU]);
    expect(await kayitSayisi()).toBe(0);
  });
});

describe('P3 · bayraksız 404, ikisi birden 200', () => {
  it('ADMIN ama allowlist dışı → 404; allowlist içi → 200 + sabit anahtar kümesi; SUPER_ADMIN geçer', async () => {
    await bayrak(SK_PRESENTER_BAYRAGI, false, [ADMIN2]);
    for (const uc of UC_YOL) expect((await ucuCagir(ADMIN, uc)).status).toBe(404);
    await bayrak(SK_PRESENTER_BAYRAGI, false, [ADMIN, ADMIN2, SUPER, OYUNCU]);

    const r = await al(ADMIN, '/sk/sunum/durum');
    expect(r.status).toBe(200);
    expect(Object.keys(r.body).sort()).toEqual(DURUM_ANAHTARLARI);
    expect(r.body).toEqual({
      acik: true,
      roller: ['ADMIN'],
      sunucuOrtami: 'local',
      guc: [...TEMEL_GUCLER, 'saat', 'zorla'],
      kumHavuzu: true,
      saatOfsetMs: 0,
      zorlaTurleri: [...ZORLA_TURLERI],
    });
    const s = await al(SUPER, '/sk/sunum/durum');
    expect(s.status).toBe(200);
    expect(s.body.roller).toEqual(['SUPER_ADMIN']);
    expect(s.body.kumHavuzu).toBe(false);
  });
});

describe('P4 · üretim: saat/zorla 403, güç listesinde yok', () => {
  it.each([['production'], ['prod'], [''], ['Production'], [undefined]])('NODE_ENV=%p → üretim sayılır (fail-closed)', async (ortam) => {
    await ortamda(ortam, async () => {
      const d = await al(ADMIN, '/sk/sunum/durum');
      expect(d.status).toBe(200);
      expect(d.body.sunucuOrtami).toBe('production');
      expect(d.body.guc).toEqual([...TEMEL_GUCLER]);
      expect(d.body.guc).not.toContain('saat');
      expect(d.body.guc).not.toContain('zorla');
      expect(d.body.zorlaTurleri).toEqual([]);
      expect(d.body.saatOfsetMs).toBe(0);
      const s = await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 60_000 });
      expect([s.status, s.body.code]).toEqual([403, 'PRESENTER_PRODUCTION']);
      for (const tur of [...ZORLA_TURLERI, 'yok']) {
        const z = await gonder(ADMIN, `/sk/sunum/zorla/${tur}`);
        expect([z.status, z.body.code]).toEqual([403, 'PRESENTER_PRODUCTION']);
        expect(JSON.stringify(z.body)).not.toMatch(/relic|item|turler/);
      }
      // bozuk gövde de önce üretim kapısına takılır
      expect((await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 'x' })).status).toBe(403);
    });
    expect(await kayitSayisi()).toBe(0);
    expect(sunumSaatOfsetiMs()).toBe(0);
  });

  it('staging üretim dışıdır: güçler açık, kayıt ortam=staging', async () => {
    await ortamda('staging', async () => {
      const d = await al(ADMIN, '/sk/sunum/durum');
      expect(d.body.sunucuOrtami).toBe('staging');
      expect(d.body.guc).toEqual([...TEMEL_GUCLER, 'saat', 'zorla']);
      const z = await gonder(ADMIN, '/sk/sunum/zorla/item');
      expect(z.status).toBe(200);
      const satir = await prisma.skSunumKaydi.findUniqueOrThrow({ where: { id: z.body.kayitId } });
      expect(satir.ortam).toBe('staging');
      await prisma.skSunumKaydi.delete({ where: { id: z.body.kayitId } });
    });
  });
});

describe('P5 · yalnız kum havuzu hesabı', () => {
  it('ADMIN ama kum havuzu dışı → saat/zorla 403 SANDBOX_ONLY, güç listesinde yok, satır yok', async () => {
    const d = await al(ADMIN2, '/sk/sunum/durum');
    expect(d.status).toBe(200);
    expect(d.body).toMatchObject({ sunucuOrtami: 'local', kumHavuzu: false, guc: [...TEMEL_GUCLER], zorlaTurleri: [] });
    const s = await gonder(ADMIN2, '/sk/sunum/saat', { ofsetMs: 60_000 });
    expect([s.status, s.body.code]).toEqual([403, 'SANDBOX_ONLY']);
    const z = await gonder(ADMIN2, '/sk/sunum/zorla/relic');
    expect([z.status, z.body.code]).toEqual([403, 'SANDBOX_ONLY']);
    expect(await kayitSayisi()).toBe(0);
    expect(sunumSaatOfsetiMs()).toBe(0);
  });
});

describe('P6 · GET /sk/time ofseti yalnız üretim dışı', () => {
  const SAAT = 6 * 3_600_000;
  afterEach(async () => { await sifirla(); });

  it('kurulan ofset /sk/time ve bootstrap saatine uygulanır; arena/kesim saati kaymaz', async () => {
    const r = await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: SAAT });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ oncekiMs: 0, ofsetMs: SAAT });
    expect(Object.keys(r.body).sort()).toEqual(['epochMs', 'iso', 'kayitId', 'ofsetMs', 'oncekiMs']);
    const t = await request(app).get('/sk/time');
    expect(t.status).toBe(200);
    const fark = t.body.epochMs - Date.now();
    expect(fark).toBeGreaterThan(SAAT - 5_000);
    expect(fark).toBeLessThan(SAAT + 5_000);
    expect(Date.parse(t.body.iso)).toBe(t.body.epochMs);
    expect(t.body.saatOfsetMs).toBe(SAAT); // #436 yol 1: istemci duvar saatini epochMs − saatOfsetMs ile bulur
    expect(Math.abs(t.body.epochMs - t.body.saatOfsetMs - Date.now())).toBeLessThan(5_000);
    const b = await request(app).get('/sk/bootstrap');
    expect(b.body.time.epochMs - Date.now()).toBeGreaterThan(SAAT - 5_000);
    expect(b.body.time.saatOfsetMs).toBe(SAAT);
    // arena ve kesim saatleri BU ofsete bağlı değil
    expect(Math.abs(arenaSimdi().getTime() - Date.now())).toBeLessThan(5_000);
    expect(Math.abs(kesimSimdi().getTime() - Date.now())).toBeLessThan(5_000);
    expect((await al(ADMIN, '/sk/sunum/durum')).body.saatOfsetMs).toBe(SAAT);
  });

  it('üretimde bellekte ofset olsa da /sk/time kaymaz; üretim dışına dönünce yine uygulanır', async () => {
    await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: -SAAT });
    await ortamda('production', async () => {
      const t = await request(app).get('/sk/time');
      expect(Math.abs(t.body.epochMs - Date.now())).toBeLessThan(5_000);
      expect(t.body.saatOfsetMs).toBe(0); // #436: üretimde 0
      expect((await al(ADMIN, '/sk/sunum/durum')).body.saatOfsetMs).toBe(0);
    });
    const t2 = await request(app).get('/sk/time');
    expect(t2.body.epochMs - Date.now()).toBeLessThan(-SAAT + 5_000);
  });

  it('gövde: tamsayı ve ±31 gün; ihlal 400 CLOCK_OFFSET_INVALID, satırsız, ofset değişmez', async () => {
    const once = await kayitSayisi();
    for (const g of [{}, { ofsetMs: '60000' }, { ofsetMs: 1.5 }, { ofsetMs: 31 * DAY_MS + 1 }, { ofsetMs: -(31 * DAY_MS + 1) }]) {
      const r = await gonder(ADMIN, '/sk/sunum/saat', g);
      expect([r.status, r.body.code]).toEqual([400, 'CLOCK_OFFSET_INVALID']);
    }
    expect(await kayitSayisi()).toBe(once);
    expect(sunumSaatOfsetiMs()).toBe(0);
    expect((await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 31 * DAY_MS })).status).toBe(200);
  });
});

describe('P7 · SkSunumKaydi: her eylem bir satır, para yok', () => {
  it('iki zorlama + bir saat (+ sıfırlama) = dört satır; sonuç tohumdan yeniden hesaplanır; eşya/para yazılmaz', async () => {
    await prisma.skSunumKaydi.deleteMany({});
    const mutOnce = await prisma.economyMutation.count();
    const esyaOnce = await prisma.skLfkItem.count();

    const relic = await gonder(ADMIN, '/sk/sunum/zorla/relic');
    const item = await gonder(ADMIN, '/sk/sunum/zorla/item');
    const saat = await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 120_000 });
    await sifirla();
    for (const r of [relic, item, saat]) expect(r.status).toBe(200);
    expect(Object.keys(relic.body).sort()).toEqual(['kayitId', 'runId', 'seed', 'sonuc', 'tur']);
    expect(relic.body.sonuc).toMatchObject({ kind: 'item', rarity: 'relic', chance: 1 });
    expect(item.body.sonuc).toMatchObject({ kind: 'item', chance: 1 });
    expect(relic.body.seed).not.toBe(item.body.seed);
    for (const r of [relic, item]) {
      expect(r.body.sonuc).toEqual(rollDrop({ seed: r.body.seed, runId: r.body.runId, index: 0, combo: 0, bonusPct: 0, force: r.body.tur }));
    }

    const satirlar = await prisma.skSunumKaydi.findMany({ orderBy: { createdAt: 'asc' } });
    // 3 eylem + sıfırlama = 4 satır; her biri kendi cevabının kimliği
    expect(satirlar).toHaveLength(4);
    const z1 = satirlar.find((s) => s.id === relic.body.kayitId)!;
    expect(z1).toMatchObject({ userId: ADMIN, eylem: 'ZORLA', tur: 'relic', ortam: 'local' });
    expect(z1.girdi).toEqual({ seed: relic.body.seed, runId: relic.body.runId, index: 0, combo: 0, bonusPct: 0, force: 'relic' });
    // Kayıttaki GİRDİ sonucu birebir yeniden üretir (tohum gerçeğin kaynağı).
    expect(rollDrop(z1.girdi as Parameters<typeof rollDrop>[0])).toEqual(relic.body.sonuc);
    // Kayıttaki SONUÇ: kategorik alanlar birebir; float'lar Prisma JSON yolunda ≤ 1 ULP
    // kayabiliyor (ölçüldü: 0.20905253035016358 → 0.2090525303501636) — 1e-12 içinde.
    const kayitli = z1.sonuc as Record<string, unknown>;
    for (const [k, v] of Object.entries(relic.body.sonuc as Record<string, unknown>)) {
      if (typeof v === 'number' && !Number.isInteger(v)) expect(kayitli[k] as number).toBeCloseTo(v, 12);
      else expect(kayitli[k]).toEqual(v);
    }
    expect(Object.keys(kayitli).sort()).toEqual(Object.keys(relic.body.sonuc).sort());
    expect(satirlar.find((s) => s.id === item.body.kayitId)).toMatchObject({ eylem: 'ZORLA', tur: 'item' });
    const s1 = satirlar.find((s) => s.id === saat.body.kayitId)!;
    expect(s1).toMatchObject({ eylem: 'SAAT', tur: null, girdi: { oncekiMs: 0, ofsetMs: 120_000 } });
    expect((s1.sonuc as { ofsetMs: number }).ofsetMs).toBe(120_000);

    expect(await prisma.economyMutation.count()).toBe(mutOnce);
    expect(await prisma.skLfkItem.count()).toBe(esyaOnce);
  });

  it('bilinmeyen tür → 400 UNKNOWN_FORCE_KIND (tür listesiyle), satırsız', async () => {
    const once = await kayitSayisi();
    const r = await gonder(ADMIN, '/sk/sunum/zorla/legendary');
    expect([r.status, r.body.code]).toEqual([400, 'UNKNOWN_FORCE_KIND']);
    expect(await kayitSayisi()).toBe(once);
  });

  it('kayıt yazılamazsa ofset değişmez (önce defter, sonra etki)', async () => {
    const spy = jest.spyOn(prisma.skSunumKaydi, 'create').mockRejectedValueOnce(new Error('db down'));
    const r = await gonder(ADMIN, '/sk/sunum/saat', { ofsetMs: 300_000 });
    spy.mockRestore();
    expect(r.status).toBe(500);
    expect(sunumSaatOfsetiMs()).toBe(0);
    const t = await request(app).get('/sk/time');
    expect(Math.abs(t.body.epochMs - Date.now())).toBeLessThan(5_000);
  });
});

describe('P8 · kum havuzu board/kesim/ödülde yok', () => {
  const D0 = utcMidnight(Date.now());
  const dun = new Date(D0 - DAY_MS + 3_600_000);
  // bugünün penceresi [D0, şimdi): gece yarısından sonraki ilk 2 sn dışında her an geçerli
  const bugun = new Date(D0 + 2_000);

  beforeAll(async () => {
    const game = await prisma.game.create({ data: { name: 'gsks', slug: 'gsks', description: 'sunum test', status: 'ACTIVE', icon: '', gameCode: 'GSKS' } });
    for (const [itemCode, name] of [['GOLD', 'Gold'], ['H2O', 'H2O']] as const) {
      await prisma.item.create({ data: { name, itemCode, gameId: game.id, description: 'sunum test', imageUrl: '', status: 'ACTIVE' } });
    }
    bagimliliklariKur({ solFiyat: { olc: async (t) => ({ price: 150, at: t }) } });
    await bayrak(SK_KESIM_BAYRAGI, true);
    // kum havuzu hesabı (ADMIN) en yüksek kârı yapar; dışlanmazsa 1. olurdu
    await arcadeSonuc(ADMIN, 50, dun);
    await arcadeSonuc(OYUNCU, 5, new Date(dun.getTime() + 120_000));
    await arcadeSonuc(OYUNCU_B, 1, new Date(dun.getTime() + 240_000));
    await arcadeSonuc(ADMIN, 70, bugun);
    await arcadeSonuc(OYUNCU, 3, new Date(D0 + 1_000));
  });

  it('disla(): yalnız kum havuzu satırı düşer, sıra korunur', async () => {
    const satir = [{ userId: OYUNCU, n: 1 }, { userId: ADMIN, n: 2 }, { userId: OYUNCU_B, n: 3 }, { userId: ADMIN, n: 4 }];
    expect(await disla(satir)).toEqual([{ userId: OYUNCU, n: 1 }, { userId: OYUNCU_B, n: 3 }]);
    expect(await disla([])).toEqual([]);
  });

  it('M3 canlı board + boards/me: kum havuzu yok, oyunun satırı yerinde', async () => {
    const b = await al(OYUNCU, '/sk/boards?lane=arcade&window=today');
    expect(b.status).toBe(200);
    expect(b.body.rows.map((r: { userId: string }) => r.userId)).toEqual([OYUNCU]);
    expect(b.body.players).toBe(1);
    expect(b.body.rows[0].rank).toBe(1);
    const ben = await al(ADMIN, '/sk/boards?lane=arcade&window=today');
    expect(ben.body.me).toBeNull();
    const me = await al(ADMIN, '/sk/boards/me');
    expect(me.body.lanes.find((l: { lane: string }) => l.lane === 'arcade')).toMatchObject({ rank: null, players: 1 });
    expect(await prisma.skArcadeEntry.count({ where: { userId: ADMIN } })).toBe(2); // satırlar gerçek ve yerinde
  });

  it('M3 kesim: donan sıra ve ödeme kum havuzunu içermez', async () => {
    const r = await kesimTik(new Date(D0 + 5 * 60_000));
    expect(r.islenen.map((p) => p.windowStart)).toContain(D0 - DAY_MS);
    const donmus = await prisma.skLaneEntry.findMany({ where: { lane: 'arcade', windowStart: new Date(D0 - DAY_MS) }, orderBy: { rank: 'asc' } });
    expect(donmus.map((d) => [d.userId, d.rank])).toEqual([[OYUNCU, 1], [OYUNCU_B, 2]]);
    expect(await prisma.skCutoff.count({ where: { userId: ADMIN } })).toBe(0);
    expect(await prisma.economyMutation.count({ where: { userId: ADMIN, kind: 'SK_CUTOFF_REWARD' } })).toBe(0);
    expect(await prisma.skCutoff.count({ where: { userId: OYUNCU, windowStart: new Date(D0 - DAY_MS) } })).toBe(1);
  });

  it('M4 board (LFK + Merge Fall): kum havuzu yok', async () => {
    const t = new Date(Date.now() - 30_000);
    for (const [uid, puan] of [[ADMIN, 900], [OYUNCU, 100]] as const) {
      await prisma.skMergeFallGame.create({ data: { userId: uid, seed: `s-${uid}`, status: 'DONE', finishedAt: t, score: puan } });
      await prisma.skLfkRun.create({ data: { userId: uid, seed: `l-${uid}`, status: 'DONE', finishedAt: t, points: puan } });
    }
    const args = { dayStart: new Date(utcMidnight(Date.now())), now: new Date(Date.now() + 1), viewerId: ADMIN };
    for (const b of [await mergeFallBoard(args), await lfkBoard(args)]) {
      expect(b.rows.map((r) => r.userId)).toEqual([OYUNCU]);
      expect(b.total).toBe(1);
      expect(b.you).toBeNull();
    }
  });
});

describe('P9 · göç yalnız ekler (schema_add_only)', () => {
  const KOK = join(__dirname, '../..');
  const sql = readFileSync(join(KOK, 'prisma/migrations/20261010120000_sk_m5/migration.sql'), 'utf8');
  const kod = sql.split('\n').filter((l) => !l.trim().startsWith('--')).join('\n');

  it('DROP / RENAME / daraltma / veri yazımı / mevcut tabloya sütun yok', () => {
    expect(kod.length).toBeGreaterThan(800); // vakum
    expect(kod).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bUPDATE\s+"|\bINSERT\b|ADD COLUMN/i);
    const alter = kod.match(/ALTER TABLE "(\w+)"/g) ?? [];
    expect(alter.sort()).toEqual(['ALTER TABLE "SkKumHavuzu"', 'ALTER TABLE "SkSunumKaydi"']);
  });

  it('idempotent kalıp + kapsam: 1 enum · 2 tablo · 1 indeks · 2 FK', () => {
    expect(kod.match(/CREATE TYPE/g)).toHaveLength(1);
    expect(kod.match(/EXCEPTION WHEN duplicate_object THEN NULL/g)).toHaveLength(3);
    expect(kod.match(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)).toEqual(['CREATE TABLE IF NOT EXISTS "SkKumHavuzu"', 'CREATE TABLE IF NOT EXISTS "SkSunumKaydi"']);
    expect(kod.match(/CREATE TABLE (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(kod.match(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/g) ?? []).toEqual([]);
    expect(kod.match(/REFERENCES "User"\("id"\) ON DELETE CASCADE/g)).toHaveLength(2);
  });

  it('damga zincirde tek (09-29 olayı); taban aynası iki tabloyu yaratır', () => {
    const damgalar = readdirSync(join(KOK, 'prisma/migrations')).filter((d) => /^\d{14}_/.test(d)).map((d) => d.slice(0, 14));
    expect(damgalar).toContain('20261010120000');
    expect(new Set(damgalar).size).toBe(damgalar.length);
    const taban = readFileSync(join(KOK, 'prisma/migrations/0_baseline/migration.sql'), 'utf8');
    const ayna = taban.slice(taban.indexOf('SK (2.0) · M5 · S6-c'));
    expect(ayna).toMatch(/CREATE TABLE "SkKumHavuzu"/);
    expect(ayna).toMatch(/CREATE TABLE "SkSunumKaydi"/);
    expect(ayna).not.toMatch(/ADD COLUMN/);
  });
});
