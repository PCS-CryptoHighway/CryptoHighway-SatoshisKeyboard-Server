/**
 * HEDİYE — M3 (2026-08-27)
 *
 * The Reader: *"arkadaş ekleme hediye gönderme takas yapma."*
 *
 * ═══ HEDİYE, PAZARIN KARDEŞİ DEĞİL — AMA AYNI KAPIDAN GEÇER ═════════════
 * Pazar satışı bir DEĞİŞİMDİR (item ↔ Gold); hediye tek yönlüdür ve karşılığı
 * yoktur. Ama ikisi de aynı fiziksel işi yapar: bir kopyayı bir hesaptan
 * diğerine taşır. Bu yüzden ikisi de `transferUserItem`den geçer ve oradaki
 * nakit→Gold kapısı (GEREK-1353) ikisini birden korur.
 *
 * ⚠ KAPIYI BURAYA KOPYALAMIYORUM. İki yerde iki kural, bir gün ayrışır — bu
 * deponun kayıtlı kusuru. Kural transferin KENDİSİNDE duruyor; hediye onu
 * miras alır ve testi bunu çiviliyor.
 *
 * ═══ ÜÇ KISIT, ÜÇÜ DE EKONOMİ KARARI ════════════════════════════════════
 *
 * 1. YALNIZ ARKADAŞA. Rastgele hesaplara hediye, çoklu-hesap üzerinden değer
 *    aklamanın en kolay yoludur. Arkadaşlık karşılıklı onay ister ve bu
 *    sürtünme kasıtlıdır.
 *
 * 2. ENGELLİ İLİŞKİDE HEDİYE YOK. Engelleme bir KORUMADIR; hediye bir temas
 *    biçimidir. Engellenen birine hediye göndermek, engellemeyi delen bir
 *    bildirim kanalı açardı.
 *
 * 3. GOLD/P1X HEDİYE EDİLEMEZ — YALNIZ ITEM.
 *    Para hediyesi, iki hesabın bakiyesini serbestçe birleştirir: bir hesap
 *    reklam/ödül toplar, diğerine aktarır ve tüm günlük sınırlar (cap · streak ·
 *    abone-suppress) anlamını yitirir. Item hediyesinde böyle bir çarpan yok —
 *    kopya zaten üretilmiş ve sayısı sabit.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import { transferUserItem } from '../user/item/user.item.service';
import { isBlockedEitherWay } from '../chat/chat.service';
import logger from '../../core/config/logger';
import { paraBirimiMi } from '../sk-cekirdek/para.rules';

/** İki kullanıcı arkadaş mı — `Friend` tablosu tek yönlü satır tutuyorsa iki yön de sorulur. */
export async function arkadasMi(a: string, b: string): Promise<boolean> {
  const n = await prisma.friend.count({
    where: {
      // ⚠ Alan adı `ownerId` — ilk yazımda `userId` TAHMİN ettim ve derleyici
      // yakaladı. Şema okunur, hatırlanmaz (bu turda üçüncü kez).
      OR: [
        { ownerId: a, friendId: b },
        { ownerId: b, friendId: a },
      ],
    },
  });
  return n > 0;
}

export type HediyeSonucu = { userItemId: string; toUserId: string; quantity: number };

/**
 * Item hediye et.
 *
 * ⚠ TEK TRANSACTION: düşme ve ekleme ayrılırsa, arada bir hata kopyayı
 * YOK EDER (gönderenden düştü, alıcıya girmedi). Bu deponun kayıtlı sınıfı —
 * `settleConvergence`in kısmi dağıtımı aynı aileydi.
 */
export async function sendGift(input: {
  fromUserId: string;
  toUserId: string;
  userItemId: string;
  quantity: number;
}): Promise<HediyeSonucu> {
  const { fromUserId, toUserId, userItemId } = input;
  const adet = input.quantity;

  // ⚠ `Math.floor` YOK — ilk yazımda vardı ve SESSİZ bir yuvarlamaydı: 1.5
  // isteyen bir çağrı 1 alır ve kimse farkı görmez. Alttaki zod şeması
  // (`transferItemCommandSchema`) zaten `int().positive()` istiyor; burada
  // yuvarlamak iki katmanı aynı soruda AYRIŞTIRIR ve bir gün biri değişince
  // fark sessizce açılır ([[feedback_olcek_sessiz_yuvarlar]]).
  if (!Number.isInteger(adet) || adet < 1) {
    throw new HttpError(400, 'Quantity must be a positive integer', undefined, 'GIFT_BAD_QUANTITY');
  }
  if (fromUserId === toUserId) {
    throw new HttpError(400, 'Cannot gift to yourself', undefined, 'GIFT_SELF');
  }

  // 1. ARKADAŞLIK — sürtünme kasıtlı.
  if (!(await arkadasMi(fromUserId, toUserId))) {
    throw new HttpError(403, 'Can only gift to friends', undefined, 'GIFT_NOT_FRIEND');
  }

  // 2. ENGELLEME — hediye, engellemeyi delen bir kanal olamaz.
  if (await isBlockedEitherWay(fromUserId, toUserId)) {
    throw new HttpError(403, 'Cannot gift to this user', undefined, 'GIFT_BLOCKED');
  }

  const satir = await prisma.userItem.findUnique({
    where: { id: userItemId },
    select: { id: true, userId: true, itemId: true, quantity: true, item: { select: { itemCode: true } } },
  });
  if (!satir) throw new HttpError(404, 'Item not found', undefined, 'GIFT_ITEM_NOT_FOUND');
  if (satir.userId !== fromUserId) {
    throw new HttpError(403, 'Not your item', undefined, 'GIFT_NOT_OWNER');
  }

  // 3. GOLD HEDİYE EDİLEMEZ — para hediyesi tüm günlük sınırları anlamsız kılar.
  // (Emsal: `createStoreItem` de GOLD'u ilan dışı tutuyor.)
  if (paraBirimiMi(satir.item?.itemCode)) {
    throw new HttpError(400, 'Currency cannot be gifted', undefined, 'GIFT_CURRENCY');
  }

  // 4. Transfer — nakit→Gold kapısı ORADA, burada TEKRARLANMAZ.
  return prisma.$transaction(async tx => {
    await transferUserItem(tx, {
      fromUserItemId: userItemId,
      toUserId,
      itemId: satir.itemId,
      quantity: adet,
    });
    logger.info('gift.sent', { fromUserId, toUserId, itemCode: satir.item?.itemCode, adet });
    return { userItemId, toUserId, quantity: adet };
  });
}
