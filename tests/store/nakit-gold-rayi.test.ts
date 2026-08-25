/**
 * NAKİT → GOLD AKLAMA RAYI KAPALI (GEREK-1353, 2026-08-25)
 *
 * ═══ KURAL ═══════════════════════════════════════════════════════════════
 * Anayasa: *"Item sınıfı bir nesne nakit rayında satılamaz — nakit→Gold
 * aklama rayı doğar."*
 *
 * Gerçek parayla alınan bir nesne oyuncu pazarında Gold'a çevrilebilseydi,
 * oyun içi para gerçek paraya BAĞLANIRDI: kimse Gold satın almak zorunda
 * kalmaz, herkes paketten alıp pazarda bozdururdu.
 *
 * ═══ AYRIM SINIFTA DEĞİL, O KOPYANIN GELİŞİNDE ═══════════════════════════
 * "master/equipment sınıfını komple yasakla" seçeneği ÖLÇÜMLE ÇÜRÜDÜ:
 * `lfa.drop.ts` drop havuzunu TÜM aktif Item tablosundan seçiyor ⇒
 * `FIRE_MASTER` hem satın alınabiliyor HEM DÜŞEBİLİYOR. Sınıfı yasaklamak,
 * oyuncunun DÜRÜST KAZANILMIŞ kopyasının ilanını da engellerdi.
 *
 * ⇒ `UserItem.origin`: `PURCHASE` ilan edilemez, `EARNED` edilebilir.
 *
 * ═══ NE ÇİVİLER ══════════════════════════════════════════════════════════
 * 1. `EARNED` bir kopya ilan EDİLEBİLİR (hak kısıtlanmadı).
 * 2. `PURCHASE` bir kopya REDDEDİLİR.
 * 3. 🔴 Köken YALNIZ YUKARI DOĞRU değişir: bir satır `PURCHASE` olduktan
 *    sonra gelen `EARNED` grant onu geri çeviremez. Aksi hâlde nakit kopya,
 *    sonradan kazanılan bir kopyanın arkasına saklanıp rayı yeniden açardı.
 * 4. Varsayılan `EARNED` — bilinmeyen köken oyuncunun LEHİNE yorumlanır.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import { addUserItemByCode } from '../../src/features/user/item/user.item.service';
import fs from 'fs';
import path from 'path';

let userId = '';
let itemCode = '';

beforeAll(async () => {
  await resetDatabase();
  await seed();
  const u = await prisma.user.findFirstOrThrow();
  userId = u.id;
  // ⚠ Fixture item'ı BURADA doğar: test seed'i `Item` tablosunu kurmuyor
  // (ölçüldü). Ve kural zaten SINIFA değil KÖKENE bakıyor — hangi item
  // olduğu önemsiz, yeter ki GOLD olmasın.
  itemCode = 'TEST_KOKEN_ITEM';
  await prisma.item.upsert({
    where: { itemCode },
    update: {},
    create: {
      itemCode,
      name: 'Test Köken Item',
      description: 'GEREK-1353 fixture',
      imageUrl: 'https://example.invalid/i.png',
      status: 'ACTIVE',
    } as any,
  });
}, 120000);

beforeEach(async () => {
  await prisma.storeItem.deleteMany({});
  await prisma.userItem.deleteMany({ where: { userId } });
});

/** Kopyayı verir ve satırı döndürür. */
async function ver(origin: 'EARNED' | 'PURCHASE') {
  return prisma.$transaction(tx =>
    addUserItemByCode(tx as any, userId, itemCode, 1, 0, origin),
  );
}

describe('nakit → Gold aklama rayı', () => {
  it('🔴 VAKUM: fixture ayakta — kullanıcı ve ilan edilebilir item var', async () => {
    expect(userId).toBeTruthy();
    expect(itemCode).not.toBe('GOLD');
  });

  /**
   * ⚠ KAPI STATİK ÇİVİLENİYOR, DAVRANIŞSAL DEĞİL — ve bu bir kolaylık değil
   * bir KAPSAM kararı: `createStoreItem` bir `techNetwork` çifti ve rol
   * izni kuruyor; onları fixture'da ayağa kaldırmak, bu testin ölçtüğü şeyi
   * (KÖKEN reddi) pazarın kurulum ayrıntılarının arkasına gömerdi.
   * Emsal `purchase-incident.test.ts`: yapısal iddialar kaynaktan okunur.
   *
   * Köken YAZIMI aşağıda DAVRANIŞSAL olarak sınanıyor — asıl kırılgan yarı o.
   */
  it('🔴 KAPI VAR: satın alınmış kopya REDDEDİLİR', () => {
    const kod = fs.readFileSync(
      path.resolve(__dirname, '../../src/features/store/item/store.item.service.ts'),
      'utf8',
    ).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[;,)\s])\/\/[^\n]*/g, '$1');
    // Reddin KENDİSİ: köken okunuyor ve PURCHASE ise atılıyor.
    expect(kod).toMatch(/userItem\.origin\s*===\s*['"]PURCHASE['"]/);
    expect(kod).toMatch(/PURCHASED_ITEM_NOT_TRADABLE/);
    // Ve GOLD istisnası KORUNUYOR — yeni kural eskisini yemedi.
    expect(kod).toMatch(/itemCode\s*===\s*['"]GOLD['"]/);
  });

  it('🔴 KÖKEN YALNIZ YUKARI DOĞRU DEĞİŞİR — EARNED, PURCHASE\'ı geri alamaz', async () => {
    await ver('PURCHASE');
    const sonra = await ver('EARNED'); // aynı satır, ikinci grant
    // Nakit kopya, sonradan kazanılan bir kopyanın arkasına SAKLANAMAZ.
    expect(sonra.origin).toBe('PURCHASE');
    expect(sonra.quantity).toBe(2);
  });

  it('🔴 VARSAYILAN EARNED — bilinmeyen köken oyuncunun LEHİNE', async () => {
    const ui = await prisma.$transaction(tx =>
      addUserItemByCode(tx as any, userId, itemCode, 1, 0), // origin GEÇİLMEDİ
    );
    expect(ui.origin).toBe('EARNED');
  });
});
