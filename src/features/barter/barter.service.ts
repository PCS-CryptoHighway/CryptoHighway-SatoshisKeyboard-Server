/**
 * TAKAS (BARTER) — item ↔ item, para YOK (M3, 2026-08-27)
 *
 * The Reader: *"arkadaş ekleme hediye göderme takas yapma."*
 *
 * ═══ HEDİYENİN KARDEŞİ, AMA BİR SALDIRI YÜZEYİ DAHA VAR ══════════════════
 * Hediye tek yönlüdür ve gönderen zaten kaybetmeyi göze almıştır. Takas
 * KARŞILIKLIDIR — ve karşılıklı olduğu an, karşı tarafı kandırmanın bir
 * yolu doğar.
 *
 * ═══ 🔴 SON-SANİYE DEĞİŞİMİ — takasın klasik dolandırıcılığı ═════════════
 * A değerli bir kalem koyar · B görür ve onaylar · A onaydan hemen önce
 * kalemi değersiz biriyle DEĞİŞTİRİR · B'nin onayı hâlâ "kabul" olarak
 * durur · takas gerçekleşir ve B soyulur.
 *
 * ⇒ Koruma: `fromLocked`/`toLocked` İKİ AYRI kilit ve içeriğe yapılan HER
 *   dokunuş (`setItems`) İKİSİNİ BİRDEN sıfırlar. Yani bir tarafın masayı
 *   değiştirmesi, diğerinin onayını YAPISAL OLARAK geçersiz kılar.
 *   Tek bir `accepted` bayrağıyla bu saldırı görülemezdi.
 *
 * ═══ NAKİT→GOLD KAPISI BURADA DEĞİL ═════════════════════════════════════
 * `origin: PURCHASE` kopya takas edilemez — ama bu kural BURAYA YAZILMAZ.
 * Kapı `transferUserItem`in içindedir (GEREK-1353) ve takas onu miras alır;
 * hediyeyle aynı çivi, aynı testle korunuyor. İki yerde iki kural bir gün
 * ayrışır ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ═══ TEK TRANSACTION — YARIM TAKAS YOK ══════════════════════════════════
 * Dört transferin dördü tek `$transaction` içinde. Aksi hâlde A'nın kalemleri
 * gider, B'ninki bir hatada kalır ve A soyulur — bu deponun kayıtlı sınıfı
 * (`settleConvergence`in kısmi dağıtımı).
 *
 * ⚠ Ve ADET YÜRÜTMEDE DOĞRULANIR, teklif anında değil: oyuncu 5 kalem teklif
 * edip 4'ünü başka yerde harcayabilir. `transferUserItem` yetersizlikte
 * `INSUFFICIENT_QUANTITY` fırlatır ve tek transaction hepsini geri alır.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { transferUserItem } from '../user/item/user.item.service';
import { isBlockedEitherWay } from '../chat/chat.service';
import { arkadasMi } from '../gift/gift.service';
import logger from '../../core/config/logger';

/**
 * Teklif ömrü. Süresiz teklif kalemi belirsiz süre rehin tutar.
 *
 * ⚠ Sayı uydurulmadı: bir takas görüşmesi tek oturumda biter (iki taraf da
 * çevrimiçi). 30 dk, bir oyun oturumunun üst sınırından uzun ama "unutulmuş
 * teklif" biriktirmeye yetmeyecek kadar kısa.
 */
export const BARTER_OMUR_DK = 30;

export type BarterKalem = { userItemId: string; quantity: number };

/** Takasa katılan iki kimlik — tarafı doğrular, üçüncü kişi masaya oturamaz. */
function tarafDogrula(b: { fromUserId: string; toUserId: string }, userId: string): 'from' | 'to' {
  if (b.fromUserId === userId) return 'from';
  if (b.toUserId === userId) return 'to';
  throw new HttpError(403, 'Not a party to this barter', undefined, 'BARTER_NOT_PARTY');
}

/** Aktif teklif — süresi geçmişse OKUMA anında da EXPIRED sayılır. */
async function aktifTeklif(barterId: string) {
  const b = await prisma.barter.findUnique({
    where: { id: barterId },
    include: { items: true },
  });
  if (!b) throw new HttpError(404, 'Barter not found', undefined, 'BARTER_NOT_FOUND');
  if (b.status !== 'PENDING') {
    throw new HttpError(400, `Barter is ${b.status}`, undefined, 'BARTER_NOT_PENDING');
  }
  // ⚠ Süre OKUMADA da denetlenir. Yalnız bir cron'a bırakılsaydı, cron
  // gecikince süresi dolmuş bir teklif hâlâ yürütülebilirdi — ve o pencere
  // tam olarak "unuttum sanmıştım" şikâyetini üretir.
  if (b.expiresAt.getTime() <= Date.now()) {
    await prisma.barter.update({ where: { id: barterId }, data: { status: 'EXPIRED' } });
    throw new HttpError(400, 'Barter expired', undefined, 'BARTER_EXPIRED');
  }
  return b;
}

/** Takas teklifi aç. */
export async function createBarter(input: {
  fromUserId: string;
  toUserId: string;
}): Promise<{ id: string; expiresAt: Date }> {
  const { fromUserId, toUserId } = input;
  if (fromUserId === toUserId) {
    throw new HttpError(400, 'Cannot barter with yourself', undefined, 'BARTER_SELF');
  }
  // Hediyeyle AYNI iki sosyal kapı — ve aynı sebeple: rastgele hesaplara
  // değer aktarımı çoklu-hesap aklamasının en kolay yolu; engelleme bir
  // KORUMADIR ve takas onu delen bir temas kanalı olamaz.
  if (!(await arkadasMi(fromUserId, toUserId))) {
    throw new HttpError(403, 'Can only barter with friends', undefined, 'BARTER_NOT_FRIEND');
  }
  if (await isBlockedEitherWay(fromUserId, toUserId)) {
    throw new HttpError(403, 'Cannot barter with this user', undefined, 'BARTER_BLOCKED');
  }

  const expiresAt = new Date(Date.now() + BARTER_OMUR_DK * 60_000);
  const b = await prisma.barter.create({
    data: { fromUserId, toUserId, expiresAt },
    select: { id: true, expiresAt: true },
  });
  logger.info('barter.created', { barterId: b.id, fromUserId, toUserId });
  return b;
}

/**
 * Bir tarafın masasını AYARLA (tam liste — ekleme değil, DEĞİŞTİRME).
 *
 * 🔴 İKİ KİLİT DE SIFIRLANIR. Bu fonksiyonun varlık sebebi budur: masayı
 * değiştiren taraf, karşı tarafın onayını da düşürür. "Sadece ben ekledim,
 * onun onayı dursun" diye bir yol YOKTUR.
 */
export async function setBarterItems(input: {
  barterId: string;
  userId: string;
  items: BarterKalem[];
}): Promise<{ barterId: string; count: number }> {
  const { barterId, userId, items } = input;
  const b = await aktifTeklif(barterId);
  tarafDogrula(b, userId);

  for (const k of items) {
    if (!Number.isInteger(k.quantity) || k.quantity < 1) {
      throw new HttpError(
        400,
        'Quantity must be a positive integer',
        undefined,
        'BARTER_BAD_QUANTITY',
      );
    }
  }
  // Aynı kopya iki kez konamaz (şema da @@unique ile tutar — burada
  // ERKEN ve ANLAŞILIR hata verilir, veritabanı hatası sızdırılmaz).
  const kimlikler = items.map(k => k.userItemId);
  if (new Set(kimlikler).size !== kimlikler.length) {
    throw new HttpError(400, 'Duplicate item in offer', undefined, 'BARTER_DUPLICATE_ITEM');
  }

  // Kalemler GERÇEKTEN bu oyuncunun mu — ve para değil mi.
  const satirlar = kimlikler.length
    ? await prisma.userItem.findMany({
        where: { id: { in: kimlikler } },
        select: { id: true, userId: true, itemId: true, item: { select: { itemCode: true } } },
      })
    : [];
  if (satirlar.length !== kimlikler.length) {
    throw new HttpError(404, 'Item not found', undefined, 'BARTER_ITEM_NOT_FOUND');
  }
  for (const s of satirlar) {
    if (s.userId !== userId) {
      throw new HttpError(403, 'Not your item', undefined, 'BARTER_NOT_OWNER');
    }
    // Para takas edilemez — hediyeyle aynı gerekçe: iki hesabın bakiyesini
    // serbestçe birleştirir ve tüm günlük sınırlar anlamını yitirir.
    if (s.item?.itemCode === 'GOLD') {
      throw new HttpError(400, 'Currency cannot be bartered', undefined, 'BARTER_CURRENCY');
    }
  }
  const itemIdHarita = new Map(satirlar.map(s => [s.id, s.itemId]));

  await prisma.$transaction(async tx => {
    await tx.barterItem.deleteMany({ where: { barterId, ownerId: userId } });
    if (items.length) {
      await tx.barterItem.createMany({
        data: items.map(k => ({
          barterId,
          ownerId: userId,
          userItemId: k.userItemId,
          itemId: itemIdHarita.get(k.userItemId) as string,
          quantity: k.quantity,
        })),
      });
    }
    // 🔴 İKİSİ BİRDEN. Tek taraf sıfırlansaydı saldırı açık kalırdı.
    await tx.barter.update({
      where: { id: barterId },
      data: { fromLocked: false, toLocked: false },
    });
  });

  logger.info('barter.items.set', { barterId, userId, count: items.length });
  return { barterId, count: items.length };
}

/** Bir tarafın kilidi. İki kilit de kapanınca takas YÜRÜR. */
export async function lockBarter(input: {
  barterId: string;
  userId: string;
}): Promise<{ status: string; executed: boolean }> {
  const { barterId, userId } = input;
  const b = await aktifTeklif(barterId);
  const taraf = tarafDogrula(b, userId);

  // ⚠ Boş masa kilitlenemez: iki taraf da boş bir takas anlamsızdır ve tek
  // taraf boşsa o zaten HEDİYEDİR — kendi kapılarıyla o uçtan gider.
  const fromKalem = b.items.filter(i => i.ownerId === b.fromUserId).length;
  const toKalem = b.items.filter(i => i.ownerId === b.toUserId).length;
  if (fromKalem === 0 || toKalem === 0) {
    throw new HttpError(400, 'Both sides must offer at least one item', undefined, 'BARTER_EMPTY');
  }

  const guncel = await prisma.barter.update({
    where: { id: barterId },
    data: taraf === 'from' ? { fromLocked: true } : { toLocked: true },
    include: { items: true },
  });

  if (!(guncel.fromLocked && guncel.toLocked)) {
    return { status: 'PENDING', executed: false };
  }

  // ── YÜRÜTME ── dört transfer, TEK transaction.
  await prisma.$transaction(async tx => {
    // 🔴 Yarış kapısı: iki taraf aynı anda kilitlerse iki yürütme başlayabilir.
    // `updateMany` + `status: 'PENDING'` koşulu ATOMİK sahiplenmedir —
    // ikinci koşu 0 satır günceller ve durur. `findUnique` + `if` ile yazılsaydı
    // iki koşu da kapıyı geçerdi ([[feedback_koruma_zamanlamaya_birakilmaz]]).
    const sahiplen = await tx.barter.updateMany({
      where: { id: barterId, status: 'PENDING' },
      data: { status: 'COMPLETED', completedAt: new Date() },
    });
    if (sahiplen.count === 0) {
      throw new HttpError(409, 'Barter already settled', undefined, 'BARTER_RACE');
    }

    // ⚠ SIRA BELİRLENİR, veritabanına bırakılmaz: `include` sırası
    // garantisizdir ve sıra değişince YARIM-TAKAS testi sessizce anlamsızlaşır
    // (ölçüldü: atomiklik mutasyonu, ilk transfer patladığı için yeşil kaldı —
    // transaction'a hiç ihtiyaç duyulmamıştı). Önce `from`, sonra `to`:
    // böylece "başarılı transferden SONRA hata" hâli her koşuda üretilebilir.
    const sirali = [
      ...guncel.items.filter(i => i.ownerId === guncel.fromUserId),
      ...guncel.items.filter(i => i.ownerId !== guncel.fromUserId),
    ];
    for (const kalem of sirali) {
      const alici = kalem.ownerId === guncel.fromUserId ? guncel.toUserId : guncel.fromUserId;
      // Kapı BURADA DEĞİL — `transferUserItem` origin'i kendi içinde denetler.
      await transferUserItem(tx, {
        fromUserItemId: kalem.userItemId,
        toUserId: alici,
        itemId: kalem.itemId,
        quantity: kalem.quantity,
      });
    }
  });

  logger.info('barter.completed', {
    barterId,
    fromUserId: guncel.fromUserId,
    toUserId: guncel.toUserId,
    kalem: guncel.items.length,
  });
  return { status: 'COMPLETED', executed: true };
}

/** Teklifi iptal et — her iki taraf da yapabilir, gerekçe sorulmaz. */
export async function cancelBarter(input: {
  barterId: string;
  userId: string;
}): Promise<{ status: string }> {
  const b = await aktifTeklif(input.barterId);
  tarafDogrula(b, input.userId);
  await prisma.barter.update({ where: { id: input.barterId }, data: { status: 'CANCELLED' } });
  logger.info('barter.cancelled', { barterId: input.barterId, userId: input.userId });
  return { status: 'CANCELLED' };
}

/** Bir kullanıcının açık teklifleri (iki yön). */
export async function listBarters(userId: string) {
  return prisma.barter.findMany({
    where: {
      status: 'PENDING',
      expiresAt: { gt: new Date() },
      OR: [{ fromUserId: userId }, { toUserId: userId }],
    },
    include: { items: true },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });
}
