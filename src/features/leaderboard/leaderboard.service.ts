import { ListItemRequest } from '../../core/types/schema';
import { HttpError } from '../../core/types/error';
import { prismaProblems } from '../../utils/problems';
import logger from '../../core/config/logger';
import { getExcludedRewardUserIds } from '../user/account-link.guard';
import { LeaderboardPeriodType } from '@prisma/client';
import { buildWhere } from '../../utils/filter-parser';
import { buildOrderBy } from '../../utils/deployment-by';
import {
  MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
  MINERIFT_LEADERBOARD_SORT_CFG,
  FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
  FIGHT_ARENA_LEADERBOARD_SORT_CFG,
  MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
  MERGEFALL_LEADERBOARD_SORT_CFG,
  MARKET_LEADERBOARD_CURSOR_DEFAULTS,
  MARKET_LEADERBOARD_SORT_CFG,
  LFA_LEADERBOARD_CURSOR_DEFAULTS,
  LFA_LEADERBOARD_SORT_CFG,
  TME_LEADERBOARD_CURSOR_DEFAULTS,
  STREAK_LEADERBOARD_SORT_CFG,
  STREAK_LEADERBOARD_CURSOR_DEFAULTS,
  TME_LEADERBOARD_SORT_CFG,
} from './leaderboard.config';
import { listWithCursorKeyset } from '../../utils/cursor-helper';
import { kazanilmisMi } from '../user/item/kazanim';
import { oluSlugOlc } from './olu-slug';

/**
 * Dalga 5 — kimlik hattı set tanımları (iOS IdentitySet aynası; seed
 * script'leriyle aynı kod listeleri). Sıralama/skora SIFIR etki — yalnız
 * satır kozmetiği. Kanonik öncelik: bushido > tempest > tetsu.
 *
 * 🔴 BU BAŞLIK "Unvan KAZANILIR, satılamaz" DİYORDU — KOD ONU SÖYLEMİYORDU.
 * Kod yalnız 5 parçanın SAHİPLİĞİNE bakıyor; parçaların NASIL geldiğine
 * değil. Ve Reader'ın 2026-08-11 direktifi (memory project_doktrin_karakterleri)
 * şunu diyor: MEVCUT doktrinler (BUSHIDO/TEMPEST/TETSU) artık KOSTÜMDÜR ve
 * SATILABİLİR; KAZANILAN şey ayrı slottaki DOKTRİN KARAKTERİDİR. Yani bugün
 * unvan, satın alınabilir bir kostüm setinden doğuyordu ve yorum bunu
 * "kazanılır" diye anlatıyordu ([[feedback_yorum_kodu_taklit_eder]] —
 * kusuru ANLATAN cümle kusurun metnini alıntılar).
 *
 * ⇒ BU TURDA YAPILAN: unvan KALDIRILMADI (kaldırmak, setleri toplamış her
 *   oyuncuyu bir gecede unvansız bırakırdı — sessiz kayıp). Bunun yerine
 *   unvan artık KÖKENİNİ TAŞIYOR: `identityTitleEarned` yalnız BEŞ parçanın
 *   BEŞİ DE kazanılmışsa (`acquisition` = `EARNED_*`) true döner.
 *   Ekran artık kazanılmışı satın alınmıştan AYIRABİLİR.
 * ⇒ YAPILMAYAN VE NİYE: unvanı "yalnız kazanılmışa ver" diye KAPATMAK bugün
 *   HERKESİ unvansız bırakırdı — göç dürüst davrandı ve eski satırların
 *   kökeni `UNKNOWN` doğdu (uydurmadık). Kapı, gerçek köken birikince
 *   kapatılabilir; ayrı karakter slotu ise ayrı bir mimari kalemdir.
 */
export const IDENTITY_SETS: ReadonlyArray<{ title: string; codes: string[] }> = [
  {
    title: 'STILL HAND',
    codes: [
      'BUSHIDO_ZANSHIN_BLADE',
      'BUSHIDO_ENSO_BRUSH',
      'BUSHIDO_MUSHIN_KEYS',
      'BUSHIDO_FUDO_EMBER',
      'BUSHIDO_IKKEN_TAIKO',
    ],
  },
  {
    title: 'STORMBORN',
    codes: [
      'TEMPEST_RAIKO_FANG',
      'TEMPEST_ARASHI_KEYS',
      'TEMPEST_KAMINARI_DRUM',
      'TEMPEST_DENKO_COIL',
      'TEMPEST_SUSANOO_BANNER',
    ],
  },
  {
    title: 'UNBROKEN',
    codes: ['TETSU_ANVIL', 'TETSU_HAMMER', 'TETSU_CHAIN', 'TETSU_BRAND', 'TETSU_CORE'],
  },
];
import { Prisma } from '@prisma/client';
import { LeaderboardListView, SiraDurumu } from './leaderboard.types';
import prisma from '../../core/config/db';
import { hasRole } from '../../core/services/permission.service';
import { getSecureContext } from '../../core/config/context';
import { getBotUserIds } from '../bots/bot.identity';
import { resolveCurrentPeriod } from '../../utils/time';
import { getUsdMemoryCoreLeaderboard } from '../memoryCore/memoryCore.service';

export const getLeaderboard = async (
  title: string,
  req: ListItemRequest,
  // 1.11 — ölü slug ölçümü için istemci build'i (kontrolör User-Agent'tan
  // ayrıştırır; yoksa null). Yalnız ölü slug dalında loglanır.
  istek: { appBuild?: string | null } = {},
) => {
  try {
    switch (title) {
      case 'minerift':
        return getMineriftLeaderboard(req);
      case 'fightarena':
        return getFightArenaLeaderboard(req);
      case 'mergefall':
        return getMergefallLeaderboard(req);
      case 'market':
        return getMarketLeaderboard(req);
      case 'memoryCore':
        return getMemoryCoreLeaderboard(req);
      case 'lfa':
        return getLfaLeaderboard(req);
      // 2026-08-11 — İSİM ÇAKIŞMASI ÇÖZÜLDÜ. 'streak' slug'ı MIND LEAGUE'e
      // gidiyordu; TME_ENABLED kapalı olduğu için oyuncu "Streak" seçtiğinde
      // BOŞ liste görüyordu. Gerçek streak defteri ise `/intel/leaderboard/streak`
      // ucunda ayrı yaşıyordu — aynı ad altında iki defter, ana ekran yanlışını
      // gösteriyor. Artık 'streak' GERÇEK seri tahtasıdır; Mind League kendi
      // adını aldı ('mindleague') — silinmedi, taşındı.
      case 'streak':
        return getStreakBoardLeaderboard(req);
      case 'mindleague':
        return getTmeLeaderboard(req);
      // 2026-05-04 — Apple Guideline 2.1 + UI completeness: kalan üç modül
      // (dailychallenge / achievements / wallet) iOS dropdown'da görünür.
      // Backend infra post-launch eklenecek. Şimdilik boş leaderboard döndür
      // (empty state "No rankings yet" tetiklenir, 400 hatası YOK).
      //
      // 1.11 (2026-09-10) — ÖLÇÜM ALETİ: üç slug iOS'tan 2026-09-04'te söküldü;
      // stub'ın silinmesi "saha artık istemiyor" kanıtına bağlı ve prod logu
      // istek yolu taşımıyor. Ölü slug istendiğinde `getEmptyLeaderboard`
      // TEK yapısal satır atar (`leaderboard.olu_slug` — bkz. olu-slug.ts).
      // `case … : return getEmptyLeaderboard` ŞEKLİ KORUNUR: iOS nöbeti
      // (muhurlu_tahta_guard.py) stub kümesini bu desenle okur.
      case 'dailychallenge':
      case 'achievements':
      case 'wallet':
        return getEmptyLeaderboard(req, { slug: title, appBuild: istek.appBuild ?? null });
      default:
        throw new HttpError(400, 'Invalid leaderboard title');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMineriftLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('mineriftLeaderboard.get.start', { cursor, limit, query });
    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);

    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere = {
      periodType,
      periodStart,
      ...whereFilters,
    };
    const orderByRaw = buildOrderBy(
      undefined,
      MINERIFT_LEADERBOARD_SORT_CFG,
      MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
    );
    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));
    const result = await listWithCursorKeyset<
      Prisma.MineriftLeaderboardWhereInput,
      Prisma.MineriftLeaderboardGetPayload<{
        include: { user: true };
      }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.mineriftLeaderboard.findMany({
          ...(args as Prisma.MineriftLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MINERIFT_LEADERBOARD_SORT_CFG,
      cursorDefaults: MINERIFT_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScoreMs.toString(),
      }),
    });
    logger.info('mineriftLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getFightArenaLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('fightArenaLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.FightArenaLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      FIGHT_ARENA_LEADERBOARD_SORT_CFG,
      FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.FightArenaLeaderboardWhereInput,
      Prisma.FightArenaLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.fightArenaLeaderboard.findMany({
          ...(args as Prisma.FightArenaLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: FIGHT_ARENA_LEADERBOARD_SORT_CFG,
      cursorDefaults: FIGHT_ARENA_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        // winRate'i decimal olarak saklıyorsun; .toString UI'da formatlamak için yeterli
        score: row.winRate.toString(), // örn: "58.6723" → UI'da "%58.67" yaparsın
      }),
    });

    logger.info('fightArenaLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMergefallLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('mergefallLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.MergefallLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      MERGEFALL_LEADERBOARD_SORT_CFG,
      MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MergefallLeaderboardWhereInput,
      Prisma.MergefallLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.mergefallLeaderboard.findMany({
          ...(args as Prisma.MergefallLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MERGEFALL_LEADERBOARD_SORT_CFG,
      cursorDefaults: MERGEFALL_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScore.toString(), // Örn: "12840"
      }),
    });

    logger.info('mergefallLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMarketLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('marketLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.MarketLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      MARKET_LEADERBOARD_SORT_CFG,
      MARKET_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.MarketLeaderboardWhereInput,
      Prisma.MarketLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.marketLeaderboard.findMany({
          ...(args as Prisma.MarketLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: MARKET_LEADERBOARD_SORT_CFG,
      cursorDefaults: MARKET_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        // avgPnlPercent da Decimal, string döndürmek en güvenlisi
        score: row.avgPnlPercent.toString(), // UI'da "%123.45" formatı verebilirsin
        _userId: row.userId,
      }),
    });

    // Kazanılmış kimlik kozmetiği — LFA ile AYNI kaynaktan (bkz.
    // `decorateLeaderboardRows`). Bu tahtada eksikti: aynı oyuncu iki
    // sekmede iki farklı kimlikte görünüyordu.
    await decorateLeaderboardRows(result.data as DecoratableRow[]);

    logger.info('marketLeaderboard.get.success', { count: result.data.length });

    // İÇ-A4 — kendi satırın: yalnız ilk sayfa + kimlikli çağrı (LFA emsali).
    const ctx = getSecureContext();
    if (!cursor && ctx?.userId) {
      return { ...result, me: await marketSiram(ctx.userId, periodType, periodStart) };
    }
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getMemoryCoreLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('memoryCoreLeaderboard.get.start', { cursor, limit, query });
    const result = await getUsdMemoryCoreLeaderboard({ cursor, limit });
    logger.info('memoryCoreLeaderboard.get.success', { count: result.data.length });
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

/**
 * KAZANILMIŞ KİMLİK KOZMETİĞİ — tek kaynak (2026-08-29).
 *
 * ═══ KAPATTIĞI KUSUR: AYNI OYUNCU, İKİ SEKMEDE İKİ KİMLİK ══════════════
 * Bu blok `getLfaLeaderboard`ın İÇİNDE inline duruyordu ve kardeş tahtalar
 * onu hiç görmüyordu. Ölçüldü: iOS'ta **tek** satır bileşeni var
 * (`LeaderBoardListView` → `RankUserScore`) ve o bileşen altı alanın
 * ALTISINI da okuyor (`identityBadges` · `identityTitle` · `vipTier` ·
 * `vipColor` · `vipFrameMotif` · `orderCrests`). Yani istemci hazırdı;
 * göndermeyen SUNUCUYDU.
 *
 * Sonuç: oyuncu LFA sekmesinde UNBROKEN unvanı, VIP çerçevesi ve order
 * crest'leriyle görünüyor; **Streak** ve **Mind League** sekmelerinde aynı
 * oyuncu ÇIPLAK. Kazanılmış olan, kazanıldığı yerin dışında yok sayılıyordu
 * ([[feedback_ikiz_ekran]] — tek yerde kapatılan kusur ikizinde yaşar).
 * Ve yön kuralı gereği suçlu istemci değil sunucudur: SwiftUI eksiltilmez,
 * backend geliştirilir ([[feedback_ios_once_gelir]]).
 *
 * ⚠ KAPSAM ÖLÇÜLDÜ, VARSAYILMADI: `leaderboard.service.ts` on tahta
 * fonksiyonu taşıyor ama iOS dropdown'u (`LBModule`) YEDİ sekme gösteriyor
 * ve üçü kasıtlı boş (dailychallenge/achievements/wallet, Guideline 2.1
 * empty-state kararı). `minerift`/`fightarena`/`mergefall` dropdown'da HİÇ
 * YOK. Veri taşıyan dört tahta kalıyor: lfa · market · streak · mindleague
 * — helper tam olarak onlara uygulanır ([[feedback_ham_sayi_yaniltir]]).
 *
 * ⚠ SIRALAMAYA SIFIR ETKİ: hepsi ayrı, sayfa-boyutlu sorgulardır. Kozmetik
 * skoru değiştirmez; kazanılan onur satılmaz.
 */
export interface DecoratableRow {
  _userId?: string;
  identityBadges?: string[];
  identityTitle?: string;
  /**
   * Unvanın KÖKENİ — beş parçanın BEŞİ DE kazanılmışsa `true`.
   * ⚠ Unvanın KENDİSİ bu alandan bağımsız verilir (satın alan da unvanı
   * alır); bu alan yalnız kazanılmışı satın alınmıştan AYIRIR. Ekranda
   * ikisinin aynı görünmesi kalemin ta kendisiydi (PK-doktrin-19).
   */
  identityTitleEarned?: boolean;
  vipTier?: number;
  vipFrameMotif?: string | null;
  vipColor?: string | null;
  orderCrests?: number;
}

export async function decorateLeaderboardRows(rows: DecoratableRow[]): Promise<void> {
  const result = { data: rows };
  // Sergi sahnesi (Ryu Etkisi B5) — sayfadaki kullanıcıların sahip olduğu
  // kimlik hatları rozet olarak eklenir. SATIR KOZMETİĞİ: sıralama/skor
  // sorgusuna sıfır etki (ayrı, sayfa-boyutlu tek indexli sorgu).
  const pageUserIds = (result.data as Array<{ _userId?: string }>)
    .map(r => r._userId)
    .filter((v): v is string => Boolean(v));
  if (pageUserIds.length > 0) {
    const identityItems = await prisma.userItem.findMany({
      where: {
        userId: { in: pageUserIds },
        quantity: { gt: 0 },
        item: {
          OR: [
            { itemCode: { startsWith: 'BUSHIDO_' } },
            { itemCode: { startsWith: 'TEMPEST_' } },
            { itemCode: { startsWith: 'TETSU_' } },
          ],
        },
      },
      // `acquisition` — unvanın KÖKENİ (PK-doktrin-09 kafesi). Sayfa-boyutlu
      // aynı sorguya biner: ek sorgu YOK.
      select: {
        userId: true,
        acquisition: true,
        item: { select: { itemCode: true } },
      },
    });
    const { badgesByUser, codesByUser, kazanilanKodlar } =
      kimlikSatirlariniTopla(identityItems);
    // FAZ-5 VIP satır kozmetiği — AYNI sayfa-boyutlu desen (kimlik rozetleriyle
    // aynı). GLOBAL VIP_ENABLED gate (rollout değil — kozmetik herkese aynı
    // görünür). SKORA/SIRALAMAYA SIFIR ETKİ (ayrı sorgu). tier 0 → kozmetik yok.
    const vipByUser = new Map<string, { tier: number; frameMotif: string | null; color: string | null }>();
    const vipFlag = await prisma.featureFlag.findUnique({
      where: { key: 'VIP_ENABLED' },
      select: { enabled: true },
    });
    if (vipFlag?.enabled) {
      const vipStatuses = await prisma.userVipStatus.findMany({
        where: { userId: { in: pageUserIds }, tier: { gt: 0 } },
        select: { userId: true, tier: true },
      });
      if (vipStatuses.length > 0) {
        const cfgs = await prisma.vipTierConfig.findMany({
          where: { tier: { in: vipStatuses.map(s => s.tier) } },
          select: { tier: true, frameMotif: true, color: true },
        });
        const cfgByTier = new Map(cfgs.map(c => [c.tier, c]));
        for (const s of vipStatuses) {
          const cfg = cfgByTier.get(s.tier);
          vipByUser.set(s.userId, {
            tier: s.tier,
            frameMotif: cfg?.frameMotif ?? null,
            color: cfg?.color ?? null,
          });
        }
      }
    }

    // Order Crest sosyal-kanıtı — GLOBAL ORDERS_ENABLED gate (kozmetik;
    // SKORA/SIRALAMAYA SIFIR ETKİ; kazanılan onur, satılmaz). Sayfa-boyutlu
    // tek batch (identity/VIP ile aynı çizgi).
    const crestsByUser = new Map<string, number>();
    const ordersFlag = await prisma.featureFlag.findUnique({
      where: { key: 'ORDERS_ENABLED' },
      select: { enabled: true },
    });
    if (ordersFlag?.enabled) {
      const crestGroups = await prisma.userOrderCrest.groupBy({
        by: ['userId'],
        where: { userId: { in: pageUserIds } },
        _count: { weekKey: true },
      });
      for (const g of crestGroups) crestsByUser.set(g.userId, g._count.weekKey);
    }

    for (const r of result.data as Array<{
      _userId?: string;
      identityBadges?: string[];
      identityTitle?: string;
      identityTitleEarned?: boolean;
      vipTier?: number;
      vipFrameMotif?: string | null;
      vipColor?: string | null;
      orderCrests?: number;
    }>) {
      if (r._userId) {
        const badges = badgesByUser.get(r._userId);
        if (badges?.size) r.identityBadges = [...badges].sort();
        // Dalga 5 — kazanılmış set unvanı (iOS IdentitySet.isComplete
        // aynası): 5 parçanın TAMAMI varsa unvan döner. Kanonik sıra.
        const owned = codesByUser.get(r._userId);
        if (owned) {
          const hesap = unvanHesapla(owned, kazanilanKodlar.get(r._userId));
          if (hesap) {
            r.identityTitle = hesap.title;
            r.identityTitleEarned = hesap.earned;
          }
        }
        const vip = vipByUser.get(r._userId);
        if (vip) {
          r.vipTier = vip.tier;
          r.vipFrameMotif = vip.frameMotif;
          r.vipColor = vip.color;
        }
        const crests = crestsByUser.get(r._userId);
        if (crests) r.orderCrests = crests;
      }
      delete r._userId; // iç alan cevaba sızmasın
    }
  }
}

/**
 * KİMLİK SATIRLARINI TOPLA — kuralın BESLEMESİ, ve o da TEK YERDE.
 *
 * ⚠ NİYE DIŞA AÇIK: `unvanHesapla` dışa açıldıktan sonra bir mutasyon
 * (`if (false && kazanilmisMi(...))`) hâlâ YEŞİL KALDI — kural doğru koşuyor
 * ama BESLEMESİ boşaltılmıştı ve hiçbir davranış testi oraya ulaşmıyordu.
 * Metin çivisi de kandı: mutasyon `kazanilmisMi(ui.acquisition)` metnini
 * KORUYORDU ([[feedback_varlik_sorgusu_kordur]] — "X geçiyor mu" bir süstür;
 * doğru soru KAÇ KEZ · NEREDE · HANGİ ROLLE, ve tek sınav mutasyondur).
 * ⇒ Besleme de saf ve çağrılabilir oldu; artık boşaltılırsa test kırılır.
 */
export function kimlikSatirlariniTopla(
  satirlar: ReadonlyArray<{ userId: string; acquisition: string; item: { itemCode: string } }>,
): {
  badgesByUser: Map<string, Set<string>>;
  codesByUser: Map<string, Set<string>>;
  kazanilanKodlar: Map<string, Set<string>>;
} {
  const badgesByUser = new Map<string, Set<string>>();
  const codesByUser = new Map<string, Set<string>>();
  // Kazanılmış parça kodları — `identityTitleEarned` bunun üstünden çıkar.
  const kazanilanKodlar = new Map<string, Set<string>>();
  for (const ui of satirlar) {
    const line = ui.item.itemCode.startsWith('BUSHIDO_')
      ? 'bushido'
      : ui.item.itemCode.startsWith('TEMPEST_')
        ? 'tempest'
        : 'tetsu';
    if (!badgesByUser.has(ui.userId)) badgesByUser.set(ui.userId, new Set());
    badgesByUser.get(ui.userId)!.add(line);
    if (!codesByUser.has(ui.userId)) codesByUser.set(ui.userId, new Set());
    codesByUser.get(ui.userId)!.add(ui.item.itemCode);
    if (kazanilmisMi(ui.acquisition)) {
      if (!kazanilanKodlar.has(ui.userId)) kazanilanKodlar.set(ui.userId, new Set());
      kazanilanKodlar.get(ui.userId)!.add(ui.item.itemCode);
    }
  }
  return { badgesByUser, codesByUser, kazanilanKodlar };
}

/**
 * UNVAN + KÖKENİ — TEK KURAL, TEK YER.
 *
 * ⚠ NİYE DIŞA AÇIK: nöbetin ilk yazımında testler bu hesabı KENDİLERİ
 * kuruyordu; sonuç, servisin hesabını değiştiren iki mutasyonun yalnız
 * KAYNAK ÇİVİSİYLE yakalanmasıydı — davranış testleri kendi kopyalarını
 * sınadığı için yeşil kalıyordu ([[feedback_nobet_sadakati]]: kanıt nöbeti
 * gerçek oyuncunun gördüğü hâli üretmiyorsa kanıt değildir; ve
 * [[feedback_mutasyon_yesil_kalirsa]]: kural İKİ YERDE durursa mutasyon
 * yeşil kalır). Kural artık TEK YERDE ve test onu ÇAĞIRIYOR.
 *
 * @param sahip     oyuncunun sahip olduğu kimlik parçası kodları
 * @param kazanilan bunlardan KAZANILMIŞ olanlar (`acquisition` = EARNED_*)
 */
export function unvanHesapla(
  sahip: ReadonlySet<string>,
  kazanilan?: ReadonlySet<string>,
): { title: string; earned: boolean } | null {
  for (const set of IDENTITY_SETS) {
    if (!set.codes.every(c => sahip.has(c))) continue;
    // 🔴 BEŞİN BEŞİ DE kazanılmışsa `earned`.
    // ⚠ "En az biri kazanılmış" YETMEZ: dört parçayı satın alıp birini
    // kazanan oyuncu, hepsini kazanana EŞİT görünürdü — kazanım kanıtı
    // ancak TAM olduğunda kanıttır ([[user_zorluk_gece_bekcisi]]).
    return { title: set.title, earned: set.codes.every(c => kazanilan?.has(c) ?? false) };
  }
  return null;
}

/**
 * 🥇 F25.6 — ÜSTÜNDEKİ İNSAN: *soyut sıra değil, bir KİŞİ* (2026-09-04).
 *
 * Oyuncu bugün `#7` görüyor. Göreceği: hemen üstündeki oyuncunun adı ve
 * aradaki fark — ve o fark taptıkça kapanıyor (canlı sinyal 25.1'de zaten
 * akıyor; bu onun ilk gerçek tüketicisi). VAY: anında (WS) · okunur
 * (`N TIK ÖNDE`) · kişisel (senin farkın).
 *
 * ⚠ Ölçüm: LFA tahtası Postgres'ten okunur (`LfaLeaderboard.bestScore`, çiğ
 * tık sayısı — `scoreBN += 1n` kanonu); Redis ZSET lexicografik ve yalnız
 * ödül worker'ı okur. Kendi sırasını veren uç YOKTU (`ZREVRANK` 0 isabet).
 * Bu yüzden fark AYNI kaynaktan, AYNI sıralama anahtarıyla türetilir
 * (`bestScore DESC, mr DESC, bestScoredAt ASC` — `LFA_LEADERBOARD_SORT_CFG`);
 * liste ile bu satır farklı bir gerçeği anlatamaz.
 *
 * ⚠ SAHTE RAKİP MUTLAK YASAK (25.8): bot satırları hem sayıma hem "üstteki"
 * seçimine girmez — üstündeki kişi bir bot olamaz. Uydurma sayı yasak:
 * oyuncu tahtada değilse `null` döner, istemci satır çizmez.
 * ⚠ Yalnız İLK sayfa + kimlikli çağrı (sayfalarken tekrar hesaplanmaz).
 */
export async function ustundekiInsan(
  userId: string,
  periodType: LeaderboardPeriodType,
  periodStart: Date,
): Promise<SiraDurumu | null> {
  const ben = await prisma.lfaLeaderboard.findUnique({
    where: { userId_periodType_periodStart: { userId, periodType, periodStart } },
    select: { bestScore: true, mr: true, bestScoredAt: true },
  });
  if (!ben) return null;

  // 🔴 KALKAN ARIZASI AÇIĞA DÜŞEMEZ (2026-09-14).
  //
  // Yukarıdaki yasak MUTLAK: "üstündeki kişi bir bot olamaz". Ama kalkan
  // (`getBotUserIds`) DB okuması düşüp bayat önbellek de yoksa `null` döner
  // ve eski kod onu sessizce BOŞ KÜMEYE çeviriyordu — yani filtre hiç
  // uygulanmıyordu. O anda oyuncuya kullanıcı adı, avatarı ve "kaç gündür
  // rakipsiniz" geçmişiyle UYDURMA bir rakip gösterilebilirdi.
  //
  // ⚠ Dürüst bozulma yolu ZATEN yazılı ve istemci onu ZATEN biliyor:
  //   "oyuncu tahtada değilse `null` döner, istemci satır çizmez."
  //   Kalkan okunamıyorsa aynı yola düşülür: SATIR ÇİZİLMEZ.
  //   Bilmediğini söylememek, yanlış söylemekten iyidir.
  const kalkan = await getBotUserIds();
  if (kalkan === null) {
    logger.warn('leaderboard.ustundeki.kalkanYok', { userId, periodType });
    return null;
  }

  const ustumdekiler = ustumdekilerWhere(userId, ben, periodType, periodStart, kalkan);
  const [ustSayisi, hemenUst] = await Promise.all([
    prisma.lfaLeaderboard.count({ where: ustumdekiler }),
    // Üsttekilerin EN ALTI = hemen üstümdeki (sıralama anahtarının tersi).
    prisma.lfaLeaderboard.findFirst({
      where: ustumdekiler,
      orderBy: [{ bestScore: 'asc' }, { mr: 'asc' }, { bestScoredAt: 'desc' }],
      include: { user: true },
    }),
  ]);

  let above: SiraDurumu['above'] = null;
  if (hemenUst) {
    const satir: DecoratableRow = { _userId: hemenUst.userId };
    await decorateLeaderboardRows([satir]);
    above = {
      username: hemenUst.user.username,
      name: hemenUst.user.name ?? null,
      avatarUrl: hemenUst.user.avatarUrl ?? '',
      score: hemenUst.bestScore,
      gap: hemenUst.bestScore - ben.bestScore,
      ...(satir.identityTitle ? { identityTitle: satir.identityTitle } : {}),
      ...(satir.identityTitle
        ? { identityTitleEarned: satir.identityTitleEarned === true }
        : {}),
      rivalDays: await rakipGunSayisi(userId, hemenUst.userId),
    };
  }
  return { rank: ustSayisi + 1, score: ben.bestScore, above };
}

/**
 * Listeyle AYNI sıralama anahtarıyla "benden ÜSTTE olanlar" süzgeci
 * (`bestScore DESC, mr DESC, bestScoredAt ASC`; botlar dışarıda). 25.6 canlı
 * sırası, 25.9 mühürlü sırası ve istatistik geçmişi HEPSİ buradan geçer — üç
 * yer üç farklı sıra anlatamaz ([[feedback_ikiz_ekran]]).
 */
function ustumdekilerWhere(
  userId: string,
  ben: { bestScore: number; mr: number; bestScoredAt: Date | null },
  periodType: LeaderboardPeriodType,
  periodStart: Date,
  // 🔴 KALKAN ARTIK ARGÜMAN. Eskiden burada `await getBotUserIds()` vardı ve
  //    `null` sessizce boş kümeye çevriliyordu — arıza, filtrenin YOKLUĞU
  //    gibi değil VARLIĞI gibi görünüyordu. Çağıran artık `null`ı GÖRMEK ve
  //    satırı çizmemek zorunda; bu tip imzasıyla zorunlu kılınıyor.
  kalkan: ReadonlySet<string>,
): Prisma.LfaLeaderboardWhereInput {
  const disari = [userId, ...kalkan];
  return {
    periodType,
    periodStart,
    userId: { notIn: disari },
    OR: [
      { bestScore: { gt: ben.bestScore } },
      { bestScore: ben.bestScore, mr: { gt: ben.mr } },
      ...(ben.bestScoredAt
        ? [{ bestScore: ben.bestScore, mr: ben.mr, bestScoredAt: { lt: ben.bestScoredAt } }]
        : []),
    ],
  };
}

/**
 * 🆕 F25.9 — Bir dönemdeki (kapanmış ya da canlı) SIRAM: listeyle aynı anahtar,
 * bot hariç. Satır yoksa `null` (uydurma sıra yok). İstatistik ve mühür bunu
 * kullanır.
 */
export async function lfaSira(
  userId: string,
  periodType: LeaderboardPeriodType,
  periodStart: Date,
): Promise<{ rank: number; score: number } | null> {
  const ben = await prisma.lfaLeaderboard.findUnique({
    where: { userId_periodType_periodStart: { userId, periodType, periodStart } },
    select: { bestScore: true, mr: true, bestScoredAt: true },
  });
  if (!ben) return null;

  // 🔴 KALKAN ARIZASI AÇIĞA DÜŞEMEZ: bu fonksiyonun kendi künyesi "uydurma
  //    sıra yok" diyor. Kalkan okunamıyorsa sayım bot'u İÇERİR ve sıra
  //    yanlış olur ⇒ aynı dürüst yola düşülür: `null`.
  const kalkan = await getBotUserIds();
  if (kalkan === null) {
    logger.warn('leaderboard.lfaSira.kalkanYok', { userId, periodType });
    return null;
  }

  const ustSayisi = await prisma.lfaLeaderboard.count({
    where: ustumdekilerWhere(userId, ben, periodType, periodStart, kalkan),
  });
  return { rank: ustSayisi + 1, score: ben.bestScore };
}

/**
 * İÇ-A4 — KENDİ SATIRIN SABİT (2026-09-04): market · streak · mind league
 * zarfına da `me` gelir. Oyuncu hangi sekmeye geçerse geçsin kendi sırasını
 * ve skorunu görür; sayısız konum cümlesi bu üç tahtada bitiyor.
 *
 * LFA'nın `ustundekiInsan`ıyla AYNI sözleşme (rank · score · yalnız ilk sayfa
 * + kimlikli çağrı · satır yoksa `null`), tek fark: `above` bu tahtalarda
 * üretilmez (`null`) — hemen üstteki kişi ve çiğ tık farkı LFA'ya özgüdür.
 * ⚠ İstemci `above == nil`i "zirvedesin" diye OKUMAMALI; `rank` ayırır.
 *
 * ═══ ÜÇ ÇİVİ (LFA emsaliyle birebir) ═══════════════════════════════════════
 * ① SIRALAMA ANAHTARI LİSTEYLE AYNI — `*_LEADERBOARD_SORT_CFG` okunur,
 *    DEĞİŞMEZ: market `avgPnlPercent↓ positionsCount↓ lastPositionClosedAt↑` ·
 *    streak `currentStreak↓ longestStreak↓ userId↑` · mindleague
 *    `mindScore↓ userId↑`. `/intel/leaderboard/streak#userRank` kasıtlı
 *    KULLANILMADI: eşitlik formülü listeyle farklı, iki sıra anlatırdı.
 * ② DIŞLAMA KÜMESİ LİSTEYLE AYNI — streak `getExcludedRewardUserIds`
 *    (bot ∪ misafir): ne listede ne sayımda; dışlanan oyuncunun KENDİSİ de
 *    tahtada değildir (`null`). Market/mindleague listesi kimseyi dışlamaz,
 *    sayım da dışlamaz — aksi footer sırasını listeyle çeliştirirdi.
 * ③ UYDURMA SIRA YOK — satır yoksa (streak'te seri 0'sa) `null`.
 *
 * Market skoru Decimal (ölçek 4): `score` yuvarlanmadan sayıya çevrilir,
 * `scoreText` listenin `score` metniyle BİREBİR ([[feedback_olcek_sessiz_yuvarlar]]).
 */
async function marketSiram(
  userId: string,
  periodType: LeaderboardPeriodType,
  periodStart: Date,
): Promise<SiraDurumu | null> {
  const ben = await prisma.marketLeaderboard.findUnique({
    where: { userId_periodType_periodStart: { userId, periodType, periodStart } },
    select: { avgPnlPercent: true, positionsCount: true, lastPositionClosedAt: true },
  });
  if (!ben) return null;

  const ustSayisi = await prisma.marketLeaderboard.count({
    where: {
      periodType,
      periodStart,
      userId: { not: userId },
      OR: [
        { avgPnlPercent: { gt: ben.avgPnlPercent } },
        { avgPnlPercent: ben.avgPnlPercent, positionsCount: { gt: ben.positionsCount } },
        // Üçüncü anahtar ASC; Postgres NULL'ı en SONA koyar — tarihi olmayan
        // satırın üstünde, tarihi olan HER eşit satır vardır.
        ben.lastPositionClosedAt
          ? {
              avgPnlPercent: ben.avgPnlPercent,
              positionsCount: ben.positionsCount,
              lastPositionClosedAt: { lt: ben.lastPositionClosedAt },
            }
          : {
              avgPnlPercent: ben.avgPnlPercent,
              positionsCount: ben.positionsCount,
              lastPositionClosedAt: { not: null },
            },
      ],
    },
  });
  return {
    rank: ustSayisi + 1,
    score: ben.avgPnlPercent.toNumber(),
    scoreText: ben.avgPnlPercent.toString(),
    above: null,
  };
}

async function streakSiram(userId: string): Promise<SiraDurumu | null> {
  const excluded = await getExcludedRewardUserIds();
  // Liste bot/misafiri süzer: dışlananın satırı da sırası da YOKTUR.
  if (excluded?.has(userId)) return null;

  const ben = await prisma.userMissionProgress.findUnique({
    where: { userId },
    select: { currentStreak: true, longestStreak: true },
  });
  // Liste `currentStreak > 0` süzer: serisi olmayan tahtada değildir.
  if (!ben || ben.currentStreak <= 0) return null;

  // 🔴 KALKAN ARIZASI AÇIĞA DÜŞEMEZ: `excluded` null iken eski kod boş küme
  //    kullanıyordu ⇒ sıra sayımı bot ve misafirleri İÇERİYORDU ve oyuncuya
  //    YANLIŞ bir sıra basılıyordu. Uydurma sıra yasak; sıra yoksa `null`.
  if (excluded === null) return null;
  const disari = Array.from(excluded);
  const ustSayisi = await prisma.userMissionProgress.count({
    where: {
      currentStreak: { gt: 0 },
      userId: { notIn: [userId, ...disari] },
      OR: [
        { currentStreak: { gt: ben.currentStreak } },
        { currentStreak: ben.currentStreak, longestStreak: { gt: ben.longestStreak } },
        { currentStreak: ben.currentStreak, longestStreak: ben.longestStreak, userId: { lt: userId } },
      ],
    },
  });
  return { rank: ustSayisi + 1, score: ben.currentStreak, above: null };
}

async function mindLeagueSiram(userId: string): Promise<SiraDurumu | null> {
  const ben = await prisma.tmeState.findUnique({
    where: { userId },
    select: { mindScore: true },
  });
  if (!ben) return null;

  const ustSayisi = await prisma.tmeState.count({
    where: {
      userId: { not: userId },
      OR: [
        { mindScore: { gt: ben.mindScore } },
        { mindScore: ben.mindScore, userId: { lt: userId } },
      ],
    },
  });
  return { rank: ustSayisi + 1, score: ben.mindScore, above: null };
}

/** Listeyle AYNI sıralama anahtarı: `a`, `b`nin ÖNÜNDE mi. */
function ondeMi(
  a: { bestScore: number; mr: number; bestScoredAt: Date | null },
  b: { bestScore: number; mr: number; bestScoredAt: Date | null },
): boolean {
  if (a.bestScore !== b.bestScore) return a.bestScore > b.bestScore;
  if (a.mr !== b.mr) return a.mr > b.mr;
  if (a.bestScoredAt && b.bestScoredAt) return a.bestScoredAt < b.bestScoredAt;
  return false;
}

/**
 * 🆕 F25.8 — RAKİP: oyun onu ADLANDIRIR. Aynı kişi bu hafta kaç GÜNLÜK
 * dönemde önümdeydi (bugün dahil)? Rakiplik KAZANILIR, atanmaz: sayı
 * yalnız gerçek satırlardan türetilir (yeni tablo yok); iki tarafın da
 * satırı olmayan gün SAYILMAZ; sahte/bot rakip zaten seçime giremez.
 * Hafta penceresi = WEEKLY dönem başlangıcı (sunucu takvimi, tek kaynak).
 */
async function rakipGunSayisi(userId: string, ustUserId: string): Promise<number> {
  const { periodStart: haftaBasi } = resolveCurrentPeriod('WEEKLY');
  const { periodStart: bugun } = resolveCurrentPeriod('DAILY');
  const satirlar = await prisma.lfaLeaderboard.findMany({
    where: {
      periodType: 'DAILY',
      periodStart: { gte: haftaBasi, lte: bugun },
      userId: { in: [userId, ustUserId] },
    },
    select: { userId: true, periodStart: true, bestScore: true, mr: true, bestScoredAt: true },
  });
  const gunler = new Map<number, { ben?: (typeof satirlar)[number]; ust?: (typeof satirlar)[number] }>();
  for (const s of satirlar) {
    const k = s.periodStart.getTime();
    const g = gunler.get(k) ?? {};
    if (s.userId === userId) g.ben = s;
    else g.ust = s;
    gunler.set(k, g);
  }
  let sayi = 0;
  for (const g of gunler.values()) {
    if (g.ben && g.ust && ondeMi(g.ust, g.ben)) sayi++;
  }
  return sayi;
}

const getLfaLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('lfaLeaderboard.get.start', { cursor, limit, query });

    const { periodType, periodQueryRest } = extractPeriodFromQuery(query);
    const { periodStart } = resolveCurrentPeriod(periodType);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.LfaLeaderboardWhereInput = {
      periodType,
      periodStart,
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      LFA_LEADERBOARD_SORT_CFG,
      LFA_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.LfaLeaderboardWhereInput,
      Prisma.LfaLeaderboardGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.lfaLeaderboard.findMany({
          ...(args as Prisma.LfaLeaderboardFindManyArgs),
          include: { user: true },
        }),
      sortCfg: LFA_LEADERBOARD_SORT_CFG,
      cursorDefaults: LFA_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.bestScore.toString(),
        mr: row.mr.toString(),
        _userId: row.userId,
      }),
    });

    await decorateLeaderboardRows(result.data as DecoratableRow[]);

    logger.info('lfaLeaderboard.get.success', { count: result.data.length });

    // F25.6 — üstündeki insan: yalnız ilk sayfa + kimlikli çağrı.
    const ctx = getSecureContext();
    if (!cursor && ctx?.userId) {
      const me = await ustundekiInsan(ctx.userId, periodType, periodStart);
      return { ...result, me };
    }
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

/**
 * MIND LEAGUE (TRUE MIND) — `GET /leaderboards?title=streak`.
 *
 * Kaynak `TmeState.mindScore`'dur: sunucu-otoriter, yalnız HAREKETLE yükselir,
 * tabanı 1'dir ve satın alınamaz. Sıralama `mindScore DESC, userId ASC`;
 * ikinci kademe benzersiz (@unique) olduğu için keyset sayfalaması satır
 * atlamaz/tekrarlamaz.
 *
 * DÖNEM BARI TME'DE ANLAMSIZDIR: tek ve ALL-TIME bir defter vardır.
 * `extractPeriodFromQuery` yine de ÇAĞRILIR — `periodType==` token'ı generic
 * filtreye düşerse Prisma "Unknown argument" hatası verirdi; ayıklanır ve
 * sonuç ATILIR. Üç `periodType` de aynı listeyi döner.
 *
 * SALT-OKUNUR ve ÖDÜLSÜZ: bu board `ACTIVE_LEADERBOARDS`'a girmez (ödül cron'u
 * ona bakar) — TME hiçbir para birimi vermez. Duruş ve ark buraya HİÇ girmez.
 */
/**
 * STREAK TAHTASI — "kim ŞU AN en uzun canlı seride".
 *
 * Ölçü `currentStreak`; rekor (`longestStreak`) yalnız eşitlik bozucudur.
 * Bot ve misafir DIŞLANIR: sıra işgal etmek de değer çalmaktır
 * (emsal: lfa-leaderboard-reward.worker). Kalkan arızasında (null) filtre
 * uygulanmaz — oyun durmaz, yalnız koruma düşer.
 *
 * ÖDÜLSÜZ: `ACTIVE_LEADERBOARDS`'a girmez. Görünürlük ≠ ödül.
 */
const getStreakBoardLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('streakLeaderboard.get.start', { cursor, limit, query });

    const { periodQueryRest } = extractPeriodFromQuery(query);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const excluded = await getExcludedRewardUserIds();
    const baseWhere: Prisma.UserMissionProgressWhereInput = {
      currentStreak: { gt: 0 },
      ...(excluded && excluded.size > 0 ? { userId: { notIn: Array.from(excluded) } } : {}),
      ...whereFilters,
    };

    const orderByRaw = buildOrderBy(
      undefined,
      STREAK_LEADERBOARD_SORT_CFG,
      STREAK_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.UserMissionProgressWhereInput,
      Prisma.UserMissionProgressGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.userMissionProgress.findMany({
          ...(args as Prisma.UserMissionProgressFindManyArgs),
          include: { user: true },
        }),
      sortCfg: STREAK_LEADERBOARD_SORT_CFG,
      cursorDefaults: STREAK_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.currentStreak.toString(),
        // İkincil sinyal: tüm zamanların rekoru. Sıralamayı belirlemez;
        // "bu oyuncu daha önce nereye kadar gitmişti" bilgisini taşır.
        mr: row.longestStreak.toString(),
        _userId: row.userId,
      }),
    });

    // Kazanılmış kimlik kozmetiği — LFA ile AYNI kaynaktan (bkz.
    // `decorateLeaderboardRows`). Bu tahtada eksikti: aynı oyuncu iki
    // sekmede iki farklı kimlikte görünüyordu.
    await decorateLeaderboardRows(result.data as DecoratableRow[]);

    logger.info('streakLeaderboard.get.success', { count: result.data.length });

    // İÇ-A4 — kendi satırın: yalnız ilk sayfa + kimlikli çağrı (LFA emsali).
    const ctx = getSecureContext();
    if (!cursor && ctx?.userId) {
      return { ...result, me: await streakSiram(ctx.userId) };
    }
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

const getTmeLeaderboard = async (req: ListItemRequest) => {
  try {
    const { cursor, limit, query } = req.query;
    logger.debug('tmeLeaderboard.get.start', { cursor, limit, query });

    const { periodQueryRest } = extractPeriodFromQuery(query);

    const isAdmin = hasRole('ADMIN');
    const whereFilters = isAdmin ? buildWhere({ query: periodQueryRest }) : {};

    const baseWhere: Prisma.TmeStateWhereInput = { ...whereFilters };

    const orderByRaw = buildOrderBy(
      undefined,
      TME_LEADERBOARD_SORT_CFG,
      TME_LEADERBOARD_CURSOR_DEFAULTS,
    );

    const take = Math.max(1, Math.min(Number(limit ?? 20), 100));

    const result = await listWithCursorKeyset<
      Prisma.TmeStateWhereInput,
      Prisma.TmeStateGetPayload<{ include: { user: true } }>,
      LeaderboardListView
    >({
      prismaFindMany: args =>
        prisma.tmeState.findMany({
          ...(args as Prisma.TmeStateFindManyArgs),
          include: { user: true },
        }),
      sortCfg: TME_LEADERBOARD_SORT_CFG,
      cursorDefaults: TME_LEADERBOARD_CURSOR_DEFAULTS,
      where: baseWhere,
      orderByRaw,
      cursor,
      limit: take,
      mapRow: row => ({
        id: row.id,
        name: row.user.name ?? null,
        username: row.user.username,
        avatarUrl: row.user.avatarUrl ?? '',
        score: row.mindScore.toString(),
        _userId: row.userId,
      }),
    });

    // Kazanılmış kimlik kozmetiği — LFA ile AYNI kaynaktan (bkz.
    // `decorateLeaderboardRows`). Bu tahtada eksikti: aynı oyuncu iki
    // sekmede iki farklı kimlikte görünüyordu.
    await decorateLeaderboardRows(result.data as DecoratableRow[]);

    logger.info('tmeLeaderboard.get.success', { count: result.data.length });

    // İÇ-A4 — kendi satırın: yalnız ilk sayfa + kimlikli çağrı (LFA emsali).
    const ctx = getSecureContext();
    if (!cursor && ctx?.userId) {
      return { ...result, me: await mindLeagueSiram(ctx.userId) };
    }
    return result;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw prismaProblems(error, 'Leaderboard');
  }
};

function extractPeriodFromQuery(queryParam: string | string[] | undefined): {
  periodType: LeaderboardPeriodType;
  periodQueryRest: string[];
} {
  const queries = Array.isArray(queryParam) ? queryParam : queryParam ? [queryParam] : [];

  let periodType: LeaderboardPeriodType = 'ALL_TIME';
  const periodQueryRest: string[] = [];

  for (const q of queries) {
    if (q.startsWith('periodType==')) {
      const val = q.split('==')[1]?.toUpperCase();
      switch (val) {
        case 'DAILY':
          periodType = 'DAILY';
          break;
        case 'WEEKLY':
          periodType = 'WEEKLY';
          break;
        case 'MONTHLY':
          periodType = 'MONTHLY';
          break;
        case 'ALL_TIME':
          periodType = 'ALL_TIME';
          break;
        default:
          periodType = 'ALL_TIME';
      }

      continue;
    }
    periodQueryRest.push(q);
  }
  return { periodType, periodQueryRest };
}

// 2026-05-04 — Stub: backend infra eklenmemiş leaderboard'lar için boş
// response. Apple Guideline 2.1 — UI'da görünür modülün 400 dönmesi
// reject sebebi; boş liste OK (empty state "No rankings yet"). Prisma
// model + handler + queue eklendiğinde her case kendi gerçek service
// fonksiyonuna geçirilir.
const getEmptyLeaderboard = async (
  req: ListItemRequest,
  // 1.11 — ölü slug ölçümü: verilirse TEK yapısal satır (PII yok).
  olcum?: { slug: string; appBuild: string | null },
) => {
  if (olcum) oluSlugOlc(olcum.slug, olcum.appBuild);
  const limit = Math.max(1, Math.min(Number(req.query.limit ?? 20), 100));
  return {
    data: [] as LeaderboardListView[],
    cursor: null as string | null,
    limit,
  };
};
