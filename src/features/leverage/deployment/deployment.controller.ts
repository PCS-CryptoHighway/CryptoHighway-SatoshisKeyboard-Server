import { NextFunction, Response } from 'express';
import { AuthRequest } from '../../../core/types/request';
import { ErrorCode, HttpError } from '../../../core/types/error';
import { createOrderRequestSchema } from './deployment.schema';
import { DeploymentSource } from '@prisma/client';
import { createOrder, getOrders, closeOrder, editOrder } from './deployment.service';
import { listItemRequestSchema } from '../../../core/types/schema';
import {
  SIDE_SEMANTICS_HEADER,
  sideSemanticsFromHeader,
  withSideFields,
} from '../sanitize-side';
import { withClientMoneyFields } from '../wire-money';

const INTERNAL_FIELDS = [
  'powerMultiplier',
  'deploymentIndex',
  'failureThreshold',
  'closePrice',
  'filledPrice',
  // `price` (LIMIT seviyesi) BU LİSTEDEN ÇIKARILDI (X393, 2026-11-17).
  // a30a24c6 onu pozisyonun iç alan listesini kopyalarken eklemişti; gerekçe,
  // test ya da karar yok. Bu uçların HEPSİ kullanıcı-kapsamlıdır (`userId`
  // filtresi servis sorgusunda), yani alan yalnız emrin SAHİBİNE iner.
  // iOS `OrdersCard` limit satırı ve RN `useOrderCard` onu okur.
  // Sunucu-içi dolum kapısı; istemcinin işi değil. Yanıtta görünmesi eski
  // istemciye YENİ bir alan göstermek olurdu — kabul kriteri (1) gereği
  // sınırda kesilir. (Redis payload'ında KALIR: worker'ın ihtiyacı var.)
  'sideSemantics',
] as const;

const sanitizeDeployment = <T extends Record<string, unknown>>(order: T) => {
  // ÇIKIŞ SINIRI 1/7 — `side` bugünkü (donuk) kelimeyi taşımaya devam eder,
  // yanına additive `direction` eklenir. Sözlük TEK yerde: `sanitize-side.ts`.
  // Inline kopya YASAK — 10 ayrı kopya bu hatayı 3,5 ay yaşattı.
  const result = withSideFields(order);
  // X393 — istemci adları (YALNIZ EKLEME; ham sütunlar ve anahtar adları
  // aynen kalır). Pozisyonla AYNI yardımcı: `wire-money.ts`. Bu alanlar
  // olmadan iOS `Order` çözülemiyor, Emirler sekmesi boş düşüyordu.
  // Yalnız emir SATIRINDA: iptal yanıtı `{id, status}`'tur, ona uydurma "0" yazılmaz.
  if ('baseEnergy' in result) withClientMoneyFields(result);
  // iOS `Order.cancelledAt` (çift l); sütun `canceledAt` (tek l) aynen kalır.
  if ('canceledAt' in result) result.cancelledAt = result.canceledAt ?? null;
  for (const field of INTERNAL_FIELDS) {
    delete result[field];
  }
  return result;
};

const sanitizeDeployments = <T extends Record<string, unknown>>(orders: T[]) =>
  orders.map(sanitizeDeployment);

export const createOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { symbol, side, type, mode, price, baseEnergy, trailPct } = createOrderRequestSchema.parse(
      {
        body: req.body,
      },
    ).body;
    // SÖZLÜK İŞARETİ — YALNIZ emir oluşturmada okunur (başka uç nokta bu
    // başlığa bakmaz). Başlık yoksa `undefined` ⇒ kolon NULL ⇒ V1 ⇒ eski
    // istemcinin davranışı bit-birebir korunur. Bkz. sanitize-side.ts.
    const sideSemantics = sideSemanticsFromHeader(req.headers[SIDE_SEMANTICS_HEADER]);
    const command = {
      symbol,
      side,
      type,
      mode,
      price,
      baseEnergy,
      userId,
      source: DeploymentSource.MARKETPLACE,
      sideSemantics,
      // S1-h30: gövdede yoksa anahtar hiç yazılmaz (eski istemci bit-birebir).
      ...(trailPct !== undefined ? { trailPct } : {}),
    };
    const result = await createOrder(command);
    res.status(201).json({ data: sanitizeDeployment(result) });
  } catch (error) {
    next(error);
  }
};

export const getOrdersHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const query = listItemRequestSchema.parse({ query: req.query });
    const orders = await getOrders(query, userId);
    res.status(200).json({
      ...orders,
      data: sanitizeDeployments(orders.data),
    });
  } catch (error) {
    next(error);
  }
};

export const closeOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: orderId } = req.params;
    const result = await closeOrder(orderId, userId);
    res.status(200).json({ data: sanitizeDeployment(result) });
  } catch (error) {
    next(error);
  }
};

export const editOrderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const userId = req.user?.uid;
    if (!userId) {
      throw new HttpError(403, 'Unauthorized request', undefined, ErrorCode.INVALID_CREDENTIAL);
    }
    const { id: orderId } = req.params;
    const result = await editOrder(orderId, userId, {
    });
    res.status(200).json({ data: sanitizeDeployment(result) });
  } catch (error) {
    next(error);
  }
};
