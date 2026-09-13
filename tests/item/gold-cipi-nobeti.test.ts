/**
 * GOLD ÇİPİ NÖBETİ — kalıcı chrome'un para okuması İLK SAYFAYA bağlanamaz
 * (2026-09-13, simülatör turu · karne/probe/myorders.png)
 *
 * ═══ ÖLÇÜLEN KUSUR ═══════════════════════════════════════════════════════
 * Terminal karesinde AYNI ekranda iki sayı vardı:
 *
 *     üst şerit  GOLD   -
 *     gövde      Gold   1,045,368
 *
 * Oyuncunun bir milyon Gold'u var ve 37 ekranda duran kalıcı şerit "-" diyor.
 *
 * SEBEP — SAYFA SINIRI. `UserViewModel.fetchGoldItem()` envanterin İLK
 * SAYFASINI (limit 100) çekip içinde `itemCode == "GOLD"` arıyor. Sayfa
 * `createdAt DESC` sıralı (`user.item.config.ts`), GOLD ise her hesabın EN
 * ESKİ satırlarından biri ⇒ 100'den çok satırı olan her oyuncuda GOLD ilk
 * sayfada YOKTUR ve çip "-" gösterir.
 *
 * ⚠ SESSİZ PARA KAYBI (ağırlık merdiveni rank 1): çip yalnız bir sayı
 *   değil, MONEY IN çapasıdır — `isLowGold` (< 10) kapsülü ve
 *   `pushPurchase(tab:.gold)` yolu ona bağlı. `goldItem` nil iken `isLowGold`
 *   DAİMA false ⇒ envanteri büyük oyuncuda düşük-Gold çapası HİÇ ateşlenmez.
 *   "Kimse tıklamadı" ile "kod hiç koşmadı" aynı şekle sahip oluyordu.
 *
 * ═══ ÇİVİLENEN SÖZLEŞME ══════════════════════════════════════════════════
 *  G1  KUSUR GERÇEK: 100'den çok satırı olan, GOLD'u en eski olan hesapta
 *      filtresiz ilk sayfa GOLD'u İÇERMEZ. (Kusur önce KANITLANIR; yoksa
 *      düzeltme bir varsayımı kovalar.)
 *  G2  ÇÖZÜM ÇALIŞIYOR: `query=item.itemCode==GOLD` filtresi AYNI hesapta
 *      GOLD'u döndürür — sayfa boyutundan bağımsız.
 *  G3  MİKTAR DOĞRU: dönen satır gerçek `availableQuantity`yi taşır; filtre
 *      bir varlık sorgusu değil bir DEĞER sorgusudur.
 *  G4  FİLTRE AYIRT EDİYOR: aynı filtre GOLD OLMAYAN satırları döndürmez —
 *      yoksa "çalıştı" sanılan şey yalnız ilk satırı almak olurdu.
 *  G5  VAKUM: kurulan hesapta gerçekten >100 satır var. Fixture küçülürse
 *      G1 kendiliğinden yeşile döner ve nöbet KÖR olur.
 */
import prisma from '../../src/core/config/db';
import { resetDatabase } from '../utils/resetDatabase';
import { getUserItems } from '../../src/features/user/item/user.item.service';

let seq = 0;
const uid = (t: string) => `GC_${t}_${Date.now()}_${++seq}`;

/** Sayfa sınırını aşan bir envanter: GOLD EN ESKİ satır. */
const SATIR_SAYISI = 130;
const SAYFA = 100;
const GOLD_MIKTARI = 1_045_368;

let kullanici: string;

async function mkUser(tag: string): Promise<string> {
  const id = uid(tag);
  await prisma.user.create({
    data: {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}@cryptohighway.com`,
      name: id,
      identities: { email: [`${id.toLowerCase()}@cryptohighway.com`] },
      provider: 'password',
      platform: 'IOS',
      isVerified: true,
      status: 'ACTIVE',
    },
  });
  return id;
}

async function mkItem(kod: string): Promise<string> {
  const it = await prisma.item.create({
    data: {
      name: kod,
      imageUrl: 'https://example.com/i.png',
      itemCode: kod,
      consumable: false,
      description: 'gold çipi fixture',
      status: 'ACTIVE',
    },
  });
  return it.id;
}

/** `getUserItems` servis çağrısı — iOS'un gönderdiği sorgunun aynısı. */
const listele = (userId: string, limit: number, query?: string) =>
  getUserItems(
    { query: { limit: String(limit), ...(query ? { query } : {}) } } as never,
    userId,
  );

beforeAll(async () => {
  await resetDatabase();

  kullanici = await mkUser('a');

  // GOLD ÖNCE doğar (en eski satır) — gerçek hesaplarda da böyledir.
  const goldId = await mkItem(`GOLD`);
  await prisma.userItem.create({
    data: {
      userId: kullanici,
      itemId: goldId,
      level: 0,
      quantity: GOLD_MIKTARI,
      origin: 'DROP',
      acquisition: 'UNKNOWN',
      createdAt: new Date('2020-01-01T00:00:00Z'),
    },
  });

  // Sonra sayfa sınırını aşacak kadar YENİ satır.
  for (let i = 0; i < SATIR_SAYISI - 1; i += 1) {
    const id = await mkItem(`ITM_GC_${i}`);
    await prisma.userItem.create({
      data: {
        userId: kullanici,
        itemId: id,
        level: 0,
        quantity: 1,
        origin: 'DROP',
        acquisition: 'UNKNOWN',
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
      },
    });
  }
}, 180000);

describe('GOLD çipi — para okuması sayfa sınırına bağlanamaz', () => {
  it('G5 · VAKUM: hesapta gerçekten sayfa sınırından çok satır var', async () => {
    const toplam = await prisma.userItem.count({ where: { userId: kullanici } });
    expect(toplam).toBe(SATIR_SAYISI);
    expect(toplam).toBeGreaterThan(SAYFA);
  });

  it('G1 · KUSUR: filtresiz ilk sayfa GOLD satırını İÇERMEZ', async () => {
    const r: any = await listele(kullanici, SAYFA);
    const kodlar = r.data.map((x: any) => x.itemCode ?? x.item?.itemCode);
    expect(r.data).toHaveLength(SAYFA);
    expect(kodlar).not.toContain('GOLD');
  });

  it('G2 · ÇÖZÜM: itemCode filtresi GOLD satırını döndürür', async () => {
    const r: any = await listele(kullanici, 1, 'item.itemCode==GOLD');
    const kodlar = r.data.map((x: any) => x.itemCode ?? x.item?.itemCode);
    expect(kodlar).toContain('GOLD');
  });

  it('G3 · MİKTAR: dönen satır gerçek bakiyeyi taşır', async () => {
    const r: any = await listele(kullanici, 1, 'item.itemCode==GOLD');
    const satir = r.data[0];
    const miktar = Number(satir.availableQuantity ?? satir.quantity);
    expect(miktar).toBe(GOLD_MIKTARI);
  });

  it('G4 · AYIRT EDİYOR: filtre GOLD OLMAYANI döndürmez', async () => {
    const r: any = await listele(kullanici, SAYFA, 'item.itemCode==GOLD');
    const kodlar = r.data.map((x: any) => x.itemCode ?? x.item?.itemCode);
    expect(kodlar).toEqual(['GOLD']);
  });
});
