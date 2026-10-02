/**
 * ITEM MİKTARI TAMSAYIDIR — [463]'ün İKİZİ (2026-08-22)
 *
 * ═══ KAPATILAN KUSUR ═════════════════════════════════════════════════════
 * `MemoryCore`'da P1X için kapatılan kusurun aynısı `UserItem.quantity`de
 * açıktı: kolon `Int`, ama ne TypeScript (`quantity: number`) ne Prisma
 * kesirli değeri reddediyordu.
 *
 * ÖLÇÜLDÜ (gerçek DB, bu dosyadan önce sonda ile):
 *     decrement: 0.5  → quantity 100 → **100**   ← item BEDAVAYA tüketildi
 *     set 10.5        → **10**
 *     increment: 2.7  → 100 → **102**
 * Üçünde de niyet ile saklanan AYRIŞIYOR ve hiçbiri hata vermiyor.
 *
 * ⚠ ULAŞILABİLİRLİK KODDAN DEĞİL VERİDEN: en açık yol `grantReward`
 * (`reward.service.ts`), imzası `rewards: any` — tip denetlemiyor,
 * SUSTURUYOR ([[feedback-cast-iddiadir]]). Beslediği JSON
 * `RewardCampaign.rewards` / `LeaderboardRewardTier.rewards` kolonlarından
 * geliyor; içerik DEPLOY'SUZ düzenleniyor. Bugün kesirli değer YOK (tarandı,
 * 0 isabet) — ama tek bir LiveOps düzeltmesi yeter. "Bugün veri temiz"
 * bir kapı değildir.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 * 1. 🔴 Kesirli tüketim REDDEDİLİR — sessizce "bedava" olamaz.
 * 2. 🔴 Kesirli ekleme REDDEDİLİR — ödül sessizce kısalamaz.
 * 3. 🔴 Ret, miktarı DEĞİŞTİRMEDEN olur (tx geri sarılır).
 * 4. Tamsayı yol regresyonsuz.
 * 5. Kod yolu: `grantReward` kesirli bir ödül JSON'uyla çağrıldığında da
 *    kapıya takılır — yani `any` boşluğu kapanır.
 */
import fs from 'fs';
import path from 'path';
import prisma from '../../src/core/config/db';
import {
  addUserItemByCode,
  consumeUserItemByCode,
} from '../../src/features/user/item/user.item.service';
import { grantReward } from '../../src/features/reward/reward.service';

let USER = '';
let ITEM_ID = '';
let ITEM_CODE = '';

beforeAll(async () => {
  const t = Date.now();
  ITEM_CODE = `QTY_${t}`;
  const item = await prisma.item.create({
    data: {
      name: `QtyGuard ${t}`,
      imageUrl: 'https://example.com/i.png',
      itemCode: ITEM_CODE,
      consumable: false,
      description: 'integer quantity guard fixture',
      status: 'ACTIVE',
    },
  });
  ITEM_ID = item.id;
  USER = `qg${t}`.slice(0, 20);
  await prisma.user.create({
    data: {
      id: USER,
      username: USER.toLowerCase(),
      email: `${USER.toLowerCase()}@cryptohighway.com`,
      name: USER,
      identities: { email: [`${USER.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  await prisma.userItem.create({ data: { userId: USER, itemId: ITEM_ID, level: 0, quantity: 100 } });
}, 60000);

afterAll(async () => {
  await prisma.$disconnect();
});

const miktar = async () =>
  (await prisma.userItem.findFirst({ where: { userId: USER, itemId: ITEM_ID, level: 0 } }))
    ?.quantity ?? -1;

describe('UserItem.quantity — tamsayı sözleşmesi', () => {
  it('🔴 VAKUM KORUMASI: fixture gerçekten kuruldu', async () => {
    expect(await miktar()).toBe(100);
    expect(ITEM_CODE).toMatch(/^QTY_\d+$/);
  });

  it('🔴 KESİRLİ TÜKETİM REDDEDİLİR — "bedavaya tüketim" imkânsız', async () => {
    await expect(
      prisma.$transaction(tx => consumeUserItemByCode(tx, USER, ITEM_CODE, 0.5)),
    ).rejects.toMatchObject({ statusCode: 400, code: 'ITEM_QUANTITY_NOT_INTEGER' });
    expect(await miktar()).toBe(100); // hiç dokunulmadı
  });

  it('🔴 KESİRLİ EKLEME REDDEDİLİR — ödül sessizce kısalamaz', async () => {
    await expect(
      prisma.$transaction(tx =>
        addUserItemByCode(tx, USER, ITEM_CODE, 2.7, 0, 'EARNED', 'UNKNOWN'),
      ),
    ).rejects.toMatchObject({ statusCode: 400, code: 'ITEM_QUANTITY_NOT_INTEGER' });
    expect(await miktar()).toBe(100);
  });

  it('🔴 `any` BOŞLUĞU KAPANDI: grantReward kesirli ödülde de takılır', async () => {
    // `grantReward(tx, userId, rewards: any)` — tip denetlemiyor. Kapı
    // fonksiyonun İÇİNDE değil, ITEM katmanında olduğu için yine de tutar.
    await expect(
      prisma.$transaction(tx =>
        grantReward(tx, USER, [{ type: 'ITEM', itemCode: ITEM_CODE, amount: 1.5 }]),
      ),
    ).rejects.toMatchObject({ code: 'ITEM_QUANTITY_NOT_INTEGER' });
    expect(await miktar()).toBe(100);
  });

  it('TAMSAYI YOL REGRESYONSUZ: 3 tüket, 5 ekle', async () => {
    // ⚠ KENDİ ZEMİNİNİ KURAR. Önce kalıntıya güveniyordu: kapı sökülünce
    // yukarıdaki kesirli testler miktarı GERÇEKTEN değiştiriyor ve bu test
    // de yan hasar olarak kırılıyordu. Yan hasarla kırılan test, hangi
    // mutasyonun neyi kanıtladığını BULANDIRIR — her testin sinyali kendi
    // kuralına ait olmalı.
    await prisma.userItem.updateMany({
      where: { userId: USER, itemId: ITEM_ID, level: 0 },
      data: { quantity: 100 },
    });
    await prisma.$transaction(tx => consumeUserItemByCode(tx, USER, ITEM_CODE, 3));
    expect(await miktar()).toBe(97);
    await prisma.$transaction(tx =>
      addUserItemByCode(tx, USER, ITEM_CODE, 5, 0, 'EARNED', 'UNKNOWN'),
    );
    expect(await miktar()).toBe(102);
    // fixture'ı geri al (sonraki testler için deterministik)
    await prisma.userItem.updateMany({
      where: { userId: USER, itemId: ITEM_ID, level: 0 },
      data: { quantity: 100 },
    });
  });

  it('🔴 SEED\'DE KESİRLİ ÖDÜL TUTARI DOĞMAZ (kaynağa da cırcır)', () => {
    // Kapı çalışma zamanında tutar; bu kural kesirli değerin depoya
    // GİRMESİNİ engeller — yoksa kusur ancak oyuncu ödülü alırken patlar.
    // ⚠ DB'deki JSON'u çivileyemez (deploy'suz değişir); orayı çalışma-zamanı
    // kapısı korur. Burası yalnız REPO'daki tohumu çiviler.
    const kokler = [path.join(process.cwd(), 'prisma'), path.join(process.cwd(), 'src')];
    const desen = /"(amount|quantity|gold)"\s*:\s*\d+\.\d+/g;
    const bulunan: string[] = [];
    let taranan = 0;

    const gez = (dizin: string) => {
      for (const ad of fs.readdirSync(dizin)) {
        const tam = path.join(dizin, ad);
        const st = fs.statSync(tam);
        if (st.isDirectory()) {
          if (ad === 'node_modules' || ad === 'migrations') continue;
          gez(tam);
        } else if (ad.endsWith('.json') || ad.endsWith('.ts')) {
          taranan++;
          const g = fs.readFileSync(tam, 'utf-8');
          for (const m of g.matchAll(desen)) {
            bulunan.push(`${path.relative(process.cwd(), tam)} → ${m[0]}`);
          }
        }
      }
    };
    for (const k of kokler) if (fs.existsSync(k)) gez(k);

    // 🔴 VAKUM: hiç dosya taranmadıysa "temiz" YALANDIR.
    expect(taranan).toBeGreaterThan(50);
    // Ve dedektörün gerçekten gördüğünü kanıtla:
    expect('{"amount": 2.5}'.match(desen)).not.toBeNull();

    expect(bulunan).toEqual([]);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
/**
 * STORE GİRDİLERİ — aynı sürüklenmenin üçüncü kovası (2026-08-22)
 *
 * İkiz taraması `store.item.schema.ts`te İKİ sessiz kusur buldu:
 *   · `quantity: z.number().min(1)` — `.int()` YOKTU; `StoreItem.quantity` Int.
 *     Oyuncu 1,5 adet ilan verebiliyordu ve Prisma sessizce yuvarlıyordu.
 *   · `price`/`bid` yalnız "pozitif sayı" istiyordu; ama store parası P1X ve
 *     P1X bakiyesi `numeric(36,0)`. 10,5 P1X'lik bir ilan ya sessizce yuvarlanır
 *     ya da MemoryCore kapısına takılıp SATILAMAZ hâle gelir — ikincisi ÇIKMAZ.
 */
describe('Store girdileri — tamsayı sözleşmesi', () => {
  const { createStoreItemRequestSchema, bidStoreItemRequestSchema } =
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    require('../../src/features/store/item/store.item.schema');

  const govde = (yama: Record<string, unknown>) => ({
    body: { userItemId: 'ui1', price: '10', quantity: 1, ...yama },
  });

  it('🔴 VAKUM KORUMASI: geçerli gövde GERÇEKTEN geçiyor', () => {
    expect(createStoreItemRequestSchema.safeParse(govde({})).success).toBe(true);
  });

  it('🔴 KESİRLİ ADET REDDEDİLİR — Int kolona sessizce yuvarlanamaz', () => {
    const r = createStoreItemRequestSchema.safeParse(govde({ quantity: 1.5 }));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(/whole number/i);
  });

  it('🔴 KESİRLİ FİYAT REDDEDİLİR — 10,5 P1X temsil edilemez (satılamaz ilan)', () => {
    const r = createStoreItemRequestSchema.safeParse(govde({ price: '10.5' }));
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(/whole number of virtual cents/i);
  });

  it('🔴 KESİRLİ TEKLİF REDDEDİLİR', () => {
    const r = bidStoreItemRequestSchema.safeParse({
      params: { id: 'abc' },
      body: { bid: '7.25' },
    });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toMatch(/whole number of virtual cents/i);
  });

  it('TAMSAYI GİRDİ REGRESYONSUZ: fiyat 10, adet 3, teklif 7', () => {
    expect(createStoreItemRequestSchema.safeParse(govde({ price: '10', quantity: 3 })).success).toBe(true);
    expect(
      bidStoreItemRequestSchema.safeParse({ params: { id: 'abc' }, body: { bid: '7' } }).success,
    ).toBe(true);
  });

  it('POZİTİFLİK KURALI KORUNDU (eski davranış kaybolmadı)', () => {
    expect(createStoreItemRequestSchema.safeParse(govde({ price: '0' })).success).toBe(false);
    expect(createStoreItemRequestSchema.safeParse(govde({ quantity: 0 })).success).toBe(false);
  });
});
