/**
 * MALİ KAYIT ARŞİVİ — silme sözü korunur, iade izi kalır (2026-08-21)
 *
 * ═══ KAPATTIĞI ÇELİŞKİ ═══════════════════════════════════════════════════
 * Gizlilik politikası KENDİ İÇİNDE çelişiyordu ve kod bir tarafı seçmişti:
 *
 *   §5 VERİ SAKLAMA : "...kalıcı olarak silinir; yasal, vergisel veya muhasebe
 *                      yükümlülükleri için tutmamız gereken sınırlı kayıtlar
 *                      (örn. satın alma özetleri) ... HARİÇ"
 *   §6 HESAP SİLME  : "...kalıcı olarak siler (TAM VERİ CASCADE)"
 *   Kod             : `Purchase.user onDelete: Cascade` → §6'yı uyguluyordu,
 *                     §5'in istisnasını HİÇ kullanmıyordu.
 *
 * ═══ ÖLÇÜLEN BEDEL (prod, 2026-08-21) ═══════════════════════════════════
 * 41 kullanıcı · 9 satın alma · 15 abonelik · yetim satır 0 (cascade temiz
 * çalışıyor) · **1 abonelik gerçek Apple `originalTransactionId` taşıyor**.
 * O kullanıcı hesabını silseydi kimlik kaybolur, sonraki iade/yenileme
 * webhook'u eşleşecek satır bulamazdı. Bugüne dek kimse silmemişti — yani
 * kusur GİZLİYDİ. Gizli kusur, görünürden tehlikelidir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Silme sonrası `User` ve `Purchase` satırları GİTMİŞ olmalı — silme
 *    sözü zayıflatılmaz.
 * 2. 🔴 Ama `PurchaseArchive`ta iz KALMALI ve Apple işlem kimliğini taşımalı.
 * 3. 🔴 Arşivde KİŞİSEL VERİ OLMAMALI: `userId` alanı yok, ve hiçbir alanda
 *    kullanıcı kimliği/e-postası geçmiyor.
 * 4. Arşiv ile silme TEK transaction — arşiv yazılamazsa silme de olmaz.
 * 5. Satın alması olmayan kullanıcı silinince arşiv BÜYÜMEZ (gürültü yok).
 */
import prisma from '../../src/core/config/db';
import { deleteUser } from '../../src/features/user/user.service';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * `deleteUser` yetki kapısı taşır: ya ADMIN ya KENDİ hesabı. Test bunu
 * ATLAMAZ — gerçek oyuncunun geçtiği yoldan geçer, yani kullanıcı KENDİ
 * hesabını siler. Kapıyı devre dışı bırakan bir test, üretim yolunu değil
 * kendi kurgusunu ölçerdi ([[feedback-nobet-sadakati]]).
 */
const kendiHesabiylaSil = (userId: string) =>
  setSecureContext({ userId, roles: ['USER'], permissions: [] } as never, () =>
    deleteUser(userId),
  );

const EK = `arch${Date.now()}`;
/**
 * ⚠ İŞLEM KİMLİĞİ ÖN EKİ, KULLANICI ÖN EKİNDEN AYRI — bilerek.
 * İlk yazımda `transactionId` = `tx-${EK}-sil` idi ve `userId` = `${EK}-sil`;
 * yani işlem kimliği kullanıcı kimliğini ALT DİZE olarak içeriyordu. "Arşivde
 * kişisel veri yok" testi bu yüzden KENDİ KURGUSUNU yakaladı ve kırmızı verdi.
 * Sızıntı yoktu — test verisi çakışıyordu. İki uzay ayrıldı.
 */
const TX = `t${Date.now()}x`;

async function kullanici(ad: string) {
  const u = await prisma.user.create({
    data: {
      id: `${EK}-${ad}`,
      email: `${EK}-${ad}@t.local`,
      username: `${EK}-${ad}`,
      identities: {},
      provider: 'password',
      platform: 'ios',
      status: 'ACTIVE',
    } as any,
  });
  return u.id;
}

async function satinAlma(userId: string, ek: Record<string, unknown> = {}) {
  return prisma.purchase.create({
    data: {
      userId,
      provider: 'APPLE',
      transactionId: `${TX}-auto-${Object.keys(ek).length}`,
      type: 'ITEM',
      status: 'COMPLETED',
      ...ek,
    } as any,
  });
}

beforeAll(async () => {
  await resetDatabase();
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Hesap silme — kişisel veri gider, mali iz kalır', () => {
  it('🔴 VAKUM KORUMASI: zemin GERÇEKTEN kuruldu', async () => {
    const uid = await kullanici('vakum');
    await satinAlma(uid, { transactionId: `${TX}-vakum` });
    expect(await prisma.user.count({ where: { id: uid } })).toBe(1);
    expect(await prisma.purchase.count({ where: { userId: uid } })).toBe(1);
    // Arşiv bu noktada BOŞ olmalı — dolu olsaydı sonraki testler yalancı olurdu.
    expect(await prisma.purchaseArchive.count()).toBe(0);
  }, 60000);

  it('🔴 SİLME SÖZÜ KORUNUR: User ve Purchase GİDER', async () => {
    const uid = await kullanici('sil');
    await satinAlma(uid, {
      transactionId: `${TX}-sil`,
      originalTransactionId: `${TX}-orig`,
      priceUsd: '4.99',
      localPrice: '199.99',
      localCurrency: 'TRY',
    });

    await kendiHesabiylaSil(uid);

    expect(await prisma.user.count({ where: { id: uid } })).toBe(0);
    expect(await prisma.purchase.count({ where: { userId: uid } })).toBe(0);
  }, 60000);

  it('🔴 MALİ İZ KALIR ve APPLE KİMLİĞİNİ TAŞIR — iade webhook\'u eşleşebilsin', async () => {
    const kayit = await prisma.purchaseArchive.findFirst({
      where: { transactionId: `${TX}-sil` },
    });
    expect(kayit).not.toBeNull();
    expect(kayit!.originalTransactionId).toBe(`${TX}-orig`);
    expect(kayit!.reason).toBe('account_deleted');
    expect(kayit!.status).toBe('COMPLETED');
    // Tutar da korunur — muhasebe kaydının kendisi.
    expect(Number(kayit!.priceUsd)).toBeCloseTo(4.99, 2);
    expect(Number(kayit!.localPrice)).toBeCloseTo(199.99, 2);
    expect(kayit!.localCurrency).toBe('TRY');
    // Ve satın almanın ZAMANI — muhasebe dönemi bundan okunur.
    expect(kayit!.purchasedAt).toBeInstanceOf(Date);
  }, 60000);

  it('🔴 ARŞİVDE KİŞİSEL VERİ YOK — silme sözü zayıflatılmadı', async () => {
    const kayit = await prisma.purchaseArchive.findFirstOrThrow({
      where: { transactionId: `${TX}-sil` },
    });
    // Şema düzeyinde `userId` alanı OLMAMALI.
    expect(Object.keys(kayit)).not.toContain('userId');
    // Ve hiçbir alanda kullanıcı kimliği/e-postası SIZMAMALI.
    const govde = JSON.stringify(kayit);
    expect(govde).not.toContain(`${EK}-sil@`);
    expect(govde).not.toContain(`${EK}-sil`); // userId'nin kendisi
    expect(govde).not.toContain(EK); // kullanıcı uzayının HİÇBİR izi
  }, 60000);

  it('SATIN ALMASI OLMAYAN kullanıcı arşivi BÜYÜTMEZ', async () => {
    const once = await prisma.purchaseArchive.count();
    const uid = await kullanici('bos');
    await kendiHesabiylaSil(uid);
    expect(await prisma.user.count({ where: { id: uid } })).toBe(0);
    expect(await prisma.purchaseArchive.count()).toBe(once);
  }, 60000);

  it('🔴 ARŞİV ve SİLME TEK TRANSACTION — yapısal kanıt', () => {
    // Davranış testi bunu göremez: arşiv yazımını başarısız kılmak için
    // tabloyu düşürmek gerekir ve o, testin kendi zeminini yıkar. Kural
    // KAYNAKTA çivilenir.
    const fs = require('fs') as typeof import('fs');
    const path = require('path') as typeof import('path');
    const ham = fs.readFileSync(
      path.join(process.cwd(), 'src/features/user/user.service.ts'),
      'utf-8',
    );
    const kod = ham
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .split('\n')
      .map(l => {
        const i = l.indexOf('//');
        return i < 0 ? l : l.slice(0, i);
      })
      .join('\n');
    // Sökücü kör değil:
    expect(ham).toMatch(/MALİ KAYIT ÖNCE ARŞİVLENİR/);
    expect(kod).not.toMatch(/MALİ KAYIT ÖNCE ARŞİVLENİR/);

    const bas = kod.indexOf('export async function deleteUser');
    expect(bas).toBeGreaterThan(-1);
    const govde = kod.slice(bas, bas + 3000);
    // Silme transaction İÇİNDE ve arşivden SONRA olmalı.
    expect(govde).toMatch(/prisma\.\$transaction/);
    const arsivIdx = govde.indexOf('purchaseArchive.createMany');
    const silIdx = govde.indexOf('tx.user.delete');
    expect(arsivIdx).toBeGreaterThan(-1);
    expect(silIdx).toBeGreaterThan(-1);
    expect(arsivIdx).toBeLessThan(silIdx); // önce arşiv, sonra silme
    // Ve transaction DIŞINDA çıplak bir user.delete KALMAMALI.
    expect(govde).not.toMatch(/prisma\.user\.delete/);
  });
});
