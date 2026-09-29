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
import { addItemToUser } from '../../src/features/item/item.service';
import { PARA_BIRIMI_ITEM_KODLARI } from '../../src/features/sk-cekirdek/para.rules';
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
    addUserItemByCode(
      tx as any, userId, itemCode, 1, 0, origin,
      origin === 'PURCHASE' ? 'PURCHASED_CASH' : 'UNKNOWN',
    ),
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
    // Ve GOLD istisnası KORUNUYOR — yeni kural eskisini yemedi. M2 · S2-e:
    // kapı artık tek listeden sorar (`para.rules` PARA_BIRIMI_ITEM_KODLARI:
    // GOLD · H2O); GOLD o listede olmak ZORUNDA.
    expect(kod).toMatch(/paraBirimiMi\(userItem\.item\?\.itemCode\)/);
    expect(PARA_BIRIMI_ITEM_KODLARI).toContain('GOLD');
  });

  it('🔴 KÖKEN YALNIZ YUKARI DOĞRU DEĞİŞİR — EARNED, PURCHASE\'ı geri alamaz', async () => {
    await ver('PURCHASE');
    const sonra = await ver('EARNED'); // aynı satır, ikinci grant
    // Nakit kopya, sonradan kazanılan bir kopyanın arkasına SAKLANAMAZ.
    expect(sonra.origin).toBe('PURCHASE');
    expect(sonra.quantity).toBe(2);
  });

  /**
   * 🔴 BU TEST BİR PROD KUSURUNDAN DOĞDU (2026-08-26).
   *
   * Migration ve backfill scripti *"`UserItem` kullanıcı+item için TEK
   * satırdır"* diye YAZILI bir sınır taşıyordu. Yanlıştı: şemanın anahtarı
   * `(userId, itemId, LEVEL)`. Geriye dönük köken yazımı bu yüzden seviyeye
   * bakmadan yazdı — "4 satır" dedi, **7 satır** değiştirdi ve oyuncunun
   * forge emeğiyle yükselttiği üç kopya da `PURCHASE` damgası yedi.
   * (Aynı gün iade edildi; script seviyeye kadar daraltıldı.)
   *
   * Ders, bu deponun kayıtlı ailesinden: **anahtarın KAPSAMI, korunması
   * gereken şeyin kapsamıyla aynı olmalı** ([[feedback_idempotency_kapsami]]:
   * *"anahtar SATIR başınayken korunması gereken KULLANICI başınaysa, tekrar-
   * güvenli kod aynı ayda iki kez öder"* — burada tersi yönde aynı hata).
   *
   * ⇒ Anahtar değişirse §4h'nin kapsamı SESSİZCE değişir. Bu test onu
   *   çiviliyor: şema anahtarı `level` içermeyi bırakırsa kırılır.
   */
  it('🔴 ŞEMA ANAHTARI SEVİYEYİ İÇERİR — köken (user,item,LEVEL) başınadır', () => {
    const sema = fs.readFileSync(
      path.resolve(__dirname, '../../prisma/schema.prisma'),
      'utf8',
    );
    const bas = sema.indexOf('model UserItem {');
    expect(bas).toBeGreaterThan(-1);
    const govde = sema.slice(bas, sema.indexOf('\n}', bas));
    // Anahtar üçlü olmalı — `level` düşerse nakit kopya, oyuncunun DÖVDÜĞÜ
    // kopyayla aynı satıra düşer ve hak kısıtlaması kanıtın ötesine taşar.
    expect(govde).toMatch(/@@unique\(\[\s*userId\s*,\s*itemId\s*,\s*level\s*\]/);
    // Ve `origin` hâlâ satır başına — köken bir SATIR niteliğidir.
    expect(govde).toMatch(/\borigin\s+String\s+@default\("EARNED"\)/);
  });

  // ⚠ BU TEST DEĞİŞTİ (2026-09-07) ve sebebi yazılıdır: eskiden
  // "VARSAYILAN EARNED — bilinmeyen köken oyuncunun LEHİNE" diyor ve
  // `origin` GEÇMEDEN çağırıyordu. O varsayılan aynı gün KALDIRILDI (örtük
  // köken bir karar değil bir unutmadır) — yani test artık DERLENMİYORDU,
  // ve derlenmeyen bir test `Tests: 0` olarak SESSİZCE kaybolurdu
  // ([[feedback_vakum_basari]]). Yerine ŞEMA varsayılanının hâlâ ayakta
  // olduğu sınanır: servis katmanında varsayılan YOK (derleyici kapıdır),
  // veritabanı katmanında VAR (servisi atlayan yazımlar için ağ).
  it('🔴 ŞEMA VARSAYILANI AYAKTA — servisi atlayan yazım da köken taşır', async () => {
    const item = await prisma.item.findFirst({ where: { itemCode } });
    const ham = await prisma.userItem.create({
      data: { userId, itemId: item!.id, level: 7, quantity: 1 },
    });
    // Servis atlandı, `origin` HİÇ verilmedi → şema ağı yakalar.
    expect(ham.origin).toBe('EARNED');
    // Ve kazanım izi UYDURULMAZ: bilinmeyen satır rozet basmaz.
    expect(ham.acquisition).toBe('UNKNOWN');
    await prisma.userItem.delete({ where: { id: ham.id } });
  });

  it('🔴 CANLI RAY — `addItemToUser` nakit kopyayı `PURCHASE` damgalar', async () => {
    // 2026-09-07: bu kapı AÇIKTI. `PurchaseType.ITEM` (gerçek para) bu
    // fonksiyondan geçiyor ve fonksiyon kökeni HİÇ yazmıyordu → satır
    // `EARNED` doğuyor, `createStoreItem`in `origin === 'PURCHASE'`
    // kapısından serbestçe geçiyordu. Sabahki düzeltme yalnız
    // `addUserItemByCode`i kapatmıştı — 16 yazma yolundan BİRİ.
    const item = await prisma.item.findFirst({ where: { itemCode } });
    const ui = await addItemToUser(prisma, userId, item!.id, 3, 'PURCHASE', 'PURCHASED_CASH');
    expect(ui.origin).toBe('PURCHASE');
    expect(ui.acquisition).toBe('PURCHASED_CASH');
    await prisma.userItem.delete({ where: { id: ui.id } });
  });
});
