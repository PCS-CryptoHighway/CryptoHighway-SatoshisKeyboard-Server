/**
 * ABONELİK PLANI YETKİ SIZINTISI — "VIP Lifetime" SUPER_ADMIN atıyordu.
 *
 * ═══ KUSUR (2026-08-22, prod ölçümüyle bulundu) ═════════════════════════
 * `src/seed/start.ts` VIP Lifetime satırını `roleSeedId: 'role-user'` +
 * `tierLevel: 99` ile tanımlıyor ve hemen üstündeki yorum riski AÇIKÇA
 * yazıyor:
 *
 *   "GÜVENLİK (audit HIGH): subscription planı ASLA SUPER_ADMIN atamamalı —
 *    satın alma/grant ile yetki yükseltme riski (refund/expiry sonrası admin
 *    kalma, veya bir store product'a yanlışlıkla linklenirse satın alınabilir
 *    admin)."
 *
 * 🔴 AMA KARAR VERİYE HİÇ ULAŞMAMIŞTI. Prod'a soruldu:
 *   "VIP Lifetime" → rol **SUPER_ADMIN** · tierLevel **2**
 *
 * Sebep seed'in onarım dalıydı: mevcut satır bulununca YALNIZ `storeProductId`
 * yaması yapılıp `continue` ediliyordu; `roleToAssignId` ve `tierLevel` bir kez
 * yanlış yazıldıysa bir daha ASLA düzelmiyordu. VIP Lifetime'ın SKU'su null
 * olduğu için o tek yama da hiç çalışmıyordu — satır sonsuza kadar sapmış.
 *
 * ⚠ NEDEN TAM ŞİMDİ ÖNEMLİ: bugün o planı kimse taşımıyor (0 abonelik,
 * 0 SUPER_ADMIN kullanıcı) — yani ulaşılamaz bir yolun arkasındaydı. Ama
 * Reader §11'de **"VIP Lifetime KAZANILIR"** kararını verdi. O kapı açıldığı
 * an ödülü kazanan oyuncuya **admin yetkisi** geçerdi. Kusur, tam açılmak
 * üzereyken yakalandı.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ═════════════════════════════════════════════════
 * 1. 🔴 Hiçbir `SubscriptionPlan` adında ADMIN/SUPER geçen bir rol atamaz.
 *    Ne seed tanımında, ne veritabanında.
 * 2. 🔴 Seed, mevcut satırın rol/tier SAPMASINI onarır — "storeProductId
 *    boşsa yama at" dalı yetmez.
 * 3. 🔴 Kural VERİYE karşı da ölçülür, yalnız koda karşı değil. Bu kusurun
 *    tamamı "kod doğru, veri yanlış" biçimindeydi ve kod-only bir test onu
 *    GÖREMEZDİ.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { seed } from '../seed/seed.start';
import {
  seedSubscriptionPlans,
  seedGames,
  seedCategories,
  seedItems,
  seedMasterItems,
} from '../../src/seed/start';
import fs from 'fs';
import path from 'path';

const SEED = path.join(__dirname, '../../src/seed/start.ts');
/**
 * 🔴 PLAN TANIMLARI ARTIK BURADA (2026-08-25) — ve bu bir REGRESYONDAN öğrenildi.
 * `SUBSCRIPTION_PLAN_SEEDS` `start.ts`ten TEK KAYNAK olarak çıkarıldı
 * (`storefront-guard` C1.10 aynı sabiti okusun diye). Bu test hâlâ `start.ts`e
 * bakıyordu ve `roleSeedId` TANIMLARINI bulamıyordu.
 * ⚠ VE İLK VAKUM KAPISI YANLIŞ RAHATLIK VERDİ: `expect(src).toContain('roleSeedId')`
 * GEÇTİ, çünkü `start.ts:1041`de `plan.roleSeedId` diye bir ERİŞİM duruyor —
 * bir tanım değil. Kelimenin varlığı, tanımın varlığı değildir. Kapı artık
 * TANIM sayıyor ([[feedback_yokluk_iddiasi]]).
 */
const PLANLAR = path.join(__dirname, '../../src/seed/subscription-plans.ts');
const YETKILI = /ADMIN|SUPER/i;

describe('abonelik planı yetki sızıntısı', () => {
  // Veritabanı iddiası SEED'Lİ bir zemin ister. İlk koşuda plan tablosu boştu
  // ve vakum koruması bunu doğru yakaladı ("ihlal yok" yalanını engelledi) —
  // zemini kurmak testin işi, korumayı gevşetmek değil.
  beforeAll(async () => {
    await resetDatabase();
    // ⚠ TAM SEED ŞART. İlk yazımda yalnız `seed()` + `seedSubscriptionPlans()`
    // çağrılmıştı; `resetDatabase()` veritabanını boşaltıyor ama zemin yarım
    // kuruluyordu ve AYNI KOŞUDAKİ diğer 47 süit seed'li tablo bekleyip
    // düşüyordu. Süit 1678 → 1112'ye indi ve "0 kırmızı" göründü — deploy
    // kapısı bunu yakaladı: *"'0 kırmızı' burada kanıt değildir."*
    // Kanonik desen `grant-race.test.ts`ten alındı.
    await seed();
    await seedGames();
    await seedCategories();
    await seedItems();
    await seedMasterItems();
    await seedSubscriptionPlans(); // asıl ölçülen tablo
  }, 180000);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('🔴 VAKUM KORUMASI: seed dosyası okunuyor ve plan tanımlarını içeriyor', () => {
    const src = fs.readFileSync(SEED, 'utf-8');
    const planSrc = fs.readFileSync(PLANLAR, 'utf-8');
    expect(src).toContain('seedSubscriptionPlans');
    expect(planSrc).toContain('VIP Lifetime');
    // Yetkili rol adı seed'de HİÇ geçmiyorsa aşağıdaki tarama da yalancı olurdu.
    // TANIM sayılır, kelime değil: `plan.roleSeedId` bir erişimdir, tanım değil.
    expect([...planSrc.matchAll(/roleSeedId:\s*'/g)].length).toBeGreaterThanOrEqual(4);
  });

  it('🔴 SEED TANIMI: hiçbir plan yetkili rol atamıyor', () => {
    const planSrc = fs.readFileSync(PLANLAR, 'utf-8');
    const roller = [...planSrc.matchAll(/roleSeedId:\s*'([^']+)'/g)].map(m => m[1]);
    // VAKUM: desen tutmadıysa liste boş kalır ve "ihlal yok" yalanı doğar.
    expect(roller.length).toBeGreaterThanOrEqual(4);
    for (const r of roller) expect(r).not.toMatch(YETKILI);
  });

  it('🔴 VERİTABANI: hiçbir plan yetkili rol atamıyor (kod-only test bunu GÖREMEZ)', async () => {
    const planlar = await prisma.subscriptionPlan.findMany({
      include: { roleToAssign: { select: { name: true } } },
    });
    // VAKUM: tablo boşsa "ihlal yok" iyi haber DEĞİLDİR.
    expect(planlar.length).toBeGreaterThan(0);

    const sizinti = planlar.filter(p => YETKILI.test(p.roleToAssign?.name ?? ''));
    expect(
      sizinti.map(p => `${p.name} → ${p.roleToAssign?.name}`),
    ).toEqual([]);
  }, 60000);

  it('🔴 SEED ONARIM DALI rol/tier sapmasını gerçekten yazıyor', () => {
    // Kusurun kökü buydu: onarım YALNIZ storeProductId'ye bakıyordu.
    // Sembolle çapalanır ([[feedback-satir-referansi-curur]]).
    const src = fs.readFileSync(SEED, 'utf-8');
    expect(src).toMatch(/existingById\.roleToAssignId !== roleToAssignId/);
    expect(src).toMatch(/existingByName\.roleToAssignId !== roleToAssignId/); // ikiz dal
    expect(src).toMatch(/existingById\.tierLevel !== plan\.tierLevel/);
  });
});
