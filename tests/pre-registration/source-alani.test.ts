/**
 * ÖN-KAYIT KANALI · ÖLÇÜM KATMANI (2026-08-22)
 *
 * ═══ BU DOSYA NEYİ ÇİVİLİYOR ═════════════════════════════════════════════
 * `source` KOLONU 2026-08-18'de indi ve `prereg-source.test.ts` onu sınıyor.
 * Bu dosya kolonu DEĞİL, kolonun CEVAP VEREBİLİRLİĞİNİ sınar — kalemin
 * başlığındaki cümle "bugün hangi kanaldan geldiği ÖLÇÜLEMİYOR" idi ve ham
 * slug biriktirmek tek başına ölçüm DEĞİLDİR.
 *
 * Üç ayrı kusur çivileniyor (üçü de kodda ÖLÇÜLDÜ, varsayılmadı):
 *
 * 1. PARÇALANMA — tek kanal DÖRT satır doğuruyordu. Yakalama iki yoldan
 *    geliyor (`?ref=` veya referrer host'u) ve noktalar istemcide kırpılıyor:
 *    'instagram' · 'instagramcom' · 'linstagramcom' · 'tco' hepsi Instagram/X
 *    ekosistemi ama dört ayrı sayaç. Parçalanmış sayaç sayaç değildir.
 *
 * 2. ÖLÜ DAL — servis `...(kanal(source) !== 'unknown' ? { source: undefined }
 *    : {})` yazıyordu. Prisma'da `undefined` "DOKUNMA" demek; iki dal da
 *    NO-OP'tu. Üstündeki yorum "ilk kayıt unknown ise gerçek kanal dolar"
 *    diye SÖZ VERİYORDU, kod o sözü hiç tutmadı. Mevcut süit yakalayamazdı,
 *    çünkü yalnız ters yönü sınıyor — hiçbir şey yazılmadığı için o test
 *    bedavaya yeşildi.
 *
 * 3. 400 İLE KAYIP KAYIT — zod `^[a-z0-9_-]+$` dayatıyordu ve `validator`
 *    rotanın ÖNÜNDE. Gerçek referrer host'ları noktalıdır (`l.instagram.com`,
 *    `t.co`); ham host yollayan her çağıran 400 alır ve **e-posta hiç
 *    kaydedilmez**. Landing kazara kurtuluyor (noktaları istemcide kırpıyor);
 *    uca POST eden başka herkes kaydı kaybediyordu.
 */
jest.mock('../../src/features/pre-registration/pre-registration.mailer', () => ({
  sendPreRegistrationEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
  sendPreRegistrationSuccessEmail: jest.fn().mockResolvedValue({ messageId: 'test' }),
}));

import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import {
  preRegistrationRequest,
  preRegistrationVerify,
  kanonikKanal,
  KANONIK_KANALLAR,
  getPreRegistrationSourceBreakdown,
} from '../../src/features/pre-registration/pre-registration.service';
import { preRegistrationRequestSchema } from '../../src/features/pre-registration/pre-registration.schema';
import { resetDatabase } from '../utils/resetDatabase';

const mailer = jest.requireMock(
  '../../src/features/pre-registration/pre-registration.mailer',
) as { sendPreRegistrationEmail: jest.Mock };

function sonToken(): string {
  const cagrilar = mailer.sendPreRegistrationEmail.mock.calls;
  return cagrilar[cagrilar.length - 1][1] as string;
}

/** Rapor ADMIN ister; `ensurePermission` bağlamsız 401 atar. */
const admin = <T>(fn: () => Promise<T>): Promise<T> =>
  setSecureContext(
    { userId: 'test-admin', roles: ['ADMIN'], permissions: [] },
    fn as () => Promise<any>,
  ) as Promise<T>;

/** Ham satırı doğrudan yazar — kırılım testleri mailer yolundan geçmez. */
let sayac = 0;
async function istekYaz(source: string | null) {
  sayac += 1;
  await prisma.preRegistrationRequest.create({
    data: {
      email: `kirilim${sayac}@example.com`,
      tokenHash: `hash-${sayac}-${Date.now()}`,
      expiresAt: new Date(Date.now() + 60_000),
      source,
    },
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 60000);

beforeEach(async () => {
  await prisma.preRegistration.deleteMany({});
  await prisma.preRegistrationRequest.deleteMany({});
  mailer.sendPreRegistrationEmail.mockClear();
});

describe('ön-kayıt · kanal ÖLÇÜMÜ (kapalı küme)', () => {
  // ─── 1. KAPALI KÜME: 4 seçenek + unknown ────────────────────────────────
  it('rapor uzayı KAPALI: tam 4 kanal, artı `unknown`', () => {
    // Serbest metin yasağının gerçek anlamı: raporun görebileceği değer
    // sayısı SONLU. Beşinci bir kanal eklenirse bu satır bilerek kırılır —
    // küme sessizce büyümesin, kararla büyüsün.
    expect([...KANONIK_KANALLAR]).toEqual(['social', 'search', 'referral', 'direct']);
    expect(KANONIK_KANALLAR).toHaveLength(4);
    expect(KANONIK_KANALLAR).not.toContain('unknown'); // `unknown` seçenek değil
  });

  it('PARÇALANMA katlanır: aynı kanalın dört yazımı TEK değere iner', () => {
    // Kusurun kalbi. Bunlar sahada gerçekten üretilen dört ayrı slug'dı.
    expect(kanonikKanal('instagram')).toBe('social');
    expect(kanonikKanal('instagramcom')).toBe('social');
    expect(kanonikKanal('linstagramcom')).toBe('social');
    expect(kanonikKanal('tco')).toBe('social');
  });

  it('arama motoru `search`, posta istemcisi `search` DEĞİL', () => {
    expect(kanonikKanal('google')).toBe('search');
    expect(kanonikKanal('googlecom')).toBe('search');
    // `com.google.android.gm` (Gmail) 'google' İÇERİR ama arama değildir —
    // paylaşılmış bir bağlantıdır. Sıra yanlış olsaydı burası 'search' derdi
    // ve organik arama sayısı şişerdi.
    expect(kanonikKanal('comgoogleandroidgm')).toBe('referral');
  });

  it('çözülemeyen ama DOLU değer `referral` olur — `unknown` DEĞİL', () => {
    // Bir referrer host'u geldiyse bizi bir yer gerçekten bağlamıştır.
    // 'unknown'a atmak ölçülen gerçeği silerdi.
    expect(kanonikKanal('bilinmeyenbirblog')).toBe('referral');
  });

  it('VAKUM: iz YOKSA `unknown` — `direct` ile karıştırılmaz', () => {
    // "Hiç iz yoktu" ile "bağlantıyı biz damgaladık" AYRI cevaplardır.
    expect(kanonikKanal(undefined)).toBe('unknown');
    expect(kanonikKanal(null)).toBe('unknown');
    expect(kanonikKanal('')).toBe('unknown');
    expect(kanonikKanal('!!! ///')).toBe('unknown'); // yalnız yasak karakter
    expect(kanonikKanal('qr')).toBe('direct');
    expect(kanonikKanal('direct')).toBe('direct');
  });

  // ─── 2. ÖLÜ DAL: vaat edilen dolum ─────────────────────────────────────
  it('İLK kayıt `unknown` ise SONRAKİ gerçek kanal DOLDURUR', async () => {
    const email = 'dolum1@example.com';
    await preRegistrationRequest(email, 'en'); // izsiz giriş → 'unknown'

    const once = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(once!.source).toBe('unknown');

    // Aynı kişi bu kez Instagram bağlantısıyla dönüyor.
    await preRegistrationRequest(email, 'en', 'instagram');

    const sonra = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    // ÖLÜ DAL burada yaşıyordu: eski kod `{ source: undefined }` yazıyordu,
    // yani hiçbir şey. Bu satır o hiçliği kırmızıya çevirir.
    expect(sonra!.source).toBe('instagram');
  });

  it('migration ÖNCESİ NULL satır da dolar', async () => {
    // NULL satırlar gerçekten var: kolon nullable indi, eski satırlar
    // etiketlenmedi. Koruma yalnız 'unknown'a bakarsa bunlar sonsuza dek boş
    // kalırdı.
    const email = 'dolum2@example.com';
    await prisma.preRegistrationRequest.create({
      data: {
        email,
        tokenHash: `hash-null-${Date.now()}`,
        expiresAt: new Date(Date.now() + 60_000),
        source: null,
      },
    });

    await preRegistrationRequest(email, 'en', 'reddit');

    const sonra = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(sonra!.source).toBe('reddit');
  });

  it('GERÇEK kanal EZİLMEZ — dolum yalnız boşluğu doldurur', async () => {
    const email = 'dolum3@example.com';
    await preRegistrationRequest(email, 'en', 'instagram');
    await preRegistrationRequest(email, 'en', 'google'); // ikinci temas

    const sonra = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    // Atıf İLK temasındır. Koruma gevşerse son dokunan kanal krediyi çalar.
    expect(sonra!.source).toBe('instagram');
  });

  // ─── 3. 400 İLE KAYIP KAYIT ────────────────────────────────────────────
  it('NOKTALI ham host doğrulamayı GEÇER — kayıt 400 ile düşmez', () => {
    // `validator(preRegistrationRequestSchema)` rotanın önünde: burada atılan
    // her hata ön-kaydın KENDİSİNİ yok eder. Gerçek host'lar noktalıdır.
    for (const ham of ['l.instagram.com', 't.co', 'com.google.android.gm']) {
      expect(() =>
        preRegistrationRequestSchema.parse({ body: { email: 'a@b.com', source: ham } }),
      ).not.toThrow();
    }
  });

  it('noktalı host uçtan uca DOĞRU kanala düşer', async () => {
    const email = 'nokta@example.com';
    const ayrıstırılan = preRegistrationRequestSchema.parse({
      body: { email, source: 'l.instagram.com' },
    }).body;

    await preRegistrationRequest(ayrıstırılan.email, 'en', ayrıstırılan.source);

    const istek = await prisma.preRegistrationRequest.findUnique({ where: { email } });
    expect(istek).not.toBeNull(); // kayıt YAŞADI
    expect(kanonikKanal(istek!.source)).toBe('social');
  });

  // ─── 4. KIRILIM RAPORU ─────────────────────────────────────────────────
  it('VAKUM: beş anahtar da HER ZAMAN basılır, tablo boşken bile', async () => {
    const r = await admin(getPreRegistrationSourceBreakdown);
    // `groupBy` yalnız DOLU grupları döndürür. Ham çıktıya güvenseydik
    // "hiç social gelmedi" ile "social diye bir kutu yok" aynı görünürdü.
    expect(Object.keys(r.istek).sort()).toEqual(
      ['direct', 'referral', 'search', 'social', 'unknown'].sort(),
    );
    expect(Object.keys(r.dogrulama).sort()).toEqual(
      ['direct', 'referral', 'search', 'social', 'unknown'].sort(),
    );
    expect(r.toplam).toEqual({ istek: 0, dogrulama: 0 });
  });

  it('kırılım PARÇALANMIŞ slugları TEK sayıda toplar', async () => {
    await istekYaz('instagram');
    await istekYaz('instagramcom');
    await istekYaz('linstagramcom');
    await istekYaz('tco');
    await istekYaz('googlecom');
    await istekYaz(null);

    const r = await admin(getPreRegistrationSourceBreakdown);
    // Ölçümün tamamı bu satırda: dört yazım → TEK sayı.
    expect(r.istek.social).toBe(4);
    expect(r.istek.search).toBe(1);
    expect(r.istek.unknown).toBe(1);
    expect(r.toplam.istek).toBe(6);
  });

  it('İSTEK ile DOĞRULAMA ayrı sayılır — karar aradaki FARK', async () => {
    const email = 'huni@example.com';
    await preRegistrationRequest(email, 'en', 'instagram');
    await istekYaz('googlecom'); // isteyip doğrulamayan bir kanal

    const once = await admin(getPreRegistrationSourceBreakdown);
    expect(once.toplam.istek).toBe(2);
    expect(once.toplam.dogrulama).toBe(0);

    await preRegistrationVerify(email, sonToken(), 'en');

    const sonra = await admin(getPreRegistrationSourceBreakdown);
    // Kanal doğrulanmış kayda TAŞINMAZSA burası 'unknown' okur ve "hangi
    // kanal doğrulattı" sorusu yine cevapsız kalır.
    expect(sonra.dogrulama.social).toBe(1);
    expect(sonra.dogrulama.search).toBe(0); // istedi, doğrulatmadı
    expect(sonra.toplam.dogrulama).toBe(1);
  });

  it('rapor ADMIN ister — bağlamsız çağrı 401', async () => {
    // Uç henüz mount edilmedi; mount eden kişi kazara açığa çıkarmasın diye
    // koruma fonksiyonun KENDİSİNDE.
    await expect(getPreRegistrationSourceBreakdown()).rejects.toMatchObject({
      statusCode: 401,
    });
  });
});
