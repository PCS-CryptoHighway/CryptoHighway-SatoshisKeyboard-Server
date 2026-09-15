/**
 * 🔴 İKİ ORTAM NÖBETİ — CANLI SATIN ALMA AYARIN MODUNA TAKILMAZ (2026-09-15)
 *
 * ═══ NEDEN VAR (hüküm 21.266 → 21.267) ═══════════════════════════════════
 * Oyun 2026-09-15 16:48'de App Store'a çıktı. Canlı `/health` o akşam
 * `apple.env=sandbox` diyordu. Satın alma doğrulaması TEK ortamlıydı ve
 * ortamı `APPLE_IAP` seçiyordu:
 *   · adaptör işlemi yalnız sandbox ucunda arıyordu → App Store işlemi `404`;
 *   · doğrulayıcı imzalı yükü yalnız sandbox ortamında kabul ediyordu →
 *     `INVALID_ENVIRONMENT`.
 * ⇒ mağazadan gelen her gerçek satın alma reddedilir, ürün verilmezdi. (Para
 * kalıcı kaybolmaz: iOS işlemi sunucu onaylamadan bitirmiyor. Ama teslim yok.)
 * Ayarı `production`a çevirmek tek başına çare değildi: TestFlight'ın ve Apple
 * incelemesinin satın almaları sandbox'tır ve AYNI uca gelir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * YASA-1  ayar sandbox → App Store (production) işlemi · bildirimi · yenilemesi geçer
 * YASA-2  ayar production → TestFlight/inceleme (sandbox) işlemi geçer
 * YASA-3  ayar production → sandbox BİLDİRİMİ kimlik hatasıyla da öteki ortama düşer
 * YASA-4  imza hatası öteki ortama DÜŞMEZ · başka uygulamanın yükü iki ortamda da reddedilir
 * YASA-5  kurulum hatası öteki ortama KAÇMAZ
 * YASA-6  öteki doğrulayıcı kurulamazsa yükün hükmü kalır ve HATA günlüğü düşer
 * YASA-7  hüküm yükün ortamını tutan doğrulayıcınındır (sebep maskelenmez)
 * YASA-8  işlem ayardaki uçta yoksa (404) öteki uçta aranır · `isTest` imzalı ortamdan
 * YASA-9  404 dışı hata öteki uca gitmez
 * YASA-10 consumption cevabı da 404'te öteki uca gider
 *
 * ═══ KAPSAM — YAZILI ═════════════════════════════════════════════════════
 * Sınanan şey ORTAM YÖNLENDİRMESİDİR, imza matematiği DEĞİL: gerçek bir Apple
 * JWS'i Apple'ın özel anahtarını ister. Sahte doğrulayıcı kütüphanenin KONTROL
 * SIRASINI taklit eder (imza → kimlik → ortam) ve o sıra AYNA testinde
 * kütüphanenin kendi kaynağından okunur: kütüphane sırayı değiştirirse bu
 * nöbet kırmızı yanar ve sahte doğrulayıcı yeniden yazılmadan yeşile dönmez.
 * İmza zincirinin kendisi `apple-jws-butunlugu.test.ts`in konusudur.
 * Canlıda çalıştığını bu nöbet SÖYLEMEZ — o, ilk gerçek satın almanın teslim
 * edilmesiyle ölçülür.
 */
import fs from 'fs';
import path from 'path';

type LogKaydi = { seviye: string; mesaj: string; ek?: Record<string, unknown> };
type SahteIstemci = { baseURL: string; get: jest.Mock; put: jest.Mock };

const mockLoglar: LogKaydi[] = [];
const mockKurulanOrtamlar: string[] = [];
const mockIstemciler: SahteIstemci[] = [];

jest.mock('../../src/core/config/logger', () => {
  const kaydet = (seviye: string) => (mesaj: unknown, ek?: Record<string, unknown>) => {
    mockLoglar.push({ seviye, mesaj: String(mesaj), ek });
  };
  return {
    __esModule: true,
    default: {
      info: kaydet('info'),
      warn: kaydet('warn'),
      error: kaydet('error'),
      debug: kaydet('debug'),
    },
  };
});

jest.mock('axios', () => ({
  __esModule: true,
  default: {
    create: (ayar: { baseURL: string }) => {
      const istemci = { baseURL: ayar.baseURL, get: jest.fn(), put: jest.fn() };
      mockIstemciler.push(istemci);
      return istemci;
    },
  },
}));

/**
 * SAHTE DOĞRULAYICI — Apple kütüphanesinin kontrol SIRASI (bkz. AYNA):
 *   1. imza zinciri (`verifyJWT`) — bozuksa `VERIFICATION_FAILURE`, ortamdan bağımsız
 *   2. kimlik — `bundleId`; bildirimde PRODUCTION doğrulayıcı `appAppleId`yi de sorar
 *   3. ortam — yükün ortamı doğrulayıcınınkiyle aynı değilse `INVALID_ENVIRONMENT`
 * Kurucu da kütüphane gibi davranır: production'da `appAppleId` yoksa fırlatır.
 */
jest.mock('@apple/app-store-server-library', () => {
  const gercek = jest.requireActual('@apple/app-store-server-library');
  type Yuk = {
    imza: string;
    ortam: string;
    bundleId: string;
    appAppleId?: number;
    productId?: string;
  };
  const hata = (durum: number) => new gercek.VerificationException(durum);
  const coz = (jws: string): Yuk => {
    const y = JSON.parse(jws) as Yuk;
    if (y.imza !== 'apple') throw hata(gercek.VerificationStatus.VERIFICATION_FAILURE);
    return y;
  };
  class SahteDogrulayici {
    private readonly environment: string;
    private readonly bundleId: string;
    private readonly appAppleId?: number;

    constructor(
      _kok: Buffer[],
      _cevrimici: boolean,
      environment: string,
      bundleId: string,
      appAppleId?: number,
    ) {
      if (environment === gercek.Environment.PRODUCTION && appAppleId === undefined) {
        throw new Error('appAppleId is required when the environment is Production');
      }
      this.environment = environment;
      this.bundleId = bundleId;
      this.appAppleId = appAppleId;
      mockKurulanOrtamlar.push(environment);
    }

    async verifyAndDecodeTransaction(jws: string) {
      const y = coz(jws);
      if (y.bundleId !== this.bundleId) throw hata(gercek.VerificationStatus.INVALID_APP_IDENTIFIER);
      if (y.ortam !== this.environment) throw hata(gercek.VerificationStatus.INVALID_ENVIRONMENT);
      return { transactionId: 'tx-imzali', productId: y.productId, bundleId: y.bundleId, environment: y.ortam };
    }

    async verifyAndDecodeRenewalInfo(jws: string) {
      const y = coz(jws);
      if (y.ortam !== this.environment) throw hata(gercek.VerificationStatus.INVALID_ENVIRONMENT);
      return { environment: y.ortam };
    }

    async verifyAndDecodeNotification(jws: string) {
      const y = coz(jws);
      if (
        y.bundleId !== this.bundleId ||
        (this.environment === gercek.Environment.PRODUCTION && this.appAppleId !== y.appAppleId)
      ) {
        throw hata(gercek.VerificationStatus.INVALID_APP_IDENTIFIER);
      }
      if (y.ortam !== this.environment) throw hata(gercek.VerificationStatus.INVALID_ENVIRONMENT);
      return { notificationType: 'TEST', data: { environment: y.ortam, bundleId: y.bundleId } };
    }
  }
  return { ...gercek, SignedDataVerifier: SahteDogrulayici };
});

const { Environment, VerificationStatus } = jest.requireActual(
  '@apple/app-store-server-library',
) as typeof import('@apple/app-store-server-library');

type DogrulayiciModulu = typeof import('../../src/features/store-provider/apple.jws-verifier');
type AdaptorModulu = typeof import('../../src/features/store-provider/apple.adapter');

const BUNDLE = 'com.pcs.cryptohighway';
const APP_ID = 1234567890;
const ESKI = { ...process.env };
const AYNI_ANAHTAR = { headers: { Authorization: 'Bearer sahte-token' } };

type Ayar = { APPLE_IAP?: 'sandbox'; APPLE_APP_ID?: string };
const SANDBOX_AYARI: Ayar = { APPLE_IAP: 'sandbox', APPLE_APP_ID: String(APP_ID) };
const PRODUCTION_AYARI: Ayar = { APPLE_APP_ID: String(APP_ID) };

type YukEki = { imza?: string; bundleId?: string; appAppleId?: number; productId?: string };
/** Sahte doğrulayıcının okuduğu zarf — gerçek JWS değil; ortamı ve kimliği taşır. */
const yuk = (ortam: string, ek: YukEki = {}): string =>
  JSON.stringify({ imza: 'apple', ortam, bundleId: BUNDLE, ...ek });

function ortamiKur(ayar: Ayar): void {
  process.env = { ...ESKI };
  delete process.env.APPLE_IAP;
  delete process.env.APPLE_APP_ID;
  if (ayar.APPLE_IAP) process.env.APPLE_IAP = ayar.APPLE_IAP;
  if (ayar.APPLE_APP_ID) process.env.APPLE_APP_ID = ayar.APPLE_APP_ID;
}

/** Her test TAZE modül alır: doğrulayıcılar tembel tekildir ve ortamı ilk kurulumda okur. */
function dogrulayiciYukle(ayar: Ayar): DogrulayiciModulu {
  ortamiKur(ayar);
  const kutu: { modul?: DogrulayiciModulu } = {};
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    kutu.modul = require('../../src/features/store-provider/apple.jws-verifier');
  });
  if (!kutu.modul) throw new Error('doğrulayıcı modülü yüklenemedi');
  return kutu.modul;
}

function adaptorYukle(ayar: Ayar) {
  ortamiKur(ayar);
  const kutu: { modul?: AdaptorModulu } = {};
  jest.isolateModules(() => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    kutu.modul = require('../../src/features/store-provider/apple.adapter');
  });
  if (!kutu.modul) throw new Error('adaptör modülü yüklenemedi');
  const adaptor = new kutu.modul.AppleStoreAdapter();
  // İMZALAMA STUB'LANIR — `generateJWT` diskten `secrets/AuthKey_*.p8` okur;
  // ölçülen şey imza değil yönlendirme (emsal: satin-alma-sahibi.test.ts).
  (adaptor as unknown as { generateJWT: () => string }).generateJWT = () => 'sahte-token';
  const uc = (alanAdi: string): SahteIstemci => {
    const bulunan = mockIstemciler.filter(i => i.baseURL.includes(alanAdi));
    if (bulunan.length !== 1) throw new Error(`'${alanAdi}' için ${bulunan.length} istemci kuruldu`);
    return bulunan[0];
  };
  return {
    adaptor,
    sandboxUcu: uc('api.storekit-sandbox.itunes.apple.com'),
    productionUcu: uc('api.storekit.itunes.apple.com'),
  };
}

const appleHatasi = (status: number, errorCode?: number) =>
  Object.assign(new Error(`apple ${status}`), {
    response: { status, data: errorCode ? { errorCode } : {} },
  });

/** Söz REDDEDİLMELİ; kabul edilirse test bu cümleyle düşer. */
async function reddi(soz: Promise<unknown>): Promise<{ status?: number; message: string }> {
  try {
    await soz;
  } catch (e) {
    return { status: (e as { status?: number }).status, message: (e as Error).message };
  }
  throw new Error('BEKLENEN RED GELMEDİ — yük KABUL edildi');
}

const loglarda = (kosul: (l: LogKaydi) => boolean) => mockLoglar.filter(kosul);

beforeEach(() => {
  mockLoglar.length = 0;
  mockKurulanOrtamlar.length = 0;
  mockIstemciler.length = 0;
});

afterEach(() => {
  process.env = { ...ESKI };
});

describe('İKİ ORTAM NÖBETİ', () => {
  describe('VAKUM — sahte katmanlar gerçekten devrede', () => {
    it('ayardaki ortamın yükü TEK doğrulayıcıyla geçer; öteki ortam hiç kurulmaz', async () => {
      // Bu olmadan aşağıdaki "öteki ortam kuruldu" iddiaları boşluğu ölçerdi:
      // kurulum hiç sayılmıyorsa her liste boş gelir.
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const sonuc = await d.verifyAndDecodeTransaction(yuk(Environment.SANDBOX));
      expect(sonuc.environment).toBe(Environment.SANDBOX);
      expect(mockKurulanOrtamlar).toEqual([Environment.SANDBOX]);
    });

    it('adaptör iki StoreKit ucunu da kurar; ayardaki uç cevap verirse öteki uca DOKUNULMAZ', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.get.mockResolvedValueOnce({
        data: { signedTransactionInfo: yuk(Environment.SANDBOX, { productId: 'gold_1' }) },
      });
      const sonuc = await adaptor.validatePurchase('tx-vakum');
      expect(sonuc).toMatchObject({ success: true, productId: 'gold_1', isTest: true });
      expect(sandboxUcu.get).toHaveBeenCalledWith('/transactions/tx-vakum', AYNI_ANAHTAR);
      expect(productionUcu.get).not.toHaveBeenCalled();
    });
  });

  describe('AYNA — sahte doğrulayıcının dayanağı kütüphanenin kendi kaynağından okunur', () => {
    const KUTUPHANE = path.join(
      process.cwd(),
      'node_modules/@apple/app-store-server-library/dist/jws_verification.js',
    );
    const kesit = (kaynak: string, bas: string, son: string): string => {
      const i = kaynak.indexOf(bas);
      const j = i < 0 ? -1 : kaynak.indexOf(son, i + bas.length);
      return i < 0 || j < 0 ? '' : kaynak.slice(i, j);
    };
    const sirali = (govde: string, ...isaretler: string[]) => {
      const yerler = isaretler.map(s => govde.indexOf(s));
      expect(yerler.every(y => y > -1)).toBe(true);
      expect([...yerler].sort((a, b) => a - b)).toEqual(yerler);
    };

    it('imza → kimlik → ortam sırası; production doğrulayıcı bildirimde appAppleId sorar', () => {
      const k = fs.readFileSync(KUTUPHANE, 'utf8');
      expect(k.length).toBeGreaterThan(1000);
      const islem = kesit(k, 'async verifyAndDecodeTransaction(', 'async verifyAndDecodeRenewalInfo(');
      const yenileme = kesit(k, 'async verifyAndDecodeRenewalInfo(', 'async verifyAndDecodeNotification(');
      const bildirim = kesit(
        k,
        'async verifyAndDecodeNotification(',
        'verifyNotification(bundleId, appAppleId, environment) {',
      );
      const bildirimKontrolu = kesit(
        k,
        'verifyNotification(bundleId, appAppleId, environment) {',
        'async verifyAndDecodeAppTransaction(',
      );
      // 🔴 VAKUM: kesit boşsa aşağıdaki sıra iddiaları hiçbir şey ölçmez.
      for (const g of [islem, yenileme, bildirim, bildirimKontrolu]) {
        expect(g.length).toBeGreaterThan(50);
      }

      sirali(islem, 'this.verifyJWT(', 'INVALID_APP_IDENTIFIER', 'INVALID_ENVIRONMENT');
      sirali(yenileme, 'this.verifyJWT(', 'INVALID_ENVIRONMENT');
      sirali(bildirim, 'this.verifyJWT(', 'this.verifyNotification(');
      sirali(bildirimKontrolu, 'INVALID_APP_IDENTIFIER', 'INVALID_ENVIRONMENT');
      expect(bildirimKontrolu).toMatch(/Environment\.PRODUCTION && this\.appAppleId !== appAppleId/);
    });
  });

  describe('YASA-1 — CANLI SATIN ALMA SANDBOX AYARINDA DÜŞMEZ', () => {
    it('ayar sandbox · App Store (production) işlemi → production doğrulayıcı kabul eder (bugünkü canlı vaka)', async () => {
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const sonuc = await d.verifyAndDecodeTransaction(yuk(Environment.PRODUCTION));
      expect(sonuc.environment).toBe(Environment.PRODUCTION);
      expect(mockKurulanOrtamlar).toEqual([Environment.SANDBOX, Environment.PRODUCTION]);
      // GÖRÜNÜR: öteki ortama düşen her yük günlükte sayılabilir.
      const dusen = loglarda(l => l.seviye === 'info' && l.ek?.ortam === Environment.PRODUCTION);
      expect(dusen.map(l => l.ek?.tur)).toEqual(['islem']);
    });

    it('ayar sandbox · production bildirimi ve yenileme bilgisi de geçer; doğrulayıcılar BİR kez kurulur', async () => {
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const bildirim = await d.verifyAndDecodeNotification(
        yuk(Environment.PRODUCTION, { appAppleId: APP_ID }),
      );
      expect(bildirim.data?.environment).toBe(Environment.PRODUCTION);
      const yenileme = await d.verifyAndDecodeRenewalInfo(yuk(Environment.PRODUCTION));
      expect(yenileme.environment).toBe(Environment.PRODUCTION);
      expect(mockKurulanOrtamlar).toEqual([Environment.SANDBOX, Environment.PRODUCTION]);
    });
  });

  describe('YASA-2 — SANDBOX SATIN ALMA PRODUCTION AYARINDA DÜŞMEZ (TestFlight + Apple incelemesi)', () => {
    it('ayar production · sandbox işlemi → sandbox doğrulayıcı kabul eder', async () => {
      const d = dogrulayiciYukle(PRODUCTION_AYARI);
      const sonuc = await d.verifyAndDecodeTransaction(yuk(Environment.SANDBOX));
      expect(sonuc.environment).toBe(Environment.SANDBOX);
      expect(mockKurulanOrtamlar).toEqual([Environment.PRODUCTION, Environment.SANDBOX]);
    });
  });

  describe('YASA-3 — PRODUCTION AYARINDA SANDBOX BİLDİRİMİ KİMLİK HATASIYLA DA ÖTEKİ ORTAMA DÜŞER', () => {
    it('sandbox bildirimi (appAppleId yok) birincilde KİMLİK hatası verir, sandbox doğrulayıcıda geçer', async () => {
      const d = dogrulayiciYukle(PRODUCTION_AYARI);
      const sonuc = await d.verifyAndDecodeNotification(yuk(Environment.SANDBOX));
      expect(sonuc.data?.environment).toBe(Environment.SANDBOX);
      // Birincilin reddi ORTAM değil KİMLİK hatasıydı — yasanın tam konusu.
      const dusen = loglarda(l => l.seviye === 'info' && l.ek?.tur === 'bildirim');
      expect(dusen.map(l => l.ek?.birincilDurum)).toEqual([VerificationStatus.INVALID_APP_IDENTIFIER]);
    });
  });

  describe('YASA-4 — İMZA HATASI ÖTEKİ ORTAMA DÜŞMEZ', () => {
    it('sahte imzalı yük → VERIFICATION_FAILURE; öteki doğrulayıcı HİÇ kurulmaz', async () => {
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const red = await reddi(
        d.verifyAndDecodeTransaction(yuk(Environment.PRODUCTION, { imza: 'sahte' })),
      );
      expect(red.status).toBe(VerificationStatus.VERIFICATION_FAILURE);
      expect(mockKurulanOrtamlar).toEqual([Environment.SANDBOX]);
    });

    it('başka uygulamanın imzalı yükü iki ortamda da REDDEDİLİR (kimlik)', async () => {
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const red = await reddi(
        d.verifyAndDecodeTransaction(yuk(Environment.PRODUCTION, { bundleId: 'com.baska.uygulama' })),
      );
      expect(red.status).toBe(VerificationStatus.INVALID_APP_IDENTIFIER);
    });
  });

  describe('YASA-5 — KURULUM HATASI ÖTEKİ ORTAMA KAÇMAZ', () => {
    it('ayar production · APPLE_APP_ID YOK → sandbox yükü de reddedilir; sebep yapılandırma olarak kalır', async () => {
      // Kurulum hatası öteki ortama kaçsaydı sandbox yükleri geçer, production
      // yükleri düşerdi — yanlış yapılandırma "bazen çalışıyor" gibi görünürdü.
      const d = dogrulayiciYukle({});
      const red = await reddi(d.verifyAndDecodeTransaction(yuk(Environment.SANDBOX)));
      expect(red.message).toMatch(/APPLE_APP_ID tanımlı değil/);
      expect(mockKurulanOrtamlar).toEqual([]);
    });
  });

  describe('YASA-6 — ÖTEKİ DOĞRULAYICI KURULAMAZSA YÜKÜN HÜKMÜ KALIR VE SUSMAZ', () => {
    it('ayar sandbox · APPLE_APP_ID YOK · production işlemi → INVALID_ENVIRONMENT + HATA günlüğü', async () => {
      const d = dogrulayiciYukle({ APPLE_IAP: 'sandbox' });
      const red = await reddi(d.verifyAndDecodeTransaction(yuk(Environment.PRODUCTION)));
      expect(red.status).toBe(VerificationStatus.INVALID_ENVIRONMENT);
      const kayit = loglarda(l => l.seviye === 'error' && l.ek?.otekiOrtam === Environment.PRODUCTION);
      expect(kayit).toHaveLength(1);
      expect(String(kayit[0].ek?.sebep)).toMatch(/APPLE_APP_ID/);
    });
  });

  describe('YASA-7 — HÜKÜM YÜKÜN ORTAMINI TUTAN DOĞRULAYICININDIR', () => {
    it('ayar production · production bildiriminde YANLIŞ appAppleId → KİMLİK hatası kalır ("yanlış ortam" diye maskelenmez)', async () => {
      const d = dogrulayiciYukle(PRODUCTION_AYARI);
      const red = await reddi(
        d.verifyAndDecodeNotification(yuk(Environment.PRODUCTION, { appAppleId: 1 })),
      );
      expect(red.status).toBe(VerificationStatus.INVALID_APP_IDENTIFIER);
    });

    it('ayar sandbox · production bildiriminde YANLIŞ appAppleId → ötekinin KİMLİK hükmü döner', async () => {
      const d = dogrulayiciYukle(SANDBOX_AYARI);
      const red = await reddi(
        d.verifyAndDecodeNotification(yuk(Environment.PRODUCTION, { appAppleId: 1 })),
      );
      expect(red.status).toBe(VerificationStatus.INVALID_APP_IDENTIFIER);
    });
  });

  describe('YASA-8 — İŞLEM AYARDAKİ UÇTA YOKSA (404) ÖTEKİ UÇTA ARANIR', () => {
    it('ayar sandbox · sandbox ucu 404 · production ucu işlemi verir → teslim edilir, isTest=false (uçtan uca)', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.get.mockRejectedValue(appleHatasi(404, 4040010));
      productionUcu.get.mockResolvedValueOnce({
        data: { signedTransactionInfo: yuk(Environment.PRODUCTION, { productId: 'gold_1' }) },
      });
      const sonuc = await adaptor.validatePurchase('2000000123');
      expect(sonuc).toMatchObject({ success: true, isValid: true, productId: 'gold_1', isTest: false });
      // 404 kalıcıdır: ayardaki uçta TEKRARLANMAZ, öteki uca BİR kez gidilir.
      expect(sandboxUcu.get).toHaveBeenCalledTimes(1);
      expect(productionUcu.get).toHaveBeenCalledTimes(1);
      expect(productionUcu.get).toHaveBeenCalledWith('/transactions/2000000123', AYNI_ANAHTAR);
    });

    it('ayar production · production ucu 404 · sandbox ucu işlemi verir → teslim edilir, isTest=true', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(PRODUCTION_AYARI);
      productionUcu.get.mockRejectedValue(appleHatasi(404, 4040010));
      sandboxUcu.get.mockResolvedValueOnce({
        data: { signedTransactionInfo: yuk(Environment.SANDBOX, { productId: 'gold_1' }) },
      });
      const sonuc = await adaptor.validatePurchase('2000000124');
      expect(sonuc).toMatchObject({ success: true, isValid: true, productId: 'gold_1', isTest: true });
      expect(sandboxUcu.get).toHaveBeenCalledTimes(1);
    });

    it('iki uçta da yok → "Transaction not found. (404)"; her uç BİR kez sorulur', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.get.mockRejectedValue(appleHatasi(404, 4040010));
      productionUcu.get.mockRejectedValue(appleHatasi(404, 4040010));
      const sonuc = await adaptor.validatePurchase('2000000125');
      expect(sonuc).toMatchObject({ success: false, error: 'Transaction not found. (404)' });
      expect(sandboxUcu.get).toHaveBeenCalledTimes(1);
      expect(productionUcu.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('YASA-9 — 404 DIŞI HATA ÖTEKİ UCA GİTMEZ', () => {
    it.each([401, 403])('ayar sandbox · %s → öteki uca GİDİLMEZ (iki uçta aynı anahtar)', async status => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.get.mockRejectedValue(appleHatasi(status));
      const sonuc = await adaptor.validatePurchase('2000000126');
      expect(sonuc.success).toBe(false);
      expect(productionUcu.get).not.toHaveBeenCalled();
    });
  });

  describe("YASA-10 — CONSUMPTION CEVABI DA 404'TE ÖTEKİ UCA GİDER", () => {
    it('ayar sandbox · sandbox ucu 404 → production ucuna gönderilir, true döner', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.put.mockRejectedValue(appleHatasi(404, 4040010));
      productionUcu.put.mockResolvedValueOnce({ status: 202 });
      const govde = { customerConsented: true };
      await expect(adaptor.sendConsumptionInfo('2000000127', govde)).resolves.toBe(true);
      expect(productionUcu.put).toHaveBeenCalledWith(
        '/transactions/consumption/2000000127',
        govde,
        AYNI_ANAHTAR,
      );
    });

    it('404 dışı hata (400) öteki uca gitmez → false', async () => {
      const { adaptor, sandboxUcu, productionUcu } = adaptorYukle(SANDBOX_AYARI);
      sandboxUcu.put.mockRejectedValue(appleHatasi(400, 4000023));
      await expect(
        adaptor.sendConsumptionInfo('2000000128', { customerConsented: true }),
      ).resolves.toBe(false);
      expect(productionUcu.put).not.toHaveBeenCalled();
    });
  });
});
