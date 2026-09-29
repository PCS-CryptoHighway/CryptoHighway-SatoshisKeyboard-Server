/**
 * M4 · S5-0 — `'sk'` WS konusunun maç odaları + `sk:change` dürtmesi (2026-09-29).
 *
 * M4-MIMARI-NOTU §4.3. Konu ve `sk:update` kanalı M3 (S4-A) ile VAR; M4
 * ikinci mekanizma kurmaz, zarfa yönlendirme (`yon`) ekler. Bu nöbet
 * ÜRETİM yolunu koşar: sahte soketler `initWebSocketServer`a bağlanır,
 * Redis aboneliği `initializeRedisSubscriptionsForWs` ile kurulur ve
 * `sk:update` kanalının GERÇEK işleyicisi yakalanıp beslenir.
 *
 *  W1 — oda üyesi (A) yönlü kareyi alır; odada olmayan `sk` abonesi (B) ALMAZ.
 *  W2 — `to` hedefi odada olmasa da alır; kareden `yon` ÇIKARILMIŞTIR.
 *  W3 — `yon`suz M3 karesi eskisi gibi bütün `sk` abonelerine gider.
 *  W4 — oda adı deseni + soket başına sınır; `sk`siz sokete oda eklenmez.
 *  W5 — `unsubscribe {skRooms}` odadan çıkarır; `sk` konusundan çıkış hepsini boşaltır.
 *  W6 — `skDegisti` zarfı: kanal `sk:update`, kare `{type, payload{tur, matchId, kind, at}, yon{room}}`.
 */
import { EventEmitter } from 'events';

const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

const isleyiciler = new Map<string, (m: string) => void>();
const yayinlanan: Array<{ kanal: string; mesaj: string }> = [];
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: { sIsMember: jest.fn().mockResolvedValue(false), hSet: jest.fn().mockResolvedValue(0) },
    publisher: {
      isOpen: true,
      sAdd: yok,
      sRem: yok,
      del: yok,
      sIsMember: jest.fn().mockResolvedValue(false),
      hSet: yok,
      publish: jest.fn(async (kanal: string, mesaj: string) => {
        yayinlanan.push({ kanal, mesaj });
        return 0;
      }),
    },
    subscriber: {
      subscribe: jest.fn(async (kanal: string, fn: (m: string) => void) => {
        isleyiciler.set(kanal, fn);
      }),
    },
  };
});
jest.mock('../../src/features/mission/mission.progress.service', () => ({
  ensureDailySync: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/lfa/lfa.redis', () => ({
  initLFAState: jest.fn().mockResolvedValue(undefined),
  getLFAState: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/features/lfa/lfa.service', () => ({
  formatHugeNumber: (s: string) => s,
}));
jest.mock('../../src/features/lfa/lfa.socket', () => ({
  handleLFAAction: jest.fn().mockResolvedValue(undefined),
  resendPendingDrop: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../../src/features/leverage/activeMission/activeMission.service', () => ({
  closeActiveMission: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../src/workers/notification-event.worker', () => ({
  NOTIFICATION_CHANNEL: 'notifications:new',
}));

import type { WebSocketServer } from 'ws';
import { initializeRedisSubscriptionsForWs, initWebSocketServer } from '../../src/sockets/wssOnline';
import {
  SK_SOKET_ODA_SINIRI,
  SK_YAYIN_KANALI,
  skDegisti,
  skKaresiAlicisiMi,
  skOdaGecerliMi,
  skOdasi,
  yayinla,
} from '../../src/features/sk/sk.yayin';

class SahteSoket extends EventEmitter {
  readyState = 1;
  gonderilen: string[] = [];
  send(veri: string) {
    this.gonderilen.push(veri);
  }
  close() {
    this.readyState = 3;
  }
  kareler(tur: string): any[] {
    return this.gonderilen.map((k) => JSON.parse(k)).filter((k) => k?.payload?.tur === tur);
  }
  son(type: string): any {
    return this.gonderilen.map((k) => JSON.parse(k)).filter((k) => k?.type === type).pop();
  }
}

type Kanca = (ws: SahteSoket, req: { url: string }) => Promise<void> | void;
let baglan: Kanca;
const nefes = () => new Promise((c) => setImmediate(c));

async function soketAc(uid: string): Promise<SahteSoket> {
  verifyIdToken.mockResolvedValueOnce({ uid, exp: Math.floor(Date.now() / 1000) + 3600 });
  const ws = new SahteSoket();
  await baglan(ws, { url: `/?token=mock-${uid}` });
  return ws;
}

async function mesaj(ws: SahteSoket, govde: unknown) {
  ws.emit('message', Buffer.from(JSON.stringify(govde)));
  await nefes();
  await nefes();
}

function kanalaBas(zarf: unknown) {
  const fn = isleyiciler.get(SK_YAYIN_KANALI);
  if (!fn) throw new Error('sk:update işleyicisi kurulmadı');
  fn(JSON.stringify(zarf));
}

const MAC = 'duel_m4_01';
const ODA = skOdasi(MAC);

let A: SahteSoket;
let B: SahteSoket;
let C: SahteSoket;

beforeAll(async () => {
  const sahteWss = {
    on: (olay: string, kanca: Kanca) => {
      if (olay === 'connection') baglan = kanca;
    },
  } as unknown as WebSocketServer;
  initWebSocketServer(sahteWss);
  await initializeRedisSubscriptionsForWs(sahteWss);
  A = await soketAc('m4-ws-a');
  B = await soketAc('m4-ws-b');
  C = await soketAc('m4-ws-c');
  await mesaj(A, { type: 'subscribe', payload: { topics: ['sk'], skRooms: [ODA] } });
  await mesaj(B, { type: 'subscribe', payload: { topics: ['sk'] } });
  // C `sk` konusuna abone değil (yalnız presence): hiçbir SK karesi almaz.
  await mesaj(C, { type: 'subscribe', payload: { topics: ['presence'], skRooms: [ODA] } });
});

beforeEach(() => {
  for (const s of [A, B, C]) s.gonderilen = [];
});

describe('VAKUM — nöbet üretim yoluna bağlı', () => {
  it('sk:update işleyicisi gerçekten kuruldu ve abonelik yanıtı odayı döndürdü', async () => {
    expect(isleyiciler.has(SK_YAYIN_KANALI)).toBe(true);
    await mesaj(A, { type: 'subscribe', payload: { topics: ['sk'] } });
    expect(A.son('subscribed').payload).toEqual({ topics: expect.arrayContaining(['sk']), skRooms: [ODA] });
  });
});

describe('M4 maç odaları', () => {
  it('W1 · oda üyesi alır, odasız sk abonesi ve sk-dışı soket almaz', () => {
    kanalaBas({ type: 'sk:update', payload: { tur: 'sk:arena', matchId: MAC, kind: 'tick', at: 't' }, yon: { room: ODA } });
    expect(A.kareler('sk:arena')).toHaveLength(1);
    expect(B.kareler('sk:arena')).toHaveLength(0);
    expect(C.kareler('sk:arena')).toHaveLength(0);
  });

  it('W2 · `to` hedefi odada olmasa da alır; kareden yon çıkarılmış', () => {
    kanalaBas({ type: 'sk:update', payload: { tur: 'sk:arena', matchId: MAC, kind: 'matched', at: 't' }, yon: { room: ODA, to: ['m4-ws-b'] } });
    const b = B.kareler('sk:arena');
    expect(b).toHaveLength(1);
    expect(b[0]).toEqual({ type: 'sk:update', payload: { tur: 'sk:arena', matchId: MAC, kind: 'matched', at: 't' } });
    expect(b[0]).not.toHaveProperty('yon');
    expect(A.kareler('sk:arena')).toHaveLength(1);
    expect(C.kareler('sk:arena')).toHaveLength(0);
  });

  it('W3 · yon\'suz M3 karesi bütün sk abonelerine, aynen', () => {
    const zarf = { type: 'sk:update', payload: { tur: 'sk:arcade', poolId: 'p', at: 't' } };
    kanalaBas(zarf);
    expect(A.kareler('sk:arcade')).toEqual([zarf]);
    expect(B.kareler('sk:arcade')).toEqual([zarf]);
    expect(C.kareler('sk:arcade')).toHaveLength(0);
  });

  it('W4 · desen dışı oda reddedilir, soket başına sınır tutulur', async () => {
    const D = await soketAc('m4-ws-d');
    const odalar = ['sk:match:../x', 'clash:1', 'sk:match:', ...Array.from({ length: SK_SOKET_ODA_SINIRI + 2 }, (_, i) => skOdasi(`m${i}`))];
    await mesaj(D, { type: 'subscribe', payload: { topics: ['sk'], skRooms: odalar } });
    const donen: string[] = D.son('subscribed').payload.skRooms;
    expect(donen).toHaveLength(SK_SOKET_ODA_SINIRI);
    expect(donen.every(skOdaGecerliMi)).toBe(true);
    expect(skOdaGecerliMi('sk:match:abc_DEF-1')).toBe(true);
    expect(skOdaGecerliMi('sk:match:a b')).toBe(false);
    // C sk abonesi değildi: oda eklenmedi.
    await mesaj(C, { type: 'subscribe', payload: { topics: ['presence'] } });
    expect(C.son('subscribed').payload.skRooms).toEqual([]);
  });

  it('W5 · unsubscribe odadan çıkarır; sk konusundan çıkış bütün odaları boşaltır', async () => {
    const E = await soketAc('m4-ws-e');
    await mesaj(E, { type: 'subscribe', payload: { topics: ['sk'], skRooms: [ODA, skOdasi('royale_1')] } });
    await mesaj(E, { type: 'unsubscribe', payload: { topics: [], skRooms: [ODA] } });
    E.gonderilen = [];
    kanalaBas({ type: 'sk:update', payload: { tur: 'sk:arena', matchId: MAC, kind: 'tick', at: 't' }, yon: { room: ODA } });
    kanalaBas({ type: 'sk:update', payload: { tur: 'sk:arena', matchId: 'royale_1', kind: 'royale_out', at: 't' }, yon: { room: skOdasi('royale_1') } });
    expect(E.kareler('sk:arena').map((k) => k.payload.kind)).toEqual(['royale_out']);
    await mesaj(E, { type: 'unsubscribe', payload: { topics: ['sk'] } });
    await mesaj(E, { type: 'subscribe', payload: { topics: ['sk'] } });
    expect(E.son('subscribed').payload.skRooms).toEqual([]);
  });
});

describe('sk:change dürtmesi (yayıncı tarafı)', () => {
  it('W6 · skDegisti zarfı sk:update kanalına, yon ile; yayinla (M3) yon taşımaz', async () => {
    yayinlanan.length = 0;
    const an = new Date('2026-09-29T10:00:00Z');
    await skDegisti('sk:arena', { matchId: MAC, kind: 'ended' }, undefined, an);
    await skDegisti('sk:lfk', { matchId: 'focus_1', kind: 'ended' }, { to: ['u1'] }, an);
    await yayinla('sk:arcade', { poolId: 'p' }, an);
    const z = yayinlanan.map((y) => ({ kanal: y.kanal, zarf: JSON.parse(y.mesaj) }));
    expect(z.map((x) => x.kanal)).toEqual([SK_YAYIN_KANALI, SK_YAYIN_KANALI, SK_YAYIN_KANALI]);
    expect(z[0]!.zarf).toEqual({
      type: 'sk:update',
      payload: { matchId: MAC, kind: 'ended', tur: 'sk:arena', at: an.toISOString() },
      yon: { room: ODA },
    });
    expect(z[1]!.zarf.yon).toEqual({ to: ['u1'] });
    expect(z[2]!.zarf).not.toHaveProperty('yon');
  });

  it('saf karar: yon boşsa kimse almaz (boşluğa yayın herkese yayın değildir)', () => {
    const s = { uid: 'x', subscriptions: new Set(['sk']), skRooms: new Set([ODA]) };
    expect(skKaresiAlicisiMi(s, {})).toBe(false);
    expect(skKaresiAlicisiMi(s, undefined)).toBe(true);
    expect(skKaresiAlicisiMi({ uid: 'x', subscriptions: new Set(['presence']) }, { to: ['x'] })).toBe(false);
  });
});
