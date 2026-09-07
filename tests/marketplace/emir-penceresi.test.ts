/**
 * EMİR PENCERESİ KANONU — istemci süre UYDURAMAZ (PK-compliance-31, 2026-09-07)
 *
 * ═══ KAPATILAN KUSUR ═══════════════════════════════════════════════════════
 * `createMarketOrderCommandSchema`ın TEK expiry kontrolü *"gelecekte mi"*
 * idi. Yani sunucu bir LIMIT emrini **3000 yılına** kadar açık bırakmayı
 * kabul ediyordu ve defterde sonsuza dek duran bir emir doğabilirdi — hiçbir
 * hata yükselmeden. Pencereleri tanımlayan tek yer İSTEMCİYDİ
 * (`PriceSheet.ExpiryType` + serbest `custom` tamburu) ve iki yüzeyin
 * ayrışmasını ölçen hiçbir kapı yoktu.
 *
 * ═══ SINIRLAR UYDURULMADI, İSTEMCİDEN ÖLÇÜLDÜ ══════════════════════════════
 * `PriceSheet.swift` tamburları: gün 0…30 · saat 0…23 · dakika 0…59, ve 0/0/0
 * zaten yasak. ⇒ üretilebilir en uzun pencere 30g 23s 59d, en kısası 1 dakika.
 * Kanon [1 dakika, 31 gün] — üst sınır bilerek 31, çünkü 30g23s59d tam sınıra
 * dayanıyor ve saat farkı yüzünden bir kıl payı taşma MEŞRU emri kesmemeli.
 * **Bir doğrulama kuralı koruduğu şeyden dar olursa, kestiği şey oyuncunun
 * emridir.**
 *
 * ⚠ `simdi` PARAMETRE olduğu için sınır DAVRANIŞI gerçekten sınanabiliyor;
 * içeride `Date.now()` çağıran bir doğrulayıcı tam sınırda ne yaptığını
 * söyleyemez (`subscription.predicate.ts`in aynı dersi).
 */
import {
  EMIR_PENCERELERI,
  EMIR_PENCERESI_MAX_SN,
  EMIR_PENCERESI_MIN_SN,
  NEVER_TELI,
  emirPenceresiGecerli,
} from '../../src/features/marketplace/deployment/emir-penceresi';
import { createMarketOrderCommandSchema } from '../../src/features/marketplace/deployment/market.deployment.schema';

const SIMDI = new Date('2026-09-07T12:00:00.000Z');
const sn = (n: number) => new Date(SIMDI.getTime() + n * 1000);

describe('emirPenceresiGecerli — kanon', () => {
  it('`never` (null) her zaman geçerli — süresiz emir KALDIRILMADI', () => {
    expect(emirPenceresiGecerli(null, SIMDI)).toEqual({ ok: true });
  });

  it('geçmiş bir tarih reddedilir', () => {
    const r = emirPenceresiGecerli(sn(-1), SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('gecmis');
  });

  it('ŞU AN reddedilir — "şimdi" bir pencere değildir', () => {
    // İstemci tarafında 0/0/0 seçimi tam olarak bunu üretiyordu ve emir
    // sessizce reddediliyordu; oyuncu kaydettiğini sanıyordu.
    const r = emirPenceresiGecerli(new Date(SIMDI), SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('gecmis');
  });

  it('1 dakikadan KISA pencere reddedilir', () => {
    const r = emirPenceresiGecerli(sn(EMIR_PENCERESI_MIN_SN - 1), SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('cok-kisa');
  });

  it('TAM 1 dakika KABUL EDİLİR — sınır dışlayıcı değil', () => {
    expect(emirPenceresiGecerli(sn(EMIR_PENCERESI_MIN_SN), SIMDI)).toEqual({ ok: true });
  });

  it('TAM 31 gün KABUL EDİLİR — sınır dışlayıcı değil', () => {
    expect(emirPenceresiGecerli(sn(EMIR_PENCERESI_MAX_SN), SIMDI)).toEqual({ ok: true });
  });

  it('31 günden UZUN reddedilir — defterde sonsuza dek duran emir olmaz', () => {
    const r = emirPenceresiGecerli(sn(EMIR_PENCERESI_MAX_SN + 1), SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('cok-uzun');
  });

  it('🔴 `never` TELİ (2099-12-31) KABUL EDİLİR — sınır onu KESEMEZ', () => {
    // BU TESTİN VARLIK SEBEBİ BİR REGRESYONDUR: üst sınırı koyduğum anda
    // `order-expiry-window.test.ts` kırmızı yandı — istemcinin `never` dalı
    // literal 'never' değil, SABİT BİR UZAK TARİH gönderiyor. O test olmasaydı
    // 31 günlük sınır oyuncunun SÜRESİZ EMRİNİ canlıda reddedecekti; yani
    // kapatmaya çalıştığım kusurun aynısını üretecektim.
    expect(emirPenceresiGecerli(new Date(NEVER_TELI), SIMDI)).toEqual({ ok: true });
  });

  it('🔴 `never` telinin BİR SANİYE ÖNCESİ reddedilir — muafiyet TAM tele bağlı', () => {
    // Muafiyet bir ARALIK değil bir TEL. Aralık olsaydı "2099'a yakın her şey"
    // sınırsız olurdu ve kural sessizce delinirdi ([[feedback_muhur_kapsami_tiptir]]).
    const bir_sn_once = new Date(new Date(NEVER_TELI).getTime() - 1000);
    const r = emirPenceresiGecerli(bir_sn_once, SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('cok-uzun');
  });

  it('🔴 3000 YILI reddedilir — kapatılan kusurun ta kendisi', () => {
    const r = emirPenceresiGecerli(new Date('3000-01-01T00:00:00.000Z'), SIMDI);
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.sebep).toBe('cok-uzun');
  });

  it('İSTEMCİNİN ÜRETEBİLDİĞİ HER PENCERE kabul edilir (30g23s59d dâhil)', () => {
    // Bu test kuralın FAZLA DAR olmamasını çiviler: hazır seçeneklerin hepsi
    // ve `custom` tamburunun tavanı meşrudur ve kesilmemelidir.
    for (const [ad, saniye] of Object.entries(EMIR_PENCERELERI)) {
      expect({ [ad]: emirPenceresiGecerli(sn(saniye), SIMDI) }).toEqual({
        [ad]: { ok: true },
      });
    }
    const tamburTavani = 30 * 86400 + 23 * 3600 + 59 * 60;
    expect(emirPenceresiGecerli(sn(tamburTavani), SIMDI)).toEqual({ ok: true });
  });
});

describe('createMarketOrderCommandSchema — kanon şemaya BAĞLI', () => {
  const temel = {
    userId: 'u-1',
    techNetworkId: 'tn-1',
    side: 'BUY' as const,
    quantity: 1,
    price: '10.5',
  };

  it('LIMIT + 1 saatlik pencere → geçer', () => {
    const r = createMarketOrderCommandSchema.safeParse({
      ...temel,
      type: 'LIMIT',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
    });
    expect(r.success).toBe(true);
  });

  it('🔴 LIMIT + 3000 yılı → ŞEMA REDDEDER (eskiden GEÇİYORDU)', () => {
    const r = createMarketOrderCommandSchema.safeParse({
      ...temel,
      type: 'LIMIT',
      expiresAt: '3000-01-01T00:00:00.000Z',
    });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.success === false && r.error.issues)).toMatch(/at most/);
  });

  it('LIMIT + `never` → geçer (süresiz emir kaldırılmadı)', () => {
    const r = createMarketOrderCommandSchema.safeParse({
      ...temel,
      type: 'LIMIT',
      expiresAt: 'never',
    });
    expect(r.success).toBe(true);
  });

  it('MARKET emri expiry kuralına TABİ DEĞİL — kapsam genişletilmedi', () => {
    // MARKET emri anında eşleşir; ona pencere dayatmak yeni bir kısıt olurdu.
    const r = createMarketOrderCommandSchema.safeParse({
      ...temel,
      type: 'MARKET',
      expiresAt: '3000-01-01T00:00:00.000Z',
    });
    expect(r.success).toBe(true);
  });
});
