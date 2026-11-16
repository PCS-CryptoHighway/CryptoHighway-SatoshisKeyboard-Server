import { NextFunction, Response } from 'express';
import { addOrder, closeAllActiveMissions, closeActiveMission } from './activeMission.service';
import { AuthRequest } from '../../../core/types/request';
import {
  closeAllActiveMissionsSchema,
  parseUpdateTpSlBody,
  TP_SL_SEMANTICS_HEADER,
  tpSlSemanticsFromHeader,
} from './activeMission.schema';
import { computeTpSlBand, toWireBand } from './tp-sl.band';
import { listItemRequestSchema } from '../../../core/types/schema';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { getPositions, sk1BantLikidasyonu } from './activeMission.service';
import { ActiveMission, ActiveMissionCloseReason } from '@prisma/client';
import { validate } from '../../../utils/validate';
import { DeploymentSource } from '@prisma/client';
import { harvestOpenProfits, previewHarvestOpenProfits } from './activeMission.service';
import { withSideFields } from '../sanitize-side';
import { klasikCikisDolumu } from '../../sk-terminal/terminal.service';

// Strip internal fields from ActiveMission responses.
//
// `closePrice` BU LİSTEDEN ÇIKARILDI. Bu uçların HEPSİ kullanıcı-kapsamlıdır
// (kendi satırı); oyuncunun KENDİ dolum fiyatını ondan saklamak sessiz
// problemin ta kendisiydi: iOS'ta `TradesCard` "Entry / Close" satırı ve
// ENGRAVE panosu alanı okuyor ama alan hiç gelmediği için her kapanmış trade
// launch'tan beri yalnız "Entry Price" gösteriyordu. TP/SL dolum dürüstlüğü
// (§f "Filled at … — your level was …") tam olarak bu alana dayanır.
//
// `filledPrice` ÖLÜ bir addır (şemada böyle bir kolon yok) — zararsız,
// listede kalması ileride eklenirse sızmasını engeller.
const INTERNAL_FIELDS = [
  'powerMultiplier',
  'deploymentIndex',
  'failureThreshold',
  'filledPrice',
  // Ham kolon adları dışarı çıkmaz; telde `takeProfitPrice`/`stopLossPrice`.
  'takeProfit',
  'stopLoss',
] as const;

const sanitizeMission = <T extends Record<string, unknown>>(mission: T) => {
  // ÇIKIŞ SINIRI 2/7 — `side` donuk legacy kelime + additive `direction`.
  const result = withSideFields(mission);
  // Map backend fields to iOS-expected field names
  result.entryPrice = String(result.deploymentIndex ?? '0');
  result.marginUsd = String(result.baseEnergy ?? '0');
  result.sizeUsd = String(result.energyP1x ?? result.baseEnergy ?? '0');
  result.pnlUsd = String(result.craftedP1x ?? '0');
  result.leverage = result.powerMultiplier;
  result.signalLocked = result.missionLocked;

  /* TP/SL — saklanan seviyeler + GEÇERLİ BANT.
   *
   * Bant her pozisyonla birlikte iner (yeni uç yok, ekstra istek yok): oyuncu
   * bir şey YAZMADAN ÖNCE sınırları görür, böylece 400 almak istisna olur.
   * `liquidationPrice` bugüne kadar SABİT `null`'dı — iOS alanı okuyordu, hiç
   * dolmuyordu; bant hesabı zaten likidasyon fiyatını ürettiği için aynı
   * hamlede kapanır. Bant fonksiyonları `tp-sl.band.ts`'te durur ve kabul
   * kuralı DA onları çağırır ⇒ gösterilen sınır ile kabul edilen sınır
   * ayrışamaz. */
  result.takeProfitPrice = result.takeProfit == null ? null : String(result.takeProfit);
  result.stopLossPrice = result.stopLoss == null ? null : String(result.stopLoss);
  const band = computeTpSlBand({
    side: mission.side,
    deploymentIndex: (mission.deploymentIndex ?? 0) as never,
    powerMultiplier: (mission.powerMultiplier ?? 1) as never,
    // S1-h30: SK_1 satırında likidasyon SK formülünden (ücret + maliyet);
    // CH_13 satırında undefined ⇒ bugünkü `E × (1 ∓ 1/L)` aynen.
    liquidation: sk1BantLikidasyonu(mission as unknown as ActiveMission),
  });
  if (band) {
    const wire = toWireBand(band);
    result.tpSlBand = wire;
    result.liquidationPrice = wire.liquidationPrice;
  } else {
    result.tpSlBand = null;
    result.liquidationPrice = null;
  }

  // KARAR 162 (b): Classic «kapanış» = DOLUM. EKLEME alanı `exitPrice` (SK kapanış
  // cevabındaki adla aynı, aynı sayı), yalnız kapanmış SK_1 satırında; öbür satırda
  // alan YOK (istemci `closePrice`'a düşer). `closePrice` (mark tiki) aynen iner.
  const dolum = klasikCikisDolumu(mission);
  if (dolum !== null) result.exitPrice = String(dolum);
  else delete result.exitPrice;

  // Strip internal fields
  for (const field of INTERNAL_FIELDS) {
    delete result[field];
  }
  return result;
};

const sanitizeMissions = <T extends Record<string, unknown>>(missions: T[]) =>
  missions.map(sanitizeMission);

export const closePositionHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;
    const result = await closeActiveMission({
      positionId,
      userId,
      closeReason: ActiveMissionCloseReason.MANUAL,
    });
    if (!result) {
      throw new HttpError(404, 'Position not found', undefined, ErrorCode.ENTITY_NOT_FOUND);
    }
    const warning =
      result.source === DeploymentSource.MISSION
        ? 'Sinyallerin dışında hareket ediyorsunuz. Bu oyun deneyimi size aittir.'
        : undefined;
    res.status(200).json({ data: sanitizeMission(result), ...(warning ? { warning } : {}) });
  } catch (error) {
    next(error);
  }
};

export const addOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: positionId } = req.params;

    /* SÖZLEŞME İŞARETİ KAPISI — bkz. `TP_SL_SEMANTICS_HEADER` başlığı.
     * Bugün sahadaki binary, sheet'i yuvarlanmış + binlik ayırıcılı metinle
     * doldurup `.current` locale ile parse ediyor: tr_TR'de parse başarısız
     * olur, alan gövdeye hiç girmez ve TAM DEĞİŞTİRME semantiğiyle sunucu
     * NULL yazar — oyuncunun stop'u SESSİZCE SİLİNİR. Round-trip
     * yapamayacağı bir değeri o istemci adına yazmaktansa isteği reddedip
     * "uygulamayı güncelle" demek dürüst olan taraftır. */
    if (!tpSlSemanticsFromHeader(req.headers[TP_SL_SEMANTICS_HEADER])) {
      throw new HttpError(
        400,
        'Please update the app to set take profit / stop loss — this version can lose the level you typed.',
        undefined,
        'TP_SL_CLIENT_OUTDATED',
      );
    }

    const body = parseUpdateTpSlBody(req.body);
    const result = await addOrder(positionId, userId, body);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const getPositionsHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = listItemRequestSchema.parse({ query: req.query });
    const positions = await getPositions(query, userId);
    res.status(200).json({
      ...positions,
      data: sanitizeMissions(positions.data),
    });
  } catch (error) {
    next(error);
  }
};

export const closeAllActiveMissionsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = validate(closeAllActiveMissionsSchema, req.query);
    await closeAllActiveMissions(userId, query.side, DeploymentSource.MARKETPLACE);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestProfitsHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    await harvestOpenProfits(userId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
};

export const harvestPreviewHandler = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
) => {
  try {
    const uid = req.user?.uid;
    if (!uid) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const result = await previewHarvestOpenProfits(uid);
    res.status(200).json({ data: result });
  } catch (error) {
    next(error);
  }
};
