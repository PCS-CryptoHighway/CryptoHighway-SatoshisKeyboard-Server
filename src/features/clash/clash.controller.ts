/**
 * CLASH UÇLARI — M4 (2026-08-27)
 *
 * ⚠ Kimlik TOKEN'DAN gelir. Gövdeden okunsaydı herkes başkasının adına
 * meydan okur, hamle yapar, çekilir ve **başkasının sıralamasını yakardı**.
 *
 * 🔴 VE TOHUM İSTEMCİDEN ALINMAZ. Tohum dağıtımı belirler; istemci seçseydi
 * kendine iyi bir el gelene kadar tohum deneyebilirdi. Sunucu üretir.
 */
import { NextFunction, Response } from 'express';
import { randomUUID } from 'crypto';
import { AuthRequest } from '../../core/types/request';
import { HttpError } from '../../core/types/error';
import {
  createClash,
  acceptClash,
  submitTurn,
  raiseStake,
  retreat,
  getClashView,
  getClashLadder,
  listClashes,
  getClashCards,
} from './clash.service';
import {
  joinQueue,
  leaveQueue,
  getQueueState,
  matchmakeOnce,
} from './clash.matchmaking';
import type { ClashHamle } from './clash.engine';

function kimlik(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

/**
 * Hamle listesini ŞEKİL DENETİMİYLE okur — cast etmez.
 * `as ClashHamle[]` yazılsaydı `slot: "0"` (dize) sessizce geçer ve hata
 * anlaşılmaz bir yerde çıkardı ([[feedback_cast_iddiadir]]).
 */
function hamleleriOku(ham: unknown): ClashHamle[] {
  if (ham === undefined || ham === null) return [];
  if (!Array.isArray(ham)) {
    throw new HttpError(400, 'moves must be an array', undefined, 'CLASH_BAD_MOVES');
  }
  return ham.map(m => {
    const o = m as { cardKey?: unknown; slot?: unknown };
    const cardKey = typeof o?.cardKey === 'string' ? o.cardKey : '';
    const slot = typeof o?.slot === 'number' ? o.slot : NaN;
    if (!cardKey || !Number.isFinite(slot)) {
      throw new HttpError(400, 'Invalid move entry', undefined, 'CLASH_BAD_MOVES');
    }
    return { cardKey, slot };
  });
}

export const createClashHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const challengerId = kimlik(req);
    const govde = req.body as { opponentId?: unknown };
    const opponentId = typeof govde?.opponentId === 'string' ? govde.opponentId : '';
    if (!opponentId) {
      throw new HttpError(400, 'opponentId is required', undefined, 'CLASH_NO_OPPONENT');
    }
    // 🔴 TOHUM SUNUCUDA. İstemci seçseydi iyi el gelene kadar deneyebilirdi.
    const result = await createClash({ challengerId, opponentId, seed: randomUUID() });
    res.status(201).json({ data: result });
  } catch (error) {
    next(error);
  }
};

export const acceptClashHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({
      data: await acceptClash({ clashId: req.params.id, userId: kimlik(req) }),
    });
  } catch (error) {
    next(error);
  }
};

export const submitTurnHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const moves = hamleleriOku((req.body as { moves?: unknown })?.moves);
    res.status(200).json({
      data: await submitTurn({ clashId: req.params.id, userId: kimlik(req), moves }),
    });
  } catch (error) {
    next(error);
  }
};

export const raiseStakeHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({
      data: await raiseStake({ clashId: req.params.id, userId: kimlik(req) }),
    });
  } catch (error) {
    next(error);
  }
};

export const retreatHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({
      data: await retreat({ clashId: req.params.id, userId: kimlik(req) }),
    });
  } catch (error) {
    next(error);
  }
};

export const getClashHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({
      data: await getClashView({ clashId: req.params.id, userId: kimlik(req) }),
    });
  } catch (error) {
    next(error);
  }
};

export const listClashesHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({ data: await listClashes(kimlik(req)) });
  } catch (error) {
    next(error);
  }
};

export const clashLadderHandler = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    kimlik(req);
    const ham = Number(req.query.limit);
    res.status(200).json({ data: await getClashLadder(Number.isFinite(ham) ? ham : 50) });
  } catch (error) {
    next(error);
  }
};

/* ═══════════════════════════════════════════════════════════════════════
 * EŞLEŞTİRME KUYRUĞU (M4b, 2026-08-27)
 * ═══════════════════════════════════════════════════════════════════════ */

export async function joinQueueHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await joinQueue(userId) });
  } catch (error) {
    next(error);
  }
}

export async function leaveQueueHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await leaveQueue(userId) });
  } catch (error) {
    next(error);
  }
}

/**
 * Kuyruk durumu — VE aynı istekte bir eşleştirme turu koşar.
 *
 * ⚠ AYRI BİR CRON'A BAĞLANMADI ve bu bir karar: kuyruk yalnız oyuncular
 * beklerken anlamlıdır ve bekleyen oyuncu bu ucu zaten yokluyor. Boş bir
 * kuyruğu dakikada bir tarayan cron, hiçbir şey yapmayan bir iş olurdu.
 * ⚠ Tur ÖNCE koşar, durum SONRA okunur — yoksa oyuncu kendi eşleşmesini
 * bir tur geç görürdü.
 */
/**
 * Kart kataloğu — **istemci kendi tablosunu TUTMAZ**.
 *
 * 🔴 Güç/maliyet/yetenek istemcide sabit yazılsaydı, havuz dengelendiği gün
 * iki kaynak ayrışırdı: sunucu 4 der, ekran 5 gösterir ve oyuncu gördüğüne
 * göre karar verip başka bir kuralla yargılanırdı
 * ([[feedback_muhur_kapsami_tiptir]]). Katalog SIR DEĞİL — deste iki oyuncuda
 * da aynı, gizli olan yalnız KARIŞTIRMA.
 *
 * ⚠ Bayrak kapısı burada da geçerli: kapalıyken 404 (403 değil — 403 olmayan
 * bir sistemin varlığını İFŞA eder).
 */
export async function clashCardsHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    res.status(200).json({ data: await getClashCards(userId) });
  } catch (error) {
    next(error);
  }
}

export async function queueStateHandler(req: AuthRequest, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.uid;
    if (!userId) throw new HttpError(401, 'Unauthorized');
    await matchmakeOnce();
    res.status(200).json({ data: await getQueueState(userId) });
  } catch (error) {
    next(error);
  }
}
