/**
 * Server-3 dalgası (g) — First Strike imzası yazılan satırla doğrulanır (2026-10-02)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * S2-b′ First Strike kapanışını imzalıyordu ama imzayı BELLEKTEKİ dökümden
 * (`d`) atıyor, DTO'yu (`/sk/terminal/trades`) ise Prisma ile yazılmış
 * `SkStrike.result`tan kuruyordu. Prisma Json yazımı JS double'ı 16 haneye
 * kırpar → kanonun `toFixed(8)` alanı değişir, Ed25519 doğrulaması düşer
 * (DENETIM-PRISMA-JSON-2026-10-02 › M9: 100 bin kapanışta 176). Onarım:
 * `result` ham `::jsonb`, imza yeniden okunan satırdan `strikeKaydiSatirdan`.
 *
 *  J1 — kırpmaya DUYARLI kapanışlar (BTC ≥ 100.000; 16 haneye kırpıldığında
 *       kanonu değişen fiyatlar önceden seçilir) gerçek kapanış yolundan
 *       geçer: satırdaki döküm bellektekiyle bayt bayt aynı, kanon aynı,
 *       DTO'nun kanonu imzayı doğrular.
 *  J2 — (sk-prisma-kesin, DENETIM-FLOAT-2026-10-02 › B) aynı kapanışların strike
 *       uçları (`strikeBaslat` açılış gövdesi, `strikeKapatUc` sonuç gövdesi)
 *       sayıları imzanın kaynağından gösterir: giriş = `position`, çıkış/PnL =
 *       `result` = imzalı `/sk/terminal/trades` DTO'su. Float sütunu (16 haneye
 *       kırpılmış) gösterimde yok.
 */
import { generateKeyPairSync } from 'crypto';

import prisma from '../../src/core/config/db';
import redisClient from '../../src/core/config/redis';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { SK_KAPI_BAYRAGI } from '../../src/features/sk/sk.service';
import { strikeBaslat, strikeKapatUc } from '../../src/features/sk-onboarding/strike.service';
import { STRIKE_SURE_MS, strikeKapat } from '../../src/features/sk-onboarding/strike.rules';
import type { StrikeFiyatKaynagi } from '../../src/features/sk-onboarding/strike.fiyat';
import type { Position } from '../../src/features/sk-piyasa/perps.rules';
import { canonicalTrade } from '../../src/features/sk-piyasa/trade-log.rules';
import { acikAnahtarGovdesi, imzaAnahtariniKur, kaydiDogrula } from '../../src/features/sk-terminal/terminal.imza';
import { strikeKaydi } from '../../src/features/sk-terminal/terminal.rules';
import { strikeKapanisDto, strikeKaydiSatirdan } from '../../src/features/sk-terminal/terminal.service';
import { kirpilir } from '../utils/kesin-json';
import { resetDatabase } from '../utils/resetDatabase';

const UID = 'sk_strike_imza_json_0000000001';
const N = 6;

async function bayrak(key: string, enabled: boolean) {
  await prisma.featureFlag.upsert({ where: { key }, update: { enabled, rolloutPercent: 100 }, create: { key, enabled, rolloutPercent: 100, description: 'test' } });
  try { await redisClient.del('feature-flags:all'); } catch { /* önbellek yumuşak bağımlılık */ }
}

// Deterministik rastgele (Mulberry32) — seçim tekrarlanabilir.
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Prisma Json yazımının etkisi: her double 16 anlamlı haneye. */
const kirp = <T>(o: T): T => JSON.parse(JSON.stringify(o), (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(16)) : v));

const kaynak = (fiyat: () => number): StrikeFiyatKaynagi => ({ olc: async (t) => ({ price: fiyat(), at: t }) });

beforeAll(async () => {
  if (!redisClient.isOpen) await redisClient.connect();
  await resetDatabase();
  await prisma.user.create({
    data: {
      id: UID, username: UID.slice(0, 20), email: null, isGuest: true, identities: { anonymous: [UID] },
      provider: 'anonymous', platform: 'IOS', isVerified: false, status: 'ACTIVE', birthDate: new Date('2000-01-01'),
    },
  });
  await createMemoryCore(UID);
  const game = await prisma.game.create({ data: { name: 'gskstrikejson', slug: 'gskstrikejson', description: 'strike imza test', status: 'ACTIVE', icon: '', gameCode: 'GSKSTRIKEJSON' } });
  await prisma.item.create({ data: { name: 'Gold', itemCode: 'GOLD', gameId: game.id, description: 'strike imza test', imageUrl: '', status: 'ACTIVE' } });
  await bayrak(SK_KAPI_BAYRAGI, true);
  imzaAnahtariniKur(generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }) as string);
}, 60_000);

afterAll(async () => {
  imzaAnahtariniKur(undefined);
  if (redisClient.isOpen) await redisClient.close();
  await prisma.$disconnect();
});

describe('J1 · First Strike imzası yazılan satırla doğrulanır', () => {
  it(`${N} kırpmaya duyarlı BTC ≥ 100.000 kapanışı: döküm bayt bayt, kanon aynı, imza doğrulanır`, async () => {
    const r = rng(2026_10_02);
    const pub = acikAnahtarGovdesi().publicKey;
    let duyarli = 0;
    let kirpilanSonuc = 0;
    for (let i = 0; i < N; i++) {
      const acilis = new Date(Date.UTC(2026, 9, 2, 10, i, 0));
      const p0 = 100_000 + r() * 50_000;
      const a = await strikeBaslat(UID, i % 2 ? 'long' : 'short', kaynak(() => p0), acilis);
      const satir = await prisma.skStrike.findUniqueOrThrow({ where: { id: a.strikeId } });
      const pos = satir.position as unknown as Position;
      // J2: açılış gövdesi = position (imza kanonunun girdisi)
      expect([a.entryPrice, a.markAtOpen, a.margin, a.leverage]).toEqual([pos.entryPrice, pos.markAtOpen, pos.margin, pos.leverage]);
      const kapanis = new Date(acilis.getTime() + Math.floor(STRIKE_SURE_MS / 2)); // elle, süre içinde
      // 16 haneye kırpılınca kanonu DEĞİŞEN bir kapanış fiyatı ara (eski yolu kırmızıya düşürecek girdi).
      let secilen: number | null = null;
      for (let j = 0; j < 200_000 && secilen == null; j++) {
        const p = p0 * (1 + (r() - 0.5) * 0.004);
        const d = strikeKapat(pos, p, kapanis.getTime(), 'manual');
        const kayit = (x: typeof d) => canonicalTrade(strikeKaydi({ id: a.strikeId, position: pos, closedAt: kapanis.getTime(), reason: 'manual', exitPrice: x.exitPrice, pnlNet: x.pnlNet, pnlPct: x.pnlPct, costs: x.costs }));
        if (kayit(d) !== kayit(kirp(d))) secilen = p;
      }
      expect(secilen).not.toBeNull();
      duyarli++;
      const govde = await strikeKapatUc(UID, a.strikeId, kaynak(() => secilen as number), kapanis);

      const son = await prisma.skStrike.findUniqueOrThrow({ where: { id: a.strikeId } });
      const beklenen = strikeKapat(pos, secilen as number, kapanis.getTime(), 'manual');
      const [ham] = await prisma.$queryRaw<{ t: string }[]>`SELECT "result"::text AS t FROM "SkStrike" WHERE "id" = ${a.strikeId}`;
      expect(JSON.parse(ham!.t)).toEqual(JSON.parse(JSON.stringify(beklenen)));
      expect(son.result).toEqual(JSON.parse(JSON.stringify(beklenen)));
      const { t } = strikeKaydiSatirdan(son);
      expect(son.signature).toBeTruthy();
      expect(kaydiDogrula(t, son.signature as string, pub)).toBe(true);
      // J2: sonuç gövdesi = result = imzalı DTO; Float sütunu kırpılmış (duyarlılık)
      const dto = strikeKapanisDto(son);
      const g = govde as { entryPrice: number; exitPrice: number; pnlNet: number; pnlPct: number };
      expect([g.entryPrice, g.exitPrice, g.pnlNet, g.pnlPct]).toEqual([pos.entryPrice, beklenen.exitPrice, beklenen.pnlNet, beklenen.pnlPct]);
      expect([g.entryPrice, g.exitPrice, g.pnlNet, g.pnlPct]).toEqual([dto.entryPrice, dto.exitPrice, dto.pnlNetUsd, dto.pnlPct]);
      const sutunlar = [son.exitPrice, son.pnlNet, son.pnlPct];
      if ([beklenen.exitPrice, beklenen.pnlNet, beklenen.pnlPct].some(kirpilir)) {
        kirpilanSonuc++;
        expect(sutunlar).not.toEqual([beklenen.exitPrice, beklenen.pnlNet, beklenen.pnlPct]);
      }
    }
    expect(duyarli).toBe(N);
    expect(kirpilanSonuc).toBeGreaterThan(0); // J2'nin duyarlılığı: Float gösterim bu kapanışlarda farklı olurdu
  }, 300_000);
});
