import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import {
  createRewardConfigSchema,
  manualDistributionSchema,
  listDistributionsSchema,
  updateRewardConfigSchema,
} from './leaderboard.reward.schema';
import {
  createRewardConfig,
  getRewardConfig,
  updateRewardConfig,
  distributeLeaderboardRewards,
  getAllRewardConfigs,
  listLeaderboardRewardDistributions,
  itemAdlari,
} from './leaderboard.reward.service';
import { LeaderboardPeriodType } from '@prisma/client';
import { odulOzeti, odulItemKodlari } from './odul-ozeti';
import { odulTahtasiDogrula, odulTahtasiMi, odulsuzTahtaOlc } from './odul-tahtasi';

/**
 * Creates a new reward configuration for a leaderboard and period.
 */
export async function createRewardConfigHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body } = createRewardConfigSchema.parse(req);
    const result = await createRewardConfig(body);
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Updates an existing reward configuration.
 */
export async function updateRewardConfigHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body, params } = updateRewardConfigSchema.parse(req);
    const result = await updateRewardConfig(params.id, body);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves reward configuration for a specific leaderboard and period type.
 */
export async function getRewardConfigHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { leaderboardId, periodType } = req.query as {
      leaderboardId: string;
      periodType: string;
    };

    // Simple validation if needed, or rely on service null check
    if (!leaderboardId || !periodType) {
      return res.status(400).json({ error: 'leaderboardId and periodType are required' });
    }

    const result = await getRewardConfig(leaderboardId, periodType as LeaderboardPeriodType);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves all reward configs with optional filtering.
 */
export async function getAllRewardConfigsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { leaderboardId, isActive } = req.query as {
      leaderboardId?: string;
      isActive?: string;
    };

    const filters: { leaderboardId?: string; isActive?: boolean } = {};
    if (leaderboardId) filters.leaderboardId = leaderboardId;
    if (isActive !== undefined) filters.isActive = isActive === 'true';

    const result = await getAllRewardConfigs(filters);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Manually triggers the distribution of rewards for a past period.
 * Currently synchronous, but should be used with caution for large datasets.
 */
export async function manualDistributionHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { body } = manualDistributionSchema.parse(req);
    // KAPI 2 (KARAR 74): ödülsüz tahta 400 — eskiden 200 + `SKIPPED_NO_DATA`
    // dönüyor, admin "tahta boş" sanıyordu.
    odulTahtasiDogrula(body.leaderboardId, 'distribute');
    // Asynchronously trigger distribution? OR await it?
    // For admin manual trigger, awaiting is usually fine if process is not huge.
    // If huge, we should offload to queue. For now, let's await.
    const result = await distributeLeaderboardRewards(
      body.leaderboardId,
      body.periodType,
      body.offsetDays,
    );
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * Lists leaderboard reward distributions for admin inspection.
 */
export async function listDistributionsHandler(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) {
  try {
    const { query } = listDistributionsSchema.parse(req);

    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;

    const result = await listLeaderboardRewardDistributions({
      leaderboardId: query.leaderboardId,
      periodType: query.periodType as LeaderboardPeriodType | undefined,
      from: fromDate,
      to: toDate,
    });

    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
}

/**
 * 🥇 OYUNCUYA AÇIK ÖDÜL ÖNİZLEMESİ — "ne kazanacağımı bilmiyorum" (2026-08-31).
 *
 * 🔴 NEDEN VAR — CANLI ŞİKÂYET (The Reader): *"ödülleri de gelmiyor, **ne ödül
 * alacaklarını bile bilmiyorlar**."* Ölçüm haklı çıkardı: ödül tablosunu okuyan
 * TEK uç `requirePermission('leaderboard/READ', ['ADMIN'])` arkasındaydı ve iOS
 * onu **hiç çağırmıyordu** (0 isabet). Yani oyuncu, yarıştığı şeyin karşılığını
 * hiçbir yerde göremiyordu.
 *
 * 🪞 VE BU KAYITLI BİR AİLENİN İKİZİ: Rewards ekranı da bir kez ADMIN kapılıydı,
 * oyuncu her seferinde **403** alıyor ve ekran *"bugün içerik yok"* gibi
 * görünüyordu ([[feedback_ikiz_ekran]]: tek yerde kapatılan kusur ikizinde yaşar).
 *
 * ⚠ NEDEN AYRI UÇ, NEDEN MEVCUT UCU GEVŞETMEDİM: `/rewards/config` yazma
 * uçlarıyla aynı ailede ve `getAllRewardConfigs` **her tahtayı** döndürüyor.
 * Yetkiyi gevşetmek bir admin yüzeyini açardı. Bu uç YALNIZ okur, YALNIZ aktif
 * konfigürasyonu verir, tek tahta/periyot için çalışır ve iç kimlikleri
 * SIZDIRMAZ ([[feedback_muhur_kapsami_tiptir]]: muafiyet TİPE yazılır).
 *
 * ⚠ VE HİÇBİR KONFİGÜRASYON YOKSA 404 DEĞİL, **BOŞ KADEME LİSTESİ** döner:
 * *"ödül yok"* ile *"soru sorulamadı"* aynı şekle sahip olamaz
 * ([[feedback_vakum_basari]]). İstemci ikisini ayırt edebilmeli.
 */
export async function getRewardPreviewHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const { leaderboardId, periodType } = req.query as {
      leaderboardId?: string;
      periodType?: string;
    };

    if (!leaderboardId || !periodType) {
      return res.status(400).json({ error: 'leaderboardId and periodType are required' });
    }

    // KAPI 3 (KARAR 74): ödülsüz tahtada VAAT YOK — eski bir yanlış tanım
    // satırı dursa bile `active:false`. Oyuncuya "ödül var" deyip hiç
    // ödememek, teslimsiz vaattir (KARAR 73 ruhu: kutlama gerçekleşene bağlı).
    // Ölçüm satırı yalnız tanım VARKEN atılır: iOS her sekmede bu ucu çağırır,
    // tanımsız streak/mindleague isteği normal akıştır, gürültü değil.
    const config = await getRewardConfig(leaderboardId, periodType as LeaderboardPeriodType);
    const odulsuzTahtadaTanim = config !== null && !odulTahtasiMi(leaderboardId);
    if (odulsuzTahtadaTanim) odulsuzTahtaOlc(leaderboardId, 'preview');

    // Konfigürasyon yok ya da pasif ⇒ ödül YOK. Bu bir hata değil bir CEVAP.
    if (!config || !config.isActive || odulsuzTahtadaTanim) {
      return res.status(200).json({
        data: { leaderboardId, periodType, active: false, tiers: [] },
      });
    }

    // 🔴 F25.14 (2026-09-04): önizleme "1 APS_MASTER" basıyordu — iç kod, ad
    // değil. Tüm kademelerin kodları TEK sorguyla ada çevrilir (kademe başına
    // sorgu değil); bulunamayan kod görünür kalır ve `itemAdlari` loglar.
    const adlar = await itemAdlari(config.tiers.flatMap(t => odulItemKodlari(t.rewards)));

    return res.status(200).json({
      data: {
        leaderboardId,
        periodType,
        active: true,
        // ⚠ YALNIZ oyuncunun görmesi gerekenler: sıra aralığı + ödülün özeti.
        // İç kimlikler (`configId`, `id`, zaman damgaları) dışarı SIZMAZ.
        tiers: config.tiers.map(t => ({
          minRank: t.minRank,
          maxRank: t.maxRank,
          summary: odulOzeti(t.rewards, req.locale === 'tr' ? 'tr' : 'en', adlar),
          rewards: t.rewards,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
}
