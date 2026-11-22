/**
 * #466 · Redis HAZIR olunca kurulum (`core/process/redis-hazir-kurulum`).
 *
 * Olay (2026-11-22): API Redis kapalıyken açıldı; WS abonelikleri ve
 * LiquidationWatcher açılışta bir kez atlandı, Redis dönünce de kurulmadı.
 *  H1 — açılışta hazır değil: hiçbir iş koşmaz; kapalı istemci arka planda bağlatılır.
 *  H2 — sonra `ready`: işler kurulur (sırayla, bir kez).
 *  H3 — iki kez `ready` (yeniden bağlanma): ikinci kurulum YOK.
 *  H4 — kurulumu düşen iş (false / throw) sonraki `ready`de yeniden denenir; kurulmuş olan denenmez.
 *  H5 — açılışta hazırsa hemen kurulur; zaten açık (yeniden deneyen) istemciye connect() çağrılmaz.
 *  H6 — X219 kapanışı: `durdur()` sonrası gelen `ready` hiçbir işi başlatmaz.
 *  H7 — tur sürerken gelen `ready` aynı işi ikinci kez başlatmaz (eşzamanlı çift kurulum yok).
 *  H7b — tur sürerken gelen `ready` sıradaki işi ÖNE geçirmez (işler sırayla kurulur).
 *  H8 — `server.ts` iki işi subscriber'ın hazır kurulumuna bağlar; `redisReady` kapısı geri gelmez.
 */
import { EventEmitter } from 'events';
import { readFileSync } from 'fs';
import path from 'path';
import { redisHazirOluncaKur, type HazirIs } from '../../src/core/process/redis-hazir-kurulum';

class SahteIstemci extends EventEmitter {
  isReady = false;
  isOpen = false;
  connect = jest.fn(async () => {
    this.isOpen = true;
  });
  hazirOl() {
    this.isOpen = true;
    this.isReady = true;
    this.emit('ready');
  }
  kop() {
    this.isReady = false;
  }
}

const sessizLog = () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() });
const nefes = () => new Promise((c) => setImmediate(c));

function isler(): { liste: HazirIs[]; ws: jest.Mock; bekci: jest.Mock } {
  const ws = jest.fn(async () => true);
  const bekci = jest.fn(async () => undefined);
  return {
    liste: [
      { ad: 'wsRedisSubscriptions', kur: ws },
      { ad: 'liquidationWatcher', kur: bekci },
    ],
    ws,
    bekci,
  };
}

describe('#466 redisHazirOluncaKur', () => {
  it('H1+H2 açılışta Redis yok → hiçbir şey kurulmaz; ready gelince ikisi de kurulur', async () => {
    const ist = new SahteIstemci();
    const { liste, ws, bekci } = isler();
    const log = sessizLog();
    const k = redisHazirOluncaKur({ istemci: ist, isler: liste, logger: log });
    await nefes();
    expect(ws).not.toHaveBeenCalled();
    expect(bekci).not.toHaveBeenCalled();
    expect(ist.connect).toHaveBeenCalledTimes(1); // initRedis subscriber'a hiç connect() çağırmamış olabilir
    expect(k.durum()).toEqual({ wsRedisSubscriptions: 'bekliyor', liquidationWatcher: 'bekliyor' });

    ist.hazirOl();
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(1);
    expect(bekci).toHaveBeenCalledTimes(1);
    expect(k.durum()).toEqual({ wsRedisSubscriptions: 'kuruldu', liquidationWatcher: 'kuruldu' });
  });

  it('H3 iki kez ready (kopup dönme) → tek abonelik, tek bekçi', async () => {
    const ist = new SahteIstemci();
    const { liste, ws, bekci } = isler();
    const k = redisHazirOluncaKur({ istemci: ist, isler: liste, logger: sessizLog() });
    ist.hazirOl();
    await k.tur();
    ist.kop();
    ist.hazirOl();
    await nefes();
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(1);
    expect(bekci).toHaveBeenCalledTimes(1);
  });

  it('H4 düşen iş sonraki ready\'de yeniden denenir; kurulmuş olan denenmez', async () => {
    const ist = new SahteIstemci();
    const ws = jest.fn<Promise<boolean>, []>().mockResolvedValueOnce(false).mockResolvedValue(true);
    const bekci = jest.fn<Promise<void>, []>().mockRejectedValueOnce(new Error('db yok')).mockResolvedValue(undefined);
    const k = redisHazirOluncaKur({
      istemci: ist,
      isler: [
        { ad: 'wsRedisSubscriptions', kur: ws },
        { ad: 'liquidationWatcher', kur: bekci },
      ],
      logger: sessizLog(),
    });
    ist.hazirOl();
    await k.tur();
    expect(k.durum()).toEqual({ wsRedisSubscriptions: 'bekliyor', liquidationWatcher: 'bekliyor' });
    ist.hazirOl();
    await nefes();
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(2);
    expect(bekci).toHaveBeenCalledTimes(2);
    expect(k.durum()).toEqual({ wsRedisSubscriptions: 'kuruldu', liquidationWatcher: 'kuruldu' });
    ist.hazirOl();
    await nefes();
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(2);
    expect(bekci).toHaveBeenCalledTimes(2);
  });

  it('H5 açılışta hazır → hemen kurulur; açık istemciye connect() yok', async () => {
    const ist = new SahteIstemci();
    ist.isOpen = true;
    ist.isReady = true;
    const { liste, ws, bekci } = isler();
    const k = redisHazirOluncaKur({ istemci: ist, isler: liste, logger: sessizLog() });
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(1);
    expect(bekci).toHaveBeenCalledTimes(1);
    expect(ist.connect).not.toHaveBeenCalled();

    const ist2 = new SahteIstemci();
    ist2.isOpen = true; // connectWithin süresi doldu, istemci arka planda deniyor
    redisHazirOluncaKur({ istemci: ist2, isler: isler().liste, logger: sessizLog() });
    expect(ist2.connect).not.toHaveBeenCalled();
  });

  it('H6 durdur() sonrası ready hiçbir işi başlatmaz ve dinleyici sökülür', async () => {
    const ist = new SahteIstemci();
    const { liste, ws, bekci } = isler();
    const k = redisHazirOluncaKur({ istemci: ist, isler: liste, logger: sessizLog() });
    expect(ist.listenerCount('ready')).toBe(1);
    k.durdur();
    expect(ist.listenerCount('ready')).toBe(0);
    ist.hazirOl();
    await k.tur();
    expect(ws).not.toHaveBeenCalled();
    expect(bekci).not.toHaveBeenCalled();
  });

  it('H7 kurulum sürerken gelen ready ikinci kurulum başlatmaz', async () => {
    const ist = new SahteIstemci();
    let bitir: (v: boolean) => void = () => {};
    const ws = jest.fn(() => new Promise<boolean>((c) => (bitir = c)));
    const k = redisHazirOluncaKur({ istemci: ist, isler: [{ ad: 'wsRedisSubscriptions', kur: ws }], logger: sessizLog() });
    ist.hazirOl();
    ist.emit('ready');
    ist.emit('ready');
    await nefes();
    expect(ws).toHaveBeenCalledTimes(1);
    bitir(true);
    await k.tur();
    expect(ws).toHaveBeenCalledTimes(1);
    expect(k.durum()).toEqual({ wsRedisSubscriptions: 'kuruldu' });
  });

  it('H7b tur sürerken gelen ready sıradaki işi öne geçirmez', async () => {
    const ist = new SahteIstemci();
    let bitir: (v: boolean) => void = () => {};
    const ws = jest.fn(() => new Promise<boolean>((c) => (bitir = c)));
    const bekci = jest.fn(async () => undefined);
    const k = redisHazirOluncaKur({
      istemci: ist,
      isler: [
        { ad: 'wsRedisSubscriptions', kur: ws },
        { ad: 'liquidationWatcher', kur: bekci },
      ],
      logger: sessizLog(),
    });
    ist.hazirOl();
    ist.emit('ready');
    await nefes();
    expect(ws).toHaveBeenCalledTimes(1);
    expect(bekci).not.toHaveBeenCalled();
    bitir(true);
    await k.tur();
    expect(bekci).toHaveBeenCalledTimes(1);
  });

  it('H8 server.ts iki işi hazır kurulumuna bağlar, redisReady kapısı yok', () => {
    const kaynak = readFileSync(path.join(__dirname, '../../src/server.ts'), 'utf8');
    const blok = kaynak.slice(kaynak.indexOf('redisHazirOluncaKur({'));
    expect(blok).toMatch(/^redisHazirOluncaKur\(\{\s*istemci: subscriber,/);
    const isler = blok.slice(0, blok.indexOf('logger,'));
    expect(isler).toContain('initializeRedisSubscriptionsForWs(wss)');
    expect(isler).toContain('startLiquidationWatcher()');
    expect(kaynak).not.toMatch(/if \(redisReady\)\s*\{\s*(initializeRedisSubscriptionsForWs|void import\('\.\/features\/leverage)/);
    expect(kaynak.match(/initializeRedisSubscriptionsForWs\(/g)).toHaveLength(1);
    expect(kaynak.match(/startLiquidationWatcher\(/g)).toHaveLength(1);
  });
});
