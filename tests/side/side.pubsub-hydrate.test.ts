/**
 * CANLI HATA — `activeMissions:change` kanalından gelen HAM payload.
 *
 * Kök neden (iki katman, ayrı ayrı düzeltmek TEHLİKELİ):
 *   1. JSON.parse sonrası `deploymentIndex`/`baseEnergy` STRING'tir →
 *      `calculatePnL` içindeki `baseEnergy.times(...)` throw eder
 *      (`raw.baseEnergy.times is not a function`).
 *      · `src/workers/activeMission.worker.ts` bunu yutup pnl = 0 döndürüyordu
 *      · `src/features/leverage/activeMission/liquidation.watcher.ts` `continue`
 *      ⇒ bu yoldan gelen pozisyonların PnL'i HİÇ hesaplanmadı, likidasyonu HİÇ
 *        kontrol edilmedi.
 *   2. Payload publish sınırında istemci sözlüğüne çevrilmiş oluyor
 *      (`remapSideForClient`) ⇒ `side` "LONG"/"SHORT". `calculatePnL`
 *      `side === 'ATTACK'` diye bakar; hiç tutmaz ⇒ (1) düzeltilince HER
 *      pozisyon long matematiğiyle hesaplanırdı — likidasyon dahil.
 *
 * Bu dosya iki katmanı da pinler.
 */

import { DeploymentSide } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import { calculatePnL } from '../../src/utils/p1xelScore';
import {
  hydratePubSubMission,
  remapSideForClient,
} from '../../src/features/leverage/sanitize-side';

/** Yayına giden gerçek zincir: DB satırı → remap → JSON → Redis → JSON.parse */
const throughRedis = (dbRow: Record<string, unknown>) =>
  JSON.parse(JSON.stringify(remapSideForClient(dbRow)));

const dbRow = (side: DeploymentSide, entry = 100, margin = 100, leverage = 10) => ({
  id: 'pos-1',
  userId: 'u1',
  symbol: 'btcusd',
  side,
  status: 'OPEN',
  deploymentIndex: new Decimal(entry),
  baseEnergy: new Decimal(margin),
  powerMultiplier: leverage,
});

describe('H1 — hatanın kendisi (düzeltme olmasaydı)', () => {
  it('HAM payload calculatePnL içinde TypeError fırlatır', () => {
    const raw = throughRedis(dbRow(DeploymentSide.ATTACK));
    expect(typeof raw.baseEnergy).toBe('string');
    expect(() => calculatePnL(raw, new Decimal(90))).toThrow(/is not a function/);
  });

  it('HAM payload `side` istemci kelimesini taşır (ATTACK → "LONG")', () => {
    const raw = throughRedis(dbRow(DeploymentSide.ATTACK));
    expect(raw.side).toBe('LONG');
    expect(raw.side).not.toBe(DeploymentSide.ATTACK);
  });
});

describe('H2 — hydratePubSubMission: Decimal geri gelir', () => {
  it('deploymentIndex/baseEnergy Decimal olur, değer korunur', () => {
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.ATTACK, 123.45, 67.89)));
    expect(pos.deploymentIndex).toBeInstanceOf(Decimal);
    expect(pos.baseEnergy).toBeInstanceOf(Decimal);
    expect((pos.deploymentIndex as Decimal).toString()).toBe('123.45');
    expect((pos.baseEnergy as Decimal).toString()).toBe('67.89');
  });

  it('symbol normalize edilir (eski `normalize()` davranışı korunur)', () => {
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.ATTACK)));
    expect(pos.symbol).toBe('BTCUSD');
  });

  it('zaten Decimal olan alan bozulmaz (DB yolu idempotent)', () => {
    const pos = hydratePubSubMission(dbRow(DeploymentSide.REINFORCE, 50));
    expect((pos.deploymentIndex as Decimal).toString()).toBe('50');
  });

  it('eksik/boş alanlar uydurulmaz', () => {
    const pos = hydratePubSubMission({ id: 'x', side: 'LONG' });
    expect(pos.deploymentIndex).toBeUndefined();
    expect(pos.baseEnergy).toBeUndefined();
    expect('symbol' in pos).toBe(false);
  });
});

describe('H3 — hydratePubSubMission: side DB enum\'una geri çözülür', () => {
  it('ATTACK satırı, Redis turundan sonra yine ATTACK\'tır', () => {
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.ATTACK)));
    expect(pos.side).toBe(DeploymentSide.ATTACK);
  });

  it('REINFORCE satırı, Redis turundan sonra yine REINFORCE\'tur', () => {
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.REINFORCE)));
    expect(pos.side).toBe(DeploymentSide.REINFORCE);
  });
});

describe('H4 — uçtan uca: pub/sub yolundaki PnL, DB yolundakiyle AYNI', () => {
  for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
    it(`${side}: her fiyatta iki yol birebir aynı sayıyı verir`, () => {
      for (const current of [80, 90, 100, 110, 120]) {
        const fromDb = calculatePnL(dbRow(side) as never, new Decimal(current));
        const fromPubSub = calculatePnL(
          hydratePubSubMission(throughRedis(dbRow(side))) as never,
          new Decimal(current),
        );
        expect(fromPubSub.toString()).toBe(fromDb.toString());
      }
    });
  }

  it('ATTACK pozisyonu pub/sub yolunda da SHORT matematiği görür (yanlış işaret regresyonu)', () => {
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.ATTACK)));
    // fiyat düştü → kazanç
    expect(calculatePnL(pos as never, new Decimal(90)).toString()).toBe('100');
    // fiyat yükseldi → zarar (side geri çözülmeseydi burada +100 çıkardı)
    expect(calculatePnL(pos as never, new Decimal(110)).toString()).toBe('-100');
  });

  it('likidasyon eşiği pub/sub yolunda da tetiklenir (throw yüzünden atlanmıyor)', () => {
    // ATTACK @100, margin 100, lev 10 → size 10. Fiyat 110 ⇒ pnl −100 = teminat.
    const pos = hydratePubSubMission(throughRedis(dbRow(DeploymentSide.ATTACK)));
    const pnl = calculatePnL(pos as never, new Decimal(110));
    const threshold = new Decimal(pos.baseEnergy as Decimal).mul(0.995);
    expect(pnl.isNegative()).toBe(true);
    expect(pnl.abs().gte(threshold)).toBe(true);
  });
});
