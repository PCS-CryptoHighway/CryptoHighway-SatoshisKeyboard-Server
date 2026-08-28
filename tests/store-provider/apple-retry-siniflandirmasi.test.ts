/**
 * APPLE RETRY'I GERÇEKTEN SINIFLANDIRIYOR MU? (#249, 2026-08-29)
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * `apple.adapter.ts § getWithRetry` bu deponun en pahalı canlı olayından
 * doğdu (2026-08-06): Apple sandbox'ı aynı işlem için `5000001` ile ARALIKLI
 * hata veriyordu (8 denemede 3 başarı), biz tek deneme yapıp 400 dönüyorduk;
 * istemci `finishTransaction` çağıramıyor, işlem kuyrukta kalıyor ve BİR
 * SONRAKİ denemeyi de zehirliyordu — kullanıcı **hiçbir şey satın alamıyordu.**
 *
 * Çözüm indi ve gerekçesi kaynağa yazıldı. Ama ÖLÇÜLDÜ: `tests/` altında bu
 * davranışı çiviyen tek bir iddia yoktu. Yani biri `isRetryableAppleError`ı
 * sadeleştirse, `5000001` dalını silse ya da `break` koşulunu ters çevirse
 * **hiçbir test kırılmaz**, süit yeşil kalır ve kusur ancak canlı ödemede
 * geri döner. Kayıp burada sessizdir: para alınmıştır, teslim edilemez.
 *
 * ═══ KALEMİN ÖNERDİĞİ YOL ÖLÇÜLDÜ VE DEĞİŞTİRİLDİ ═══════════════════════
 * Envanter kalemi *"`mock.adapter.ts`'e `flaky:N:` öneki ekle"* diyordu.
 * Ölçüm bunu çürüttü: `getWithRetry` **AppleStoreAdapter'ın private metodu**;
 * `MockAdapter.validatePurchase` onu hiç çalıştırmaz. O önek eklenseydi
 * yeşil bir test, ölçmediği bir mekanizmayı korunuyor gösterirdi — nöbetin
 * en pahalı kusuru ([[feedback_var_olmak_anlamli_degil]]).
 *
 * Doğru yol: `getWithRetry`i DOĞRUDAN sürmek ve HTTP katmanını mock'lamak.
 * `generateJWT`ye hiç dokunulmaz (o `secrets/AuthKey_*.p8` ister ve testin
 * ölçtüğü şey imza değil, YENİDEN DENEME SINIFLANDIRMASIDIR).
 *
 * ⚠ Kalemin ikinci yarısı da bayat çıktı: *"belgenin ölçtüğü `/subscriptions`
 * yolu hâlâ tek atış"* — `/subscriptions` bu dosyada **kodda hiç yok**,
 * yalnız o canlı ölçümü anlatan YORUMDA geçiyor. Bir yolu yorumdan aramak
 * yanıltır ([[feedback_yokluk_iddiasi]]).
 */
import type { AxiosInstance } from 'axios';

const getMock = jest.fn();

jest.mock('axios', () => ({
  __esModule: true,
  default: { create: jest.fn(() => ({ get: getMock }) as unknown as AxiosInstance) },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { AppleStoreAdapter } = require('../../src/features/store-provider/apple.adapter');

/**
 * Apple'ın hata gövdesini taklit eder (axios şekli: `error.response.data.errorCode`).
 *
 * 🔴 STATUS PARAMETRESİ NEDEN AÇIK — bir MUTASYON YEŞİL KALDIĞI İÇİN
 * (2026-08-29). İlk yazımda varsayılan `status = 500` idi ve
 * `appleHatasi(5000001)` iki dalı BİRDEN tetikliyordu: sınıflandırıcı hem
 * `code === 5000001` hem `status >= 500` diyor. `5000001` dalını söken
 * mutasyon test paketini KIRMADI — çünkü ikinci dal yakalıyordu.
 *
 * Yani "5000001 yeniden denenir" başlıklı test aslında *"500 yeniden
 * denenir"* ölçüyordu: yeşil, doğru görünüyor, ve iddia ettiği şeyi hiç
 * korumuyordu. Teşhis `feedback_mutasyon_yesil_kalirsa`nın 1. sebebi:
 * **kural İKİ YERDE yazılı ve fixture ikisini birden sürüyor.**
 *
 * Nöbet gevşetilmedi, DAHA DOĞRU yapıldı ([[feedback_nobet_sadakati]]):
 * her dal kendi izole fixture'ıyla ayrı ayrı çivilenir.
 */
const appleHatasi = (errorCode: number | undefined, status: number) => {
  const e = new Error(`apple ${errorCode ?? status}`) as Error & { response?: unknown };
  e.response = { status, data: errorCode ? { errorCode } : {} };
  return e;
};

/**
 * YALNIZ `errorCode` dalını sürer: status 400 ⇒ `status >= 500` dalı KAPALI.
 * (Gerçek Apple 5000001'i 500 ile gönderir; ama sözleşme *"bu kod tek başına
 * yeniden denenir"*dir ve ancak izole edilerek kanıtlanabilir.)
 */
const yalnizHataKodu = (errorCode: number) => appleHatasi(errorCode, 400);

/** YALNIZ HTTP status dalını sürer: `errorCode` YOK. */
const yalnizSunucuHatasi = (status: number) => appleHatasi(undefined, status);

/** Ağ katmanı hatası — cevap YOK. */
const agHatasi = (code: string) => Object.assign(new Error(code), { code });

/** Private metodu `this` bağını KORUYARAK sürer (detach edilirse `this` kaybolur). */
const denemeliCagir = (adapter: unknown, attempts = 4) =>
  (adapter as Record<string, (...a: unknown[]) => Promise<unknown>>).getWithRetry(
    '/transactions/tx-1',
    'sahte-token',
    // firstDelayMs 1: testin ölçtüğü şey GECİKME DEĞİL, deneme SAYISI ve
    // SINIFLANDIRMADIR. Üstel artışın kendisi ayrı bir iddiada ölçülüyor.
    { attempts, firstDelayMs: 1, label: 'test', transactionId: 'tx-1' },
  );

let adapter: unknown;

beforeEach(() => {
  getMock.mockReset();
  adapter = new AppleStoreAdapter();
});

describe('🔴 VAKUM KORUMASI — mock gerçekten devrede', () => {
  it('getWithRetry var ve HTTP katmanı mock\'lanmış', async () => {
    // "Retry çalışıyor" ile "metot hiç çağrılmadı" AYNI ŞEKLE sahip olabilir:
    // getMock hiç çağrılmazsa aşağıdaki her iddia boş kümeyi ölçerdi.
    expect(typeof (adapter as Record<string, unknown>).getWithRetry).toBe('function');
    getMock.mockResolvedValueOnce({ data: { ok: true } });
    await denemeliCagir(adapter);
    expect(getMock).toHaveBeenCalledTimes(1);
    expect(getMock).toHaveBeenCalledWith('/transactions/tx-1', {
      headers: { Authorization: 'Bearer sahte-token' },
    });
  });
});

describe('GEÇİCİ hata YENİDEN DENENİR — canlı olayın çivisi', () => {
  it('5000001 (GeneralInternalError): iki başarısızlıktan sonra BAŞARILI', async () => {
    // İZOLE: status 400 ⇒ yalnız `code === 5000001` dalı karar veriyor.
    getMock
      .mockRejectedValueOnce(yalnizHataKodu(5000001))
      .mockRejectedValueOnce(yalnizHataKodu(5000001))
      .mockResolvedValueOnce({ data: { signedTransactionInfo: 'jws' } });

    const res = (await denemeliCagir(adapter)) as { data: { signedTransactionInfo: string } };
    expect(res.data.signedTransactionInfo).toBe('jws');
    expect(getMock).toHaveBeenCalledTimes(3); // 2 başarısız + 1 başarılı
  });

  it('5xx yeniden denenir', async () => {
    getMock
      .mockRejectedValueOnce(yalnizSunucuHatasi(503)) // İZOLE: errorCode YOK
      .mockResolvedValueOnce({ data: { ok: true } });
    await denemeliCagir(adapter);
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it.each(['ECONNRESET', 'ETIMEDOUT'])('ağ hatası %s yeniden denenir (cevap YOK)', async kod => {
    getMock.mockRejectedValueOnce(agHatasi(kod)).mockResolvedValueOnce({ data: { ok: true } });
    await denemeliCagir(adapter);
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('GERÇEK ŞEKİL (500 + 5000001) da yeniden denenir', async () => {
    // ⚠ Bu iddia İKİ dalı birden tetikler, yani tek başına mutasyona
    // DUYARSIZDIR — sınıflandırmanın kanıtı yukarıdaki izole testlerdir.
    // Buradaki değeri başka: canlı olayın gerçek şeklini kaydeder.
    getMock
      .mockRejectedValueOnce(appleHatasi(5000001, 500))
      .mockResolvedValueOnce({ data: { ok: true } });
    await denemeliCagir(adapter);
    expect(getMock).toHaveBeenCalledTimes(2);
  });

  it('bütçe tükenirse SON hata fırlatılır — sessizce başarı DÖNMEZ', async () => {
    getMock.mockRejectedValue(yalnizHataKodu(5000001));
    await expect(denemeliCagir(adapter)).rejects.toThrow('apple 5000001');
    expect(getMock).toHaveBeenCalledTimes(4); // attempts tavanı
  });
});

describe('KALICI hata İLK denemede bırakılır — kullanıcı boşuna bekletilmez', () => {
  it.each([401, 403, 404])('%s: TEK deneme, geri çekilme YOK', async status => {
    getMock.mockRejectedValue(yalnizSunucuHatasi(status));
    await expect(denemeliCagir(adapter)).rejects.toThrow();
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('bilinmeyen 4xx hata kodu da tekrarlanmaz', async () => {
    getMock.mockRejectedValue(appleHatasi(4040010, 404)); // kod VAR ama 5000001 değil
    await expect(denemeliCagir(adapter)).rejects.toThrow();
    expect(getMock).toHaveBeenCalledTimes(1);
  });

  it('cevapsız ama SINIFLANDIRILMAMIŞ hata tekrarlanmaz', async () => {
    // `!error.response` olup kodu ECONNRESET/ETIMEDOUT olmayan hata:
    // sınıflandırma "bilmiyorsam deneme" tarafında kalmalı.
    getMock.mockRejectedValue(agHatasi('ERR_BILINMEYEN'));
    await expect(denemeliCagir(adapter)).rejects.toThrow();
    expect(getMock).toHaveBeenCalledTimes(1);
  });
});

describe('GERİ ÇEKİLME üsteldir — sabit aralık değil', () => {
  it('gecikmeler 1 · 2 · 4 kalıbını izler (firstDelayMs × 2^(n-1))', async () => {
    const zamanlar: number[] = [];
    const asilTimeout = global.setTimeout;
    // Gecikmeyi ÖLÇ ama BEKLEME: süreyi kaydedip hemen ilerlet.
    const casus = ((fn: () => void, ms?: number) => {
      zamanlar.push(ms ?? 0);
      return asilTimeout(fn, 0);
    }) as unknown as typeof global.setTimeout;
    global.setTimeout = casus;
    try {
      getMock.mockRejectedValue(yalnizHataKodu(5000001));
      await expect(denemeliCagir(adapter)).rejects.toThrow();
    } finally {
      global.setTimeout = asilTimeout;
    }
    // 4 deneme ⇒ 3 bekleme (son denemeden sonra beklenmez).
    expect(zamanlar).toEqual([1, 2, 4]);
  });
});
