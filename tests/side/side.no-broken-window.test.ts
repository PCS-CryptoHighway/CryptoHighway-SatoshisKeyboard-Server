/**
 * KABUL KRİTERİ — "backend TEK BAŞINA deploy edilse bugünkü istemcinin gördüğü
 * `side` kelimesi ve davranışı DEĞİŞMEZ."
 *
 * Bu dosya, düzeltme öncesi (HEAD) davranışını ALTIN DEĞER olarak sabitler ve
 * her sınırın hâlâ o değeri ürettiğini kanıtlar. Buradaki bir kırmızı = sahada
 * çalışan uygulamalarda uPNL işaretinin dönmesi / close-all'ın ters kovayı
 * kapatması demektir; asla "beklentiyi güncelleyerek" düzeltilmez.
 *
 * Bugünkü istemcinin (iOS build 224, `feat/simulated-framing-compliance`)
 * gerçek davranışı, kodundan birebir alınmıştır:
 *   • Gönderim  — Market.swift: createLong → "ATTACK", createShort →
 *     "REINFORCE"; close-all butonları "ATTACK"/"REINFORCE";
 *     LongShortSheet: isShort ? "REINFORCE" : "ATTACK".
 *   • Okuma     — PositionsViewModel: `side == "SHORT" || side == "REINFORCE"`
 *     ⇒ (current − entry), aksi hâlde (entry − current).
 */

import { DeploymentSide, ActiveMission } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';

import { calculatePnL } from '../../src/utils/p1xelScore';
import {
  remapSideForClient,
  directionTitle,
  withSideFields,
} from '../../src/features/leverage/sanitize-side';
import { createOrderRequestSchema } from '../../src/features/leverage/deployment/deployment.schema';
import { closeAllActiveMissionsSchema } from '../../src/features/leverage/activeMission/activeMission.schema';
import { toClientMarketOffer } from '../../src/features/daily-challenge/daily-challenge.service';

/** HEAD'de her sınırda üretilen `side` kelimesi — ALTIN DEĞER. */
const GOLDEN_WIRE_SIDE = { ATTACK: 'LONG', REINFORCE: 'SHORT' } as const;

/** Bugünkü iOS'un uPNL dalı (PositionsViewModel.swift, HEAD). */
const legacyClientPriceDiff = (wireSideWord: string, entry: number, current: number) =>
  wireSideWord === 'SHORT' || wireSideWord === 'REINFORCE' ? current - entry : entry - current;

const mkPos = (side: DeploymentSide, entry: number) =>
  ({
    side,
    deploymentIndex: new Decimal(entry),
    baseEnergy: new Decimal(100),
    powerMultiplier: 10,
  }) as unknown as ActiveMission;

// ─────────────────────────────────────────────────────────────────────────────
describe('A1 — ÇIKIŞ: her sınır bugünkü kelimeyi üretmeye devam eder', () => {
  const boundaries: Array<[string, (side: DeploymentSide) => unknown]> = [
    // 1/7 sanitizeDeployment · 2/7 sanitizeMission · 3/7 signal positions —
    // üçü de aynı tek şekillendiriciyi çağırır.
    ['withSideFields (HTTP sınırları 1-3/7)', s => withSideFields({ side: s }).side],
    // 4/7 remapSideForClient (activeMission.service + deployment.service)
    // 5/7 deployment.worker pub/sub publish
    ['remapSideForClient (WS/Redis 4-5/7)', s => remapSideForClient({ side: s }).side],
  ];

  for (const [name, produce] of boundaries) {
    it(`${name}: ATTACK → "LONG", REINFORCE → "SHORT"`, () => {
      expect(produce(DeploymentSide.ATTACK)).toBe(GOLDEN_WIRE_SIDE.ATTACK);
      expect(produce(DeploymentSide.REINFORCE)).toBe(GOLDEN_WIRE_SIDE.REINFORCE);
    });
  }

  it('6/7 bildirim copy ARTIK DONUK DEĞİL: ATTACK → "Short" (20.16, 2026-09-06)', () => {
    // ⚠ BU ÇİVİ BİLEREK DEĞİŞTİ ve sebebi kayıtlıdır: "kırık pencere" yasası
    // TEL ALANINI (`side`) korur — onu değiştirmek sahadaki her kurulumda uPNL
    // işaretini ters çevirirdi ve yukarıdaki 5 sınır hâlâ onu çiviliyor.
    // COPY ise tel değildir: hiçbir istemci onu AYRIŞTIRMAZ, oyuncu OKUR.
    // Ölçüldü: sahadaki uygulama kartı `direction`dan yazıyor ⇒ eski çivi
    // bildirimle kartı birbirine ZIT söyletiyordu. Yasa korundu, kusur kalktı.
    expect(directionTitle(DeploymentSide.ATTACK)).toBe('Short');
    expect(directionTitle(DeploymentSide.REINFORCE)).toBe('Long');
  });

  it('7/7 daily market offer: `side` HAM kalır (HEAD ile aynı)', () => {
    const base = { coin: 'BTC', sizeP1x: '1', leverage: 1, note: null };
    expect(toClientMarketOffer({ ...base, side: 'ATTACK' }).side).toBe('ATTACK');
    expect(toClientMarketOffer({ ...base, side: 'REINFORCE' }).side).toBe('REINFORCE');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A2 — ÇIKIŞ: additive alan eski istemciye görünmez', () => {
  it('`direction` yalnız EKLENİR; mevcut hiçbir alan silinmez/değişmez', () => {
    const row = {
      id: 'p1',
      side: DeploymentSide.ATTACK,
      symbol: 'BTCUSD',
      status: 'OPEN',
      pnlUsd: '12.50',
    };
    const out = remapSideForClient(row);

    // eski alanların tamamı aynı
    for (const k of ['id', 'symbol', 'status', 'pnlUsd'] as const) {
      expect(out[k]).toBe(row[k]);
    }
    // tek fark: side legacy kelimeye çevrildi (HEAD'deki gibi) + direction eklendi
    const added = Object.keys(out).filter(k => !(k in row));
    expect(added).toEqual(['direction']);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A3 — GİRİŞ: bugünkü istemcinin gövdeleri BİT-BİREBİR aynı satırı üretir', () => {
  const body = (side: string, type = 'MARKET', extra: Record<string, unknown> = {}) => ({
    body: { symbol: 'BTCUSD', side, type, mode: 'MARKET', baseEnergy: '100', ...extra },
  });

  it('Market.swift "Long" butonu ("ATTACK") → ATTACK satırı (HEAD ile aynı)', () => {
    expect(createOrderRequestSchema.parse(body('ATTACK')).body.side).toBe(DeploymentSide.ATTACK);
  });

  it('Market.swift "Short" butonu ("REINFORCE") → REINFORCE satırı (HEAD ile aynı)', () => {
    expect(createOrderRequestSchema.parse(body('REINFORCE')).body.side).toBe(DeploymentSide.REINFORCE);
  });

  it('LIMIT gövdesi de aynı — fiyat kuralları değişmedi', () => {
    const parsed = createOrderRequestSchema.parse(body('ATTACK', 'LIMIT', { price: '95' })).body;
    expect(parsed.side).toBe(DeploymentSide.ATTACK);
    expect(parsed.price).toBe('95');
  });

  it('close-all "Close Short" ("REINFORCE") ve "Close Long" ("ATTACK") aynı kovayı kapatır', () => {
    expect(closeAllActiveMissionsSchema.parse({ side: 'REINFORCE' }).side).toBe(DeploymentSide.REINFORCE);
    expect(closeAllActiveMissionsSchema.parse({ side: 'ATTACK' }).side).toBe(DeploymentSide.ATTACK);
  });

  it('close-all boş (Close All) davranışı aynı', () => {
    expect(closeAllActiveMissionsSchema.parse({}).side).toBeUndefined();
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A4 — AÇIK POZİSYON: uPNL işareti ve büyüklüğü DEĞİŞMEZ', () => {
  it('bugünkü iOS, bugünkü kelimeyle sunucunun işaretini AYNEN üretir', () => {
    const entry = 100;
    for (const side of [DeploymentSide.ATTACK, DeploymentSide.REINFORCE]) {
      const wire = String(remapSideForClient({ side }).side);
      for (const current of [80, 90, 100, 110, 120]) {
        const clientDiff = legacyClientPriceDiff(wire, entry, current);
        const serverPnl = Number(calculatePnL(mkPos(side, entry), new Decimal(current)).toString());
        expect(Math.sign(clientDiff)).toBe(Math.sign(serverPnl));
      }
    }
  });

  it('sunucu PnL büyüklüğü altın sayılarla sabit (formüle dokunulmadı)', () => {
    expect(calculatePnL(mkPos(DeploymentSide.ATTACK, 100), new Decimal(90)).toString()).toBe('100');
    expect(calculatePnL(mkPos(DeploymentSide.ATTACK, 100), new Decimal(110)).toString()).toBe('-100');
    expect(calculatePnL(mkPos(DeploymentSide.REINFORCE, 100), new Decimal(110)).toString()).toBe('100');
    expect(calculatePnL(mkPos(DeploymentSide.REINFORCE, 100), new Decimal(90)).toString()).toBe('-100');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
describe('A5 — YENİ iOS + ESKİ backend penceresi (App Review)', () => {
  /**
   * Yeni istemci telde HAM ENUM gönderir. Eski backend'in preprocess'i
   * (`v === 'LONG' ? 'ATTACK' : v === 'SHORT' ? 'REINFORCE' : v`) ham enum'a
   * DOKUNMAZ; yeni backend de passthrough eder ⇒ aynı gövde iki sürümde de
   * aynı satırı üretir. Eski backend'in close-all'ı ise çıplak `nativeEnum`
   * olduğu için YALNIZ ham enum'u kabul eder — bu yüzden yeni istemci orada da
   * ham enum gönderir ve 400 penceresi hiç açılmaz.
   */
  const legacyBackendPreprocess = (v: unknown) =>
    v === 'LONG' ? 'ATTACK' : v === 'SHORT' ? 'REINFORCE' : v;
  const legacyCloseAllAccepts = (v: unknown) => v === 'ATTACK' || v === 'REINFORCE' || v === undefined;

  const NEW_CLIENT_SENDS = {
    long: DeploymentSide.REINFORCE, // yükselişten kazanan taraf
    short: DeploymentSide.ATTACK, // düşüşten kazanan taraf
  } as const;

  it('create-order: ham enum iki backend sürümünde de AYNI satırı üretir', () => {
    for (const wire of Object.values(NEW_CLIENT_SENDS)) {
      const onLegacy = legacyBackendPreprocess(wire);
      const onNew = createOrderRequestSchema.parse({
        body: { symbol: 'BTCUSD', side: wire, type: 'MARKET', mode: 'MARKET', baseEnergy: '100' },
      }).body.side;
      expect(onNew).toBe(onLegacy);
      expect(onNew).toBe(wire);
    }
  });

  it('close-all: ham enum ESKİ backend tarafından da kabul edilir (400 yok)', () => {
    for (const wire of Object.values(NEW_CLIENT_SENDS)) {
      expect(legacyCloseAllAccepts(wire)).toBe(true);
      expect(closeAllActiveMissionsSchema.parse({ side: wire }).side).toBe(wire);
    }
  });

  it('yeni istemcinin gönderdiği enum, istediği matematiği verir', () => {
    // "Long" bas ⇒ fiyat yükselince kazan
    expect(calculatePnL(mkPos(NEW_CLIENT_SENDS.long, 100), new Decimal(110)).isPositive()).toBe(true);
    // "Short" bas ⇒ fiyat düşünce kazan
    expect(calculatePnL(mkPos(NEW_CLIENT_SENDS.short, 100), new Decimal(90)).isPositive()).toBe(true);
  });

  it('ESKİ backend `direction` alanını göndermez → yeni istemci `side`den türetir', () => {
    // Eski backend yanıtı (direction YOK), bugünkü kelimeyle:
    const legacyResponse: Record<string, unknown> = { side: 'LONG' };
    // Yeni iOS'un fallback tablosu: "LONG"|"ATTACK" ⇒ short, "SHORT"|"REINFORCE" ⇒ long
    const iosResolveIsShort = (direction: unknown, side: unknown) =>
      typeof direction === 'string'
        ? direction.toUpperCase() === 'SHORT'
        : ['LONG', 'ATTACK'].includes(String(side).toUpperCase());

    expect(iosResolveIsShort(legacyResponse.direction, legacyResponse.side)).toBe(true);
    // Aynı satır YENİ backend'den geldiğinde de sonuç aynı olmalı
    const newResponse = remapSideForClient({ side: DeploymentSide.ATTACK });
    expect(iosResolveIsShort(newResponse.direction, newResponse.side)).toBe(true);

    // simetrik: REINFORCE satırı iki backend'de de "long" çözülür
    expect(iosResolveIsShort(undefined, 'SHORT')).toBe(false);
    const newLong = remapSideForClient({ side: DeploymentSide.REINFORCE });
    expect(iosResolveIsShort(newLong.direction, newLong.side)).toBe(false);
  });
});
