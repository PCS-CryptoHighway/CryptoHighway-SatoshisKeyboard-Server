/**
 * Prisma `Json` kesinlik nöbeti (sk-prisma-kesin, 2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Prisma Json YAZIMI JS double'ını 16 anlamlı haneye kırpar
 * (DENETIM-PRISMA-JSON-2026-10-02 › M1/M2). Double taşıyan Json sütunları
 * (`KESIN_JSON_SUTUNLARI`) yalnız `kesinJsonYaz` (ham `::jsonb`) ile yazılır.
 *
 *  PJ1 — STATİK (TypeScript tip denetçisi): `src/` içinde bu sütunlara Prisma
 *        girdi tipiyle (Create/Update…Input) verilen her değer ya yer tutucu
 *        (`{}`, `[]`, `Prisma.DbNull`, `Prisma.JsonNull`) ya da double
 *        taşıyamayan sabittir (dize/şablon/null/boolean/TAMSAYI sabiti). Sütunu
 *        taşıyan yayılımın (`...x`) ardından açık atama şarttır. Tarayıcı boş
 *        geçmesin diye bilinen yer tutucu yazımları GÖRÜLMÜŞ olmalı.
 *  PJ2 — Yardımcı sınırları: liste dışı tablo/sütun, NaN/∞, undefined, 0 satır → hata.
 *  PJ3 — Gerçek tur · First Strike açılışı: `position` metni `strikeAc`
 *        çıktısının `JSON.stringify`'ı ile bayt bayt aynı; 17 hane gerektiren
 *        alan(lar) var (kırpmaya duyarlı) ve Prisma okuması aynı değeri verir.
 *  PJ4 — Gerçek tur · ajan mesajı: `data` (`pct`, `price`) birebir.
 *  PJ5 — Gerçek tur · şeffaflık günü: `byKind` içine kırpılan double girer →
 *        satırdan kurulan kanon imzayı DOĞRULAR (Prisma yolu düşürürdü, M6).
 *
 * Kırpmaya duyarlı ölçü `tests/utils/kesin-json.ts`; LFK/Odak/demirci/kesim/
 * feeSnapshot gerçek turları kendi süitlerinde (`PJ · kesin Json` blokları).
 */
import { execFileSync } from 'child_process';
import { generateKeyPairSync } from 'crypto';
import path from 'path';

import { Prisma } from '@prisma/client';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { mesajYaz } from '../../src/features/sk-ajan/ajan.bildirim';
import { strikeBaslat } from '../../src/features/sk-onboarding/strike.service';
import { strikeAc } from '../../src/features/sk-onboarding/strike.rules';
import type { StrikeFiyatKaynagi } from '../../src/features/sk-onboarding/strike.fiyat';
import { gunBasi, gunKanonu, gunuKur } from '../../src/features/sk-seffaflik/seffaflik.rules';
import { gunImzasiDogrula, gunuYaz, satirdanGun } from '../../src/features/sk-seffaflik/seffaflik.service';
import { imzaAnahtari, imzaAnahtariniKur } from '../../src/features/sk-terminal/terminal.imza';
import { KESIN_JSON_SUTUNLARI, kesinJsonYaz } from '../../src/utils/kesinJson';
import { kirp, kirpilir, onYediHane } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

const KOK = path.resolve(__dirname, '../..');

// ─── PJ1 · statik tarama ─────────────────────────────────────────────────────
// Tarayıcı ayrı node sürecinde (tam program jest heap'ini taşırıyor): tests/utils/prisma-json-tarama.cjs

type Ihlal = { yer: string; tablo: string; sutun: string; metin: string };
type Gorulen = { yer: string; tablo: string; sutun: string };
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ifadeDoubleTasiyamaz } = require('../utils/prisma-json-tarama.cjs') as { ifadeDoubleTasiyamaz: (s: string) => boolean };

function tara(): { ihlaller: Ihlal[]; gorulen: Gorulen[]; dosya: number } {
  const cikti = execFileSync(process.execPath, ['--max-old-space-size=4096', path.join(KOK, 'tests/utils/prisma-json-tarama.cjs'), JSON.stringify(KESIN_JSON_SUTUNLARI)], {
    cwd: KOK,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return JSON.parse(cikti);
}

describe('PJ1 · double taşıyan Json sütununa Prisma nesnesiyle yazım yok (statik)', () => {
  it('src/ taraması: ihlal 0; bilinen yer tutucu yazımları görüldü', () => {
    const { ihlaller, gorulen, dosya } = tara();
    expect(dosya).toBeGreaterThan(300);
    expect(ihlaller).toEqual([]);
    // Tarayıcının kör olmadığının kanıtı: her yazıcının yer tutucusu görülmeli
    // (onarımsız origin/sk 3eab805d'de aynı tarayıcı 15 ihlal buldu — denetimin B/C listesi).
    const anahtar = new Set(gorulen.map((g) => `${g.tablo}.${g.sutun}`));
    for (const k of [
      'SkStrike.position',
      'SkCutoff.lines',
      'SkLfkRun.resultJson', // RUN_EXPIRED sabit gövdesi
      'SkLfkForgeLog.beforeJson',
      'SkLfkForgeLog.afterJson',
      'SkLfkForgeLog.resultJson',
      'SkAgentMessage.data',
      'ActiveMission.feeSnapshot',
      'SkTreasuryDaily.byKind',
    ]) expect([k, anahtar.has(k)]).toEqual([k, true]);
    expect(gorulen.filter((g) => g.tablo === 'ActiveMission').length).toBeGreaterThanOrEqual(3);
  }, 600_000);

  it('tarayıcı kendi kendini sınar: double taşıyabilen değerler ihlal, sabitler değil', () => {
    for (const iyi of ['{}', '[]', 'Prisma.DbNull', 'Prisma.JsonNull', "{ reason: 'X', atMs: null, detail: `n ${A} ms` }", '{ a: 1, b: -2, c: [1, 2], d: true }'])
      expect([iyi, ifadeDoubleTasiyamaz(iyi)]).toEqual([iyi, true]);
    for (const kotu of ['pos as unknown as Prisma.InputJsonValue', 'ozet', '{ a: 0.5 }', '{ a: x }', '{ ...o }', '[...a]', '{ a: 1e300 * 10 }', '{ a: 9007199254740993 }'])
      expect([kotu, ifadeDoubleTasiyamaz(kotu)]).toEqual([kotu, false]);
  });
});

// ─── Gerçek turlar ───────────────────────────────────────────────────────────

const UID = 'sk_prisma_kesin_00000000001';
const kullanici = (i: number) => `pks${String(i).padStart(2, '0')}_prisma_kesin_0000000`;

async function hesapAc(id: string) {
  await prisma.user.create({
    data: {
      id, username: id.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [id] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(id);
}

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ham = async (tablo: string, sutun: string, id: string): Promise<string> => {
  const r = await prisma.$queryRawUnsafe<{ t: string }[]>(`SELECT "${sutun}"::text AS t FROM "${tablo}" WHERE "id" = $1`, id);
  return r[0]!.t;
};
/** jsonb anahtar sırasını kendi düzenler; karşılaştırma ayrıştırılmış değerle (sayılar birebir). */
const ayni = (metin: string, beklenen: unknown) => expect(JSON.parse(metin)).toEqual(JSON.parse(JSON.stringify(beklenen)));

const N_STRIKE = 8;

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await hesapAc(UID);
  for (let i = 0; i < N_STRIKE; i++) await hesapAc(kullanici(i));
  const game = await prisma.game.create({ data: { name: 'gskprismakesin', slug: 'gskprismakesin', description: 'prisma kesin test', status: 'ACTIVE', icon: '', gameCode: 'GSKPRISMAKESIN' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'prisma kesin test', imageUrl: '', status: 'ACTIVE' } });
  await bayrak(SK_KAPI_BAYRAGI, true);
}, 120_000);

afterAll(async () => {
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('PJ2 · kesinJsonYaz sınırları', () => {
  it('liste dışı tablo/sütun, NaN/∞, undefined, olmayan satır → hata; yazım yok', async () => {
    const yaz = kesinJsonYaz as unknown as (db: unknown, t: string, id: string, a: Record<string, unknown>) => Promise<void>;
    await expect(yaz(prisma, 'User', UID, { identities: {} })).rejects.toThrow(/tablo listede yok/);
    await expect(yaz(prisma, 'SkStrike', 'x', { userId: 'y' })).rejects.toThrow(/sütun listede yok/);
    await expect(yaz(prisma, 'SkStrike', 'x', {})).rejects.toThrow(/sütun verilmedi/);
    await expect(kesinJsonYaz(prisma, 'SkStrike', 'x', { position: { a: Number.NaN } })).rejects.toThrow(/sonlu olmayan/);
    await expect(kesinJsonYaz(prisma, 'SkStrike', 'x', { position: { a: Infinity } })).rejects.toThrow(/sonlu olmayan/);
    await expect(kesinJsonYaz(prisma, 'SkStrike', 'x', { position: undefined })).rejects.toThrow(/undefined/);
    await expect(kesinJsonYaz(prisma, 'SkStrike', 'yok-boyle-bir-satir', { position: { a: 1 } })).rejects.toThrow(/0 satır/);
  });
});

describe('PJ3 · First Strike açılışı: position kayıpsız', () => {
  it(`${N_STRIKE} gerçek açılış: metin = strikeAc çıktısı, 17 haneli alan var, Prisma okuması aynı`, async () => {
    const r = rng(2026_10_02);
    let hane17 = 0;
    for (let i = 0; i < N_STRIKE; i++) {
      const uid = kullanici(i);
      const now = new Date(Date.UTC(2026, 9, 2, 12, i, 0));
      const p0 = 60_000 + r() * 90_000;
      const side = i % 2 ? 'long' : 'short';
      const kaynak: StrikeFiyatKaynagi = { olc: async (t) => ({ price: p0, at: t }) };
      const a = await strikeBaslat(uid, side, kaynak, now);
      const beklenen = strikeAc({ id: a.strikeId, side, markPrice: p0, now: now.getTime() });
      const metin = await ham('SkStrike', 'position', a.strikeId);
      ayni(metin, beklenen);
      const satir = await prisma.skStrike.findUniqueOrThrow({ where: { id: a.strikeId } });
      expect(satir.position).toEqual(JSON.parse(JSON.stringify(beklenen)));
      hane17 += onYediHane(JSON.parse(metin));
    }
    // Kırpmaya duyarlılık: Prisma yazımı 17 haneli sayıyı HİÇ bırakmaz (DENETIM M2: 3 000'de 1 830 konum).
    expect(hane17).toBeGreaterThan(0);
  }, 120_000);
});

describe('PJ4 · ajan mesajı: data kayıpsız', () => {
  it('pct / price / now 17 haneli → metin birebir; Prisma okuması aynı', async () => {
    expect(kirpilir(0.1 + 0.2)).toBe(true);
    expect(kirpilir(291.57555175935573)).toBe(true);
    const veriler = [
      { kind: 'WATCH_MOVE' as const, data: { market: 'BTC' as const, pct: (0.1 + 0.2) * 7 } },
      { kind: 'CONDITION_HIT' as const, data: { conditionId: 'c1', market: 'ETH' as const, op: 'above' as const, price: 291.57555175935573, now: 1_759_400_000_000, then: null } },
    ];
    for (const [i, v] of veriler.entries()) {
      const s = await mesajYaz({ userId: UID, kind: v.kind, eventKey: `pj4:${i}`, data: v.data as never, now: new Date(Date.UTC(2026, 9, 2, 13, i)) });
      expect(s).not.toBeNull();
      const metin = await ham('SkAgentMessage', 'data', s!.id);
      ayni(metin, v.data);
      expect(onYediHane(JSON.parse(metin))).toBeGreaterThan(0);
      const satir = await prisma.skAgentMessage.findUniqueOrThrow({ where: { id: s!.id } });
      expect(satir.data).toEqual(v.data);
    }
  });
});

describe('PJ5 · şeffaflık günü: byKind kayıpsız, imza satırdan doğrulanır', () => {
  it('byKind.gold = 0.1+0.2 → satırdan kurulan kanon imzayı doğrular; kırpılmış kanon doğrulamaz', async () => {
    imzaAnahtariniKur(generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }) as string);
    const gun = gunBasi(Date.UTC(2026, 8, 1));
    const g = gunuKur(gun, { SK_TEST_KIND: { rows: 1, p1x: '1.000000', gold: 0, h2o: '0.000000' } }, 0n, null);
    g.byKind.SK_TEST_KIND!.gold = 0.1 + 0.2; // goldPaid (Int) tamsayı kalır; yalnız imzalı haritaya double girer
    expect(await gunuYaz(g)).toBe(true);
    expect(await gunuYaz(g)).toBe(false); // ON CONFLICT DO NOTHING: ikinci yazım dokunmaz

    const satir = await prisma.skTreasuryDaily.findUniqueOrThrow({ where: { day: gun } });
    const metin = await ham('SkTreasuryDaily', 'byKind', satir.id);
    ayni(metin, g.byKind);
    expect(metin).toContain('0.30000000000000004');
    const acik = imzaAnahtari()!.acikHam.toString('base64');
    const okunan = satirdanGun(satir);
    expect(gunKanonu(okunan)).toBe(gunKanonu(g));
    expect(gunImzasiDogrula(okunan, satir.signature!, acik)).toBe(true);
    // Duyarlılık: Prisma yazımının vereceği (kırpılmış) harita imzayı DÜŞÜRÜR.
    expect(gunImzasiDogrula({ ...okunan, byKind: kirp(okunan.byKind) }, satir.signature!, acik)).toBe(false);
  });
});

// Prisma ad alanı yer tutucu adlarının gerçekliği (tarayıcının izin listesi).
it('Prisma.DbNull / Prisma.JsonNull mevcut', () => {
  expect(Prisma.DbNull).toBeDefined();
  expect(Prisma.JsonNull).toBeDefined();
});
