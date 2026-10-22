import { ListItemRequest } from '../../../core/types/schema';
import { seferAcikKapisi, seferdeMi } from '../../sefer/sefer.service';
import logger from '../../../core/config/logger';
import { buildWhere } from '../../../utils/filter-parser';
import { buildOrderBy } from '../../../utils/deployment-by';
import { listWithCursorKeyset } from '../../../utils/cursor-helper';
import { Prisma, UserItemReservationStatus, MarketItemReservationStatus } from '@prisma/client';
import { USER_ITEM_SORT_CFG, USER_ITEM_CURSOR_DEFAULTS } from './user.item.config';
import {
  EquippedGameItemView,
  SkEsyaGorunumu,
  UserGameItemView,
  UserItemDetailView,
  UserItemListView,
} from './user.item.types';
import { prismaProblems } from '../../../utils/problems';
import { ErrorCode, HttpError, oyuncuHatasi } from '../../../core/types/error';
import prisma from '../../../core/config/db';
import { ItemAcquisition } from './kazanim';
import { kazanimIziniYukselt } from './kazanim.db';
import { reserveItemCommandSchema, transferItemCommandSchema } from './user.item.schema';
import { TxOnly, Tx } from '../../../core/config/db';
import { syncBadgeOnEquipChange } from '../../v3-badge/badge.service';
import { invalidateEquippedEffectsCache } from '../../lfa/lfa.service';
import { cinsAd, hydrateRows } from '../../../core/i18n/content-hydrate';
import { SK_AKTARIM_HATA_KODU, SK_AKTARIM_METNI, SK_AKTARIM_METNI_TR, skAktarilamazMi } from '../../sk-klavye/aktarim.rules';
import { COSMETIC_BY_ID } from '../../sk-klavye/cosmetics.rules';
import { klavyeDTO } from '../../sk-klavye/klavye.service';
import { H2O_UNIT_SCALE } from '../../sk-cekirdek/para.rules';

/**
 * S2-k · SK satırlarının gerçek hâli (`UserItemListView.sk`, tip belgesi orada).
 * Tek toplu sorgu (klavye/Master `SkKeyboard.userItemId`); kozmetik
 * `cosmeticVariant` → katalog; H2O centi → birim. SK olmayan satıra dokunmaz.
 * `name` SK satırında gerçek ada çekilir (klavye "Satoshi's Keyboard Standard +0",
 * kozmetik "Amber Phosphor"); katalogda olmayan kozmetik varyantı ad UYDURMAZ.
 */
async function skAlanlariniGiydir(
  db: Tx,
  rows: Array<{ id: string; itemCode: string; level?: number; quantity: number; name: string; sk?: SkEsyaGorunumu }>,
): Promise<void> {
  const klavyeSatirlari = rows.filter((r) => r.itemCode === 'SK_KEYBOARD' || r.itemCode === 'SK_MASTER');
  const kozmetikSatirlari = rows.filter((r) => r.itemCode === 'SK_COSMETIC');
  const [klavyeler, kozmetikler] = await Promise.all([
    klavyeSatirlari.length
      ? db.skKeyboard.findMany({ where: { userItemId: { in: klavyeSatirlari.map((r) => r.id) } } })
      : Promise.resolve([]),
    kozmetikSatirlari.length
      ? db.userItem.findMany({ where: { id: { in: kozmetikSatirlari.map((r) => r.id) } }, select: { id: true, cosmeticVariant: true } })
      : Promise.resolve([]),
  ]);
  const klavyeOf = new Map(klavyeler.map((k) => [k.userItemId, k]));
  const varyantlar = new Map(kozmetikler.map((k) => [k.id, k.cosmeticVariant]));
  for (const r of rows) {
    if (r.itemCode === 'SK_KEYBOARD' || r.itemCode === 'SK_MASTER') {
      const k = klavyeOf.get(r.id);
      if (!k) continue; // 1:1 bağı yoksa sayı uydurulmaz — alan yok
      const d = klavyeDTO(k);
      r.name = d.name;
      r.sk = {
        kind: d.kind,
        keyboardId: d.id,
        tier: d.tier,
        plus: d.plus,
        leverage: d.leverage,
        name: d.name,
        serial: d.serial,
        season: d.season,
        equipped: d.equipped,
        trial: k.trialEndsAt != null || (k.status === 'EMBER' && !k.legend),
        trialEndsAt: d.trialEndsAt,
        status: d.status,
        legend: d.legend,
        transferable: false,
      };
    } else if (r.itemCode === 'SK_COSMETIC') {
      const varyant = varyantlar.get(r.id) ?? null;
      const def = varyant ? COSMETIC_BY_ID[varyant] : undefined;
      if (def) r.name = def.name;
      r.sk = {
        kind: 'COSMETIC',
        cosmeticId: def?.id ?? null,
        name: def?.name ?? r.name,
        rarity: def?.rarity ?? null,
        cosmeticKind: def?.kind ?? null,
        serial: r.level ?? 0,
        transferable: false, // DERSLER KARAR 46 — `sk-klavye/aktarim.rules`
      };
    } else if (r.itemCode === 'H2O') {
      r.sk = { kind: 'CURRENCY', unit: 'H2O', amount: r.quantity / H2O_UNIT_SCALE, unitScale: H2O_UNIT_SCALE };
    }
  }
}

/** Kullanıcının item'larını listeler (paged/list) — availableQuantity her zaman hesaplanır.
 *  S-06: `locale` verilirse betimleyici alanlar (description) ContentTranslation'dan
 *  giydirilir — adlar [K] EN kalır, çevirisiz satır EN fallback. */
export async function getUserItems(req: ListItemRequest, userId: string, locale?: string) {
  try {
    const { search, query, cursor, limit, sort } = req.query;
    logger.debug('user.items.list.start', { userId, cursor, limit, sort });

    const baseWhere = buildWhere({
      search,
      query,
      searchFields: [], // istersen item.name vb. ekleyebiliriz
    });

    // 🔴 SIFIR BAKİYE "YOK" DEĞİL "0" (Server COIN dilimi, 2026-10-02; iOS K3 ölçtü).
    // `quantity > 0` süzgeci iki satırı yutuyordu: (1) coin satırı — adet
    // `quantityE8`dedir, `quantity` DB kilidiyle daima 0 ⇒ Kasa'dan alınan
    // coin envanterde HİÇ görünmüyordu; (2) GOLD 0 — çip `itemCode==GOLD`
    // sorgusu boş döner, oyuncu "-" görür. Coin satırı (E8 dolu, 0 dahil) ve
    // GOLD satırı her bakiyede döner; öteki eşyalar bayt bayt eski kural.
    const where: Prisma.UserItemWhereInput = {
      AND: [
        baseWhere,
        { userId },
        { OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] },
      ],
    };

    const orderByRaw = buildOrderBy(sort, USER_ITEM_SORT_CFG, USER_ITEM_CURSOR_DEFAULTS);
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    // 1) sayfa verisini çek
    const page = await listWithCursorKeyset<
      Prisma.UserItemWhereInput,
      Prisma.UserItemGetPayload<{ include: { item: true } }>,
      UserItemListView
    >({
      prismaFindMany: args =>
        prisma.userItem.findMany({
          ...(args as Prisma.UserItemFindManyArgs),
          include: { item: true },
        }),
      sortCfg: USER_ITEM_SORT_CFG,
      cursorDefaults: USER_ITEM_CURSOR_DEFAULTS,
      where,
      orderByRaw,
      cursor: cursor ? String(cursor) : undefined,
      limit: take,
      mapRow: userItem => ({
        id: userItem.id,
        userId: userItem.userId,
        itemId: userItem.item.id,
        itemCode: userItem.item.itemCode,
        quantity: userItem.quantity,
        // geçici; aşağıda gerçek available ile güncellenecek
        availableQuantity: userItem.quantity,
        level: userItem.level,
        consumable: userItem.item.consumable,
        name: userItem.item.name,
        description: userItem.item.description,
        imageUrl: userItem.item.imageUrl,
        createdAt: userItem.createdAt,
        metadata: userItem.item.metadata,
        // Veteran yaldızlama (kozmetik — kullanımla kazanılır, satılamaz).
        masteryCount: userItem.masteryCount,
        gildedAt: userItem.gildedAt ? userItem.gildedAt.toISOString() : null,
        /**
         * 🔴 KÖKEN İSTEMCİYE GÖNDERİLİR (M3, 2026-08-27) — ve sebebi bir
         * KÖRLÜKTÜR.
         *
         * `origin: 'PURCHASE'` bir kopya hediye/takas/ilan EDİLEMEZ
         * (GEREK-1353, kapı `transferUserItem`in içinde). Ama istemci bu
         * alanı GÖRMÜYORDU: oyuncu hediye edilemeyecek bir nesneyi seçer,
         * gönderir ve ancak o zaman reddedilirdi. Kural doğru, ama oyuncu
         * kuralı ancak ÇARPINCA öğrenir.
         *
         * ⚠ Bu bir yetki değil bir GÖRÜNÜRLÜK alanı: karar yine sunucuda.
         * İstemci onu yalnız "bu kalem gri" demek için kullanır; hiçbir
         * kapıyı istemciye taşımaz ([[feedback_cast_iddiadir]] kardeşi —
         * istemcinin bildiği şey bir iddiadır, kapı değil).
         */
        origin: userItem.origin,
        /**
         * 🔴 KAZANIM İZİ İSTEMCİYE GÖNDERİLİR (PK-doktrin-09, 2026-09-07).
         *
         * Kalemin şikâyeti şuydu: *"kazanılmış ile satın alınmış parça
         * ekranda BİREBİR AYNI görünüyor"*. Satıra bir kolon eklemek o
         * şikâyeti KAPATMAZ — kolon varsa ama API göndermiyorsa oyuncu için
         * hiçbir şey değişmez ([[feedback_var_olmak_anlamli_degil]]: bir
         * alanın VAR OLMASI anlamlı olması değildir).
         *
         * `acquisition` ROZETİ belirler: yalnız `EARNED_*` rozet basar,
         * `UNKNOWN` BASMAZ (göçte kanıt uydurulmadı). `sourceLabel` rozetin
         * ALTINDAKİ satırdır ("Sezon 3 · Rütbe 12").
         *
         * ⚠ `origin`in İKİZİ DEĞİL: o "satılabilir mi" (para güvenliği), bu
         *   "kazanıldı mı" (mülkiyet kanıtı) — ZIT YÖNLÜ iki kafes.
         *   Sözlük ve çökme kuralı: `./kazanim.ts`.
         */
        acquisition: userItem.acquisition,
        sourceLabel: userItem.sourceLabel,
        // Coin satırında adet E8 tamsayı METNİ; genel satırda alan YOK (bayt bayt eski).
        ...(userItem.quantityE8 != null
          ? {
              coinSymbol: userItem.item.coinSymbol,
              quantityE8: userItem.quantityE8.toString(),
              availableQuantityE8: userItem.quantityE8.toString(),
            }
          : {}),
      }),
    });

    // 2) tek sorguda aktif rezervleri topla ve available'ı güncelle
    if (page.data.length > 0) {
      const userItemIds = page.data.map(r => r.id);

      // Eski Store sistemi rezervasyonları
      const storeHolds = await prisma.userItemReservation.groupBy({
        by: ['userItemId'],
        where: {
          userItemId: { in: userItemIds },
          status: UserItemReservationStatus.ACTIVE,
        },
        _sum: {
          quantity: true,
          consumedQuantity: true,
        },
      });

      // Yeni Marketplace V2 sistemi rezervasyonları
      const marketHolds = await prisma.marketItemReservation.groupBy({
        by: ['userItemId'],
        where: {
          userItemId: { in: userItemIds },
          status: MarketItemReservationStatus.ACTIVE,
        },
        _sum: {
          quantity: true,
          consumedQuantity: true,
          quantityE8: true,
          consumedQuantityE8: true,
        },
      });

      // Store holdları map'e çevir
      const storeHoldMap = new Map<string, number>(
        storeHolds.map(h => {
          const q = Number(h._sum.quantity ?? 0);
          const cq = Number(h._sum.consumedQuantity ?? 0);
          return [h.userItemId, Math.max(q - cq, 0)];
        }),
      );

      // Market holdları map'e çevir
      const marketHoldMap = new Map<string, number>(
        marketHolds.map(h => {
          const q = Number(h._sum.quantity ?? 0);
          const cq = Number(h._sum.consumedQuantity ?? 0);
          return [h.userItemId, Math.max(q - cq, 0)];
        }),
      );

      for (const row of page.data) {
        const storeHold = storeHoldMap.get(row.id) ?? 0;
        const marketHold = marketHoldMap.get(row.id) ?? 0;
        const totalHold = storeHold + marketHold;
        row.availableQuantity = Math.max(row.quantity - totalHold, 0);
      }

      // Coin satırı: kullanılabilir = quantityE8 − (rezerve − tüketilen) E8 (emir yolu ile aynı formül).
      const marketHoldE8 = new Map<string, bigint>(
        marketHolds.map(h => [h.userItemId, (h._sum.quantityE8 ?? 0n) - (h._sum.consumedQuantityE8 ?? 0n)]),
      );
      for (const row of page.data) {
        if (row.quantityE8 == null) continue;
        const kalan = BigInt(row.quantityE8) - (marketHoldE8.get(row.id) ?? 0n);
        row.availableQuantityE8 = (kalan < 0n ? 0n : kalan).toString();
      }
    }

    // S2-k — SK satırlarının gerçek hâli (seri ≠ kademe, centi ≠ H2O, kozmetik adı).
    await skAlanlariniGiydir(prisma, page.data);

    // S-06 — içerik i18n: tek toplu sorgu, EN yolunda sıfır maliyet.
    await hydrateRows(
      'ITEM',
      locale,
      page.data,
      row => row.itemId,
      (row, tr) => {
        if (tr.description) row.description = tr.description;
      },
    );
    for (const row of page.data) row.name = cinsAd(row.itemCode, row.name, locale); // Blok 166 · KARAR 57 d

    logger.info('user.items.list.success.cursor', { count: page.data.length });
    return page;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'User Items');
  }
}

export const getUserItemById = async (
  db: Tx = prisma,
  userItemId: string,
  locale?: string,
  /**
   * İKİZ EKRAN (Server COIN dilimi, 2026-10-02): oyuncu detay ucu liste ile
   * aynı satırları görür — coin satırı (E8 dolu, 0 dahil) ve GOLD 0. İç
   * çağıranlar (rezerv, oda kuşanma) bayrağı vermez: onlar için 0 bakiye
   * eskisi gibi "yok" (404), davranışları bayt bayt aynı.
   */
  sifirBakiyeGorunur = false,
): Promise<UserItemDetailView> => {
  try {
    logger.debug('userItem.get.start', { userItemId });

    // userItem temel bilgileri
    const userItem = await db.userItem.findUnique({
      where: sifirBakiyeGorunur
        ? { id: userItemId, OR: [{ quantity: { gt: 0 } }, { quantityE8: { not: null } }, { item: { itemCode: 'GOLD' } }] }
        : { id: userItemId, quantity: { gt: 0 } },
      select: {
        userId: true,
        itemId: true,
        quantity: true,
        quantityE8: true,
        level: true,
        // KÖKEN ALANLARI — `select` onları taşımazsa detay ucu KÖR kalır ve
        // liste ile detay AYNI nesne için FARKLI şey söyler
        // ([[feedback_ikiz_ekran]]). Dar `select` bu körlüğün TAM sebebiydi.
        origin: true,
        acquisition: true,
        sourceLabel: true,
        item: {
          select: {
            id: true,
            itemCode: true,
            consumable: true,
            name: true,
            description: true,
            imageUrl: true,
            gameId: true,
            categoryId: true,
            game: { select: { name: true } },
            category: { select: { name: true } },
            metadata: true,
            coinSymbol: true,
          },
        },
      },
    });

    if (!userItem) {
      throw new HttpError(
        404,
        `user item ${userItemId} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }

    // aktif rezervleri topla (Eski Store sistemi)
    const storeHoldAgg = await db.userItemReservation.aggregate({
      where: { userItemId, status: UserItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true },
    });

    // aktif rezervleri topla (Yeni Marketplace V2 sistemi)
    const marketHoldAgg = await db.marketItemReservation.aggregate({
      where: { userItemId, status: MarketItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true, quantityE8: true, consumedQuantityE8: true },
    });

    const storeHold = Math.max(
      (storeHoldAgg._sum.quantity ?? 0) - (storeHoldAgg._sum.consumedQuantity ?? 0),
      0,
    );
    const marketHold = Math.max(
      (marketHoldAgg._sum.quantity ?? 0) - (marketHoldAgg._sum.consumedQuantity ?? 0),
      0,
    );
    const activeHold = storeHold + marketHold;
    const available = Math.max(userItem.quantity - activeHold, 0);

    const view: UserItemDetailView = {
      id: userItemId,
      userId: userItem.userId,
      itemId: userItem.item.id,
      itemCode: userItem.item.itemCode,
      quantity: userItem.quantity, // total owned
      availableQuantity: available, // her daim net available
      level: userItem.level,
      consumable: userItem.item.consumable,
      name: userItem.item.name,
      description: userItem.item.description,
      imageUrl: userItem.item.imageUrl,
      gameId: userItem.item.gameId ?? undefined,
      categoryId: userItem.item.categoryId ?? undefined,
      game: userItem.item.game?.name,
      category: userItem.item.category?.name,
      metadata: userItem.item.metadata,
      /**
       * 🔴 İKİZ EKRAN — DETAY UCU KÖR KALMIŞTI (2026-09-07 ölçümü).
       * `origin` LİSTE ucuna 2026-08-27'de eklendi ("oyuncu kuralı ancak
       * ÇARPINCA öğreniyor") ama DETAY ucu onu hiç taşımadı: aynı nesneye
       * listeden bakınca köken görünüyor, detayına girince KAYBOLUYORDU.
       * Tek yerde kapatılan kusur İKİZİNDE yaşar
       * ([[feedback_ikiz_ekran]]) — üç alan da her iki detay ucuna konuldu.
       */
      origin: userItem.origin,
      acquisition: userItem.acquisition,
      sourceLabel: userItem.sourceLabel,
    };
    // İKİZ EKRAN — coin satırında liste ile aynı E8 alanları (genel satırda YOK).
    if (userItem.quantityE8 != null) {
      const kalan =
        userItem.quantityE8 - ((marketHoldAgg._sum.quantityE8 ?? 0n) - (marketHoldAgg._sum.consumedQuantityE8 ?? 0n));
      view.coinSymbol = userItem.item.coinSymbol;
      view.quantityE8 = userItem.quantityE8.toString();
      view.availableQuantityE8 = (kalan < 0n ? 0n : kalan).toString();
    }

    // S2-k — ikiz ekran: detay da liste ile aynı SK alanını taşır.
    await skAlanlariniGiydir(db, [view]);

    // S-06 — içerik i18n (tek satır dizi; EN yolunda sıfır sorgu).
    await hydrateRows(
      'ITEM',
      locale,
      [view],
      v => v.itemId,
      (v, tr) => {
        if (tr.description) v.description = tr.description;
      },
    );
    view.name = cinsAd(view.itemCode, view.name, locale); // Blok 166 · KARAR 57 d

    logger.info('userItem.get.success', { userItemId });
    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
};

export const getUserItemByItemId = async (
  db: Tx = prisma,
  userId: string,
  itemId: string,
  level: number = 0,
): Promise<UserItemDetailView> => {
  try {
    logger.debug('userItem.getByItemId.start', { userId, itemId, level });

    // userId, itemId, level ile unique constraint kullanarak userItem'ı bul
    const userItem = await db.userItem.findUnique({
      where: { user_item_unique_user_item: { userId, itemId, level } },
      select: {
        id: true,
        userId: true,
        itemId: true,
        quantity: true,
        level: true,
        // KÖKEN ALANLARI — `select` onları taşımazsa detay ucu KÖR kalır ve
        // liste ile detay AYNI nesne için FARKLI şey söyler
        // ([[feedback_ikiz_ekran]]). Dar `select` bu körlüğün TAM sebebiydi.
        origin: true,
        acquisition: true,
        sourceLabel: true,
        item: {
          select: {
            id: true,
            itemCode: true,
            consumable: true,
            name: true,
            description: true,
            imageUrl: true,
            gameId: true,
            categoryId: true,
            game: { select: { name: true } },
            category: { select: { name: true } },
            metadata: true,
          },
        },
      },
    });

    if (!userItem) {
      throw new HttpError(
        404,
        `user item with userId ${userId} and itemId ${itemId} is not found`,
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }

    // aktif rezervleri topla (Eski Store sistemi)
    const storeHoldAgg = await db.userItemReservation.aggregate({
      where: { userItemId: userItem.id, status: UserItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true },
    });

    // aktif rezervleri topla (Yeni Marketplace V2 sistemi)
    const marketHoldAgg = await db.marketItemReservation.aggregate({
      where: { userItemId: userItem.id, status: MarketItemReservationStatus.ACTIVE },
      _sum: { quantity: true, consumedQuantity: true },
    });

    const storeHold = Math.max(
      (storeHoldAgg._sum.quantity ?? 0) - (storeHoldAgg._sum.consumedQuantity ?? 0),
      0,
    );
    const marketHold = Math.max(
      (marketHoldAgg._sum.quantity ?? 0) - (marketHoldAgg._sum.consumedQuantity ?? 0),
      0,
    );
    const activeHold = storeHold + marketHold;
    const available = Math.max(userItem.quantity - activeHold, 0);

    const view: UserItemDetailView = {
      id: userItem.id,
      userId: userItem.userId,
      itemId: userItem.item.id,
      itemCode: userItem.item.itemCode,
      quantity: userItem.quantity, // total owned
      availableQuantity: available, // her daim net available
      level: userItem.level,
      consumable: userItem.item.consumable,
      name: userItem.item.name,
      description: userItem.item.description,
      imageUrl: userItem.item.imageUrl,
      gameId: userItem.item.gameId ?? undefined,
      categoryId: userItem.item.categoryId ?? undefined,
      game: userItem.item.game?.name,
      category: userItem.item.category?.name,
      metadata: userItem.item.metadata,
      // İKİZİN İKİZİ — gerekçe yukarıdaki `getUserItemById` başlığında.
      origin: userItem.origin,
      acquisition: userItem.acquisition,
      sourceLabel: userItem.sourceLabel,
    };

    logger.info('userItem.getByItemId.success', { userId, itemId, userItemId: userItem.id });
    return view;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
};

export const reserveUserItemReservation = async (tx: TxOnly, cmd: unknown) => {
  try {
    const data = reserveItemCommandSchema.parse(cmd);
    logger.debug('userItem.reserve.start', { ...data });
    // Serialize reservations per user item to prevent concurrent double-listing.
    await tx.$queryRaw`SELECT id FROM "UserItem" WHERE id = ${data.userItemId} FOR UPDATE`;
    await seferAcikKapisi(tx, data.userItemId); // KARAR 126 b: yoldaki parça ilana ayrılmaz
    const userItem = await getUserItemById(tx, data.userItemId);
    if (userItem.availableQuantity < data.quantity) {
      throw new HttpError(409, 'INSUFFICIENT_AVAILABLE_QUANTITY', undefined, ErrorCode.CONFLICT);
    }
    const created = await tx.userItemReservation.create({
      data: {
        ...data,
        userId: userItem.userId,
        itemId: userItem.itemId,
        status: UserItemReservationStatus.ACTIVE,
        consumedQuantity: 0,
      },
    });
    logger.info('userItem.reserve.success', { userItemId: created.userItemId });
    return created;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemReservation');
  }
};

export async function releaseUserItemReservation(tx: TxOnly, storeItemId: string) {
  try {
    logger.debug('userItem.release.start', { storeItemId });

    // unique olduğundan findUnique kullanılabilir (schema'da unique olmalı)
    const res = await tx.userItemReservation.findUnique({
      where: { storeItemId }, // <-- @unique(storeItemId)
      select: { id: true, status: true },
    });

    if (!res) {
      logger.info('userItem.release.skip', { storeItemId, reason: 'no_reservation' });
      return { released: false };
    }
    if (res.status !== UserItemReservationStatus.ACTIVE) {
      logger.info('userItem.release.skip', { storeItemId, reason: `status_${res.status}` });
      return { released: false };
    }

    await tx.userItemReservation.update({
      where: { storeItemId },
      data: { status: UserItemReservationStatus.CANCELLED },
    });

    logger.info('userItem.release.success', { storeItemId, reservationId: res.id });
    return { released: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemReservation');
  }
}

export async function soldoutUserItemReservation(tx: TxOnly, storeItemId: string) {
  try {
    logger.debug('userItem.soldout.start', { storeItemId });

    const res = await tx.userItemReservation.findUnique({
      where: { storeItemId },
      select: { id: true, status: true, quantity: true },
    });

    if (!res) {
      logger.info('userItem.soldout.skip', { storeItemId, reason: 'no_reservation' });
      return { updated: false };
    }
    if (res.status !== UserItemReservationStatus.ACTIVE) {
      logger.info('userItem.soldout.skip', { storeItemId, reason: `status_${res.status}` });
      return { updated: false };
    }

    await tx.userItemReservation.update({
      where: { storeItemId },
      data: {
        status: UserItemReservationStatus.SOLDOUT,
        consumedQuantity: res.quantity, // tamamını tüket
      },
    });

    logger.info('userItem.soldout.success', { storeItemId, reservationId: res.id });
    return { updated: true };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemReservation');
  }
}

/**
 * SK klavye/Master/kozmetik aktarılamaz → 409 `SK_ITEM_NOT_TRANSFERABLE` (emanet
 * yazan SK hediyesi ve ilan noktaları da çağırır; DERSLER KARAR 46). Oyuncu
 * cümlesi `details: {itemCode, en, tr}` düz, istemciye açık (DERSLER KARAR 85 c).
 */
export function skAktarimKapisi(itemCode: string | null | undefined): void {
  if (skAktarilamazMi(itemCode)) {
    throw oyuncuHatasi(409, SK_AKTARIM_HATA_KODU, { itemCode }, { en: SK_AKTARIM_METNI, tr: SK_AKTARIM_METNI_TR });
  }
}

export async function transferUserItem(tx: TxOnly, cmd: unknown) {
  const data = transferItemCommandSchema.parse(cmd);
  const { fromUserItemId, toUserId, itemId, quantity } = data;

  logger.debug('userItem.transfer.start', { fromUserItemId, toUserId, itemId, quantity });

  const seller = await tx.userItem.findUnique({
    where: { id: fromUserItemId },
    select: { id: true, userId: true, itemId: true, quantity: true, origin: true, item: { select: { itemCode: true } } },
  });
  if (!seller)
    throw new HttpError(
      404,
      `user item ${fromUserItemId} is not found`,
      undefined,
      ErrorCode.ENTITY_NOT_FOUND,
    );
  if (seller.itemId !== itemId) throw new HttpError(400, 'ITEM_MISMATCH');
  if (seller.userId === toUserId) throw new HttpError(400, 'CANNOT_TRANSFER_TO_SAME_USER');

  // 🔒 SK EŞYA KİLİDİ (S2-k, 2026-10-02) — klavye (deneme dahil) ve Master
  // başka oyuncuya GEÇMEZ: hediye · takas · user store · v3-exchange hepsi bu
  // geçitten geçer. Klavye `UserItem` + `SkKeyboard` 1:1'dir; burası yalnız
  // `UserItem`ı taşırdı ve `SkKeyboard` göndericide kalırdı. Kural ve gerekçe:
  // `sk-klavye/aktarim.rules.ts`.
  skAktarimKapisi(seller.item.itemCode);
  await seferAcikKapisi(tx, fromUserItemId); // KARAR 126 b: yoldaki parça başka oyuncuya geçmez

  // 🔴 NAKİT→GOLD AKLAMA RAYI — KAPI BURADA, İLAN NOKTASINDA DEĞİL (GEREK-1353).
  //
  // §4h `createStoreItem`e bir kapı koymuştu: `origin === 'PURCHASE'` olan bir
  // kopya pazarda İLAN EDİLEMEZ. O kapı doğruydu ama YERİ eksikti — ilan tek
  // yol değil. `transferUserItem` bağımsız bir geçittir ve bugün pazar satışını
  // taşıyor; yarın HEDİYE ve TAKAS da onu taşıyacak (M3).
  //
  // Kural yüzeyde değil GEÇTİĞİ YERDE çivilenir ([[feedback_muhur_kapsami_tiptir]]):
  // aksi hâlde hediye özelliği eklendiği gün ray sessizce yeniden açılır ve
  // hiçbir test kırılmaz — çünkü ilan kapısı hâlâ yeşildir.
  //
  // ⚠ Ve bu bir GENİŞLETME değil AYNI kuralın doğru yeri: nakitle gelen bir
  // nesne, hangi yolla olursa olsun, başkasının Gold'una dönüşemez.
  if (seller.origin === 'PURCHASE') {
    throw new HttpError(
      400,
      'Purchased items cannot be transferred',
      undefined,
      'PURCHASED_ITEM_NOT_TRANSFERABLE',
    );
  }

  // 1) Satıcıdan güvenli düş
  const dec = await tx.userItem.updateMany({
    where: { id: fromUserItemId, userId: seller.userId, itemId, quantity: { gte: quantity } },
    data: { quantity: { decrement: quantity } },
  });
  if (dec.count === 0) throw new HttpError(400, 'INSUFFICIENT_QUANTITY');

  // 2) Alıcıya ekle (composite unique: userId+itemId+level)
  // Transfer edilen item aynı level'da alıcıya eklenir
  const sellerItem = await tx.userItem.findUnique({
    where: { id: fromUserItemId },
    select: { level: true },
  });
  const itemLevel = sellerItem?.level ?? 0;
  await tx.userItem.upsert({
    where: { user_item_unique_user_item: { userId: toUserId, itemId, level: itemLevel } },
    update: { quantity: { increment: quantity } },
    // ⚠ `origin: 'EARNED'` AÇIKÇA yazılır. Varsayılan zaten bu — ama yazmak
    // NİYETİ belgeler: transfer edilen kopya alıcı için kazanılmıştır (satın
    // aldı ya da hediye aldı, ikisi de OYUN İÇİ). Varsayılana güvenmek, bir
    // gün varsayılan değişirse rayı sessizce açardı.
    // KAZANIM İZİ: hediye edilen parça ALICI için kazanılmış DEĞİLDİR —
    // rozet basmaz. Vereni kazanmış olması alıcıyı kazanmış yapmaz;
    // aksi hâlde kazanım rozeti hediye rayıyla ÜRETİLEBİLİR olurdu.
    create: {
      userId: toUserId, itemId, level: itemLevel, quantity,
      origin: 'EARNED', acquisition: 'UNKNOWN',
    },
  });

  logger.info('userItem.transfer.success', {
    fromUserItemId,
    sellerId: seller.userId,
    toUserId,
    itemId,
    quantity,
  });

  // KARAR 67: rozet pasifi envantere bağlı — satan uyuyabilir, alan uyanabilir.
  envanterDegisti(seller.userId, seller.item.itemCode);
  envanterDegisti(toUserId, seller.item.itemCode);

  return { transferred: true, quantity };
}

/**
 * KARAR 67 (2026-10-07) — ENVANTER DEĞİŞİNCE LFA ETKİ ÖNBELLEĞİ DÜŞER.
 *
 * Rozet pasifi artık sahipliğe ve sahip olunan en yüksek kopyanın
 * seviyesine bağlı (`v3-badge/pasif.sahiplik.ts`); etkiler 30 sn önbellekte.
 * Bu kavşaklar (`transferUserItem` · `consumeUserItemByCode` ·
 * `addUserItemByCode`) adedi değiştirir → önbellek düşer ki satılan pasif
 * bir sonraki tap'te uyusun, edinilen uyansın. Para birimi satırları
 * (GOLD · H2O) pasif olamaz ve her Ultimate ödemesinde yazılır — onlar için
 * düşürülmez (gereksiz DB turu). Kalan boşluk: transaction commit'inden
 * önce gelen tap eski durumu yeniden önbellekleyebilir → en çok 30 sn.
 */
const PARA_BIRIMI_SATIRLARI = new Set(['GOLD', 'H2O']);
function envanterDegisti(userId: string, itemCode: string | null | undefined): void {
  if (!itemCode || PARA_BIRIMI_SATIRLARI.has(itemCode)) return;
  invalidateEquippedEffectsCache(userId);
}

export async function getUserGameItems(
  userId: string,
  game: string,
  locale?: string,
): Promise<UserGameItemView[]> {
  try {
    logger.debug('user.game.items.get.start', { userId, game });

    const items = await prisma.userItem.findMany({
      where: {
        userId,
        item: { game: { slug: game } },
        quantity: { gt: 0 },
      },
      include: {
        item: true,
        userItemReservations: {
          where: { status: UserItemReservationStatus.ACTIVE },
          select: { quantity: true, consumedQuantity: true },
        },
        marketItemReservations: {
          where: { status: MarketItemReservationStatus.ACTIVE },
          select: { quantity: true, consumedQuantity: true },
        },
        userItemEquipments: {
          where: { gameSlug: game },
          select: { id: true },
        },
      },
    });

    const processedItems = items.map(userItem => {
      const storeReservedAmount = userItem.userItemReservations.reduce(
        (sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0),
        0,
      );
      const marketReservedAmount = userItem.marketItemReservations.reduce(
        (sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0),
        0,
      );
      const totalReservedAmount = storeReservedAmount + marketReservedAmount;
      const availableQuantity = Math.max(userItem.quantity - totalReservedAmount, 0);

      return {
        ...userItem,
        availableQuantity,
      };
    });

    const availableItems = processedItems.filter(item => item.availableQuantity > 0);

    logger.info('user.game.items.get.success', { userId, game, count: availableItems.length });

    // S-06 dalga-2 — LFA/oyun teçhizat listesi içerik i18n (map öncesi:
    // view'da item id taşınmıyor, kaynak satırda erişilebilir).
    await hydrateRows(
      'ITEM',
      locale,
      availableItems,
      it => it.item.id,
      (it, tr) => {
        if (tr.description) it.item.description = tr.description;
      },
    );
    for (const it of availableItems) it.item.name = cinsAd(it.item.itemCode, it.item.name, locale); // Blok 166 · KARAR 57 d

    return availableItems.map(item => ({
      id: item.id,
      name: item.item.name,
      description: item.item.description,
      imageUrl: item.item.imageUrl,
      metadata: item.item.metadata,
      itemCode: item.item.itemCode,
      categoryId: item.item.categoryId,
      availableQuantity: item.availableQuantity,
      equippedCount: item.userItemEquipments.length,
      // KARAR 106 K2 · Blok 300 (add-only): satırın KENDİ seviyesi. `@@unique([userId,
      // itemId, level])` ⇒ aynı kod farklı seviyede ayrı satırdır; kuşanılmamış kart da
      // gerçek seviyeyi okur (kolon NOT NULL, default 0 — sunucu seviye uydurmaz).
      level: item.level,
    }));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
}

/**
 * 🔴 ITEM MİKTARI TAMSAYIDIR — KOLONUN SÖZLEŞMESİNİ KOLONUN SAHİBİ UYGULAR.
 * (2026-08-21, envanter [463]'ün İKİZİ)
 *
 * `UserItem.quantity` `Int`tir. Yarım Gold, yarım Scroll, yarım Master YOKTUR.
 * Ama ne TypeScript ne Prisma bunu denetliyordu:
 *   · imza `quantity: number` — kesri KAPSAR
 *   · Prisma kesirli değeri REDDETMİYOR (ölçüldü, gerçek DB):
 *         decrement: 0.5  → quantity 100 → **100**  (item BEDAVAYA tüketildi)
 *         set 10.5        → **10**
 *         increment: 2.7  → 100 → **102**
 *     Yani niyet ile saklanan üç durumda da AYRIŞIYOR ve hiçbiri hata vermiyor.
 *
 * BU, `MemoryCore`'daki P1X kusurunun İKİZİDİR (ölçek-0 kolona kesirli yazım
 * sessizce yuvarlanıyordu ve para BASIYORDU). Orada kapı kondu; burada
 * kalmıştı — *"tek yerde kapatılan kusur ikizinde yaşar."*
 *
 * ⚠ NEDEN "BUGÜN KESİRLİ VERİ YOK" YETMEZ: en açık yol `grantReward`
 * (`reward.service.ts`) ve imzası `rewards: any` — tip denetlemiyor,
 * SUSTURUYOR. Beslediği JSON `RewardCampaign.rewards` /
 * `LeaderboardRewardTier.rewards` kolonlarından geliyor; yani içerik
 * DEPLOY'SUZ düzenleniyor. Bugün kesirli değer yok (tarandı, 0 isabet) ama
 * yol koddan değil VERİDEN açık: tek bir LiveOps düzeltmesi yeter.
 *
 * NEDEN YUVARLAMAK DEĞİL REDDETMEK: burada [463]'teki gibi "eski veri"
 * çıkmazı YOK (kesirli kayıt sıfır). Ve hata KAPSANIYOR: leaderboard dağıtımı
 * kullanıcı başına try/catch + `failedUserIds` + retry taşıyor, kampanya
 * claim'i ise kendi tx'inde geri sarılıp yeniden denenebiliyor. Yani fırlatmak
 * çıkmaz üretmez; SESSİZ yanlışı GÜRÜLTÜLÜ ve SAYILABİLİR yanlışa çevirir.
 */
function itemMiktariTamsayiOlmali(quantity: number, itemCode: string, islem: string): void {
  if (Number.isInteger(quantity)) return;
  throw new HttpError(
    400,
    `Item quantity must be a whole number (${islem} ${itemCode} received ${quantity})`,
    undefined,
    'ITEM_QUANTITY_NOT_INTEGER',
  );
}

export async function consumeUserItemByCode(
  tx: TxOnly,
  userId: string,
  itemCode: string,
  quantity: number,
  level: number = 0,
) {
  itemMiktariTamsayiOlmali(quantity, itemCode, 'consume');
  try {
    const item = await tx.item.findUnique({
      where: { itemCode },
      select: { id: true },
    });

    if (!item) {
      throw new HttpError(404, `Item ${itemCode} not found`);
    }

    const userItem = await tx.userItem.findUnique({
      where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
    });

    if (!userItem || userItem.quantity < quantity) {
      const errorCode = itemCode === 'GOLD' ? 'INSUFFICIENT_GOLD' : `INSUFFICIENT_${itemCode}`;
      throw new HttpError(400, errorCode, undefined, errorCode);
    }
    await seferAcikKapisi(tx, userItem.id); // KARAR 126 b: yoldaki satır harcanmaz

    const sonuc = await tx.userItem.update({
      where: { id: userItem.id },
      data: { quantity: { decrement: quantity } },
    });
    envanterDegisti(userId, itemCode); // KARAR 67 — pasif uyuyabilir
    return sonuc;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
}

/**
 * GEREK-1353 — bir kopyanın KÖKENİ (PARA GÜVENLİĞİ ekseni).
 * `PURCHASE` yalnız gerçek parayla gelen grant'larda geçilir. Kafes EN
 * KISITLAYICI olana kapanır: karışımda `PURCHASE` yapışır, aksi hâlde bir
 * nakit kopya kazanılmış kopyanın arkasına saklanıp nakit→Gold aklama rayını
 * yeniden açar.
 *
 * ⚠ VARSAYILAN YOKTUR (2026-09-07'de kaldırıldı) — çağrı yeri kökeni AÇIKÇA
 *   yazar, derleyici kapıdır. Bu yorum eskiden "her şey varsayılan EARNED"
 *   diyordu; kod değişti, cümle kalmıştı ([[feedback_yorum_kodu_taklit_eder]]).
 *
 * ⚠ `ItemAcquisition` İLE KARIŞTIRMA: o TERS YÖNLÜ ikinci bir kafestir
 *   (mülkiyet kanıtı, karışımda EN GÜÇLÜ KAZANIM yapışır). Gerekçe:
 *   `src/features/user/item/kazanim.ts`.
 */
export type ItemOrigin = 'EARNED' | 'PURCHASE';

export async function addUserItemByCode(
  tx: TxOnly,
  userId: string,
  itemCode: string,
  quantity: number,
  level: number = 0,
  /**
   * 🔴 VARSAYILAN KALDIRILDI (2026-09-07, PK-doktrin-09/2).
   * Eskiden `= 'EARNED'` idi ve 13 çağrı yerinin 10'u onu örtük kullanıyordu.
   * Örtük bir köken, bir KARAR DEĞİL bir UNUTMADIR: yeni bir yol eklendiğinde
   * satır sessizce `EARNED` doğuyor ve nakit rayında satılabilir hâle
   * geliyordu — bu sabah tam o kapıdan bir nakit→Gold aklama rayı kapatıldı
   * (abonelik grant'ı scroll/equipment/master'ı `PURCHASE` damgalamıyordu).
   * ⇒ Parametre ZORUNLU. Artık DERLEYİCİ kapıdır: köken yazmayan çağrı
   *   derlenmez. Kasıtlı `EARNED`lar da AÇIKÇA yazılır — niyet görünür olur.
   */
  origin: ItemOrigin,
  /**
   * 🔴 KAZANIM İZİ — PK-doktrin-09 / 1. madde (2026-09-07).
   * `origin`in İKİZİ DEĞİL, TERS YÖNLÜ İKİNCİ BİR KAFES: `origin` "satılabilir
   * mi" (para güvenliği, karışımda EN KISITLAYICI yapışır), bu ise "oyuncu
   * KAZANDI mı" (mülkiyet kanıtı, karışımda EN GÜÇLÜ KAZANIM yapışır).
   * ⇒ ZORUNLU, tıpkı `origin` gibi: para birimi satırlarında `'UNKNOWN'`
   *   yazılır — ama YAZILIR. Örtük değer bir KARAR değil bir UNUTMADIR ve
   *   yeni bir kazanım yolu eklendiğinde oyuncunun kanıtı sessizce kaybolur.
   * Sözlük ve çökme kuralı: `./kazanim.ts`.
   */
  acquisition: ItemAcquisition,
  /** Oyuncuya gösterilen köken etiketi ("Sezon 3 · Rütbe 12"); yoksa null. */
  sourceLabel: string | null = null,
) {
  itemMiktariTamsayiOlmali(quantity, itemCode, 'add');
  try {
    const item = await tx.item.findUnique({
      where: { itemCode },
      select: { id: true },
    });

    if (!item) {
      throw new HttpError(404, `Item ${itemCode} not found`);
    }

    // ⚠ KÖKEN YALNIZ YUKARI DOĞRU DEĞİŞİR: bir satır bir kez `PURCHASE`
    // olduysa `EARNED`a DÖNMEZ. `UserItem` kullanıcı+item+level başına TEK
    // satırdır ve karışım olduğunda EN KISITLAYICI köken kazanır — aksi hâlde
    // bir nakit kopya, sonradan gelen kazanılmış bir kopyanın arkasına
    // saklanıp aklama rayını yeniden açardı.
    // (Bedeli yazılı: dürüst kazanılmış kopya da ilan edilemez hale gelir.
    // Köken başına ayrı satır şemayı ve tüm envanter okumalarını büyütür;
    // bugünkü veri onu gerektirmiyor — migration'da gerekçesi var.)
    const satir = await tx.userItem.upsert({
      where: { user_item_unique_user_item: { userId, itemId: item.id, level } },
      update: {
        quantity: { increment: quantity },
        ...(origin === 'PURCHASE' ? { origin: 'PURCHASE' } : {}),
      },
      create: {
        userId,
        itemId: item.id,
        level,
        quantity,
        origin,
        acquisition,
        sourceLabel,
      },
    });

    // ── KAZANIM İZİ YALNIZ YUKARI ÇIKAR ─────────────────────────────────────
    // ⚠ NİYE `upsert.update` İÇİNDE DEĞİL: yükseltme, MEVCUT değerle
    // KARŞILAŞTIRMA gerektiriyor ve Prisma'nın `update`i bunu ifade edemiyor.
    // Önce okuyup sonra yazmak ise bir YARIŞTIR: iki eşzamanlı grant aynı
    // "UNKNOWN"u okur, biri EARNED_RANK biri PURCHASED_GOLD hesaplar ve SON
    // YAZAN kazanır — yani kazanım izi sessizce DÜŞEBİLİR
    // ([[feedback_koruma_zamanlamaya_birakilmaz]]). Bu yüzden karşılaştırma
    // ve yazma TEK ATOMİK CÜMLEDE, veritabanının kendi satır kilidiyle olur.
    //
    // Yükseltme cümlesi TEK YERDE (`kazanim.db.ts`) — `UserItem` satırı üreten
    // öteki yollar da AYNI cümleyi çağırır, kopyalamaz.
    await kazanimIziniYukselt(tx, satir.id, acquisition, sourceLabel);
    envanterDegisti(userId, itemCode); // KARAR 67 — uyuyan pasif uyanabilir
    return satir;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItem');
  }
}

// ============== EQUIPMENT FUNCTIONS ==============

/**
 * Oyuna özel equipped itemleri listeler (slot bilgisi ile).
 */
export async function getEquippedGameItems(
  userId: string,
  gameSlug: string,
): Promise<EquippedGameItemView[]> {
  try {
    logger.debug('user.equipped.items.get.start', { userId, gameSlug });

    // Kullanıcının bu oyundaki tüm itemlerini ve equipment durumlarını çek
    const items = await prisma.userItem.findMany({
      where: {
        userId,
        item: { game: { slug: gameSlug } },
        quantity: { gt: 0 },
      },
      include: {
        item: true,
        userItemEquipments: {
          where: { gameSlug },
          select: { slot: true },
        },
        userItemReservations: {
          where: { status: UserItemReservationStatus.ACTIVE },
          select: { quantity: true, consumedQuantity: true },
        },
        marketItemReservations: {
          where: { status: MarketItemReservationStatus.ACTIVE },
          select: { quantity: true, consumedQuantity: true },
        },
      },
    });

    const processedItems = items.map(userItem => {
      const storeReservedAmount = userItem.userItemReservations.reduce(
        (sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0),
        0,
      );
      const marketReservedAmount = userItem.marketItemReservations.reduce(
        (sum, res) => sum + Math.max((res.quantity ?? 0) - (res.consumedQuantity ?? 0), 0),
        0,
      );
      const totalReservedAmount = storeReservedAmount + marketReservedAmount;
      const availableQuantity = Math.max(userItem.quantity - totalReservedAmount, 0);

      return {
        ...userItem,
        availableQuantity,
      };
    });

    // available > 0 veya equipped olanları filtrele
    const result = processedItems
      .filter(userItem => {
        const isEquipped = userItem.userItemEquipments.length > 0;
        return userItem.availableQuantity > 0 || isEquipped;
      })
      .map(userItem => ({
        id: userItem.id,
        name: userItem.item.name,
        description: userItem.item.description,
        imageUrl: userItem.item.imageUrl,
        metadata: userItem.item.metadata,
        itemCode: userItem.item.itemCode,
        categoryId: userItem.item.categoryId,
        availableQuantity: userItem.availableQuantity,
        equippedSlot: userItem.userItemEquipments[0]?.slot ?? null,
        /**
         * 🔴 KIYAS ÜÇ EKSENİ — buradan DÜŞÜYORLARDI (indeks:21.6, 2026-09-11).
         *
         * Bu `.map()` alanları ELLE seçiyor; DB'de duran ve öteki iki uçta
         * (`getUserItems` listesi, iki detay ucu) GÖNDERİLEN `level` ·
         * `acquisition` · `sourceLabel` tam da KIYASIN YAPILDIĞI yerde
         * düşüyordu. Alanın var olması anlamlı olması değildir
         * ([[feedback_var_olmak_anlamli_degil]]).
         *
         * `@@unique([userId, itemId, level])` ⇒ aynı `itemCode` farklı
         * seviyelerde AYRI SATIRDIR. Üç alan olmadan bu liste rütbeyle
         * kazanılmış `level: 11010` KEYBOARD (kaldıraç 11011x) ile satın
         * alınmış `level: 0` kopyayı (1x) AYIRT EDİLEMEZ gösteriyordu —
         * oyuncu yanlış satırı kuşanınca kazanılmış gücü sessizce kayboluyordu.
         *
         * ⚠ Görünürlük alanı, yetki değil: hiçbir güç/çarpan/skor hesabı
         *   `acquisition`a bakmaz. Rozet kuralı ve çökme: `./kazanim.ts`,
         *   aile kuralı (mislî yığında mühür gösterilmez):
         *   `src/content/koken-muhru/koken-muhru.icerik.ts`.
         */
        level: userItem.level ?? 0,
        acquisition: userItem.acquisition,
        sourceLabel: userItem.sourceLabel,
      }));

    logger.info('user.equipped.items.get.success', { userId, gameSlug, count: result.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemEquipment');
  }
}

/**
 * Bir itemi belirtilen slota takar.
 */
export async function equipUserItem(
  userId: string,
  userItemId: string,
  gameSlug: string,
  slot: number,
) {
  try {
    logger.debug('user.item.equip.start', { userId, userItemId, gameSlug, slot });

    // Only slots 1, 2, 3 are valid — slot 0 does not exist
    if (slot < 1 || slot > 3) {
      throw new HttpError(400, `Invalid slot: ${slot}. Valid slots are 1, 2, 3.`);
    }

    // UserItem'ın bu kullanıcıya ait olduğunu ve ilgili oyuna ait olduğunu kontrol et
    const userItem = await prisma.userItem.findFirst({
      where: {
        id: userItemId,
        userId,
        item: { game: { slug: gameSlug } },
        quantity: { gt: 0 },
      },
      include: { item: true },
    });

    // 🔴 SEFERDEKİ PARÇA KUŞANILAMAZ (21.12). Sefer'in tezi "aktif güçten
    //    GERÇEK bir feragat"tır; feragat geri alınabiliyorsa tez yalandır.
    //    Kilidin birinci yarısı `Sefer.acikAnahtar` üstündeki `@unique`
    //    (aynı parça iki sefere çıkamaz), ikinci yarısı BURASI: seferdeki
    //    parça sahaya dönemez. Biri olmadan öteki yarım kalır.
    if (await seferdeMi(userItemId)) {
      throw new HttpError(
        422,
        'This one is out on the road',
        undefined,
        ErrorCode.VALIDATION_ERROR,
      );
    }

    if (!userItem) {
      throw new HttpError(
        404,
        'UserItem not found or not available',
        undefined,
        ErrorCode.ENTITY_NOT_FOUND,
      );
    }

    // Zaten bu oyunda equipped mı kontrol et
    const existingEquip = await prisma.userItemEquipment.findUnique({
      where: { userItemId_gameSlug: { userItemId, gameSlug } },
    });

    if (existingEquip) {
      // Sadece slot değiştir
      const updated = await prisma.userItemEquipment.update({
        where: { id: existingEquip.id },
        data: { slot },
        include: { userItem: { include: { item: true } } },
      });
      logger.info('user.item.equip.slot.updated', { userId, userItemId, gameSlug, slot });
      return {
        ...updated,
        name: updated.userItem.item.name,
        itemCode: updated.userItem.item.itemCode,
        imageUrl: updated.userItem.item.imageUrl,
        availableQuantity: updated.userItem.quantity,
        equippedCount: 1,
      };
    }

    // Aynı slot'ta başka item var mı? Varsa kaldır (swap)
    await prisma.userItemEquipment.deleteMany({
      where: { userId, gameSlug, slot },
    });

    // Yeni equipment oluştur
    const equipment = await prisma.userItemEquipment.create({
      data: {
        userId,
        userItemId,
        gameSlug,
        slot,
      },
      include: { userItem: { include: { item: true } } },
    });

    logger.info('user.item.equip.success', {
      userId,
      userItemId,
      gameSlug,
      slot,
      equippedCount: 1,
    });

    // Badge paragon otomatik senkronizasyonu
    syncBadgeOnEquipChange(userId, gameSlug).catch(e =>
      logger.warn('[Badge] sync failed after equip', e),
    );

    // 2026-05-05 — Faz 2.1: LFA equipment effects cache 30s TTL ile çalışıyordu;
    // user item taktığında 0-30s bonus invisible kalıyordu. Equip sonrası cache
    // invalidate → bonus anında devreye girer.
    if (gameSlug === 'lfa') {
      invalidateEquippedEffectsCache(userId);
    }

    return {
      ...equipment,
      name: equipment.userItem.item.name,
      itemCode: equipment.userItem.item.itemCode,
      imageUrl: equipment.userItem.item.imageUrl,
      availableQuantity: equipment.userItem.quantity,
      equippedCount: 1,
    };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemEquipment');
  }
}

/**
 * Belirtilen slot'taki itemi çıkarır.
 */
export async function unequipUserItem(userId: string, gameSlug: string, slot: number) {
  try {
    logger.debug('user.item.unequip.start', { userId, gameSlug, slot });

    const deleted = await prisma.userItemEquipment.deleteMany({
      where: { userId, gameSlug, slot },
    });

    if (deleted.count === 0) {
      logger.info('user.item.unequip.skip', { userId, gameSlug, slot, reason: 'no_equipment' });
      return { unequipped: false, equippedCount: 0 };
    }

    logger.info('user.item.unequip.success', { userId, gameSlug, slot });

    // Badge paragon otomatik senkronizasyonu — set kırıldıysa badge deaktif
    syncBadgeOnEquipChange(userId, gameSlug).catch(e =>
      logger.warn('[Badge] sync failed after unequip', e),
    );

    // 2026-05-05 — Faz 2.1: equip ile aynı mantık, çıkarınca da cache temizle
    // ki kalan slot effects taze hesaplansın.
    if (gameSlug === 'lfa') {
      invalidateEquippedEffectsCache(userId);
    }

    return { unequipped: true, equippedCount: 0 };
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'UserItemEquipment');
  }
}
