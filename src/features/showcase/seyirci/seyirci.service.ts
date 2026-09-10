/**
 * ═══ SEYİRCİ SERVİSİ — başkasının vitrinini OKUMA ucu ══════════════════════
 *
 * Bu servis YALNIZ OKUR. Slot satın alma akışına, teklif rayına, LFA
 * mekaniğine ve mevcut `showcase.service.ts`e HİÇ DOKUNMAZ.
 *
 * ═══ ÇAPA: `username`, ham `userId` DEĞİL ═══════════════════════════════════
 * Ölçüm: sıralama satırı `delete r._userId` ile iç anahtarı SİLER (kasıtlı),
 * arkadaş satırı ise `id: row.friend.id` taşır. İki yüzey tek uçtan beslensin
 * diye çapa OLARAK HER İKİSİNDE DE bulunan alan seçildi: `username`
 * (`User.username` @unique). Ham `userId` ne istenir ne kabul edilir — böylece
 * tahta satırına iç anahtar geri konmak zorunda kalmaz.
 *
 * ═══ SIRA KAYNAĞI TEK ═══════════════════════════════════════════════════════
 * Kapı `lfaSira` (Postgres, listeyle AYNI sıralama anahtarı, botlar dışarıda)
 * ile kurulur. Ödül worker'ının Redis ZSET lexicografik sırası KULLANILMAZ:
 * iki farklı sıra = ikiz-ekran kusuru.
 */

import prisma from '../../../core/config/db';
import logger from '../../../core/config/logger';
import { HttpError } from '../../../core/types/error';
import { prismaProblems } from '../../../utils/problems';
import { resolveCurrentPeriod } from '../../../utils/time';
import { kimlikSatirlariniTopla, lfaSira } from '../../leaderboard/leaderboard.service';
import { showcaseSlotsFor } from '../../user/cosmetic-purchase.service';
import { seyirciZarfi, SeyirciZarfi, tamamlananHatlar } from './seyirci.cevap';
import { DonemTipi, seyirciKapisi, SiraGirdisi, vitrinKalemi } from './seyirci.kapi';

/** Kapının baktığı canlı dönemler. ALL_TIME KASITLI YOK: seyirci CANLI durur. */
const DONEMLER: readonly DonemTipi[] = ['DAILY', 'WEEKLY', 'MONTHLY'];

const KIMLIK_ONEKLERI = ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const;

export async function seyirciVitrini(
  viewerId: string,
  username: string,
): Promise<SeyirciZarfi> {
  try {
    const hedef = await prisma.user.findUnique({
      where: { username },
      // ⚠ SELECT DAR TUTULUR: `include`/tam satır, DTO'ya sızma kusurunun
      // en sık kaynağıdır. E-posta, bakiye, sağlayıcı, cihaz — İSTENMEZ.
      select: {
        id: true,
        username: true,
        name: true,
        avatarUrl: true,
        showcase: true,
        showcaseSlotBonus: true,
      },
    });
    if (!hedef) throw new HttpError(404, 'Player not found');

    const viewerIsOwner = hedef.id === viewerId;

    // ① KAPI — üç canlı dönem, TEK sıra kaynağı.
    const siralar: SiraGirdisi[] = await Promise.all(
      DONEMLER.map(async (d): Promise<SiraGirdisi> => {
        const { periodType, periodStart } = resolveCurrentPeriod(d);
        const s = await lfaSira(hedef.id, periodType, periodStart);
        return { periodType: d, rank: s?.rank ?? null };
      }),
    );
    const durum = seyirciKapisi(siralar);

    // ② Vitrin kapalı VE izleyen sahibi değilse: satır bile çekilmez.
    //    "Gizlenmiş" değil, HENÜZ AÇILMAMIŞ — ve kural zarfın içinde yazılı.
    if (!durum.witnessed && !viewerIsOwner) {
      return seyirciZarfi({
        durum,
        viewerIsOwner,
        player: {
          username: hedef.username,
          name: hedef.name ?? null,
          avatarUrl: hedef.avatarUrl ?? '',
        },
        relics: [],
        lines: [],
      });
    }

    // ③ Relic'ler — sahibin YERLEŞTİRDİĞİ sırayla, slot hakkı kadar.
    //    Tavan `showcaseSlotsFor` ile AYNI kaynaktan gelir (yazma yolu da onu
    //    kullanır); burada ikinci bir sayı hardcode edilseydi iki taraf farklı
    //    gerçek anlatırdı.
    const tavan = showcaseSlotsFor(hedef.showcaseSlotBonus);
    const idler = hedef.showcase.slice(0, tavan);
    const satirlar = idler.length
      ? await prisma.userItem.findMany({
          where: { id: { in: idler }, userId: hedef.id },
          select: {
            id: true,
            level: true,
            acquisition: true,
            gildedAt: true,
            item: { select: { name: true, imageUrl: true } },
          },
        })
      : [];
    const harita = new Map(satirlar.map(s => [s.id, s]));
    const relics = idler
      .map(id => harita.get(id))
      .filter((s): s is (typeof satirlar)[number] => Boolean(s))
      // ⚠ TEK SÜZGEÇ: satır burada elle çizilmez. `vitrinKalemi` beyaz listedir;
      //   elle çizim, beyaz listeyi bir SÜS hâline getirirdi.
      .map(s =>
        vitrinKalemi({
          name: s.item.name,
          imageUrl: s.item.imageUrl,
          level: s.level,
          acquisition: s.acquisition,
          gildedAt: s.gildedAt,
        }),
      );

    // ④ Tamamlanan kimlik hatları — kural `unvanHesapla`nın kendisidir.
    const kimlikSatirlari = await prisma.userItem.findMany({
      where: {
        userId: hedef.id,
        quantity: { gt: 0 },
        item: { OR: KIMLIK_ONEKLERI.map(p => ({ itemCode: { startsWith: p } })) },
      },
      select: { userId: true, acquisition: true, item: { select: { itemCode: true } } },
    });
    const { codesByUser, kazanilanKodlar } = kimlikSatirlariniTopla(kimlikSatirlari);
    const lines = tamamlananHatlar(
      codesByUser.get(hedef.id) ?? new Set<string>(),
      kazanilanKodlar.get(hedef.id) ?? new Set<string>(),
    );

    logger.info('showcase.witness.read', {
      viewerIsOwner,
      witnessed: durum.witnessed,
      relicCount: relics.length,
      lineCount: lines.length,
    });

    return seyirciZarfi({
      durum,
      viewerIsOwner,
      player: {
        username: hedef.username,
        name: hedef.name ?? null,
        avatarUrl: hedef.avatarUrl ?? '',
      },
      relics,
      lines,
    });
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Showcase.witness');
  }
}
