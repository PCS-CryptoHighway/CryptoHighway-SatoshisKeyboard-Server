/**
 * ENVANTER HARİTASI — ÖLÇÜM KABUĞU.
 *
 * Altı sorgu, SIFIR karar. Her karar `envanter-haritasi.kurulum.ts` (saf) ve
 * `kanal-haritasi.ts` (kanal defteri) içindedir; bu dosya yalnız gerçekleri
 * toplar. Bölme kasıtlı: kararı DB'nin arkasına koymak, mutasyonu "seed eksik"
 * gürültüsünün altında saklar ([[feedback_vakum_basari]]).
 */

import prisma from '../../../core/config/db';
import { evaluateFlagsForUser } from '../../configuration/feature-flag.service';
import { KanalId } from './kanal-haritasi';
import { HaritaKarti, haritaKur, odulKodlari } from './envanter-haritasi.kurulum';

/**
 * Oyuncunun envanter haritası — sahip olunan VE olunmayan her ACTIVE kalem.
 *
 * `CASH_SKU` üyeliği CANLI PENCEREden okunur (`CaravanItem` status ACTIVE ve
 * `startsAt ≤ now < endsAt`). Pencere kapanınca satır kendiliğinden düşer.
 * ⚠ Pencerenin BİTİŞ ZAMANI karta TAŞINMAZ: geri sayım ve "son şans" dili
 * yasaktır. Kanalın var olduğunu söylemek dürüsttür; ne zaman öleceğini bir
 * dürtüye çevirmek değildir.
 */
export async function envanterHaritasi(
  userId: string,
  simdi: Date = new Date(),
): Promise<HaritaKarti[]> {
  const [
    katalogSatirlari,
    sahipSatirlari,
    bayrakSeti,
    nakitPencereleri,
    gorevTanimlari,
    sezonKademeleri,
  ] = await Promise.all([
    prisma.item.findMany({
      where: { status: 'ACTIVE' },
      select: {
        id: true,
        itemCode: true,
        name: true,
        imageUrl: true,
        consumable: true,
        status: true,
      },
      orderBy: { itemCode: 'asc' },
    }),
    prisma.userItem.findMany({
      // Coin satırı (Server COIN dilimi, 2026-10-02): adet `quantityE8`de,
      // `quantity` DB kilidiyle 0 — E8 > 0 olan coin de "sahip"tir.
      where: { userId, OR: [{ quantity: { gt: 0 } }, { quantityE8: { gt: 0n } }] },
      // `cosmeticVariant` (22.1): oyuncunun seçtiği KOZMETİK varyant — harita kartı
      // taşır, hiçbir güç hesabına girmez (kozmetik-varyant-stat-kapisi nöbeti).
      select: { itemId: true, quantity: true, quantityE8: true, acquisition: true, sourceLabel: true, cosmeticVariant: true },
    }),
    evaluateFlagsForUser(userId),
    prisma.caravanItem.findMany({
      where: { status: 'ACTIVE', startsAt: { lte: simdi }, endsAt: { gt: simdi } },
      select: { item: { select: { itemCode: true } } },
    }),
    // Karanlık kanalların üyeliği de ŞİMDİ ölçülür. Bayrak kapalıyken satır
    // zaten düşer; ama ölçümü bayrak gününe ERTELEMEK, o gün "haritayı da
    // bağlamayı" HATIRLAMAYI gerektirirdi — ve hatırlamak bir mekanizma
    // değildir ([[feedback_hatirlamak_mekanizma_degil]]).
    prisma.questDefinition.findMany({ select: { rewardItemsJson: true } }),
    prisma.seasonRewardTier.findMany({ select: { itemsJson: true } }),
  ]);

  const bayraklar: Record<string, boolean> = {};
  for (const [anahtar, deger] of Object.entries(bayrakSeti)) bayraklar[anahtar] = deger.enabled;

  const veriUyelikleri: Partial<Record<KanalId, ReadonlySet<string>>> = {
    CASH_SKU: new Set(nakitPencereleri.map(satir => satir.item.itemCode)),
    QUEST_REWARD: odulKodlari(gorevTanimlari.map(satir => satir.rewardItemsJson)),
    SEASON_TIER: odulKodlari(sezonKademeleri.map(satir => satir.itemsJson)),
  };

  return haritaKur(katalogSatirlari, sahipSatirlari, { bayraklar, veriUyelikleri });
}
