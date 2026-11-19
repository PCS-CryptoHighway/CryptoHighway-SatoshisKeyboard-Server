/**
 * X418 · BİNANCE AKIŞI «SESSİZ → TERMINATE → YENİDEN BAĞLAN» (2026-11-18 olayı)
 *
 * Olay: bekçi 13:42:07'de sessiz soketi `terminate()` etti, soket `CLOSING`de
 * kaldı ve `close` olayı ~20 saat GELMEDİ; yeniden bağlanmanın tek tetiği o
 * olay olduğu için akış ölü kaldı (`/market/prices` → `{}`).
 *
 * Sahte YEREL WS sunucusu (127.0.0.1, rastgele port) — canlı Binance'e, Redis'e,
 * DB'ye dokunulmaz (mesajlar `trade` değil, tampon boş kalır, flush yazmaz).
 * Olayın kendisi kurulur: istemci soketinin `close` olayı YUTULUR.
 *
 *  Y1 sessiz kal → bekçi atar → `close` gelmese de TEK yeni bağlantı açılır;
 *     eski soketin geç `close`u yeni bağlantıya dokunmaz, ikinci plan yok.
 *  Y2 `close`suz takılı soket (CLOSING/CLOSED) → bekçi `ASKIDA_SOKET_MS`te bırakır.
 *  Y3 geri çekilme: 5 → 10 → 20 → 40 → 60 sn tavan.
 */
import { AddressInfo } from 'net';
import WebSocket, { WebSocketServer } from 'ws';

import logger from '../../src/core/config/logger';
import {
  ASKIDA_SOKET_MS,
  __binanceAkisDurumuTest,
  __binanceAkisiniKurTest,
  bekciTuru,
  binanceYenidenBaglanmaMs,
  startBinancePriceStream,
  stopBinancePriceStream,
} from '../../src/features/market/binance.service';
import { TAZE_MS } from '../../src/features/sk-onboarding/strike.fiyat';

let sunucu: WebSocketServer;
let baglantilar: WebSocket[] = [];

function bekle(kosul: () => boolean, ms: number, ne: string): Promise<void> {
  return new Promise((coz, red) => {
    const bitis = Date.now() + ms;
    const tur = setInterval(() => {
      if (kosul()) {
        clearInterval(tur);
        coz();
      } else if (Date.now() > bitis) {
        clearInterval(tur);
        red(new Error(`${ms} ms içinde olmadı: ${ne}`));
      }
    }, 20);
  });
}

/** Olayın kurulumu: istemci soketinin `close` olayı hiç yayılmaz. */
function closeYut(s: WebSocket) {
  const asil = s.emit.bind(s);
  (s as unknown as { emit: (ad: string, ...a: unknown[]) => boolean }).emit = (ad, ...a) =>
    ad === 'close' ? false : asil(ad, ...a);
  return asil;
}

async function acikSoketBekle(): Promise<WebSocket> {
  await bekle(
    () => __binanceAkisDurumuTest().soket?.readyState === WebSocket.OPEN,
    3_000,
    'istemci soketi OPEN',
  );
  return __binanceAkisDurumuTest().soket!;
}

beforeEach(async () => {
  jest.spyOn(logger, 'info').mockImplementation(() => logger);
  jest.spyOn(logger, 'warn').mockImplementation(() => logger);
  jest.spyOn(logger, 'error').mockImplementation(() => logger);
  baglantilar = [];
  sunucu = new WebSocketServer({ host: '127.0.0.1', port: 0 });
  sunucu.on('connection', (s) => {
    baglantilar.push(s);
    s.send(JSON.stringify({ e: 'hazir' })); // trade değil: tampon boş, Redis'e yazım yok
  });
  await new Promise<void>((coz) => sunucu.once('listening', () => coz()));
  __binanceAkisiniKurTest(`ws://127.0.0.1:${(sunucu.address() as AddressInfo).port}`);
});

afterEach(async () => {
  await stopBinancePriceStream();
  for (const s of baglantilar) s.terminate();
  await new Promise<void>((coz) => sunucu.close(() => coz()));
  __binanceAkisiniKurTest();
  jest.restoreAllMocks();
});

describe('Y · sessiz soket → terminate → yeniden bağlanma (close gelmese de)', () => {
  it('Y1 bekçi atar; close yutulsa da TEK yeni bağlantı; geç close etkisiz', async () => {
    startBinancePriceStream();
    const ilk = await acikSoketBekle();
    expect(baglantilar).toHaveLength(1);
    const asilEmit = closeYut(ilk);

    // Sunucu susar (yarı açık soket); bekçi eşik aşılmış bir anda koşar.
    bekciTuru(Date.now() + TAZE_MS + 1);
    expect(String((logger.error as jest.Mock).mock.calls[0][0])).toContain('terminating to reconnect');
    expect(__binanceAkisDurumuTest().planli).toBe(true);
    // Aynı turda tekrar: ikinci plan yok.
    bekciTuru(Date.now() + TAZE_MS + 2);
    bekciTuru(Date.now() + ASKIDA_SOKET_MS + 2);

    // 5 sn geri çekilme → yeni bağlantı.
    await bekle(() => baglantilar.length >= 2, binanceYenidenBaglanmaMs(0) + 3_000, 'yeniden bağlantı');
    const yeni = await acikSoketBekle();
    expect(yeni).not.toBe(ilk);

    // Eski soketin geç `close`u: yeni soketi düşürmez, yeni plan açmaz.
    asilEmit('close', 1006, Buffer.alloc(0));
    expect(__binanceAkisDurumuTest().soket).toBe(yeni);
    expect(__binanceAkisDurumuTest().planli).toBe(false);
    expect(__binanceAkisDurumuTest().deneme).toBe(0); // open sayacı sıfırladı
    await new Promise((r) => setTimeout(r, 300));
    expect(baglantilar).toHaveLength(2);
  }, 15_000);

  it('Y2 close gelmeyen takılı soket: bekçi ASKIDA_SOKET_MS sonra bırakır ve yeniden bağlar', async () => {
    startBinancePriceStream();
    const ilk = await acikSoketBekle();
    closeYut(ilk);
    ilk.terminate(); // başka bir yoldan kapanış; close yayılmaz → soket OPEN değil, ws dolu
    expect(ilk.readyState).not.toBe(WebSocket.OPEN);
    expect(__binanceAkisDurumuTest().soket).toBe(ilk);

    bekciTuru(Date.now() + ASKIDA_SOKET_MS - 1_000); // eşik içinde: dokunmaz
    expect(__binanceAkisDurumuTest().soket).toBe(ilk);
    bekciTuru(Date.now() + ASKIDA_SOKET_MS + 1);
    expect(__binanceAkisDurumuTest().soket).toBeNull();
    expect(__binanceAkisDurumuTest().planli).toBe(true);

    await bekle(() => baglantilar.length >= 2, binanceYenidenBaglanmaMs(0) + 3_000, 'yeniden bağlantı');
    await acikSoketBekle();
  }, 15_000);

  it('Y3 geri çekilme sınırlı: 5 · 10 · 20 · 40 · 60 · 60 sn', () => {
    expect([0, 1, 2, 3, 4, 5, 50].map(binanceYenidenBaglanmaMs)).toEqual([
      5_000, 10_000, 20_000, 40_000, 60_000, 60_000, 60_000,
    ]);
    expect(ASKIDA_SOKET_MS).toBe(10_000 + TAZE_MS);
  });
});
