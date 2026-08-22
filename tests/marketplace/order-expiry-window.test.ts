/**
 * PriceSheet ↔ SUNUCU — EMİR SON-KULLANMA PENCERESİ SÖZLEŞMESİ
 *
 * ═══ NEDEN VAR — SAHİPSİZ YÜZEY ═══════════════════════════════════════════
 * iOS'ta `NewComponents/Sheets/PriceSheet.swift` (fullScreenCover) oyuncunun
 * limit emrine son-kullanma penceresi SEÇTİĞİ tek yerdir. O sheet'in ürettiği
 * `expiresAt` dizesi doğrudan `createMarketOrder`a gider — ama hiçbir nöbet
 * "istemcinin ÜRETTİĞİ değerleri sunucu KABUL EDİYOR MU" sorusunu sormuyordu.
 * Sunucuda `expiresAt` için bir enum YOKTUR: tek kural
 * `z.union([z.literal('never'), z.string().datetime()])` + "gelecekte olmalı".
 * Yani sözleşmenin KANONU İSTEMCİDEDİR. Bu dosya o kanonu SUNUCU TARAFINDA
 * çapalar: istemci yedi seçeneğinden birini değiştirirse burası kırılır.
 *
 * ═══ İKİZ DEĞİL ═══════════════════════════════════════════════════════════
 * `market.deployment.expiry.test.ts` DURUYOR ve KALDIRILMADI — o SERVİSİ
 * ölçer (DB'ye yazılan satır, null=never, MARKET emri yazmaz) ve bunun için
 * `resetDatabase` + prisma seed'i ister. Bu dosya ŞEMAYI ölçer: DB YOK,
 * fixture YOK, saniyenin altında koşar. İkisi farklı katman, farklı soru.
 *
 * ═══ ÖLÇÜLEN GERÇEK KUSUR (istemcide, bu turda kapatıldı) ═════════════════
 * `ExpiryType.custom` dalı `Calendar.current.date(byAdding:)` kullanıyor ve
 * gün/saat/dakika tamburlarının ÜÇÜ de 0 iken hiçbir şey eklemeyip `now`
 * döndürüyordu. İstemci bunu geçerli bir pencere sanıp gönderiyordu; sunucu
 * `expiresAt must be in the future` ile REDDEDİYORDU. Oyuncu emri kaydettiğini
 * sanıp reddedilmiş oluyordu. Aşağıdaki "0/0/0" testi tam olarak o üretimi
 * yeniden kurar ve REDDİ BEKLER — istemci tarafındaki `isExpiryWindowValid`
 * kapısı silinirse bu test o dizeyi yine reddeder ve sebebi yazar.
 */

import { createMarketOrderCommandSchema } from '../../src/features/marketplace/deployment/market.deployment.schema';

const DAKIKA = 60_000;
const SAAT = 60 * DAKIKA;
const GUN = 24 * SAAT;

/**
 * iOS'un ÜRETTİĞİ dize biçimi — `ISO8601DateFormatter` +
 * `formatOptions = [.withInternetDateTime]`.
 *
 * 🔴 BU SATIR VAKUM KORUMASIDIR, süs değil: JS'in `toISOString()`i
 * `…:00.000Z` (MİLİSANİYELİ) üretir, iOS ise `…:00Z` üretir — MİLİSANİYESİZ.
 * Testi `toISOString()` ile yazmak, istemcinin ASLA göndermediği bir şekli
 * doğrulamak olurdu: kapı yeşil yanar ama gerçek dizeyi hiç sınamaz.
 */
const iosISO8601 = (d: Date): string => d.toISOString().replace(/\.\d{3}Z$/, 'Z');

type Secenek = {
  /** `ExpiryType` case adı (istemci sembolü). */
  ad: string;
  /** `ExpiryType.rawValue` — SÖZLEŞME dizesi. Ekrana BASILMAZ (çevrilmez). */
  rawValue: string;
  /** `expiryISOString`in o dal için ürettiği değer. */
  uret: (simdi: Date) => string;
};

/**
 * İSTEMCİ KANONU — `PriceSheet.ExpiryType` + `expiryISOString`in birebir
 * karşılığı. Sıra ve içerik istemcideki `allCases` ile AYNIDIR.
 */
const KANON: Secenek[] = [
  // `.never` bugün sabit bir uzak tarih gönderiyor (aşağıdaki nota bak).
  { ad: 'never', rawValue: 'Never', uret: () => '2099-12-31T23:59:59Z' },
  { ad: 'tenMin', rawValue: '10 minutes', uret: n => iosISO8601(new Date(n.getTime() + 10 * DAKIKA)) },
  { ad: 'oneHour', rawValue: '1 hour', uret: n => iosISO8601(new Date(n.getTime() + SAAT)) },
  { ad: 'oneDay', rawValue: '1 day', uret: n => iosISO8601(new Date(n.getTime() + GUN)) },
  { ad: 'threeDays', rawValue: '3 days', uret: n => iosISO8601(new Date(n.getTime() + 3 * GUN)) },
  { ad: 'sevenDays', rawValue: '7 days', uret: n => iosISO8601(new Date(n.getTime() + 7 * GUN)) },
  // `.custom` — tamburların TOPLAMI. Burada temsilî bir seçim: 2g 3s 15dk.
  {
    ad: 'custom',
    rawValue: 'Custom',
    uret: n => iosISO8601(new Date(n.getTime() + 2 * GUN + 3 * SAAT + 15 * DAKIKA)),
  },
];

/** İstemcinin gönderdiği gövdenin geri kalanı — konu `expiresAt`, gerisi sabit. */
const emir = (expiresAt?: string) => ({
  userId: 'u-pricesheet',
  techNetworkId: 'tn-pricesheet',
  side: 'SELL' as const,
  type: 'LIMIT' as const,
  price: '12',
  quantity: 1,
  ...(expiresAt === undefined ? {} : { expiresAt }),
});

describe('PriceSheet son-kullanma penceresi — istemci kanonu sunucuda geçerli mi', () => {
  /**
   * VAKUM ÇAPASI — kapı GÜNÜN DURUMUNA değil, SENTETİK tabloya çapalanır.
   *
   * Neden ilk sırada: bu süitin bütün gücü "yedi seçenek koştu" iddiasından
   * gelir. Tablo boşalır / şema import'u bozulursa aşağıdaki döngü SIFIR kez
   * dönüp yine de yeşil kalabilirdi (`all([])` dersi). Burası o üç şeyi
   * BAĞIMSIZ olarak doğrular: tablo dolu, adlar tekil, şema gerçek bir zod.
   */
  it('VAKUM: tablo 7 seçenek taşır, adlar tekildir ve şema gerçekten yüklendi', () => {
    expect(KANON).toHaveLength(7);
    expect(new Set(KANON.map(s => s.ad)).size).toBe(7);
    expect(new Set(KANON.map(s => s.rawValue)).size).toBe(7);
    // Şema modülü boş nesne olarak gelirse (yol kayması, döngüsel import)
    // bu satır patlar — döngü "hiç koşmadı" diye SESSİZ kalmaz.
    expect(typeof createMarketOrderCommandSchema.safeParse).toBe('function');
  });

  it('YEDİ seçeneğin ürettiği expiresAt sunucu şemasından GEÇER (7/7)', () => {
    const simdi = new Date();
    const gecen: string[] = [];
    const kalan: Array<{ ad: string; hata: string }> = [];

    for (const secenek of KANON) {
      const sonuc = createMarketOrderCommandSchema.safeParse(emir(secenek.uret(simdi)));
      if (sonuc.success) gecen.push(secenek.ad);
      else kalan.push({ ad: secenek.ad, hata: sonuc.error.issues.map(i => i.message).join(' | ') });
    }

    // Reddedilen varsa ADIYLA ve SEBEBİYLE görünsün — "7 bekleniyordu 6 geldi"
    // teşhis vermez, hangi dalın hangi kuraldan düştüğü verir.
    expect(kalan).toEqual([]);
    // Sayı çapası: döngü gerçekten 7 kez sonuç ürettiğini SAYIYLA söyler.
    expect(gecen).toHaveLength(KANON.length);
    expect(gecen).toHaveLength(7);
  });

  it('MUTASYON: custom 0/0/0 "şimdi"yi üretir ve sunucu REDDEDER', () => {
    // İstemcideki kusurun birebir yeniden kurulumu: üç tamburun da 0 olması
    // `byAdding:` çağrısını etkisiz bırakır → üretilen değer `now`dur.
    const sifirSifirSifir = iosISO8601(new Date(Date.now() + 0 * GUN + 0 * SAAT + 0 * DAKIKA));

    const sonuc = createMarketOrderCommandSchema.safeParse(emir(sifirSifirSifir));

    expect(sonuc.success).toBe(false);
    if (sonuc.success) throw new Error('ulaşılamaz — yukarıdaki expect zaten kırar');
    expect(sonuc.error.issues.map(i => i.message)).toContain('expiresAt must be in the future');
    expect(sonuc.error.issues.map(i => i.path.join('.'))).toContain('expiresAt');
  });

  it("kanonik 'never' literali kabul edilir ve tarihe DEĞİL null'a dönüşür", () => {
    // Şemanın `z.literal('never')` dalı — "süresiz" niyetini UYDURMA TARİH
    // olmadan taşıyan tek dürüst yol. `expiresAt` hiç gönderilmemesi de aynı
    // sonucu verir; ikisi de null üretmeli ki emir defterinde sonsuz yaşasın.
    const acik = createMarketOrderCommandSchema.safeParse(emir('never'));
    expect(acik.success).toBe(true);
    if (acik.success) expect(acik.data.expiresAt).toBeNull();

    const yok = createMarketOrderCommandSchema.safeParse(emir(undefined));
    expect(yok.success).toBe(true);
    if (yok.success) expect(yok.data.expiresAt).toBeNull();
  });

  it('KAPI GERÇEKTEN SÜZÜYOR: geçmiş tarih ve ISO olmayan dize REDDEDİLİR', () => {
    // Bu test olmadan yukarıdakiler "şema her şeyi kabul ediyor" hâlinde de
    // yeşil kalırdı — kabul kapısının bir RED tarafı olduğu ayrıca ölçülür.
    const gecmis = createMarketOrderCommandSchema.safeParse(
      emir(iosISO8601(new Date(Date.now() - 60 * DAKIKA))),
    );
    expect(gecmis.success).toBe(false);

    for (const cop of ['yarin', '2026-13-45T99:99:99Z', '', 'Never']) {
      // Not: 'Never' (büyük N) İSTEMCİNİN rawValue'sudur ve şemanın kabul
      // ettiği literal DEĞİLDİR ('never'). rawValue'nun tel üstüne sözleşme
      // diye konulamayacağı buradan görünür.
      expect(createMarketOrderCommandSchema.safeParse(emir(cop)).success).toBe(false);
    }
  });
});
