/**
 * X204 · dev DB'de var olan üçüncü taraf / yer tutucu görsel adreslerini boşaltır (Item.imageUrl · StoreItem.imageUrl · Game.icon).
 * Kural `src/seed/uzak-gorsel.ts` (flaticon CDN · placehold.co · via.placeholder.com); gerçek adrese dokunulmaz.
 *
 * VARSAYILAN KURU: yalnız planı basar, hiçbir şey yazmaz. Yazma yalnız açık `KURU=0` ile — o koşu Reader'ındır.
 * Yalnız dev DB (`cryptohighway_sk`) için yazıldı; bağlantı adı başka bir DB gösteriyorsa (canlı / üretim) betik DURUR.
 *
 * Kullanım (Server kökünde):
 *   npx tsx scripts/x204-uzak-gorsel-temizle.ts            # KURU (varsayılan)
 *   KURU=0 npx tsx scripts/x204-uzak-gorsel-temizle.ts     # yazar (Reader)
 */
import prisma from '../src/core/config/db';
import { temizlikPlani, type GorselSatiri } from '../src/seed/uzak-gorsel';

const KURU = process.env.KURU !== '0';
const BEKLENEN_DB = 'cryptohighway_sk';

async function main() {
  const dbAdi = (() => {
    try {
      return new URL(process.env.DATABASE_URL ?? '').pathname.replace(/^\//, '');
    } catch {
      return '';
    }
  })();
  if (dbAdi !== BEKLENEN_DB) {
    console.error(`DUR: bağlantı '${dbAdi || '?'}' DB'sini gösteriyor; bu betik yalnız '${BEKLENEN_DB}' (dev) için.`);
    process.exit(2);
  }
  const [items, storeItems, games] = await Promise.all([
    prisma.item.findMany({ select: { id: true, itemCode: true, imageUrl: true } }),
    prisma.storeItem.findMany({ select: { id: true, name: true, imageUrl: true } }),
    prisma.game.findMany({ select: { id: true, gameCode: true, icon: true } }),
  ]);
  const satirlar: GorselSatiri[] = [
    ...items.map((x) => ({ tablo: 'Item' as const, id: x.id, ad: x.itemCode, alan: 'imageUrl' as const, deger: x.imageUrl })),
    ...storeItems.map((x) => ({ tablo: 'StoreItem' as const, id: x.id, ad: x.name, alan: 'imageUrl' as const, deger: x.imageUrl })),
    ...games.map((x) => ({ tablo: 'Game' as const, id: x.id, ad: x.gameCode ?? x.id, alan: 'icon' as const, deger: x.icon })),
  ];
  const plan = temizlikPlani(satirlar);
  console.log(`=== X204 uzak görsel temizliği ${KURU ? '(KURU — yazılmaz)' : '(YAZAR)'} · DB ${dbAdi} ===`);
  console.log(`taranan: Item ${items.length} · StoreItem ${storeItems.length} · Game ${games.length}`);
  for (const t of ['Item', 'StoreItem', 'Game'] as const) {
    const p = plan.filter((x) => x.tablo === t);
    const alan = t === 'Game' ? 'icon' : 'imageUrl';
    const alanadi = new Map<string, number>();
    for (const x of p) {
      const host = new URL(x.deger!).host;
      alanadi.set(host, (alanadi.get(host) ?? 0) + 1);
    }
    console.log(`${t}.${alan}: ${p.length} satır boşalacak · ${[...alanadi].map(([h, n]) => `${h} ${n}`).join(' · ') || '—'}`);
    for (const x of p.slice(0, 50)) console.log(`  ${x.ad} · ${x.deger}`);
  }
  if (KURU) {
    console.log(`=== KURU bitti: ${plan.length} satır yazılmadı (yazmak için KURU=0) ===`);
    return;
  }
  let n = 0;
  for (const x of plan) {
    if (x.tablo === 'Item') await prisma.item.update({ where: { id: x.id }, data: { imageUrl: '' } });
    else if (x.tablo === 'StoreItem') await prisma.storeItem.update({ where: { id: x.id }, data: { imageUrl: '' } });
    else await prisma.game.update({ where: { id: x.id }, data: { icon: '' } });
    n += 1;
  }
  console.log(`=== Bitti: ${n} satır boşaltıldı ===`);
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (e) => {
    console.error('HATA:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
