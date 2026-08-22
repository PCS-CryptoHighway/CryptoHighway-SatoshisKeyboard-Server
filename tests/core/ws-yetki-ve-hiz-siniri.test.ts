/**
 * WS NÖBETİ — YETKİ SÜRESİ + MESAJ HIZ SINIRI (2026-08-23)
 *
 * ═══ KAPATILAN İKİ KUSUR ═══════════════════════════════════════════════════
 *
 * [5] YETKİ SÜRESİ. `setAuthExpiryTimer` zamanlayıcı handle'ını hiçbir yere
 *     yazmıyordu. `refreshAuth` YENİ bir zamanlayıcı kurarken ESKİSİ ayakta
 *     kalıyor, eski `exp` anında `reauthRequired` gönderip 15 sn sonra soketi
 *     KOŞULSUZ kapatıyordu — token yenilenmiş olsa bile. Firebase ID token
 *     ömrü 1 saat: yani düzgün davranan istemci HER SAAT zorla kopuyordu.
 *     Ayrıca kapatmayı KURAN `setTimeout`, `ws.send`in `try`ı İÇİNDEYDİ —
 *     send fırlatsaydı yetki HİÇ uygulanmaz, süresi dolmuş token'lı soket
 *     sonsuza dek açık kalırdı. Ve `exp` okunamazsa kod sessizce hiç
 *     zamanlayıcı KURMUYORDU (süresiz oturum).
 *
 * [6] HIZ SINIRI. HTTP'de üç katman sınır var (`networkShieldLimiter` 1200/dk-IP,
 *     `authenticatedUserLimiter` 300/dk-kullanıcı, `ingestLimiter` 30/dk);
 *     WS mesaj yolu ise TAMAMEN ölçüsüzdü. Tek soket sınırsız `subscribe`
 *     (Redis DEL+SADD), `refreshAuth` (her mesajda Firebase'e ağ çağrısı) ve
 *     `manualCloseRequest` (her mesajda DB yazımı) ürettirebiliyordu.
 *
 * ═══ 🔴 KAPI KENDİ KURULUMUNU ÖLÇMEZ ═══════════════════════════════════════
 * Hiçbir iddia "bugün tavan 30" gibi bir SAYIYA çapalı değil: tavanlar
 * `WS_KONTROL_KOVA_KAPASITE` / `WS_LFA_KOVA_KAPASITE` SEMBOLLERİNDEN okunur,
 * ayarlanınca nöbet kendiliğinden yeni tavanı sorar. Jeton matematiği
 * SENTETİK kovada sınanır (üretim değerleriyle değil). Zaman `Date.now()`
 * sahtesiyle sürülür — duvar saatine bağımlılık yok.
 *
 * ⚠ LFA MEKANİĞİ DONUK: bu süitin en sert iddiası, belgelenmiş insan
 *   azamisinde (50 APS × 60 sn) TEK BİR TAP'İN BİLE düşmediğidir.
 */
import { EventEmitter } from 'events';

// ── Firebase: `exp` BİZİM kontrolümüzde olmalı; gerçek mock her zaman
//    now+3600 döndürüyor ve süre dolumu hiç sınanamazdı.
const verifyIdToken = jest.fn();
jest.mock('../../src/core/config/firebase', () => ({
  __esModule: true,
  default: { auth: () => ({ verifyIdToken: (...a: unknown[]) => verifyIdToken(...a) }) },
}));

// ── Redis / DB / LFA / mission: konumuz yetki ve sınır; yan etkiler nötrlenir.
jest.mock('../../src/core/config/redis', () => {
  const yok = jest.fn().mockResolvedValue(0);
  return {
    __esModule: true,
    default: { sIsMember: jest.fn().mockResolvedValue(false), hSet: jest.fn().mockResolvedValue(0) },
    publisher: { sAdd: yok, sRem: yok, del: yok, sIsMember: jest.fn().mockResolvedValue(false), hSet: yok },
    subscriber: { subscribe: jest.fn().mockResolvedValue(undefined) },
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
import { handleLFAAction } from '../../src/features/lfa/lfa.socket';
import {
  initWebSocketServer,
  jetonHarca,
  kovaAc,
  WS_HIZ_SINIRI_KAPANIS_KODU,
  WS_KONTROL_KOVA_DOLUM_SN,
  WS_KONTROL_KOVA_KAPASITE,
  WS_LFA_KOVA_DOLUM_SN,
  WS_LFA_KOVA_KAPASITE,
} from '../../src/sockets/wssOnline';

const AC = 1; // ws.OPEN
const KAPALI = 3; // ws.CLOSED

/** Üretimdeki soketin yerine geçen sahte — gönderilen HER kare kaydedilir. */
class SahteSoket extends EventEmitter {
  readyState = AC;
  gonderilen: string[] = [];
  kapanislar: Array<{ kod: number; sebep: string }> = [];
  sendFirlatsin = false;

  send(veri: string) {
    if (this.sendFirlatsin) throw new Error('send patladı');
    this.gonderilen.push(veri);
  }
  close(kod: number, sebep: string) {
    this.kapanislar.push({ kod, sebep });
    this.readyState = KAPALI;
  }
  /** Gönderilen karelerden yalnız `type` alanları. */
  turler(): string[] {
    return this.gonderilen.map(k => {
      try {
        return String((JSON.parse(k) as { type?: unknown }).type);
      } catch {
        return '?';
      }
    });
  }
}

type BaglantiKancasi = (ws: SahteSoket, req: { url: string }) => Promise<void> | void;
let baglan: BaglantiKancasi;

/** Yeni bir kimliği doğrulanmış soket açar. `expMs` = token bitiş anı (ms). */
async function soketAc(uid: string, expMs: number | undefined): Promise<SahteSoket> {
  verifyIdToken.mockResolvedValueOnce(
    expMs === undefined ? { uid } : { uid, exp: Math.floor(expMs / 1000) },
  );
  const ws = new SahteSoket();
  await baglan(ws, { url: `/?token=mock-${uid}` });
  return ws;
}

/** Bir mesajı üretim yolundan (ws 'message' olayı) geçirir. */
function mesaj(ws: SahteSoket, govde: unknown) {
  ws.emit('message', Buffer.from(typeof govde === 'string' ? govde : JSON.stringify(govde)));
}

/** Bekleyen mikro-görevleri boşaltır (switch içindeki `await`lar için). */
const nefes = () => new Promise(c => process.nextTick(c));

beforeAll(() => {
  const sahteWss = {
    on: (olay: string, kanca: BaglantiKancasi) => {
      if (olay === 'connection') baglan = kanca;
    },
  } as unknown as WebSocketServer;
  initWebSocketServer(sahteWss);
});

beforeEach(() => {
  // `nextTick`/`queueMicrotask` SAHTELENMEZ: sahtelenirse `nefes()` hiç
  // çözülmez ve testler "zaman aşımı" ile düşer — nöbetin kendi körlüğü olurdu.
  jest.useFakeTimers({
    now: new Date('2026-08-23T12:00:00Z'),
    doNotFake: ['nextTick', 'queueMicrotask'],
  });
  verifyIdToken.mockReset();
});

afterEach(() => {
  jest.useRealTimers();
});

// ═══════════════════════════════════════════════════════════════════════════
describe('🔴 VAKUM KORUMASI — nöbet gerçekten bir şey ölçüyor', () => {
  it('sahte soket ÜRETİM yoluna gerçekten bağlanıyor ve mesaj işleniyor', async () => {
    const ws = await soketAc('vakum-1', Date.now() + 3_600_000);
    // Bağlantı kabul edildiyse LFA açılış karesi çıkmıştır ya da soket açıktır;
    // asıl kanıt: gönderdiğimiz mesaja ÜRETİM cevabı gelmesi.
    mesaj(ws, { type: 'subscribe', payload: { topics: ['presence'] } });
    await nefes();
    expect(ws.turler()).toContain('subscribed');
    expect(ws.kapanislar).toEqual([]);
  });

  it('sahte soket KAPANMAYI kaydedebiliyor — yoksa tüm sınır iddiaları kör olurdu', async () => {
    const ws = await soketAc('vakum-2', Date.now() + 3_600_000);
    ws.close(4999, 'selftest');
    expect(ws.kapanislar).toEqual([{ kod: 4999, sebep: 'selftest' }]);
    expect(ws.readyState).toBe(KAPALI);
  });

  it('jeton matematiği SENTETİK kovada doğru — üretim değerlerine bakmadan', () => {
    const t0 = 1_000_000;
    const kova = kovaAc(2, 1, t0);
    expect(jetonHarca(kova, t0)).toBe(true);
    expect(jetonHarca(kova, t0)).toBe(true);
    expect(jetonHarca(kova, t0)).toBe(false); // kova boş
    expect(jetonHarca(kova, t0 + 1000)).toBe(true); // 1 sn = 1 jeton
    expect(jetonHarca(kova, t0 + 1000)).toBe(false);
    // Dolum TAVANI aşmaz: 1 saat beklemek kapasiteyi 2'de bırakır.
    const k2 = kovaAc(2, 1, t0);
    expect(jetonHarca(k2, t0 + 3_600_000)).toBe(true);
    expect(jetonHarca(k2, t0 + 3_600_000)).toBe(true);
    expect(jetonHarca(k2, t0 + 3_600_000)).toBe(false);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('[5] WS yetki süresi — zamanlayıcı iptali + koşullu kapatma', () => {
  it('🔴 YENİLEME ESKİ ZAMANLAYICIYI SÖKER — yenileyen istemci KOPMAZ', async () => {
    const ws = await soketAc('auth-yenileme', Date.now() + 60_000);

    // Uyarı anından (exp - 10sn = +50sn) ÖNCE yenile.
    jest.advanceTimersByTime(20_000);
    verifyIdToken.mockResolvedValueOnce({
      uid: 'auth-yenileme',
      exp: Math.floor((Date.now() + 3_600_000) / 1000),
    });
    mesaj(ws, { type: 'refreshAuth', payload: { token: 'mock-yeni' } });
    await nefes();
    expect(ws.turler()).toContain('authRefreshed');

    // Eski zamanlayıcı sökülmediyse burada `reauthRequired` + close(4001) gelir.
    jest.advanceTimersByTime(120_000);
    expect(ws.turler()).not.toContain('reauthRequired');
    expect(ws.kapanislar).toEqual([]);
    expect(ws.readyState).toBe(AC);
  });

  it('🔴 GRACE İÇİNDE gelen yenileme soketi KURTARIR', async () => {
    const ws = await soketAc('auth-grace', Date.now() + 15_000);

    jest.advanceTimersByTime(6_000); // uyarı anı (+5sn) geçti
    expect(ws.turler()).toContain('reauthRequired');

    verifyIdToken.mockResolvedValueOnce({
      uid: 'auth-grace',
      exp: Math.floor((Date.now() + 3_600_000) / 1000),
    });
    mesaj(ws, { type: 'refreshAuth', payload: { token: 'mock-yeni' } });
    await nefes();

    jest.advanceTimersByTime(60_000); // grace (15sn) çoktan doldu
    expect(ws.kapanislar).toEqual([]);
    expect(ws.readyState).toBe(AC);
  });

  it('TERS YÖN — yenileme YOKSA soket gerçekten KAPANIR (sonsuza dek açık kalmaz)', async () => {
    const ws = await soketAc('auth-kapanir', Date.now() + 15_000);

    jest.advanceTimersByTime(6_000);
    expect(ws.turler()).toContain('reauthRequired');
    expect(ws.kapanislar).toEqual([]); // grace henüz sürüyor

    jest.advanceTimersByTime(16_000);
    expect(ws.kapanislar).toEqual([{ kod: 4001, sebep: 'Auth expired' }]);
  });

  it('🔴 BİLDİRİM PATLASA BİLE YETKİ UYGULANIR — kapatma send`in try`ında değil', async () => {
    const ws = await soketAc('auth-send-patlar', Date.now() + 15_000);
    ws.sendFirlatsin = true;

    jest.advanceTimersByTime(6_000); // `reauthRequired` gönderimi fırlatır
    jest.advanceTimersByTime(16_000);

    // Eski kodda kapatmayı kuran setTimeout send'den SONRA geliyordu:
    // send fırlayınca kapatma HİÇ kurulmuyordu.
    expect(ws.kapanislar).toEqual([{ kod: 4001, sebep: 'Auth expired' }]);
  });

  it('🔴 FAIL-CLOSED — `exp` okunamayan token SÜRESİZ OTURUM açmaz', async () => {
    const ws = await soketAc('auth-expsiz', undefined);

    // Eski kod (`if (!ws.tokenExp) return;`) burada hiçbir şey yapmıyordu:
    // soket sonsuza dek açık kalırdı.
    expect(ws.kapanislar).toEqual([{ kod: 4001, sebep: 'Auth expired' }]);
    jest.advanceTimersByTime(24 * 60 * 60 * 1000);
    expect(ws.readyState).toBe(KAPALI);
  });

  it('KOPAN BAĞLANTI zamanlayıcı taşımaz — ölü sokete `reauthRequired` yazılmaz', async () => {
    const ws = await soketAc('auth-kopan', Date.now() + 60_000);
    ws.readyState = KAPALI;
    ws.emit('close');
    await nefes();

    const oncekiKare = ws.gonderilen.length;
    jest.advanceTimersByTime(300_000);
    expect(ws.turler().slice(oncekiKare)).not.toContain('reauthRequired');
  });
});

// ═══════════════════════════════════════════════════════════════════════════
describe('[6] WS mesaj hız sınırı — bağlantı başına iki bütçe', () => {
  it('KONTROL bütçesi: kapasite kadar mesaj GEÇER, bir fazlası soketi 4008 ile kapatır', async () => {
    const ws = await soketAc('sinir-kontrol', Date.now() + 3_600_000);

    for (let i = 0; i < WS_KONTROL_KOVA_KAPASITE; i++) {
      mesaj(ws, { type: 'updateWatch', payload: { positionIds: [] } });
    }
    expect(ws.kapanislar).toEqual([]); // tavan İÇİNDE hiçbir ceza yok

    mesaj(ws, { type: 'updateWatch', payload: { positionIds: [] } });
    expect(ws.kapanislar).toEqual([
      { kod: WS_HIZ_SINIRI_KAPANIS_KODU, sebep: 'Rate limit exceeded' },
    ]);
  });

  it('🔴 BOZUK JSON DA BÜTÇEDEN DÜŞER — sınır ayrıştırmadan ÖNCE ölçülür', async () => {
    const ws = await soketAc('sinir-bozuk', Date.now() + 3_600_000);

    for (let i = 0; i < WS_KONTROL_KOVA_KAPASITE + 1; i++) mesaj(ws, '{bozuk');
    // Sınır `JSON.parse`tan SONRAYA konsaydı bu sel sınırı tamamen atlardı.
    expect(ws.kapanislar).toEqual([
      { kod: WS_HIZ_SINIRI_KAPANIS_KODU, sebep: 'Rate limit exceeded' },
    ]);
  });

  it('KOVA BAĞLANTI BAŞINADIR — bir soketin cezası diğerini vurmaz', async () => {
    const a = await soketAc('sinir-a', Date.now() + 3_600_000);
    const b = await soketAc('sinir-b', Date.now() + 3_600_000);

    for (let i = 0; i < WS_KONTROL_KOVA_KAPASITE + 1; i++) {
      mesaj(a, { type: 'updateWatch', payload: { positionIds: [] } });
    }
    expect(a.kapanislar.length).toBe(1);

    mesaj(b, { type: 'updateWatch', payload: { positionIds: [] } });
    expect(b.kapanislar).toEqual([]);
  });

  it('BÜTÇE ZAMANLA DOLAR — sabit pencere değil, süreye orantılı', async () => {
    const ws = await soketAc('sinir-dolum', Date.now() + 3_600_000);

    for (let i = 0; i < WS_KONTROL_KOVA_KAPASITE; i++) {
      mesaj(ws, { type: 'updateWatch', payload: { positionIds: [] } });
    }
    jest.advanceTimersByTime(1000); // 1 sn = WS_KONTROL_KOVA_DOLUM_SN jeton
    for (let i = 0; i < WS_KONTROL_KOVA_DOLUM_SN; i++) {
      mesaj(ws, { type: 'updateWatch', payload: { positionIds: [] } });
    }
    expect(ws.kapanislar).toEqual([]);
  });

  it('🔴 LFA AYRI BÜTÇEDE — kontrol tavanı LFA`yı KESMEZ, tek tap düşmez', async () => {
    const ws = await soketAc('sinir-lfa-ayri', Date.now() + 3_600_000);
    const cagri = handleLFAAction as jest.Mock;
    const adet = WS_KONTROL_KOVA_KAPASITE + 50;

    for (let i = 0; i < adet; i++) {
      mesaj(ws, { type: 'lfa:action', payload: { action: 'Normal', timestamp: Date.now() } });
    }

    // Ortak bütçe olsaydı soket çoktan kapanmış, tap'ler düşmüş olurdu.
    expect(ws.kapanislar).toEqual([]);
    expect(cagri).toHaveBeenCalledTimes(adet);
  });

  it('🔴 BELGELENMİŞ İNSAN AZAMİSİ (50 APS × 60 sn) HİÇ SINIRA DEĞMEZ', async () => {
    const ws = await soketAc('sinir-lfa-insan', Date.now() + 3_600_000);
    const cagri = handleLFAAction as jest.Mock;
    const APS = 50; // `lfa.leaderboard.ts`: "insan max 50 yapar"

    for (let sn = 0; sn < 60; sn++) {
      for (let i = 0; i < APS; i++) {
        mesaj(ws, { type: 'lfa:action', payload: { action: 'Normal', timestamp: Date.now() } });
      }
      jest.advanceTimersByTime(1000);
    }

    expect(ws.kapanislar).toEqual([]);
    expect(cagri).toHaveBeenCalledTimes(APS * 60);
  });

  it('🔴 LFA MUAF DEĞİL — patlama tavanının bir fazlası soketi 4008 ile kapatır', async () => {
    const ws = await soketAc('sinir-lfa-tavan', Date.now() + 3_600_000);

    // Zaman İLERLEMEDEN gönderilir: hiçbir insan bunu üretemez.
    for (let i = 0; i < WS_LFA_KOVA_KAPASITE + 1; i++) {
      mesaj(ws, { type: 'lfa:action', payload: { action: 'Normal', timestamp: Date.now() } });
    }
    expect(ws.kapanislar).toEqual([
      { kod: WS_HIZ_SINIRI_KAPANIS_KODU, sebep: 'Rate limit exceeded' },
    ]);
  });

  it('LFA SÜREKLİ HIZI da sınırlıdır — tavanın üstü zamanla da geçmez', async () => {
    const ws = await soketAc('sinir-lfa-surekli', Date.now() + 3_600_000);
    const asiriHiz = WS_LFA_KOVA_DOLUM_SN * 3;

    for (let sn = 0; sn < 60 && ws.kapanislar.length === 0; sn++) {
      for (let i = 0; i < asiriHiz && ws.kapanislar.length === 0; i++) {
        mesaj(ws, { type: 'lfa:action', payload: { action: 'Normal', timestamp: Date.now() } });
      }
      jest.advanceTimersByTime(1000);
    }
    expect(ws.kapanislar).toEqual([
      { kod: WS_HIZ_SINIRI_KAPANIS_KODU, sebep: 'Rate limit exceeded' },
    ]);
  });

  it('TAVANLAR ÖLÇÜLDÜ, UYDURULMADI — LFA bütçesi kontrolden GENİŞ', () => {
    // Kontrol düzlemi HTTP payından (300/dk = 5/sn) geniş ama LFA'dan dar
    // olmalı; tersi olsaydı tap yolu kontrol düzlemiyle boğulurdu.
    expect(WS_KONTROL_KOVA_DOLUM_SN).toBeGreaterThan(5);
    expect(WS_LFA_KOVA_DOLUM_SN).toBeGreaterThan(WS_KONTROL_KOVA_DOLUM_SN);
    // LFA tavanı belgelenmiş insan azamisinin (50 APS) EN AZ iki katı.
    expect(WS_LFA_KOVA_DOLUM_SN).toBeGreaterThanOrEqual(100);
    // Patlama payı, sunucunun kendi 30 sn'lik kabul penceresini karşılar.
    expect(WS_LFA_KOVA_KAPASITE).toBeGreaterThanOrEqual(30 * 50);
  });
});
