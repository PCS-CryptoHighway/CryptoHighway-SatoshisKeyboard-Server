/**
 * 🔴 K-4 · GERİ ALINMIŞ BİR İADEDEN SONRA GERÇEK İADE İŞLENEMİYORDU
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `Refund.purchaseId` **UNIQUE**'ti. Ama `processRefund`ın 409 kapısı satırın
 * VARLIĞINA değil YÜRÜRLÜKTE olmasına bakıyor:
 *   `if (purchase.refund && !purchase.refund.reversedAt) throw 409`
 * ve şemanın kendi yorumu bunu **vaat ediyordu**: *"geri alınmış bir iadeden
 * sonra yeni bir iade işlenebilir ve TARİH de kaybolmaz"*.
 *
 * 🔴 UNIQUE KISIT O VAADİ İMKÂNSIZ KILIYORDU. Apple `REFUND_REVERSED`
 * gönderip sonra GERÇEK bir iade gönderdiğinde:
 *   409 kapısı geçilir → `tx.refund.create` **P2002** alır → TÜM
 *   `$transaction` geri sarılır → item düşümü de iptal olur.
 * Sonuç: **para iade edilmiş, item oyuncuda kalmış, Apple sonsuz retry'da.**
 *
 * ⇒ Gerçek değişmez "tek iade" değil **"aynı anda EN FAZLA BİR yürürlükteki
 *   iade"**. İlişki 1-1'den 1-N'e çevrildi ve kısıt kısmi unique index oldu
 *   (`WHERE "reversedAt" IS NULL`) — tarih KALIR, yenisi doğabilir.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { createMemoryCore } from '../../src/features/memoryCore/memoryCore.service';
import { processRefund, reverseRefund } from '../../src/features/refund/refund.service';
import { setSecureContext } from '../../src/core/config/context';

const OYUNCU = 'k4-yeniden-iade-oyuncu';

async function oyuncuKur(id: string) {
  await prisma.user.create({
    data: {
      id,
      username: id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20),
      email: `${id}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
    },
  });
  await createMemoryCore(id);
}

/**
 * Satın alma — `topup`/`caravanItem`/`pack` bağlanmaz ve bu BİLEREK öyle.
 *
 * K-4'ün kusuru dal-bağımsızdır: `processRefund` hangi tipte olursa olsun
 * sonunda `tx.refund.create` çağırır ve P2002'yi ORADA alırdı. Dalları da
 * kurmak fixture'ı büyütür ama ölçülen şeyi DEĞİŞTİRMEZ — iade satırının
 * yaşam döngüsü. (Dal davranışları `tests/refund/` altındaki diğer dört
 * dosyada zaten ölçülüyor.)
 */
async function satinAlmaKur(): Promise<string> {
  const purchase = await prisma.purchase.create({
    data: {
      userId: OYUNCU,
      type: 'TOPUP',
      status: 'COMPLETED',
      provider: 'APPLE',
      transactionId: `k4-tx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    },
    select: { id: true },
  });
  return purchase.id;
}


/**
 * ⚠ `processRefund` yetki ister (`refund/PROCESS`, `allowRoles: ['ADMIN',
 * 'SERVICE']`). Üretimde webhook yolu bunu `processRefundAsService` ile
 * kuruyor; nöbet de AYNI bağlamı kurar — testin kendine özel bir kaçış yolu
 * icat etmesi, ölçtüğü şeyi üretimden uzaklaştırırdı ([[feedback_nobet_sadakati]]).
 */
const servisOlarak = <T>(fn: () => Promise<T>): Promise<T> =>
  setSecureContext(
    { userId: 'service:store-webhook', roles: ['SERVICE'], permissions: [] },
    fn,
  ) as Promise<T>;

beforeAll(async () => {
  await resetDatabase();
  await oyuncuKur(OYUNCU);
}, 120000);

afterAll(async () => {
  await prisma.$disconnect();
});

describe('K-4 · geri alınmış iadeden sonra yeni iade', () => {
  it('🔴 VAKUM KORUMASI: ilk iade GERÇEKTEN işleniyor', async () => {
    // Bu olmadan "ikincisi de işlendi" iddiası boşluğa bakar.
    const pid = await satinAlmaKur();
    await servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' }));

    const iadeler = await prisma.refund.findMany({ where: { purchaseId: pid } });
    expect(iadeler).toHaveLength(1);
    expect(iadeler[0].reversedAt).toBeNull();
  }, 120000);

  it('🔴 YÜRÜRLÜKTEKİ İADE VARKEN İKİNCİSİ 409 (kapı korundu)', async () => {
    const pid = await satinAlmaKur();
    await servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' }));
    await expect(
      servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' })),
    ).rejects.toThrow(
      /already refunded|already marked/i,
    );
  }, 120000);

  it('🔴 ASIL İDDİA: GERİ ALINDIKTAN SONRA YENİ İADE İŞLENİR — ve TARİH KALIR', async () => {
    const pid = await satinAlmaKur();
    await servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' }));

    const geriAlma = await servisOlarak(() => reverseRefund(pid));
    expect(geriAlma.reversed).toBe(true);

    // Eski hâlde BURASI P2002 ile patlıyordu ve tüm transaction geri sarılıyordu.
    await servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' }));

    const iadeler = await prisma.refund.findMany({
      where: { purchaseId: pid },
      orderBy: { createdAt: 'asc' },
    });
    // TARİH KALDI: iki satır — biri geri alınmış, biri yürürlükte.
    expect(iadeler).toHaveLength(2);
    expect(iadeler.filter(r => r.reversedAt !== null)).toHaveLength(1);
    expect(iadeler.filter(r => r.reversedAt === null)).toHaveLength(1);
  }, 120000);

  it('🔴 KISIT HÂLÂ ZORLUYOR: iki YÜRÜRLÜKTEKİ iade DB seviyesinde reddedilir', async () => {
    // Kısıt gevşetilmedi, DARALTILDI. Doğrudan INSERT ile sınanır ki koruma
    // servis mantığına değil VERİTABANINA bağlı olsun.
    const pid = await satinAlmaKur();
    await servisOlarak(() => processRefund({ purchaseId: pid, reason: 'APPLE_REFUND' }));

    await expect(
      prisma.refund.create({
        data: { purchaseId: pid, userId: OYUNCU, type: 'TOPUP', reason: 'APPLE_REFUND' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' });
  }, 120000);

  it('🔴 YAPISAL: kısıt MIGRATION dosyasında yaşıyor (prod `migrate deploy` uygular)', () => {
    // Test DB'sine elle uygulandı; bu iddia kısıtın PROD'a gidecek dosyada
    // gerçekten durduğunu çiviler — yoksa test yeşil, prod korumasız kalırdı.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const fs = require('fs');
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const path = require('path');
    const kok = path.join(__dirname, '../../prisma/migrations');
    const hepsi = fs
      .readdirSync(kok)
      .filter((d: string) => fs.existsSync(path.join(kok, d, 'migration.sql')))
      .map((d: string) => fs.readFileSync(path.join(kok, d, 'migration.sql'), 'utf-8'))
      .join('\n');

    expect(hepsi).toMatch(/CREATE UNIQUE INDEX[\s\S]*?"Refund"[\s\S]*?"purchaseId"/);
    expect(hepsi).toMatch(/WHERE "reversedAt" IS NULL/);
  });
});
