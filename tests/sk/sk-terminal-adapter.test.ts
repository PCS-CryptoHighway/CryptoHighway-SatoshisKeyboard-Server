/**
 * SK terminali · S1-a — PositionRules adapter + add-only göç (M1-D, 2026-09-27)
 *
 * ═══ NE ÖLÇER ════════════════════════════════════════════════════════════
 *  T1 — göç YALNIZ EKLER: `20260927120000_sk_terminal` ve S1-c'nin
 *       `20260927180000_sk_terminal_close_key` göçünde DROP / RENAME /
 *       TYPE daraltma / SET NOT NULL yok (not §7.4 `schema_add_only`).
 *  T2 — saf gidiş-dönüş: `openPosition` → satır (Dec(36,6) dizeleri) →
 *       `satirdanPozisyon` → mark ve kapanış sayıları bellekteki pozisyonla
 *       0,01 cent içinde AYNI; fiyat seviyeleri göreli 2e-6 içinde (dört
 *       pazar × iki yön × küçük/büyük marj).
 *  T3 — CH_13 satırı SK kuralına GİREMEZ (iki formül aynı satırda buluşmaz).
 *  T4 — feeSnapshot eksikse hata (uydurma parametre yok).
 *  T5 — GERÇEK test DB'si: SK_1 satırı yazılır, geri okunur, aynı pozisyon;
 *       varsayılan `rulesVersion` = CH_13 (mevcut satırlar 1.3'te kalır);
 *       `(userId, clientKey)` tekil — ikinci açılış veritabanında düşer.
 *  T6 — p1x: bakiye tamsayı cent, pozisyon 6 ondalık, istemciye cent.
 */
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import prisma from '../../src/core/config/db';
import { MARKETS } from '../../src/features/sk-cekirdek/sk.config';
import { closePosition, markPosition, openPosition, type Position } from '../../src/features/sk-piyasa/perps.rules';
import { istemciDolari, pozisyonP1x, usdToP1x } from '../../src/features/sk-terminal/p1x';
import { klavyeRefi, klavyeYuvasiKosulu, pozisyondanSatir, satirdanPozisyon, type TerminalSatiri } from '../../src/features/sk-terminal/terminal.adapter';
import { VARSAYILAN_KLAVYE } from '../../src/features/sk-terminal/terminal.rules';
import { klavyeYarat } from '../../src/features/sk-klavye/klavye.service';
import { seedSkItems } from '../../src/seed/sk-items.seed';
import { resetDatabase } from '../utils/resetDatabase';

const GOC = join(process.cwd(), 'prisma/migrations/20260927120000_sk_terminal/migration.sql');
const GOC_KAPANIS = join(process.cwd(), 'prisma/migrations/20260927180000_sk_terminal_close_key/migration.sql');

function yorumsuz(sql: string): string {
  return sql
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n');
}

/** Satır verisini veritabanının göreceği hâle getirir (Decimal → dize, Json aynen). */
function satirGibi(p: Position, market = MARKETS.find((m) => m.id === p.marketId)!): TerminalSatiri {
  const d = pozisyondanSatir(p, market, 'ck');
  return {
    id: p.id,
    symbol: d.symbol,
    side: d.side,
    rulesVersion: d.rulesVersion,
    skMode: d.skMode,
    keyboardRef: d.keyboardRef,
    deploymentIndex: d.deploymentIndex,
    qty: d.qty,
    energyP1x: d.energyP1x,
    baseEnergy: d.baseEnergy,
    collateralP1x: d.collateralP1x,
    costOpenP1x: d.costOpenP1x,
    costImpactP1x: d.costImpactP1x,
    costSlipEntryP1x: d.costSlipEntryP1x,
    takeProfit: d.takeProfit,
    stopLoss: d.stopLoss,
    trailPct: d.trailPct,
    trailAnchor: d.trailAnchor,
    feeSnapshot: JSON.parse(JSON.stringify(d.feeSnapshot)),
    openedAt: d.openedAt,
  };
}

const FIYAT: Record<string, number> = { BTC: 109_000, ETH: 3_900, SOL: 210, JUP: 0.334 };
const CENTIN_YUZDE_BIRI = 0.0001; // $
/** Fiyat seviyesi (likidasyon, tetik): Dec(36,6) yuvarlaması 0,33 $'da ≤ 1,5e-6 göreli. */
const GORELI = 2e-6;

function ayni(a: Position, b: Position, fiyat: number) {
  for (const [t, p] of [[0, fiyat], [3_600_000, fiyat * 1.013], [7_200_000, fiyat * 0.981]] as const) {
    const ma = markPosition(a, p, a.openedAt + t);
    const mb = markPosition(b, p, b.openedAt + t);
    expect(Math.abs(ma.pnlNet - mb.pnlNet)).toBeLessThan(CENTIN_YUZDE_BIRI);
    expect(Math.abs(ma.equity - mb.equity)).toBeLessThan(CENTIN_YUZDE_BIRI);
    expect(Math.abs(ma.liqPrice - mb.liqPrice) / ma.liqPrice).toBeLessThan(GORELI);
    const ca = closePosition(a, p, a.openedAt + t, 'manual');
    const cb = closePosition(b, p, b.openedAt + t, 'manual');
    expect(Math.abs(ca.payout - cb.payout)).toBeLessThan(CENTIN_YUZDE_BIRI);
    expect(Math.abs(ca.costs.total - cb.costs.total)).toBeLessThan(CENTIN_YUZDE_BIRI);
  }
  expect(b.leverage).toBe(a.leverage);
  expect(b.side).toBe(a.side);
  expect(b.mode).toBe(a.mode);
  // Tetik seviyeleri Dec(36,6): mutlak 6 ondalık ⇒ göreli karşılaştırma
  for (const k of ['tp', 'sl', 'trailPct', 'trailAnchor'] as const) {
    if (a[k] == null) expect(b[k]).toBeNull();
    else expect(Math.abs((b[k] as number) - (a[k] as number)) / (a[k] as number)).toBeLessThan(GORELI);
  }
}

describe('SK terminal · S1-a · add-only göç', () => {
  it('T1 göç yalnız ekler (DROP / RENAME / daraltma / SET NOT NULL yok)', () => {
    const sql = yorumsuz(readFileSync(GOC, 'utf-8'));
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "rulesVersion"/); // vakum: dosya gerçekten okundu
    expect(sql).not.toMatch(/\bDROP\b/i);
    expect(sql).not.toMatch(/\bRENAME\b/i);
    expect(sql).not.toMatch(/\bALTER\s+COLUMN\b/i);
    expect(sql).not.toMatch(/\bSET\s+NOT\s+NULL\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b/i);
    // NOT NULL yalnız DEFAULT'lu sütunda (mevcut satırlar CH_13 olur)
    for (const satir of sql.split('\n').filter((l) => /NOT NULL/.test(l))) expect(satir).toMatch(/DEFAULT/);
  });
  it('T1b S1-c göçü yalnız ekler (closeClientKey, boş olabilir)', () => {
    const sql = yorumsuz(readFileSync(GOC_KAPANIS, 'utf-8'));
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "closeClientKey" TEXT;/); // vakum
    expect(sql).not.toMatch(/\bDROP\b|\bRENAME\b|\bALTER\s+COLUMN\b|\bSET\s+NOT\s+NULL\b|\bNOT\s+NULL\b/i);
    expect(sql).not.toMatch(/\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b/i);
  });

  /**
   * T1c — KARAR 25 (M1-E D6): `20260927180000` SONRASI HER göç okunur. Bugüne
   * dek yalnız iki dosya okunuyordu; `ALTER COLUMN "quantity" TYPE BIGINT`
   * yazan yeni bir göç hiçbir nöbeti kırmazdı (`M1E-D6-COINS-DEPOLAMA.md` §4.3).
   * Yasak: DROP · RENAME · ALTER COLUMN · SET NOT NULL · TRUNCATE · DELETE ·
   * UPDATE · veri INSERT'i · NOT NULL sütun tanımı (DEFAULT'suz).
   * `CREATE TRIGGER … BEFORE INSERT OR UPDATE OF …` bir veri yazımı değildir:
   * o ifade ayrı tanınır, gövdesi yazım sözcükleri için taranmaz.
   * Dalga 2 birleşimi (M3 göçleriyle): YENİ tablo (`CREATE TABLE`) satırı
   * olmayan tablodur — sütunları DEFAULT'suz NOT NULL olabilir; yabancı anahtarın
   * `ON DELETE|UPDATE <eylem>` yan tümcesi bir kural tanımıdır, veri yazımı değil
   * (yalnız o yan tümce silinip kalan ifade taranır).
   */
  it('T1c 20260927180000 sonrası HER göç yalnız ekler (coin_qty_e8 dahil)', () => {
    const dizin = join(process.cwd(), 'prisma/migrations');
    const sonrakiler = readdirSync(dizin)
      .filter((d) => /^\d{14}_/.test(d) && d > '20260927180000_sk_terminal_close_key')
      .sort();
    expect(sonrakiler).toContain('20260928224700_coin_qty_e8'); // vakum: liste gerçekten dolu
    for (const d of sonrakiler) {
      const sql = yorumsuz(readFileSync(join(dizin, d, 'migration.sql'), 'utf-8'));
      for (const ifade of sql.split(';')) {
        const tetik = /CREATE\s+(?:OR\s+REPLACE\s+)?TRIGGER\b/i.test(ifade);
        if (tetik) {
          // tetik yalnız `FOR EACH ROW EXECUTE FUNCTION`; DROP/RENAME burada da yok
          expect(ifade).toMatch(/FOR\s+EACH\s+ROW\s+EXECUTE\s+FUNCTION/i);
          expect(ifade).not.toMatch(/\bDROP\b|\bRENAME\b/i);
          continue;
        }
        expect(ifade).not.toMatch(/\bDROP\b/i);
        expect(ifade).not.toMatch(/\bRENAME\b/i);
        expect(ifade).not.toMatch(/\bALTER\s+COLUMN\b/i);
        expect(ifade).not.toMatch(/\bSET\s+NOT\s+NULL\b/i);
        const fkEylemsiz = ifade.replace(
          /\bON\s+(?:DELETE|UPDATE)\s+(?:CASCADE|RESTRICT|SET\s+NULL|SET\s+DEFAULT|NO\s+ACTION)\b/gi,
          '',
        );
        expect(fkEylemsiz).not.toMatch(/\bTRUNCATE\b|\bDELETE\b|\bUPDATE\b|\bINSERT\b/i);
        // yeni tablo: satırı yok, NOT NULL sütun eklemek mevcut veriye dokunmaz
        // YENİ tablo (`CREATE TABLE`) boş doğar: NOT NULL sütunu mevcut satır kırmaz
        // (kuralın gerekçesi "mevcut satırlar CH_13 olur"). ALTER'da kural aynen sürer
        // (sk-coins-kasa, `20260929050000_coin_kasa`; mutasyon E4 ALTER'ı hâlâ yakalar).
        if (/^\s*CREATE\s+TABLE\b/i.test(ifade)) continue;
        // NOT NULL yalnız `IS NOT NULL` (kural ifadesi) ya da DEFAULT'lu sütunda
        for (const satir of ifade.split('\n')) {
          if (!/NOT\s+NULL/i.test(satir)) continue;
          if (/IS\s+NOT\s+NULL/i.test(satir)) continue;
          expect(satir).toMatch(/DEFAULT/);
        }
      }
    }
  });
});

describe('SK terminal · S1-a · PositionRules adapter (saf)', () => {
  for (const m of MARKETS) {
    for (const side of ['long', 'short'] as const) {
      for (const [margin, leverage] of [[1, 1.3], [1_000, 10], [10_000, 5]] as const) {
        it(`T2 ${m.id} ${side} ${margin} $ × ${leverage} → satır → aynı pozisyon`, () => {
          const a = openPosition({
            id: 'p', market: m, side, margin, leverage, markPrice: FIYAT[m.id], now: 1_790_000_000_000,
            keyboardId: 'kb-1', mode: 'craft', tp: side === 'long' ? FIYAT[m.id] * 1.1 : FIYAT[m.id] * 0.9, sl: null, trailPct: 1.5,
          });
          const b = satirdanPozisyon(satirGibi(a));
          ayni(a, b, FIYAT[m.id]);
        });
      }
    }
  }

  it('T3 CH_13 satırı SK kuralına giremez', () => {
    const a = openPosition({ id: 'p', market: MARKETS[0], side: 'long', margin: 100, leverage: 2, markPrice: 100, now: 0, keyboardId: 'kb' });
    expect(() => satirdanPozisyon({ ...satirGibi(a), rulesVersion: 'CH_13' })).toThrow(/not SK_1/);
  });

  it('T4 feeSnapshot eksikse hata — parametre uydurulmaz', () => {
    const a = openPosition({ id: 'p', market: MARKETS[0], side: 'long', margin: 100, leverage: 2, markPrice: 100, now: 0, keyboardId: 'kb' });
    expect(() => satirdanPozisyon({ ...satirGibi(a), feeSnapshot: { openFeeBps: 10 } })).toThrow(/feeSnapshot/);
    expect(() => satirdanPozisyon({ ...satirGibi(a), feeSnapshot: null })).toThrow(/feeSnapshot/);
  });

  it('T6 p1x: bakiye tamsayı cent · pozisyon 6 ondalık · istemciye cent', () => {
    expect(usdToP1x(10_000)).toBe(1_000_000);
    expect(usdToP1x(0.015)).toBe(2);
    expect(() => usdToP1x(-1)).toThrow();
    expect(pozisyonP1x(9.9980002)).toBe('999.800020');
    expect(istemciDolari(977.87819978)).toBe(977.88);
  });
});

describe('SK terminal · S1-a · gerçek test DB', () => {
  const UID = 'sk_terminal_adapter_0000000001';

  beforeAll(async () => {
    await resetDatabase();
    await prisma.user.create({
      data: {
        id: UID,
        username: UID.slice(0, 20),
        email: null,
        isGuest: true,
        identities: { anonymous: [UID] },
        provider: 'anonymous',
        platform: 'IOS',
        isVerified: false,
        status: 'ACTIVE',
        birthDate: new Date('2000-01-01'),
      },
    });
    await seedSkItems(prisma);
  }, 60_000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('T5 SK_1 satırı yazılır ve aynı pozisyon okunur · varsayılan CH_13 · clientKey tekil', async () => {
    const jup = MARKETS.find((m) => m.id === 'JUP')!;
    // M2 G3: `keyboardRef` → `SkKeyboard.id` FK — gidiş-dönüş gerçek bir klavye örneğiyle ölçülür.
    const kb = await prisma.$transaction((tx) =>
      klavyeYarat(tx, UID, { kind: 'KEYBOARD', origin: 'EARNED', acquisition: 'UNKNOWN', sourceLabel: 'adapter T5' }),
    );
    const a = openPosition({
      id: 'x', market: jup, side: 'short', margin: 2_500, leverage: 7.5, markPrice: 0.334, now: 1_790_000_000_000,
      keyboardId: kb.id, mode: 'play', tp: 0.3, sl: 0.36, trailPct: null,
    });
    const satir = await prisma.activeMission.create({
      data: { ...pozisyondanSatir(a, jup, 'ck-1'), userId: UID, source: 'SK_TERMINAL' },
    });
    expect(satir.rulesVersion).toBe('SK_1');
    expect(satir.keyboardRef).toBe(kb.id);
    expect(satir.fee).toBe(0);
    ayni({ ...a, id: satir.id }, satirdanPozisyon(satir as unknown as TerminalSatiri), 0.334);

    const eski = await prisma.activeMission.create({
      data: { userId: UID, symbol: 'BTC', side: 'REINFORCE', deploymentIndex: '100', energyP1x: '1000', baseEnergy: '100' },
    });
    expect(eski.rulesVersion).toBe('CH_13');
    expect(eski.clientKey).toBeNull();

    await expect(
      prisma.activeMission.create({ data: { ...pozisyondanSatir(a, jup, 'ck-1'), userId: UID, source: 'SK_TERMINAL' } }),
    ).rejects.toMatchObject({ code: 'P2002' });
  });

  it('T7 keyboardRef FK (M2 G3): varsayılan yuva null yazılır, null varsayılan yuva okunur; uydurma klavye reddedilir', async () => {
    expect(klavyeRefi(VARSAYILAN_KLAVYE)).toBeNull();
    expect(klavyeRefi('')).toBeNull();
    expect(klavyeRefi('kb-1')).toBe('kb-1');
    // Tek-açık sorgusu: varsayılan yuva = null YA DA M2 öncesi 'std-default'; gerçek klavye kendi id'si.
    expect(klavyeYuvasiKosulu(VARSAYILAN_KLAVYE)).toEqual({ OR: [{ keyboardRef: null }, { keyboardRef: 'std-default' }] });
    expect(klavyeYuvasiKosulu('kb-1')).toEqual({ keyboardRef: 'kb-1' });

    const btc = MARKETS.find((m) => m.id === 'BTC')!;
    const v = openPosition({
      id: 'v', market: btc, side: 'long', margin: 20, leverage: 1, markPrice: 109_000, now: 1_790_000_000_000,
      keyboardId: VARSAYILAN_KLAVYE, mode: 'play', tp: null, sl: null, trailPct: null,
    });
    const satir = await prisma.activeMission.create({
      data: { ...pozisyondanSatir(v, btc, 'ck-v'), userId: UID, source: 'SK_TERMINAL' },
    });
    expect(satir.keyboardRef).toBeNull();
    expect(satirdanPozisyon(satir as unknown as TerminalSatiri).keyboardId).toBe(VARSAYILAN_KLAVYE);

    const uydurma = { ...v, id: 'u', keyboardId: 'kb-9' };
    await expect(
      prisma.activeMission.create({ data: { ...pozisyondanSatir(uydurma, btc, 'ck-u'), userId: UID, source: 'SK_TERMINAL' } }),
    ).rejects.toMatchObject({ code: 'P2003' });
  });
});
