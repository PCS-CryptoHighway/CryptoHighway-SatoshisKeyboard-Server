/**
 * X165-S2 · KARAR 153 K2 + Ek — `equityUpdate` istemciye HER ZAMAN tek toplamdır.
 *
 * Saf birleştirici (`src/sockets/equityBirlestir.ts`) + üretim yolu (`wssOnline`
 * `equity:update` / `activeMissions:change` gerçek işleyicileri, sk-m4-ws emsali).
 *  T1 — karışık kullanıcı: iki yayıncıdan iç içe kareler → giden HER kare kurala uyar, kısmi kare 0.
 *  T2 — yalnız-CH_13 kare bayt bayt aynen (altın fikstür: worker'ın bugünkü payload'ı).
 *  T3 — yalnız-SK_1 kare aynen (asOf + rulesVersion).
 *  T4 — son SK_1 kapanışı: parça değişim olayında düşer, sonraki CH_13 karesi aynen.
 *  T5 — son CH_13 kapanışı: parça düşer, sonraki SK_1 karesi aynen.
 *  T6 — tazelik: CH_13 parçası an taşımaz → birleşik karede asOf YOK (gözcü OFFLINE iken de);
 *       iki parçanın anı biliniyorsa en eskisi.
 *  T7 — açık olmayan türün karesi (açılış yarışı / geç kare) yollanmaz.
 *  T8 — aynı birleşik toplam art arda yollanmaz; düşüşte kare yollanmaz.
 *  T9 — sorgu sürerken gelen değişim bir kez daha okunur (bayat tür kalmaz).
 *  W1 — wssOnline: karışık kullanıcıya yalnız birleşik kare; `pcs` aboneliği olmayana kare yok;
 *       bağlantı kopunca durum silinir; kapanış olayı parçayı düşürür.
 */
import { EventEmitter } from 'events';
import { Decimal } from '@prisma/client/runtime/library';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));
const isleyiciler = new Map<string, (m: string) => void>();
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: { sIsMember: jest.fn().mockResolvedValue(false), hSet: jest.fn().mockResolvedValue(0) },
    publisher: { isOpen: true, sAdd: yok, sRem: yok, del: yok, sIsMember: jest.fn().mockResolvedValue(false), hSet: yok, publish: yok },
    subscriber: {
      subscribe: jest.fn(async (kanal: string, fn: (m: string) => void) => {
        isleyiciler.set(kanal, fn);
      }),
    },
  };
});
jest.mock('../../src/features/mission/mission.progress.service', () => ({ ensureDailySync: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/features/lfa/lfa.redis', () => ({
  initLFAState: jest.fn().mockResolvedValue(undefined),
  getLFAState: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/features/lfa/lfa.service', () => ({ formatHugeNumber: (s: string) => s }));
jest.mock('../../src/features/lfa/lfa.socket', () => ({
  handleLFAAction: jest.fn().mockResolvedValue(undefined),
  resendPendingDrop: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/leverage/activeMission/activeMission.service', () => ({
  closeActiveMission: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/workers/notification-event.worker', () => ({ NOTIFICATION_CHANNEL: 'notifications:new' }));
/** Kullanıcı başına açık türler (DB). */
const acikTurler = new Map<string, string[]>();
jest.mock('../../src/core/config/db', () => ({
  __esModule: true,
  default: {
    activeMission: {
      findMany: jest.fn(async (a: { where: { userId: string } }) =>
        (acikTurler.get(a.where.userId) ?? []).map((rulesVersion) => ({ rulesVersion })),
      ),
    },
  },
}));

import type { WebSocketServer } from 'ws';
import { EquityBirlestirici, TUR_TAZELEME_MS, type EquityKaresi, type EquityTuru } from '../../src/sockets/equityBirlestir';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from '../../src/sockets/wssOnline';

const nefes = () => new Promise((c) => setImmediate(c));
const son = <T,>(d: T[]): T => d[d.length - 1];

// ── Fikstürler: iki yayıncının bugünkü biçimi ────────────────────────────────
/** Worker (CH_13) — `publishProjected` payload'ı, X165 öncesiyle aynı 6 alan. */
const chKare = (uid: string, bakiye: string, teminat: string, pnl: string): EquityKaresi => ({
  userId: uid,
  balanceP1x: bakiye,
  reservedP1x: '0.00',
  baseEnergy: teminat,
  pendingCraftP1x: pnl,
  projectedP1x: new Decimal(bakiye).plus(teminat).plus(pnl).toFixed(2),
});
/** Gözcü (SK_1) — X165-S payload'ı. */
const skKare = (uid: string, bakiye: string, teminat: string, pnl: string, asOf = '2025-06-02T12:00:01.000Z'): EquityKaresi => ({
  ...chKare(uid, bakiye, teminat, pnl),
  asOf,
  rulesVersion: 'SK_1',
});

function kur(turler: EquityTuru[] | (() => EquityTuru[])) {
  const giden: EquityKaresi[] = [];
  const sorgu = jest.fn(async () => new Set(typeof turler === 'function' ? turler() : turler));
  const b = new EquityBirlestirici(sorgu, (_u, p) => giden.push(p));
  return { b, giden, sorgu };
}

/** Kural: projected = bakiye + Σ teminat + Σ PnL; altı alan var. */
function kuralaUyar(k: EquityKaresi, beklenenTeminat: string, beklenenPnl: string) {
  expect(k.baseEnergy).toBe(beklenenTeminat);
  expect(k.pendingCraftP1x).toBe(beklenenPnl);
  expect(k.projectedP1x).toBe(new Decimal(k.balanceP1x).plus(k.baseEnergy).plus(k.pendingCraftP1x).toFixed(2));
}

describe('saf birleştirici', () => {
  it('T1 karışık kullanıcı: iç içe kareler, giden her kare tek toplam, kısmi kare 0', async () => {
    const { b, giden } = kur(['CH_13', 'SK_1']);
    // CH_13 teminat 500, SK_1 teminat 1000; PnL'ler kare kare değişiyor.
    await b.kare(chKare('u', '2000.00', '500.00', '10.00')); // SK parçası henüz yok → yollanmaz
    expect(giden).toEqual([]);
    const sira: [string, EquityKaresi][] = [
      ['sk', skKare('u', '2000.00', '1000.00', '-4.50')],
      ['ch', chKare('u', '2000.00', '500.00', '11.25')],
      ['sk', skKare('u', '2000.00', '1000.00', '-3.00')],
      ['sk', skKare('u', '2000.00', '1000.00', '-2.10')],
      ['ch', chKare('u', '2000.00', '500.00', '9.90')],
    ];
    let ch = '10.00';
    let sk = '0';
    for (const [tur, k] of sira) {
      if (tur === 'ch') ch = k.pendingCraftP1x;
      else sk = k.pendingCraftP1x;
      await b.kare(k);
    }
    expect(giden).toHaveLength(5);
    // Her giden karenin parçaları O ANA KADAR bilinen iki parçanın toplamı.
    const beklenenPnl = ['5.50', '6.75', '8.25', '9.15', '7.80'];
    giden.forEach((k, i) => {
      kuralaUyar(k, '1500.00', beklenenPnl[i]);
      expect(k.balanceP1x).toBe('2000.00');
      expect(k.asOf).toBeUndefined();
      expect(k.rulesVersion).toBeUndefined();
      expect(Object.keys(k).sort()).toEqual(
        ['balanceP1x', 'baseEnergy', 'pendingCraftP1x', 'projectedP1x', 'reservedP1x', 'userId'],
      );
    });
    expect(son(giden)!.projectedP1x).toBe('3507.80');
    expect(ch).toBe('9.90');
    expect(sk).toBe('-2.10');
  });

  it('T1b bakiye en yeni kareden', async () => {
    const { b, giden } = kur(['CH_13', 'SK_1']);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await b.kare(skKare('u', '2100.00', '1000.00', '0.00'));
    expect(son(giden)).toMatchObject({ balanceP1x: '2100.00', projectedP1x: '3610.00' });
    await b.kare(chKare('u', '1900.00', '500.00', '10.00'));
    expect(son(giden)).toMatchObject({ balanceP1x: '1900.00', projectedP1x: '3410.00' });
  });

  it('T2 yalnız-CH_13: kare bayt bayt aynen (altın fikstür)', async () => {
    const { b, giden } = kur(['CH_13']);
    const altin = {
      userId: 'u-ch', balanceP1x: '2000.00', reservedP1x: '0.00', baseEnergy: '1000.00',
      pendingCraftP1x: '50.00', projectedP1x: '3050.00',
    };
    const ham = JSON.stringify(altin);
    await b.kare(JSON.parse(ham));
    expect(giden).toHaveLength(1);
    expect(JSON.stringify(giden[0])).toBe(ham);
    // Aynı kare tekrar gelirse yine aynen geçer (bugünkü davranış, süzgeç eklenmez).
    await b.kare(JSON.parse(ham));
    expect(giden.map((k) => JSON.stringify(k))).toEqual([ham, ham]);
  });

  it('T2b açık pozisyonu olmayan kullanıcı: kare aynen (bugünkü davranış)', async () => {
    const { b, giden } = kur([]);
    const k = chKare('u', '2000.00', '0.00', '0.00');
    await b.kare(k);
    expect(giden).toEqual([k]);
  });

  it('T3 yalnız-SK_1: kare aynen (asOf + rulesVersion)', async () => {
    const { b, giden } = kur(['SK_1']);
    const k = skKare('u', '2500.00', '1000.00', '12.34', '2025-06-02T12:00:00.500Z');
    await b.kare(k);
    expect(giden).toEqual([k]);
    expect(JSON.stringify(giden[0])).toBe(JSON.stringify(k));
  });

  it('T4 son SK_1 kapanışı: parça değişim olayında düşer, sonraki CH_13 karesi aynen', async () => {
    let turler: EquityTuru[] = ['CH_13', 'SK_1'];
    const { b, giden } = kur(() => turler);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await b.kare(skKare('u', '2000.00', '1000.00', '20.00'));
    expect(son(giden)!.projectedP1x).toBe('3530.00');
    const once = giden.length;
    // SK pozisyonu kapandı: ödeme bakiyeye geçti (1000 + 20), DB'de SK_1 açık değil.
    turler = ['CH_13'];
    const t0 = Date.now();
    await b.pozisyonDegisti('u');
    expect(giden).toHaveLength(once); // düşüşte kare yollanmaz (bakiye ödemeyi henüz içermeyebilir)
    const sonraki = chKare('u', '3020.00', '500.00', '10.00');
    await b.kare(sonraki);
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(son(giden)).toEqual(sonraki); // aynen — eski SK parçası eklenmedi
    expect(son(giden)!.projectedP1x).toBe('3530.00');
  });

  it('T4b SK kapanıp yenisi açılınca eski SK parçası toplama girmez (taze SK karesi beklenir)', async () => {
    let turler: EquityTuru[] = ['CH_13', 'SK_1'];
    const { b, giden } = kur(() => turler);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await b.kare(skKare('u', '2000.00', '1000.00', '20.00'));
    turler = ['CH_13'];
    await b.pozisyonDegisti('u'); // eski SK kapandı
    turler = ['CH_13', 'SK_1'];
    await b.pozisyonDegisti('u'); // yeni SK açıldı (teminat 300)
    const n = giden.length;
    await b.kare(chKare('u', '3020.00', '500.00', '11.00'));
    expect(giden).toHaveLength(n); // eski SK parçasıyla (1000) kısmi/yanlış toplam yollanmaz
    await b.kare(skKare('u', '2720.00', '300.00', '-1.00'));
    kuralaUyar(son(giden), '800.00', '10.00');
  });

  it('T5 son CH_13 kapanışı: parça düşer, sonraki SK_1 karesi aynen', async () => {
    let turler: EquityTuru[] = ['CH_13', 'SK_1'];
    const { b, giden } = kur(() => turler);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await b.kare(skKare('u', '2000.00', '1000.00', '20.00'));
    turler = ['SK_1'];
    await b.pozisyonDegisti('u');
    const sonraki = skKare('u', '2510.00', '1000.00', '21.00');
    await b.kare(sonraki);
    expect(son(giden)).toEqual(sonraki);
    // Geç gelen eski CH karesi yollanmaz (CH_13 açık değil).
    const n = giden.length;
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(giden).toHaveLength(n);
  });

  it('T6 tazelik: CH_13 an taşımaz → birleşik karede asOf yok (gözcü OFFLINE iken de)', async () => {
    const { b, giden } = kur(['CH_13', 'SK_1']);
    await b.kare(skKare('u', '2000.00', '1000.00', '5.00', '2025-06-02T12:00:00.000Z'));
    await b.kare(chKare('u', '2000.00', '500.00', '1.00'));
    expect(son(giden)!.asOf).toBeUndefined();
    // Gözcü OFFLINE: SK karesi gelmiyor; CH kareleri birleşik ama tazelik iddiası yok.
    await b.kare(chKare('u', '2000.00', '500.00', '2.00'));
    await b.kare(chKare('u', '2000.00', '500.00', '3.00'));
    for (const k of giden) expect(k).not.toHaveProperty('asOf');
  });

  it('T6b iki parçanın anı biliniyorsa birleşik asOf en eskisi', async () => {
    const { b, giden } = kur(['CH_13', 'SK_1']);
    await b.kare({ ...chKare('u', '2000.00', '500.00', '1.00'), asOf: '2025-06-02T12:00:03.000Z' });
    await b.kare(skKare('u', '2000.00', '1000.00', '5.00', '2025-06-02T12:00:01.000Z'));
    expect(son(giden)!.asOf).toBe('2025-06-02T12:00:01.000Z');
    await b.kare(skKare('u', '2000.00', '1000.00', '6.00', '2025-06-02T12:00:05.000Z'));
    expect(son(giden)!.asOf).toBe('2025-06-02T12:00:03.000Z');
  });

  it('T7 açık olmayan türün karesi yollanmaz (açılış yarışı)', async () => {
    let turler: EquityTuru[] = ['CH_13'];
    const { b, giden } = kur(() => turler);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(giden).toHaveLength(1);
    // SK açıldı ama değişim olayı henüz işlenmedi: gözcü karesi kısmi olurdu → yollanmaz.
    await b.kare(skKare('u', '2000.00', '1000.00', '1.00'));
    expect(giden).toHaveLength(1);
    turler = ['CH_13', 'SK_1'];
    await b.pozisyonDegisti('u');
    await b.kare(chKare('u', '2000.00', '500.00', '11.00'));
    expect(giden).toHaveLength(2);
    kuralaUyar(giden[1], '1500.00', '12.00');
  });

  it('T8 aynı birleşik toplam art arda yollanmaz', async () => {
    const { b, giden } = kur(['CH_13', 'SK_1']);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await b.kare(skKare('u', '2000.00', '1000.00', '20.00'));
    await b.kare(skKare('u', '2000.00', '1000.00', '20.00'));
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(giden).toHaveLength(1);
  });

  it('T9 sorgu sürerken gelen değişim bir kez daha okunur', async () => {
    let turler: EquityTuru[] = ['CH_13', 'SK_1'];
    let coz: (() => void) | null = null;
    const giden: EquityKaresi[] = [];
    const sorgu = jest.fn(
      () =>
        new Promise<Set<EquityTuru>>((c) => {
          const anlik = new Set(turler);
          coz = () => c(anlik);
        }),
    );
    const b = new EquityBirlestirici(sorgu, (_u, p) => giden.push(p));
    const ilk = b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    await nefes();
    turler = ['CH_13']; // sorgu sürerken SK kapandı
    const ikinci = b.pozisyonDegisti('u');
    coz!(); // ilk okuma: eski hâl (iki tür)
    await nefes();
    coz!(); // ikinci okuma: yalnız CH
    await Promise.all([ilk, ikinci]);
    expect(sorgu).toHaveBeenCalledTimes(2);
    // Son hâl yalnız CH → CH karesi aynen geçer.
    expect(giden).toEqual([chKare('u', '2000.00', '500.00', '10.00')]);
  });

  it('T10 unut: durum silinir; değişim olayı bilinmeyen kullanıcıda sorgu açmaz', async () => {
    const { b, sorgu } = kur(['CH_13']);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(b.kullaniciSayisi).toBe(1);
    b.unut('u');
    expect(b.kullaniciSayisi).toBe(0);
    await b.pozisyonDegisti('u');
    expect(sorgu).toHaveBeenCalledTimes(1);
  });
});

// ── X165-S2b: tür seti kendini onarır (kaybolan değişim olayı) ─────────────
describe('S2b tür seti kendini onarır', () => {
  function saatli(turler: () => EquityTuru[], hataVer: () => boolean = () => false) {
    let t = 1_000_000;
    const giden: EquityKaresi[] = [];
    const hatalar: unknown[] = [];
    const sorgu = jest.fn(async () => {
      if (hataVer()) throw new Error('db yok');
      return new Set(turler());
    });
    const b = new EquityBirlestirici(sorgu, (_u, p) => giden.push(p), (_u, e) => hatalar.push(e), () => t);
    return { b, giden, sorgu, hatalar, ilerle: (ms: number) => { t += ms; } };
  }

  it('R1 olay kaybı: CH_13 kapandı + SK_1 açıldı, olay yok → ilk SK_1 karesinde set tazelenir, O kare gider', async () => {
    let db: EquityTuru[] = ['CH_13'];
    const { b, giden, sorgu, ilerle } = saatli(() => db);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(giden).toHaveLength(1);
    db = ['SK_1']; // iki olay da kayboldu
    ilerle(TUR_TAZELEME_MS);
    const sk = skKare('u', '2510.00', '1000.00', '3.00');
    await b.kare(sk);
    expect(sorgu).toHaveBeenCalledTimes(2);
    expect(son(giden)).toEqual(sk); // bir sonraki kare beklenmedi
  });

  it('R2 sel sınırı: 5 sn içinde ikinci sorgu yok; 5 sn dolunca var', async () => {
    let db: EquityTuru[] = ['CH_13'];
    const { b, giden, sorgu, ilerle } = saatli(() => db);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    db = ['CH_13', 'SK_1'];
    ilerle(TUR_TAZELEME_MS - 1);
    for (let i = 0; i < 5; i++) await b.kare(skKare('u', '2000.00', '1000.00', `${i}.00`));
    expect(sorgu).toHaveBeenCalledTimes(1);
    expect(giden).toHaveLength(1); // set dışı kare yollanmadı (kısmi olabilirdi)
    ilerle(1);
    await b.kare(skKare('u', '2000.00', '1000.00', '9.00'));
    expect(sorgu).toHaveBeenCalledTimes(2);
    kuralaUyar(son(giden), '1500.00', '19.00');
  });

  it('R3 karma kullanıcıda kaybolan kapanış: 5 sn sonra set tazelenir, bayat SK parçası toplama girmez', async () => {
    let db: EquityTuru[] = ['CH_13', 'SK_1'];
    const { b, giden, ilerle } = saatli(() => db);
    await b.kare(chKare('u', '1500.00', '500.00', '0.00'));
    await b.kare(skKare('u', '1500.00', '1000.00', '0.00'));
    expect(son(giden).projectedP1x).toBe('3000.00');
    db = ['CH_13']; // SK kapandı, CLOSED olayı kayboldu; ödeme bakiyede
    ilerle(TUR_TAZELEME_MS);
    const ch = chKare('u', '2500.00', '500.00', '1.00');
    await b.kare(ch);
    expect(son(giden)).toEqual(ch);
    expect(son(giden).projectedP1x).toBe('3001.00'); // çift sayım (4001) yok
  });

  it('R4 karma kullanıcı: saniyede bir karede sorgu en çok 5 sn\'de bir', async () => {
    const { b, sorgu, ilerle } = saatli(() => ['CH_13', 'SK_1']);
    for (let i = 0; i < 12; i++) {
      await b.kare(i % 2 ? skKare('u', '2000.00', '1000.00', `${i}.00`) : chKare('u', '2000.00', '500.00', `${i}.00`));
      ilerle(1_000);
    }
    expect(sorgu).toHaveBeenCalledTimes(3); // 0. sn (ilk) · 5. sn · 10. sn
  });

  it('R4b yalnız-CH_13 kullanıcı: kendi türünden karede ek sorgu yok', async () => {
    const { b, sorgu, ilerle } = saatli(() => ['CH_13']);
    for (let i = 0; i < 12; i++) {
      await b.kare(chKare('u', '2000.00', '500.00', `${i}.00`));
      ilerle(1_000);
    }
    expect(sorgu).toHaveBeenCalledTimes(1);
  });

  it('R5 ilk sorgu hatası: kare düşer, sonraki karede (beklemeden) yeniden denenir; kalıcı susma yok', async () => {
    let bozuk = true;
    const { b, giden, sorgu, hatalar } = saatli(() => ['CH_13'], () => bozuk);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    expect(giden).toEqual([]);
    expect(hatalar).toHaveLength(1);
    await b.kare(chKare('u', '2000.00', '500.00', '11.00'));
    expect(sorgu).toHaveBeenCalledTimes(2);
    expect(giden).toEqual([]);
    bozuk = false;
    const k = chKare('u', '2000.00', '500.00', '12.00');
    await b.kare(k);
    expect(giden).toEqual([k]);
  });

  it('R6 yenileme hatası: eski set korunur, 5 sn sonra yeniden denenir', async () => {
    let db: EquityTuru[] = ['CH_13'];
    let bozuk = false;
    const { b, giden, sorgu, hatalar, ilerle } = saatli(() => db, () => bozuk);
    await b.kare(chKare('u', '2000.00', '500.00', '10.00'));
    db = ['SK_1'];
    bozuk = true;
    ilerle(TUR_TAZELEME_MS);
    const sk = skKare('u', '2510.00', '1000.00', '3.00');
    await b.kare(sk);
    expect(hatalar).toHaveLength(1);
    expect(giden).toHaveLength(1); // eski set {CH_13}: SK karesi kısmi olabilir → yollanmaz
    const ch = chKare('u', '2000.00', '500.00', '11.00');
    await b.kare(ch); // eski setle CH karesi geçer (susma yok)
    expect(son(giden)).toEqual(ch);
    bozuk = false;
    ilerle(TUR_TAZELEME_MS);
    await b.kare(sk);
    expect(sorgu).toHaveBeenCalledTimes(3);
    expect(son(giden)).toEqual(sk);
  });
});

// ── Üretim yolu: wssOnline ──────────────────────────────────────────────────
class SahteSoket extends EventEmitter {
  readyState = 1;
  gonderilen: string[] = [];
  send(veri: string) {
    this.gonderilen.push(veri);
  }
  close() {
    this.readyState = 3;
  }
  tur(type: string): any[] {
    return this.gonderilen.map((k) => JSON.parse(k)).filter((k) => k?.type === type);
  }
}
type Kanca = (ws: SahteSoket, req: { url: string }) => Promise<void> | void;
let baglan: Kanca;
async function mesaj(ws: SahteSoket, govde: unknown) {
  ws.emit('message', Buffer.from(JSON.stringify(govde)));
  await nefes();
  await nefes();
}
async function bas(kanal: string, zarf: unknown) {
  const fn = isleyiciler.get(kanal);
  if (!fn) throw new Error(`${kanal} işleyicisi kurulmadı`);
  fn(JSON.stringify(zarf));
  await nefes();
  await nefes();
}
const eqZarf = (p: EquityKaresi, source: string) => ({ version: 'v1', type: 'EQUITY_UPDATE', payload: p, meta: { ts: 'x', source } });

describe('wssOnline equity:update kapısı', () => {
  const KARMA = 's2-karma';
  const ABONESIZ = 's2-abonesiz';
  let A: SahteSoket;
  let B: SahteSoket;

  beforeAll(async () => {
    const sahteWss = { on: (olay: string, k: Kanca) => { if (olay === 'connection') baglan = k; } } as unknown as WebSocketServer;
    initWebSocketServer(sahteWss);
    await initializeRedisSubscriptionsForWs(sahteWss);
    acikTurler.set(KARMA, ['CH_13', 'SK_1']);
    acikTurler.set(ABONESIZ, ['CH_13', 'SK_1']);
    verifyIdToken.mockResolvedValueOnce({ uid: KARMA, exp: Math.floor(Date.now() / 1000) + 3600 });
    A = new SahteSoket();
    await baglan(A, { url: `/?token=mock-${KARMA}` });
    await mesaj(A, { type: 'subscribe', payload: { topics: ['pcs', 'activeMissions'] } });
    verifyIdToken.mockResolvedValueOnce({ uid: ABONESIZ, exp: Math.floor(Date.now() / 1000) + 3600 });
    B = new SahteSoket();
    await baglan(B, { url: `/?token=mock-${ABONESIZ}` });
    // Bağlantı varsayılan olarak `pcs`e abonedir; bu kullanıcı çıkar.
    await mesaj(B, { type: 'unsubscribe', payload: { topics: ['pcs'] } });
  });

  it('W1 karışık kullanıcıya yalnız birleşik kare; kısmi kare 0; abonesize kare yok', async () => {
    A.gonderilen = [];
    await bas('equity:update', eqZarf(chKare(KARMA, '2000.00', '500.00', '10.00'), 'position-worker'));
    expect(A.tur('equityUpdate')).toEqual([]);
    await bas('equity:update', eqZarf(skKare(KARMA, '2000.00', '1000.00', '-4.00'), 'terminal-gozcu'));
    await bas('equity:update', eqZarf(chKare(KARMA, '2000.00', '500.00', '12.00'), 'position-worker'));
    const kareler = A.tur('equityUpdate').map((k) => k.payload as EquityKaresi);
    expect(kareler.map((k) => k.projectedP1x)).toEqual(['3506.00', '3508.00']);
    for (const k of kareler) {
      expect(k.baseEnergy).toBe('1500.00');
      expect(k.projectedP1x).toBe(new Decimal(k.balanceP1x).plus(k.baseEnergy).plus(k.pendingCraftP1x).toFixed(2));
    }
    // `pcs` aboneliği olmayan kullanıcı: hiç kare yok (mevcut kural).
    await bas('equity:update', eqZarf(chKare(ABONESIZ, '2000.00', '500.00', '10.00'), 'position-worker'));
    await bas('equity:update', eqZarf(skKare(ABONESIZ, '2000.00', '1000.00', '1.00'), 'terminal-gozcu'));
    expect(B.tur('equityUpdate')).toEqual([]);
  });

  it('W2 son SK_1 kapanış olayı parçayı düşürür; sonraki CH karesi aynen', async () => {
    acikTurler.set(KARMA, ['CH_13']);
    await bas('activeMissions:change', {
      version: 'v1', type: 'UPDATED',
      payload: { id: 'p-sk', userId: KARMA, status: 'CLOSED', rulesVersion: 'SK_1', craftedP1x: null },
      meta: { ts: 'x', source: 't' },
    });
    A.gonderilen = [];
    const k = chKare(KARMA, '3016.00', '500.00', '12.00');
    await bas('equity:update', eqZarf(k, 'position-worker'));
    expect(A.tur('equityUpdate')).toEqual([{ type: 'equityUpdate', payload: k }]);
  });

  it('W3 bağlantı kopunca durum silinir; yeniden bağlanınca türler yeniden okunur', async () => {
    acikTurler.set(KARMA, ['CH_13', 'SK_1']);
    A.emit('close');
    await nefes();
    verifyIdToken.mockResolvedValueOnce({ uid: KARMA, exp: Math.floor(Date.now() / 1000) + 3600 });
    const A2 = new SahteSoket();
    await baglan(A2, { url: `/?token=mock-${KARMA}` });
    await mesaj(A2, { type: 'subscribe', payload: { topics: ['pcs'] } });
    // Eski bağlantının parçaları taşınmaz: tek CH karesi kısmi → yollanmaz.
    await bas('equity:update', eqZarf(chKare(KARMA, '2000.00', '500.00', '10.00'), 'position-worker'));
    expect(A2.tur('equityUpdate')).toEqual([]);
  });
});
