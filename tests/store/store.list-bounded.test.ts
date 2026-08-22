import prisma from '../../src/core/config/db';
import { listStoreItem } from '../../src/features/store/item/store.item.service';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * ═══ SESSİZ ÖLÇEK DUVARI NÖBETİ — `listStoreItem` ════════════════════════
 *
 * NEDEN VAR: vitrin listesi TÜM açık SELL defterini RAM'e çekiyordu.
 *
 *     const deployments = await prisma.marketDeployment.findMany({
 *       where: { side:'SELL', status:{in:[OPEN,PARTIAL]}, remainingQty:{gt:0} },
 *       include: { user: true, techNetwork: { include: { baseItem: true } } },
 *       orderBy: [{ price:'asc' }, { createdAt:'asc' }],
 *     });                                   // ← ne take, ne skip, ne cursor
 *
 * `take = 100` sorguya değil, JS toplamasından SONRAYA uygulanıyordu
 * (`aggregated.slice(0, take)`). Kaç emir varsa hepsi ağdan geçiyor, her biri
 * TAM `User` + TAM `Item` satırı taşıyor, hepsi Node belleğinde diziye
 * açılıyordu. Bellek defterle DOĞRUSAL büyür — ve bu büyüme HİÇBİR hata
 * üretmez, yalnızca yavaşlar.
 *
 * Kodun kendi yorumu bunu itiraf ediyordu ("bu sorgu TÜM açık emirleri
 * çeker") ve tek savunması bir `logger.warn`dı. Uyarı düzeltme değildir
 * [[feedback-solve-dont-diagnose]].
 *
 * ═══ ÇAPA SENTETİKTİR ════════════════════════════════════════════════════
 * Nöbet "bugün 125 satır var" gibi BUGÜNÜN DURUMUNA çapalanmaz — öyle olsa
 * defter büyüdüğünde nöbet düzeltmeyi değil GERÇEĞİ cezalandırırdı. Bunun
 * yerine ŞİŞMAN bir defter kurar (tek item'a `KALIN_EMIR` adet açık emir) ve
 * şunu ölçer: Node'a kaç SATIR geldi?
 *   · sınırsız kodda  → defter kadar (KALIN_EMIR + dolgu)
 *   · sınırlı kodda   → farklı item sayısı kadar, tavanla kesilmiş
 *
 * ⚠ VAKUM KORUMASI üç katmanlı — çünkü "0 satır çekildi" mükemmel bir sonuç
 * gibi görünür:
 *   1. Defterin GERÇEKTEN şişman olduğu ayrıca ölçülür (seed sessizce
 *      başarısız olsaydı sınır iddiası bedavaya geçerdi).
 *   2. Sayaç en az bir kez KIMILDAMALIDIR (sarma tutunmadıysa nöbet kördür).
 *   3. Liste GERÇEKTEN veri döndürmeli ve toplam adet DOĞRU olmalı — belleği
 *      "veriyi sessizce atarak" küçülten bir çözüm buradan geçemez.
 */

const SATICI = 'listbounded-seller00';
const ALICI = 'listbounded-buyer000';

/** Tek item'a yığılan açık emir sayısı — ÖLÇEK ÇAPASI. */
const KALIN_EMIR = 300;
/** Kalın item dışındaki farklı item sayısı. */
const DOLGU_ITEM = 3;
/** Servis içindeki tavan (store.item.service `take`). */
const TAVAN = 100;

const KALIN_ITEM_CODE = 'LISTBOUNDED_KALIN';
/** Kalın item'daki EN UCUZ fiyat — temsilci satır bunu göstermeli. */
const EN_UCUZ = 10;

/** Node'a çekilen satır sayısı — mekanizmadan BAĞIMSIZ ölçüm. */
let cekilenSatir = 0;
let sayacKimildadi = false;
const geriAl: Array<() => void> = [];

/**
 * Hem ham sorgu hem Prisma `findMany` sarılır: nöbet "hangi API kullanıldı"
 * sorusuna değil, "kaç satır belleğe geldi" sorusuna bakar. Böylece sınırsız
 * hâle GERİ DÖNÜŞ hangi yolla olursa olsun yakalanır.
 */
function sar<T extends object, K extends keyof T>(hedef: T, ad: K) {
  const orijinal = hedef[ad] as unknown as (...args: unknown[]) => Promise<unknown>;
  const sarilmis = async function (this: unknown, ...args: unknown[]) {
    const sonuc = await orijinal.apply(this, args);
    sayacKimildadi = true;
    if (Array.isArray(sonuc)) cekilenSatir += sonuc.length;
    return sonuc;
  };
  (hedef as Record<string, unknown>)[ad as string] = sarilmis;
  geriAl.push(() => {
    (hedef as Record<string, unknown>)[ad as string] = orijinal;
  });
}

const sifirla = () => {
  cekilenSatir = 0;
  sayacKimildadi = false;
};

function asUser<T>(fn: () => Promise<T>): Promise<T> {
  return setSecureContext({ userId: ALICI, roles: ['USER'], permissions: [] } as never, fn);
}

async function kullanici(id: string) {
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
}

async function itemVeAg(code: string, ad: string, gameId: string) {
  const item = await prisma.item.create({
    data: {
      name: ad,
      itemCode: code,
      imageUrl: '',
      description: 'test',
      status: 'ACTIVE',
      consumable: false,
      gameId,
    },
  });
  const net = await prisma.techNetwork.create({
    data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE' },
    select: { id: true },
  });
  return { itemId: item.id, netId: net.id };
}

beforeAll(async () => {
  await resetDatabase();
  await kullanici(SATICI);
  await kullanici(ALICI);

  const game = await prisma.game.create({
    data: {
      name: 'ListBounded Game',
      slug: 'listbounded-game',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'LSTBND',
    },
  });

  // ŞİŞMAN DEFTER: TEK item, KALIN_EMIR adet açık SELL emri. Gerçek bir
  // order-book'ta emirler dar bir kataloğa yığılır — "farklı item sayısı"
  // küçük kalırken SATIR sayısı sınırsız büyür. Duvar tam burada.
  const kalin = await itemVeAg(KALIN_ITEM_CODE, 'Kalin Defter Esyasi', game.id);
  await prisma.marketDeployment.createMany({
    data: Array.from({ length: KALIN_EMIR }, (_, i) => ({
      userId: SATICI,
      techNetworkId: kalin.netId,
      side: 'SELL' as const,
      type: 'LIMIT' as const,
      price: EN_UCUZ + i, // en ucuzu ilk emir
      quantity: 1,
      remainingQty: 1,
      status: 'OPEN' as const,
    })),
  });

  for (let i = 0; i < DOLGU_ITEM; i++) {
    const d = await itemVeAg(`LISTBOUNDED_DOLGU_${i}`, `Dolgu Esya ${i}`, game.id);
    await prisma.marketDeployment.create({
      data: {
        userId: SATICI,
        techNetworkId: d.netId,
        side: 'SELL',
        type: 'LIMIT',
        price: 5000 + i,
        quantity: 2,
        remainingQty: 2,
        status: 'OPEN',
      },
    });
  }

  sar(prisma, '$queryRaw');
  sar(prisma.marketDeployment, 'findMany');
}, 120000);

afterAll(async () => {
  while (geriAl.length) geriAl.pop()!();
  await prisma.$disconnect();
});

beforeEach(() => sifirla());

describe('listStoreItem — defter büyüdükçe bellek büyümez', () => {
  it('🔴 VAKUM KORUMASI: defter GERÇEKTEN şişman ve sayaç GERÇEKTEN görüyor', async () => {
    const acikEmir = await prisma.marketDeployment.count({
      where: { side: 'SELL', status: { in: ['OPEN', 'PARTIAL'] }, remainingQty: { gt: 0 } },
    });
    // Seed sessizce başarısız olsaydı aşağıdaki "az satır çekildi" iddiası
    // BEDAVAYA geçerdi. Çapa sentetik ve ÖLÇÜLÜ.
    expect(acikEmir).toBe(KALIN_EMIR + DOLGU_ITEM);

    sifirla();
    await asUser(() => listStoreItem({ query: {} } as never));
    // Sarma tutundu mu? Tutunmadıysa cekilenSatir hep 0 kalır ve nöbet KÖRDÜR.
    expect(sayacKimildadi).toBe(true);
  });

  it('çekilen satır DEFTERLE değil FARKLI ITEM sayısıyla ölçeklenir', async () => {
    const acikEmir = await prisma.marketDeployment.count({
      where: { side: 'SELL', status: { in: ['OPEN', 'PARTIAL'] }, remainingQty: { gt: 0 } },
    });

    sifirla();
    const r = await asUser(() => listStoreItem({ query: {} } as never));

    // Liste GERÇEKTEN veri döndürdü — belleği "veriyi atarak" küçülten bir
    // çözüm bu satırdan geçemez.
    expect(r.data.length).toBe(DOLGU_ITEM + 1);

    // ASIL İDDİA: Node'a gelen satır sayısı defterin BOYUTUNDAN bağımsız.
    expect(cekilenSatir).toBeLessThanOrEqual(TAVAN);
    expect(cekilenSatir).toBeLessThan(acikEmir);
  });

  it('TOPLAMA DOĞRU: kalın item tek satır, adet TÜM emirlerin toplamı, fiyat EN UCUZ', async () => {
    const r = await asUser(() => listStoreItem({ query: {} } as never));

    const kalin = r.data.filter((x: { itemCode: string }) => x.itemCode === KALIN_ITEM_CODE);
    // Item başına TEK satır (aggregate sözleşmesi).
    expect(kalin.length).toBe(1);
    // Toplam adet TÜM açık emirleri kapsar — yalnız temsilci satırı değil.
    // (Pencere fonksiyonu DISTINCT'ten ÖNCE koşmazsa burası 1 çıkar.)
    expect(kalin[0].quantity).toBe(KALIN_EMIR);
    // Temsilci satır defterin EN UCUZ emri.
    expect(Number(kalin[0].price)).toBe(EN_UCUZ);
  });

  it('arama şişman defterde de sınırlı kalır ve doğru sonucu verir', async () => {
    sifirla();
    const r = await asUser(() => listStoreItem({ query: { search: 'Kalin Defter' } } as never));

    expect(r.data.length).toBe(1);
    expect(r.data[0].itemCode).toBe(KALIN_ITEM_CODE);
    expect(r.data[0].quantity).toBe(KALIN_EMIR);
    // Arama eşleşse bile 300 emrin tamamı belleğe GELMEZ.
    expect(cekilenSatir).toBeLessThanOrEqual(TAVAN);
  });
});
