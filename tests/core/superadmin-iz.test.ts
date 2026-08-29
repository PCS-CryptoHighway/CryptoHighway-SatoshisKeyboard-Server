/**
 * 🔴 K-14b · AYRICALIKLI GEÇİŞ İZ BIRAKMIYORDU
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `SUPER_ADMIN` iki yerde kısa devre yapıyor — `checkPermission` ve
 * `hasRole` — ve ikisi de izin adına, sahipliğe (`ownerId`), `allowRoles`'a
 * **bakmadan** `true` dönüyor. `permission.service.ts` dosyasında **`logger`
 * hiç yoktu** (ölçüldü: 0 isabet) ⇒ *"hangi izinle geçti"* sorusunun cevabı
 * **yoktu**. `RolePermission` tablosu bu rol için hiç okunmuyor ve
 * `permission.seed.json` **3 satır** taşıyor: ince taneli model fiilen
 * kullanılmıyor.
 *
 * ═══ NEDEN ŞİMDİ — ROL VERİLMEDEN ÖNCE ══════════════════════════════════
 * Prod ölçümü (2026-08-29, salt-okur): `SUPER_ADMIN` taşıyan kullanıcı **0**
 * ⇒ bugün **inert**. Ama K-14'ün Reader'da bekleyen yarısı (rol atama) tam
 * olarak bunu değiştirecek. **İz, ilk ayrıcalıklı hesaptan ÖNCE var olmalı**;
 * sonradan eklenen bir denetim aradaki eylemleri kapsamaz.
 *
 * ⚠ BU NÖBET BYPASS'I SORGULAMIYOR — onu kaldırmak 41 yalnız-admin kapısını
 * ve 19 `hasRole` çağrısını bir anda kırar (yetki modeli yeniden tasarımı).
 * Ölçülen tek şey: **ayrıcalık kullanıldığında iz kalıyor mu.**
 */
import { setSecureContext } from '../../src/core/config/context';
import { checkPermission, hasRole } from '../../src/core/services/permission.service';
import logger from '../../src/core/config/logger';

const IZ_ADI = 'security.superadmin.bypass';

/** Yakalanan `logger.warn` çağrıları — mesaj + meta. */
let yakalanan: Array<{ mesaj: string; meta: unknown }> = [];
let orijinalWarn: typeof logger.warn;

beforeAll(() => {
  orijinalWarn = logger.warn.bind(logger);
});

beforeEach(() => {
  yakalanan = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (logger as any).warn = (mesaj: string, meta?: unknown) => {
    yakalanan.push({ mesaj, meta });
    return logger;
  };
});

afterEach(() => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (logger as any).warn = orijinalWarn;
});

const baglamda = <T>(roles: string[], fn: () => T): Promise<T> =>
  setSecureContext(
    { userId: 'u-test', roles, permissions: [] },
    async () => fn(),
  ) as Promise<T>;

const izler = () => yakalanan.filter(k => k.mesaj === IZ_ADI);

describe('K-14b · SUPER_ADMIN geçişi iz bırakır', () => {
  it('🔴 VAKUM KORUMASI: SUPER_ADMIN OLMADAN kapı normal çalışıyor ve İZ YOK', async () => {
    // Bu olmadan "iz düştü" iddiası boşluğa bakar: her çağrıda iz basan
    // bozuk bir kapı da aşağıdaki testleri geçerdi.
    const izinli = await baglamda(['USER'], () =>
      checkPermission('user/READ', { allowRoles: ['USER'] }),
    );
    const yasak = await baglamda(['USER'], () =>
      checkPermission('storeProduct/DELETE', { allowRoles: ['ADMIN'] }),
    );

    expect(izinli).toBe(true); // normal yol ÇALIŞIYOR
    expect(yasak).toBe(false); // ve gerçekten reddediyor
    expect(izler()).toHaveLength(0); // ayrıcalık kullanılmadı ⇒ iz de yok
  });

  it('🔴 ASIL İDDİA: `checkPermission` kısa devresi TAM BİR iz bırakır', async () => {
    const sonuc = await baglamda(['SUPER_ADMIN'], () =>
      checkPermission('storeProduct/DELETE', { allowRoles: ['ADMIN'] }),
    );

    expect(sonuc).toBe(true); // davranış AYNI — bypass kaldırılmadı
    const i = izler();
    expect(i).toHaveLength(1);
    expect(i[0].meta).toMatchObject({
      yol: 'checkPermission',
      permission: 'storeProduct/DELETE',
      userId: 'u-test',
    });
  });

  it('🔴 İKİZ: `hasRole` yolu da iz bırakır (ayrı çıkış, ayrı unutulma riski)', async () => {
    // İki çıkış AYRI yollardır; biri izlenip diğeri unutulursa ayrıcalıklı
    // erişimin YARISI görünmez kalırdı ([[feedback_ikiz_ekran]]).
    const sonuc = await baglamda(['SUPER_ADMIN'], () => hasRole('ADMIN'));

    expect(sonuc).toBe(true);
    const i = izler();
    expect(i).toHaveLength(1);
    expect(i[0].meta).toMatchObject({ yol: 'hasRole', roleName: 'ADMIN', userId: 'u-test' });
  });

  it('🔴 İZ ARANABİLİR TEK AD TAŞIR — sonradan sicil çıkarılabilsin', async () => {
    // Serbest metin bir log satırı, altı ay sonra "kim neye dokundu" sorusuna
    // cevap veremez. Ad SABİT olmalı.
    await baglamda(['SUPER_ADMIN'], () => hasRole('ADMIN'));
    expect(yakalanan.map(k => k.mesaj)).toContain(IZ_ADI);
  });

  it('🔴 İZ SIR TAŞIMAZ — gövdede token/secret sınıfı alan yok', async () => {
    await baglamda(['SUPER_ADMIN'], () =>
      checkPermission('user/OWN_UPDATE', { ownerId: 'baskasi', allowRoles: ['USER'] }),
    );
    const meta = JSON.stringify(izler()[0].meta ?? {});
    expect(meta).not.toMatch(/token|secret|password|receipt/i);
    // Ve sahiplik bilgisi KAYITTA — "kimin adına geçildi" sorusunun cevabı bu.
    expect(izler()[0].meta).toMatchObject({ ownerId: 'baskasi' });
  });
});
