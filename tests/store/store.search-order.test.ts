import prisma from '../../src/core/config/db';
import { listStoreItem } from '../../src/features/store/item/store.item.service';
import { setSecureContext } from '../../src/core/config/context';
import { resetDatabase } from '../utils/resetDatabase';

/**
 * VİTRİN ARAMASI — SIRA HATASI (2026-08-16).
 *
 * `listStoreItem` şunu yapıyordu:
 *
 *     const mappedData  = aggregated.slice(0, take).map(...)   // önce KIRP
 *     const filteredData = search ? mappedData.filter(...) : mappedData
 *
 * Yani arama, sayfaya GİREBİLENLERİN içinde arıyordu. Aranan eşya listede
 * OLSA BİLE `take` sınırının altında kaldıysa oyuncu SIFIR sonuç görüyordu.
 * Hata yok, uyarı yok, log yok — yalnız boş bir liste. Bir oyuncunun
 * "satılıkta yok" sanıp vazgeçtiği yer burasıdır.
 *
 * Prod'da bugün ısırmıyordu (33 farklı item < take 100) ama bu bir ZAMAN
 * MESELESİYDİ: katalog 100 farklı item'ı aştığı an devreye girer ve arıza
 * GÖRÜNMEZDİR. [[feedback-no-defer]] — sorun görüldüğü yerde çözülür.
 *
 * Düzeltme: arama DB'ye itildi (`baseItem.name contains, insensitive`), JS
 * filtresi söküldü. Böylece hem DOĞRU (tüm katalogda arar) hem UCUZ
 * (eşleşmeyen satır hiç çekilmez).
 *
 * MUTASYON KANITI: filtreyi DB `where`inden çıkarıp eski JS sırasına
 * (`slice` sonrası `filter`) geri koymak → "tavanın ALTINDAKİ eşya bulunur"
 * testi kırılır. Uygulandı ve doğrulandı.
 */

const SATICI = 'searchorder-seller';
const ALICI = 'searchorder-buyer';
/** `take` servis içinde 100. Tavanı AŞMAK testin tek amacı. */
const TAVAN = 100;
const ITEM_SAYISI = TAVAN + 5;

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

beforeAll(async () => {
  await resetDatabase();
  await kullanici(SATICI);
  await kullanici(ALICI);

  const game = await prisma.game.create({
    data: {
      name: 'SearchOrder Game',
      slug: 'searchorder-game',
      description: 'test',
      status: 'ACTIVE',
      icon: '',
      gameCode: 'SRCHORD',
    },
  });
  const category = await prisma.category.create({
    data: { name: 'SearchOrder Cat', gameId: game.id },
  });

  // TAVANI AŞAN katalog. Fiyat artan sırada verilir; servis fiyata göre
  // `asc` çektiği için SON eklenen (en pahalı) item tavanın ALTINDA kalır —
  // eski kodun tam olarak kaybettiği yer orasıdır.
  for (let i = 0; i < ITEM_SAYISI; i++) {
    const item = await prisma.item.create({
      data: {
        name: i === ITEM_SAYISI - 1 ? 'Zanshin Bulunmalı' : `Dolgu Esya ${i}`,
        itemCode: `SEARCHORDER_${i}`,
        imageUrl: '',
        description: 'test',
        status: 'ACTIVE',
        consumable: false,
        gameId: game.id,
        categoryId: category.id,
      },
    });
    const net = await prisma.techNetwork.create({
      data: { baseItemId: item.id, quoteAsset: 'P1X', status: 'ACTIVE' },
      select: { id: true },
    });
    await prisma.marketDeployment.create({
      data: {
        userId: SATICI,
        techNetworkId: net.id,
        side: 'SELL',
        type: 'LIMIT',
        price: 100 + i, // artan → hedef item EN PAHALI, yani listenin sonunda
        quantity: 1,
        remainingQty: 1,
        status: 'OPEN',
      },
    });
  }
}, 120000);

describe('vitrin araması — kırpmadan ÖNCE arar', () => {
  it('TAVANIN ALTINDAKİ eşyayı bulur (sıra hatasının çivisi)', async () => {
    const r = await asUser(() => listStoreItem({ query: { search: 'Zanshin' } } as never));
    const adlar = r.data.map((x: { name: string }) => x.name);
    expect(adlar).toContain('Zanshin Bulunmalı');
    // Arama TÜM katalogda çalıştığı için yalnız eşleşen döner.
    expect(r.data.length).toBe(1);
  });

  it('aramasız çağrı tavana kadar döner (regresyon sınırı)', async () => {
    const r = await asUser(() => listStoreItem({ query: {} } as never));
    expect(r.data.length).toBe(TAVAN);
  });

  it('büyük/küçük harf ayrımı yapmaz', async () => {
    const r = await asUser(() => listStoreItem({ query: { search: 'zANSHIN' } } as never));
    expect(r.data.map((x: { name: string }) => x.name)).toContain('Zanshin Bulunmalı');
  });

  it('eşleşme yoksa BOŞ döner (yanlış pozitif üretmez)', async () => {
    const r = await asUser(() => listStoreItem({ query: { search: 'boyle-bir-sey-yok' } } as never));
    expect(r.data.length).toBe(0);
  });
});
