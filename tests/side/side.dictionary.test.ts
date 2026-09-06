/**
 * SIDE SEMANTICS — sözlük testleri (saf; DB/Redis gerekmez).
 *
 * Pinlenen değişmezler:
 *   • `calculatePnL` FORMÜLÜ ve `DeploymentSide` enum'u DEĞİŞMEZ.
 *   • Telde `side` alanı DONUK: ATTACK → "LONG", REINFORCE → "SHORT".
 *     (Matematiğin tersi olduğu bilinerek donduruldu — sahadaki her istemci
 *     bu kelimeyi bu anlamda okuyor.)
 *   • Additive `direction` alanı DOĞRU: ATTACK → "SHORT", REINFORCE → "LONG".
 *   • Girdi HER İKİ dağarcığı kabul eder; ham enum passthrough.
 *   • Redis payload'ı DB enum'una geri çözülür (legacy tablonun TERSİ).
 */

import { DeploymentSide, ActiveMission } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import { calculatePnL } from '../../src/utils/p1xelScore';
import {
  DB_TO_DIRECTION,
  DB_TO_LEGACY_SIDE,
  DIRECTION_TO_DB,
  LEGACY_SIDE_TO_DB,
  dbSideFromPubSub,
  directionOf,
  directionTitle,
  normalizeInboundSide,
  remapSideForClient,
  wireSide,
  withSideFields,
} from '../../src/features/leverage/sanitize-side';
import { createOrderRequestSchema } from '../../src/features/leverage/deployment/deployment.schema';
import { closeAllActiveMissionsSchema } from '../../src/features/leverage/activeMission/activeMission.schema';
import { toClientMarketOffer } from '../../src/features/daily-challenge/daily-challenge.service';

const mkPos = (side: DeploymentSide, entry: number, margin = 100, leverage = 10) =>
  ({
    side,
    deploymentIndex: new Decimal(entry),
    baseEnergy: new Decimal(margin),
    powerMultiplier: leverage,
  }) as unknown as ActiveMission;

// ─────────────────────────────────────────────────────────────────────────────
describe('T1 — calculatePnL formülü (regresyon kilidi, DEĞİŞMEZ)', () => {
  it('ATTACK: fiyat DÜŞERSE kazanır (short matematiği), altın sayı', () => {
    // size = 100 * 10 / 100 = 10 ; pnl = (100 − 90) * 10 = 100
    const pnl = calculatePnL(mkPos(DeploymentSide.ATTACK, 100), new Decimal(90));
    expect(pnl.toString()).toBe('100');
  });

  it('REINFORCE: fiyat YÜKSELİRSE kazanır (long matematiği), altın sayı', () => {
    const pnl = calculatePnL(mkPos(DeploymentSide.REINFORCE, 100), new Decimal(110));
    expect(pnl.toString()).toBe('100');
  });

  it('ters yön: ATTACK yükselişte, REINFORCE düşüşte ZARAR eder', () => {
    expect(calculatePnL(mkPos(DeploymentSide.ATTACK, 100), new Decimal(110)).toString()).toBe('-100');
    expect(calculatePnL(mkPos(DeploymentSide.REINFORCE, 100), new Decimal(90)).toString()).toBe('-100');
  });

  it('DeploymentSide enum yalnız iki değerdir', () => {
    expect(Object.keys(DeploymentSide).sort()).toEqual(['ATTACK', 'REINFORCE']);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T2 — DONUK legacy `side` tablosu', () => {
  it('tablo bugünkü telin birebir aynısı (değiştirmek eski istemcide işareti ters çevirir)', () => {
    expect(DB_TO_LEGACY_SIDE).toEqual({ ATTACK: 'LONG', REINFORCE: 'SHORT' });
    expect(LEGACY_SIDE_TO_DB).toEqual({ LONG: 'ATTACK', SHORT: 'REINFORCE' });
  });

  it('wireSide: ATTACK → LONG, REINFORCE → SHORT, bilinmeyen passthrough', () => {
    expect(wireSide('ATTACK')).toBe('LONG');
    expect(wireSide('REINFORCE')).toBe('SHORT');
    expect(wireSide('WHATEVER')).toBe('WHATEVER');
    expect(wireSide(undefined)).toBeUndefined();
    expect(wireSide(null)).toBeNull();
  });

  it('🔴 bildirim copy DONUK DEĞİL — doğru yönden türer: ATTACK → "Short" (20.16)', () => {
    // 2026-09-06'ya kadar burada `legacyWireSideTitle` vardı ve ATTACK → "Long"
    // basıyordu. Gerekçesi "sahadaki kartla tutarlı olmak"tı; oysa iOS
    // 2026-04-28'den beri kartı `direction`dan yazıyor (ATTACK → Short) ⇒
    // bildirim ile kart AYNI emir için ZIT kelime söylüyordu.
    expect(directionTitle('ATTACK')).toBe('Short');
    expect(directionTitle('REINFORCE')).toBe('Long');
    // Çözülemeyen değere UYDURMA kelime basılmaz.
    expect(directionTitle('WHATEVER')).toBeUndefined();
    expect(directionTitle(undefined)).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T3 — ADDITIVE `direction` alanı (doğru semantik)', () => {
  it('tablo formülün türevidir: ATTACK→SHORT, REINFORCE→LONG', () => {
    expect(DB_TO_DIRECTION).toEqual({ ATTACK: 'SHORT', REINFORCE: 'LONG' });
    expect(DIRECTION_TO_DB).toEqual({ SHORT: 'ATTACK', LONG: 'REINFORCE' });
  });

  it('direction, calculatePnL işaretini DOĞRU anlatır', () => {
    // "LONG" etiketli satır yükselişte artı olmalı
    const longRow = DeploymentSide.REINFORCE;
    expect(directionOf(longRow)).toBe('LONG');
    expect(calculatePnL(mkPos(longRow, 100), new Decimal(110)).isPositive()).toBe(true);

    const shortRow = DeploymentSide.ATTACK;
    expect(directionOf(shortRow)).toBe('SHORT');
    expect(calculatePnL(mkPos(shortRow, 100), new Decimal(90)).isPositive()).toBe(true);
  });

  it('directionOf: bilinmeyen değer → undefined (uydurma alan basılmaz)', () => {
    expect(directionOf('BUY')).toBeUndefined();
    expect(directionOf(undefined)).toBeUndefined();
  });

  it('withSideFields: `side` donuk kalır, `direction` EKLENİR, kaynak mutasyona uğramaz', () => {
    const row = { id: 'x', side: 'ATTACK', pnlUsd: '5' };
    const out = withSideFields(row);
    expect(out.side).toBe('LONG'); // donuk
    expect(out.direction).toBe('SHORT'); // additive, doğru
    expect(out.id).toBe('x');
    expect(out.pnlUsd).toBe('5');
    expect(row.side).toBe('ATTACK'); // kaynak dokunulmadı

    const out2 = withSideFields({ side: 'REINFORCE' });
    expect(out2.side).toBe('SHORT');
    expect(out2.direction).toBe('LONG');
  });

  it('withSideFields: side çözülemezse `direction` HİÇ eklenmez', () => {
    const out = withSideFields({ id: 'x' });
    expect('direction' in out).toBe(false);
    const out2 = withSideFields({ id: 'x', side: 'BUY' });
    expect('direction' in out2).toBe(false);
    expect(out2.side).toBe('BUY');
  });

  it('remapSideForClient (WS/Redis sınırı) = withSideFields', () => {
    const evt = { id: 'x', side: 'ATTACK', status: 'FILLED', price: '100' };
    const out = remapSideForClient(evt);
    expect(out.side).toBe('LONG');
    expect(out.direction).toBe('SHORT');
    expect(out.status).toBe('FILLED');
    expect(evt.side).toBe('ATTACK');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T4 — GİRİŞ sınırı: her iki dağarcık kabul', () => {
  it('normalizeInboundSide: LONG→REINFORCE, SHORT→ATTACK (doğru semantik)', () => {
    expect(normalizeInboundSide('LONG')).toBe('REINFORCE');
    expect(normalizeInboundSide('SHORT')).toBe('ATTACK');
    expect(normalizeInboundSide('long')).toBe('REINFORCE');
    expect(normalizeInboundSide('short')).toBe('ATTACK');
  });

  it('normalizeInboundSide: ham DB enum PASSTHROUGH (bugünkü iOS / admin script)', () => {
    expect(normalizeInboundSide('ATTACK')).toBe('ATTACK');
    expect(normalizeInboundSide('REINFORCE')).toBe('REINFORCE');
    expect(normalizeInboundSide('attack')).toBe('ATTACK');
  });

  it('normalizeInboundSide: bilinmeyen/dizgi-olmayan değer olduğu gibi geçer', () => {
    expect(normalizeInboundSide('BUY')).toBe('BUY');
    expect(normalizeInboundSide(undefined)).toBeUndefined();
    expect(normalizeInboundSide(42)).toBe(42);
  });

  const body = (side: string) => ({
    body: { symbol: 'BTCUSD', side, type: 'MARKET', mode: 'MARKET', baseEnergy: '100' },
  });

  it('createOrder şeması: ham enum bit-birebir korunur (bugünkü iOS yolu)', () => {
    expect(createOrderRequestSchema.parse(body('ATTACK')).body.side).toBe(DeploymentSide.ATTACK);
    expect(createOrderRequestSchema.parse(body('REINFORCE')).body.side).toBe(DeploymentSide.REINFORCE);
  });

  it('createOrder şeması: {side:"LONG"} → REINFORCE, {side:"SHORT"} → ATTACK', () => {
    expect(createOrderRequestSchema.parse(body('LONG')).body.side).toBe(DeploymentSide.REINFORCE);
    expect(createOrderRequestSchema.parse(body('SHORT')).body.side).toBe(DeploymentSide.ATTACK);
  });

  it('createOrder şeması: bilinmeyen side reddedilir (400 yolu korunur)', () => {
    expect(() => createOrderRequestSchema.parse(body('BUY'))).toThrow();
  });

  it('createOrder gövdesi .strict(): fazladan alan 400 — yeni istemci GÖVDEYE alan EKLEMEZ', () => {
    // Bu davranış tasarımı belirledi: sözlük işareti gövde alanıyla değil,
    // HTTP başlığıyla taşınacak (eski backend başlığı sessizce yok sayar).
    const withExtra = {
      body: {
        symbol: 'BTCUSD',
        side: 'ATTACK',
        type: 'MARKET',
        mode: 'MARKET',
        baseEnergy: '100',
        direction: 'SHORT',
      },
    };
    expect(() => createOrderRequestSchema.parse(withExtra)).toThrow();
  });

  it('close-all şeması: ham enum + LONG/SHORT + boş, hepsi geçer', () => {
    expect(closeAllActiveMissionsSchema.parse({ side: 'ATTACK' }).side).toBe(DeploymentSide.ATTACK);
    expect(closeAllActiveMissionsSchema.parse({ side: 'REINFORCE' }).side).toBe(DeploymentSide.REINFORCE);
    expect(closeAllActiveMissionsSchema.parse({ side: 'LONG' }).side).toBe(DeploymentSide.REINFORCE);
    expect(closeAllActiveMissionsSchema.parse({ side: 'SHORT' }).side).toBe(DeploymentSide.ATTACK);
    expect(closeAllActiveMissionsSchema.parse({}).side).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T5 — Redis payload → DB enum (legacy tablonun TERSİ)', () => {
  it('dbSideFromPubSub: "LONG" → ATTACK (çünkü wireSide(ATTACK) = "LONG")', () => {
    expect(dbSideFromPubSub('LONG')).toBe(DeploymentSide.ATTACK);
    expect(dbSideFromPubSub('SHORT')).toBe(DeploymentSide.REINFORCE);
  });

  it('dbSideFromPubSub: ham enum passthrough, bilinmeyen → undefined', () => {
    expect(dbSideFromPubSub('ATTACK')).toBe(DeploymentSide.ATTACK);
    expect(dbSideFromPubSub('REINFORCE')).toBe(DeploymentSide.REINFORCE);
    expect(dbSideFromPubSub('BUY')).toBeUndefined();
    expect(dbSideFromPubSub(undefined)).toBeUndefined();
  });

  it('wireSide ∘ dbSideFromPubSub = identity (round-trip kaybı yok)', () => {
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      expect(dbSideFromPubSub(wireSide(side))).toBe(side);
    }
  });

  it('normalizeInboundSide ile dbSideFromPubSub BİLEREK terstir', () => {
    // İstek gövdesindeki "LONG" = kullanıcının niyeti ⇒ REINFORCE
    expect(normalizeInboundSide('LONG')).toBe('REINFORCE');
    // Redis payload'ındaki "LONG" = wireSide(ATTACK) çıktısı ⇒ ATTACK
    expect(dbSideFromPubSub('LONG')).toBe('ATTACK');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('T6 — daily market offer sınırı (MISS #3)', () => {
  const row = { coin: 'BTC', side: 'ATTACK', sizeP1x: '500', leverage: 10, note: null };

  it('`side` HAM kalır — sahadaki iOS onu katı enum ile decode ediyor', () => {
    expect(toClientMarketOffer(row).side).toBe('ATTACK');
    expect(toClientMarketOffer({ ...row, side: 'REINFORCE' }).side).toBe('REINFORCE');
  });

  it('additive `direction` kanonik modülden gelir', () => {
    expect(toClientMarketOffer(row).direction).toBe('SHORT');
    expect(toClientMarketOffer({ ...row, side: 'REINFORCE' }).direction).toBe('LONG');
  });

  it('admin tanınmayan kelime yazarsa `direction` hiç basılmaz (teklif düşmez)', () => {
    const out = toClientMarketOffer({ ...row, side: 'BULLISH' });
    expect(out.side).toBe('BULLISH');
    expect('direction' in out).toBe(false);
  });

  it('sayısal alanlar korunur', () => {
    const out = toClientMarketOffer(row);
    expect(out.sizeP1x).toBe(500);
    expect(out.leverage).toBe(10);
    expect(out.note).toBeUndefined();
  });
});
