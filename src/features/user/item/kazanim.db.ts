/**
 * KAZANIM İZİNİ YÜKSELTME — kafesin veritabanı yarısı.
 *
 * Doktrin ve sözlük `./kazanim.ts` içindedir; burada YALNIZ onu satıra yazan
 * tek cümle vardır. İkinci bir sıra listesi ELLE YAZILMAZ — kural iki yerde
 * dururken mutasyon yeşil kalır ([[feedback_mutasyon_yesil_kalirsa]]).
 */
import { Prisma } from '@prisma/client';
import type { TxOnly } from '../../../core/config/db';
import { ItemAcquisition, KAZANIM_SIRASI } from './kazanim';

/** Hem `prisma` hem transaction istemcisi geçebilsin. */
type RawCalisan = Pick<TxOnly, '$executeRaw'>;

/**
 * Bir `UserItem` satırının kazanım izini YALNIZ YUKARI DOĞRU günceller.
 *
 * ⚠ NİYE TEK CÜMLE (önce oku, sonra yaz DEĞİL): okuma ile yazma arasında
 * ikinci bir grant araya girerse iki taraf da aynı eski değeri okur, biri
 * `EARNED_RANK` biri `PURCHASED_GOLD` hesaplar ve SON YAZAN kazanır — yani
 * kazanım izi SESSİZCE DÜŞEBİLİR ([[feedback_koruma_zamanlamaya_birakilmaz]]:
 * bir korumayı zamanlamaya bırakmak koruma değildir). Karşılaştırma ve yazma
 * aynı cümlede, veritabanının kendi satır kilidiyle olur.
 *
 * ⚠ FAIL-CLOSED: `array_position` sözlük DIŞI bir değer için NULL döner →
 * karşılaştırma NULL → satır GÜNCELLENMEZ. Tanımadığımız bir izin üstüne
 * yazmak, oyuncunun kanıtını silme riskidir; şüphede olan iz KORUNUR.
 *
 * @returns güncellenen satır sayısı (0 = iz zaten en az bu kadar güçlüydü)
 */
export async function kazanimIziniYukselt(
  db: RawCalisan,
  userItemId: string,
  acquisition: ItemAcquisition,
  sourceLabel: string | null = null,
): Promise<number> {
  const sira = Prisma.join(KAZANIM_SIRASI.map(k => Prisma.sql`${k}`));
  return db.$executeRaw`
    UPDATE "UserItem"
       SET "acquisition" = ${acquisition},
           "sourceLabel" = COALESCE(${sourceLabel}, "sourceLabel")
     WHERE "id" = ${userItemId}
       AND array_position(ARRAY[${sira}]::text[], "acquisition")
         < array_position(ARRAY[${sira}]::text[], ${acquisition}::text)
  `;
}
