/**
 * §9a-3 · TEKLİF İPTALİ — REZERV İKİ KEZ GERİ VERİLİYORDU
 *
 * ═══ KUSUR ══════════════════════════════════════════════════════════════
 * `cancelP2POffer` oku-sonra-yaz'dı: `findUnique` (status OPEN mı) →
 * `releaseFunds` → `update({ status: 'CANCELLED' })`. İki eşzamanlı iptal
 * İKİSİ DE `OPEN` okur ve İKİSİ DE iade eder ⇒ rezerv **bir kez düşmüş, iki
 * kez geri verilmiş** olur.
 *
 * ⚠ VE BURADA `MemoryCore` KİLİDİ KORUMUYOR (`fillP2POffer`ın aksine): kilit
 * `releaseFunds`ın İÇİNDE, yani teklif okumasından SONRA alınıyor. İkinci
 * istek kilitte bekler, açılınca **bayat anlık görüntüyle** devam eder.
 * Kilit yarışı serileştirir ama KARARI DEĞİŞTİRMEZ.
 *
 * ⚠ Zarar "iki kez iade" ile bitmiyor: ikinci iade ancak sahibin BAŞKA
 * tekliflerinden rezerv varsa geçer — parayı **başka bir teklifin
 * teminatından** çeker. O teklif sonra ne doldurulabilir ne iptal edilebilir
 * (`INVALID_RELEASE`) ⇒ çıkmaz.
 *
 * ⇒ Durum geçişi artık **koşullu ve transaction'ın İLK yazısı**.
 */
import fs from 'fs';
import path from 'path';
import { Prisma } from '@prisma/client';
import prisma from '../../src/core/config/db';
import { cancelP2POffer } from '../../src/features/p2p/offer/offer.service';

const EK = Date.now().toString().slice(-8);
const SAHIP = `iptsah${EK}`;
const YABANCI = `iptyab${EK}`;

async function kullaniciKur(id: string, bakiye: number, rezerv: number) {
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.test`,
      provider: 'password',
      platform: 'IOS',
      identities: {},
      status: 'ACTIVE',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
  const core = await prisma.memoryCore.create({
    data: {
      userId: id,
      p1xBalance: new Prisma.Decimal(bakiye),
      p1xReserved: new Prisma.Decimal(rezerv),
    },
  });
  await prisma.memoryCorePoolBalance.create({
    data: {
      memoryCoreId: core.id,
      pool: 'MAIN',
      p1xBalance: new Prisma.Decimal(bakiye),
      p1xReserved: new Prisma.Decimal(rezerv),
    },
  });
}

async function kese(userId: string) {
  const core = await prisma.memoryCore.findUniqueOrThrow({ where: { userId } });
  const pb = await prisma.memoryCorePoolBalance.findFirstOrThrow({
    where: { memoryCoreId: core.id, pool: 'MAIN' },
  });
  return { bakiye: pb.p1xBalance.toNumber(), rezerv: pb.p1xReserved.toNumber() };
}

async function teklifYarat(kalan: number) {
  return prisma.p2POffer.create({
    data: {
      ownerId: SAHIP,
      baseAsset: 'PCS',
      quoteAsset: 'USD',
      flow: 'OFFCHAIN',
      unitPrice: new Prisma.Decimal(10),
      totalQty: new Prisma.Decimal(kalan),
      remainingQty: new Prisma.Decimal(kalan),
      status: 'OPEN',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any,
  });
}

beforeAll(async () => {
  // Sahibin rezervi BİLEREK bol: ikinci iade "yetersiz rezerv"e takılıp
  // kazara engellenmesin. Nöbet kusuru ölçmeli, ortamın şansını değil.
  await kullaniciKur(SAHIP, 0, 500);
  await kullaniciKur(YABANCI, 100, 0);
}, 60000);

afterAll(async () => {
  await prisma.p2POffer.deleteMany({ where: { ownerId: SAHIP } });
  for (const u of [SAHIP, YABANCI]) {
    const core = await prisma.memoryCore.findUnique({ where: { userId: u } });
    if (core) {
      await prisma.memoryCoreTransaction.deleteMany({ where: { memoryCoreId: core.id } });
      await prisma.memoryCorePoolBalance.deleteMany({ where: { memoryCoreId: core.id } });
      await prisma.memoryCore.deleteMany({ where: { id: core.id } });
    }
  }
  await prisma.user.deleteMany({ where: { id: { in: [SAHIP, YABANCI] } } });
  await prisma.$disconnect();
});

describe('§9a-3 · iptal sahiplenmesi', () => {
  it('🔴 VAKUM KORUMASI: tek iptal GERÇEKTEN iade ediyor', async () => {
    const t = await teklifYarat(10);
    const once = await kese(SAHIP);

    await cancelP2POffer(t.id, SAHIP);

    const sonra = await kese(SAHIP);
    expect(sonra.rezerv - once.rezerv).toBe(-10);
    expect(sonra.bakiye - once.bakiye).toBe(10);

    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });
    expect(g.status).toBe('CANCELLED');
    expect(g.remainingQty.toNumber()).toBe(0);
  }, 60000);

  it('🔴 ASIL İDDİA: İKİNCİ İPTAL İADE ETMEZ (idempotent)', async () => {
    // Eski hâlde ikinci çağrı da `OPEN` görüp yeniden iade ediyordu.
    const t = await teklifYarat(10);
    await cancelP2POffer(t.id, SAHIP);
    const arada = await kese(SAHIP);

    await expect(cancelP2POffer(t.id, SAHIP)).rejects.toThrow(/OFFER_NOT_FOUND/);

    // ⚠ İddia zamanlamaya değil SONUCA kurulu: para İKİNCİ kez kıpırdamamalı.
    expect(await kese(SAHIP)).toEqual(arada);
  }, 60000);

  it('🔴 EŞZAMANLI İKİ İPTAL — toplam iade TEK sefer', async () => {
    const t = await teklifYarat(6);
    const once = await kese(SAHIP);

    const sonuclar = await Promise.allSettled([
      cancelP2POffer(t.id, SAHIP),
      cancelP2POffer(t.id, SAHIP),
    ]);

    const sonra = await kese(SAHIP);
    expect(sonuclar.filter(r => r.status === 'fulfilled').length).toBe(1);
    // 6 birim BİR kez döner — 12 değil.
    expect(sonra.bakiye - once.bakiye).toBe(6);
    expect(once.rezerv - sonra.rezerv).toBe(6);
  }, 60000);

  it('🔴 YABANCI İPTAL EDEMEZ — 403, ve hiçbir para kıpırdamaz', async () => {
    const t = await teklifYarat(4);
    const once = await kese(SAHIP);

    await expect(cancelP2POffer(t.id, YABANCI)).rejects.toThrow(/FORBIDDEN/);

    expect(await kese(SAHIP)).toEqual(once);
    const g = await prisma.p2POffer.findUniqueOrThrow({ where: { id: t.id } });
    expect(g.status).toBe('OPEN'); // sahiplenme yabancıya YAZILMADI
  }, 60000);

  it('🔴 YAPISAL: durum geçişi İLK yazı ve KOŞULLU (davranış testinin kör noktası)', () => {
    /**
     * ⚠ §9a-2'nin dersi burada uygulanıyor: iki ayrı `$transaction` pratikte
     * serileşebilir, yani davranış testi yarış penceresine ULAŞMAYABİLİR
     * ([[feedback_mutasyon_yesil_kalirsa]] — 3. sebep). O yüzden aynı değişmez
     * bir de YAPISAL olarak çivileniyor: sahiplenme `updateMany` olmalı,
     * `status: 'OPEN'` koşulunu WHERE'de taşımalı ve `releaseFunds`tan ÖNCE
     * gelmeli. Çapa SEMBOL, satır numarası değil.
     */
    const kaynak = fs.readFileSync(
      path.join(__dirname, '../../src/features/p2p/offer/offer.service.ts'),
      'utf-8',
    );
    const bas = kaynak.indexOf('export const cancelP2POffer');
    expect(bas).toBeGreaterThan(-1);
    const govde = kaynak
      .slice(bas)
      .split('\n')
      .filter(l => !l.trim().startsWith('*') && !l.trim().startsWith('//'))
      .join('\n');

    const sahiplenmeIdx = govde.search(/updateMany\(\{[\s\S]*?status:\s*'OPEN'[\s\S]*?CANCELLED/);
    const releaseIdx = govde.indexOf('releaseFunds(');
    expect(sahiplenmeIdx).toBeGreaterThan(-1); // koşullu sahiplenme VAR
    expect(releaseIdx).toBeGreaterThan(-1); // vakum: iade çağrısı da VAR
    expect(sahiplenmeIdx).toBeLessThan(releaseIdx); // ve İADEDEN ÖNCE
  });
});
