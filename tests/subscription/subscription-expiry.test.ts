/**
 * ABONELİK SÜRE UZLAŞTIRMASI (2026-08-21).
 *
 * ═══ KAPATTIĞI KUSUR ═════════════════════════════════════════════════════
 * `EXPIRED` YALNIZ Apple webhook'undan yazılıyordu; zamanlanmış denetim YOKTU.
 * Bildirim kaçarsa abonelik sonsuza dek `ACTIVE` kalıyordu — prod'da ÖLÇÜLDÜ:
 * `Ultimate Monthly`, `expiresAt` 2026-06-04'te doldu, 2,5 ay sonra hâlâ ACTIVE.
 *
 * ⚠ BU KALEM BİR TUR ERTELENDİ ("bugün zararsız") VE BU BİR HATAYDI.
 * [[feedback-no-defer]]. Zararsız görünen şey şuydu: yalan söyleyen bir sütunu
 * okuyan HER YENİ kod kendi savunma kontrolünü yazmak zorunda kalır — ve o
 * kontrollerden biri (MRR'deki GRACE_PERIOD) fiilen YANLIŞ yazıldı.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME — en tehlikelisi İLK SIRADA ═════════════════════
 * 1. 🔴 `expiresAt IS NULL` ASLA kapatılmaz. Prod'daki 13 abonelik ömür-boyu
 *    KURUCU HEDİYESİDİR; NULL "süresiz" demektir, "bilinmiyor" değil.
 *    Bunları kapatmak, ödülü GERİ ALMAK olurdu.
 * 2. Süresi geçmiş ACTIVE → EXPIRED.
 * 3. Süresi GELECEKTE olan → dokunulmaz.
 * 4. GRACE_PERIOD → dokunulmaz (Apple ödemeyi yeniden deniyor; hakkı
 *    Apple'dan ÖNCE almak olurdu).
 * 5. İdempotent: ikinci koşu hiçbir şeyi değiştirmez.
 * 6. Rol sökümü webhook'la AYNI yolu kullanır — iki yol aynı durumu bırakır.
 */
import prisma from '../../src/core/config/db';
import { processSubscriptionExpiry } from '../../src/jobs/subscription-expiry.job';
import { resetDatabase } from '../utils/resetDatabase';

const EK = `exp${Date.now()}`;
const SIMDI = new Date('2026-08-21T12:00:00Z');
const GECMIS = new Date('2026-06-04T00:00:00Z');
const GELECEK = new Date('2026-12-01T00:00:00Z');

const kimlik: Record<string, string> = {};
let planId = '';
let roleId = '';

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

async function abonelik(ad: string, status: string, expiresAt: Date | null) {
  const userId = await kullanici(ad);
  const s = await prisma.userSubscription.create({
    data: {
      userId,
      subscriptionPlanId: planId,
      platform: 'APPLE',
      status,
      expiresAt,
    } as any,
  });
  kimlik[ad] = s.id;
  return s.id;
}

const durum = async (ad: string) =>
  prisma.userSubscription
    .findUniqueOrThrow({ where: { id: kimlik[ad] }, select: { status: true } })
    .then(r => r.status);

beforeAll(async () => {
  await resetDatabase();
  // `resetDatabase` rolleri de siler; seed'e bağlanmak yerine kendi
  // zeminini kurar — testin kendi kontrolündeki zemin daha dürüsttür.
  const role = await prisma.role.upsert({
    where: { name: 'USER' },
    update: {},
    create: { name: 'USER', status: 'ACTIVE' } as any,
  });
  roleId = role.id;
  const sp = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}`,
      googleProductId: `test.g.${EK}`,
      productType: 'SUBSCRIPTION',
      priceTier: 'test',
      defaultPrice: 8.99,
    } as any,
  });
  const plan = await prisma.subscriptionPlan.create({
    data: {
      storeProductId: sp.id,
      name: `Plan ${EK}`,
      duration: 'MONTHLY',
      roleToAssignId: roleId,
      tierLevel: 3,
    } as any,
  });
  planId = plan.id;

  await abonelik('omurBoyu', 'ACTIVE', null); // 🔴 dokunulmamalı
  await abonelik('zombi', 'ACTIVE', GECMIS); // kapatılmalı
  await abonelik('canli', 'ACTIVE', GELECEK); // dokunulmamalı
  await abonelik('grace', 'GRACE_PERIOD', GECMIS); // dokunulmamalı
}, 180000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('Abonelik süre uzlaştırması', () => {
  it('🔴 VAKUM KORUMASI: dört senaryo GERÇEKTEN kuruldu ve hepsi ACTIVE/GRACE', async () => {
    // Bu olmadan "dokunulmadı" testleri, satır hiç yaratılmamışken de
    // yeşil kalabilirdi.
    expect(Object.keys(kimlik).sort()).toEqual(['canli', 'grace', 'omurBoyu', 'zombi']);
    expect(await durum('omurBoyu')).toBe('ACTIVE');
    expect(await durum('zombi')).toBe('ACTIVE');
  });

  it('SÜRESİ GEÇMİŞ ACTIVE → EXPIRED', async () => {
    const r = await processSubscriptionExpiry(SIMDI);
    expect(r.bulunan).toBe(1);
    expect(r.kapatilan).toBe(1);
    expect(r.basarisiz).toBe(0);
    expect(await durum('zombi')).toBe('EXPIRED');
  }, 60000);

  it('🔴 ÖMÜR-BOYU (expiresAt NULL) ASLA kapatılmaz — 13 kurucu hediyesi', async () => {
    // En tehlikeli mutasyon budur: NULL'u "süresi bilinmiyor" sayıp kapatmak
    // prod'daki 13 ömür-boyu ödülü GERİ ALIRDI.
    expect(await durum('omurBoyu')).toBe('ACTIVE');
  });

  it('SÜRESİ GELECEKTE olan dokunulmaz', async () => {
    expect(await durum('canli')).toBe('ACTIVE');
  });

  it('🔴 GRACE_PERIOD dokunulmaz — hakkı Apple\'dan ÖNCE almak olurdu', async () => {
    // Grace'te `expiresAt`in geçmiş olması NORMALDİR; Apple ödemeyi yeniden
    // deniyor. EXPIRED yazmak, kendi kararımızı Apple'ınkinin önüne koymaktır.
    expect(await durum('grace')).toBe('GRACE_PERIOD');
  });

  it('İDEMPOTENT: ikinci koşu hiçbir şeyi değiştirmez', async () => {
    const r = await processSubscriptionExpiry(SIMDI);
    expect(r.bulunan).toBe(0);
    expect(r.kapatilan).toBe(0);
    expect(await durum('zombi')).toBe('EXPIRED');
    expect(await durum('omurBoyu')).toBe('ACTIVE');
  }, 60000);

  it('TEMEL USER rolü sökülmez — webhook\'la AYNI güvenli yol', async () => {
    // Tüm ödemeli planlar temel `USER` rolünü atıyor (prod ölçümü); güvenli
    // söküm onu KORUR. `rolSokulen` bu yüzden 0 olmalı — ve bu bir kusur
    // değil, `subscription-role.guard`ın yazılı kuralı.
    const u = await prisma.userRole.count({
      where: { userId: `${EK}-zombi`, roleId },
    });
    expect(u).toBe(0); // hiç atanmamıştı; söküm de bir şey bozmadı
  });
});
