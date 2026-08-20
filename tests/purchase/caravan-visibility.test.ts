/**
 * GÖRÜNÜRLÜK ↔ ÖDEME ASİMETRİSİ (2026-08-20).
 *
 * ═══ KUSUR ═══════════════════════════════════════════════════════════════
 * Kalkan (`storefront-guard` C1.1) caravan kalemini ÜÇ sebeple "satılamaz"
 * sayıyordu — ama LİSTELEME ucu yalnız TAKVİME bakıyordu. Kalem vitrinde
 * duruyor, oyuncu dokunuyor, ödeme kapısı reddediyor: **ölü buton.**
 *
 * En sinsi vakası: `storeProduct` ACTIVE ama `item` (TESLİM EDİLECEK ŞEY)
 * değil. Ürün kapısı (`isProductBlocked`) bunu göremez, çünkü ürün gayet
 * satılabilir; eksik olan teslim edilecek şeyin kendisi.
 *
 * ═══ 🔴 VE BU TESTİN ASIL İŞİ BİR REGRESYONU ÖNLEMEK ════════════════════
 * Süzgeci ilk yazışımda ortak `buildActiveWhere`e koymuştum. O fonksiyon
 * yalnız listeleme tarafından KULLANILMIYOR — `getCaravanItem` (tekil arama)
 * SATIN ALMA yolunda da çağrılıyor. Süzgeç oraya konsaydı, teslim edilemez
 * kalem için **404** fırlardı; oysa ödeme kapısı bilerek **410** döndürüyor:
 *   *"410 BİLEREK (409 DEĞİL): istemci 409'u 'zaten işlendi' sayıp
 *    transaction'ı finish ediyor — 410'da işlem kuyrukta YAŞAR, katalog
 *    düzelince aynı kuyruk teslimi tamamlar."*
 * 404 o sözleşmeyi bozar ve istemciye işlemi ATTIRIR. Bu yüzden ayrım:
 * **arama PERMİSİF kalır, LİSTE süzülür** — ve aşağıdaki test onu çiviler.
 */
import prisma from '../../src/core/config/db';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';
import { getActiveCaravanItems, getCaravanItem } from '../../src/features/caravan/item/caravan.item.service';

const EK = 'cvis';
const olusturulan: { caravanItems: string[]; items: string[]; products: string[] } = {
  caravanItems: [],
  items: [],
  products: [],
};

const asUser = <T>(fn: () => Promise<T>) =>
  setSecureContext({ userId: `${EK}-u`, roles: ['USER'], permissions: [] } as never, fn);

async function urunYarat(sfx: string, status: 'ACTIVE' | 'INACTIVE') {
  const p = await prisma.storeProduct.create({
    data: {
      appleProductId: `test.${EK}.${sfx}`,
      googleProductId: `test.g.${EK}.${sfx}`,
      productType: 'CONSUMABLE',
      status,
      priceTier: 'tier_1',
      defaultPrice: 0.99,
    } as any,
  });
  olusturulan.products.push(p.id);
  return p;
}

async function itemYarat(sfx: string, status: 'ACTIVE' | 'INACTIVE') {
  const i = await prisma.item.create({
    data: {
      itemCode: `${EK.toUpperCase()}_${sfx}`,
      name: `${EK} ${sfx}`,
      imageUrl: 'https://example.invalid/i.png',
      description: 'test',
      status,
    } as any,
  });
  olusturulan.items.push(i.id);
  return i;
}

async function caravanYarat(sfx: string, urunStatus: 'ACTIVE' | 'INACTIVE', itemStatus: 'ACTIVE' | 'INACTIVE') {
  const [p, i] = await Promise.all([urunYarat(sfx, urunStatus), itemYarat(sfx, itemStatus)]);
  const now = new Date();
  const c = await prisma.caravanItem.create({
    data: {
      storeProductId: p.id,
      itemId: i.id,
      status: 'ACTIVE',
      startsAt: new Date(+now - 3_600_000),
      endsAt: new Date(+now + 30 * 24 * 3_600_000),
    } as any,
  });
  olusturulan.caravanItems.push(c.id);
  return c;
}

let saglam: { id: string } | null = null;
let oluItem: { id: string } | null = null;
let oluUrun: { id: string } | null = null;

beforeAll(async () => {
  await resetDatabase();
  saglam = await caravanYarat('saglam', 'ACTIVE', 'ACTIVE');
  // 🔴 En sinsi vaka: ürün SATILABİLİR, teslim edilecek item DEĞİL.
  oluItem = await caravanYarat('oluitem', 'ACTIVE', 'INACTIVE');
  oluUrun = await caravanYarat('oluurun', 'INACTIVE', 'ACTIVE');
}, 120000);

afterAll(async () => {
  await prisma.caravanItem.deleteMany({ where: { id: { in: olusturulan.caravanItems } } });
  await prisma.item.deleteMany({ where: { id: { in: olusturulan.items } } });
  await prisma.storeProduct.deleteMany({ where: { id: { in: olusturulan.products } } });
  await prisma.$disconnect();
});

const listele = () =>
  asUser(() => getActiveCaravanItems({ query: {} } as never)).then((r: any) =>
    (r?.data ?? r?.items ?? r ?? []).map((x: any) => x.id),
  );

describe('Caravan görünürlüğü — teslim edilemeyen kalem listelenmez', () => {
  it('🔴 VAKUM KORUMASI: kurulum oldu ve SAĞLAM kalem GERÇEKTEN listeleniyor', async () => {
    // Bu olmadan "listelenmiyor" testleri, liste HER ZAMAN boş dönse de
    // yeşil kalırdı — bu deponun `all([])` tuzağının birebir ikizi.
    const ids = await listele();
    expect(ids).toContain(saglam!.id);
  });

  it('🔴 ÜRÜN ACTIVE ama TESLİM EDİLECEK ITEM değil → LİSTELENMEZ', async () => {
    // `isProductBlocked` bu vakayı göremez: ürün gayet satılabilir.
    expect(await listele()).not.toContain(oluItem!.id);
  });

  it('ÜRÜN aktif değil → LİSTELENMEZ', async () => {
    expect(await listele()).not.toContain(oluUrun!.id);
  });

  it('🔴 ARAMA PERMİSİF KALIR — teslim edilemez kalem 404 DEĞİL, bulunur', async () => {
    // Bu, süzgeci ortak `buildActiveWhere`e koymanın üreteceği regresyonun
    // çivisi. Arama 404 atarsa ödeme kapısının 410 sözleşmesi ölür ve
    // istemci transaction'ı ATAR.
    const bulunan = await asUser(() => getCaravanItem(oluItem!.id));
    expect(bulunan).toBeTruthy();
    expect((bulunan as any).id).toBe(oluItem!.id);
  });
});
