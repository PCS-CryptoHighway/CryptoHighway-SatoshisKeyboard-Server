/**
 * `/sk/arena/*` uç işleyicileri (M4 · S5-c, 2026-09-29). Kimlik
 * `sk.kimlikli.route`, bayrak `SK_ARENA_ENABLED` (kapalıyken 404). Burası
 * yalnız HTTP'ye çevirir: kuyruk `queue.ts`, düello `duel.ts`, royale
 * `royale.ts`, derece `rating.ts`; fiyat terminalin okuyucusu
 * (`terminal.fiyat`, tek tazelik kuralı); saat `arena.saat` (presenter
 * kaydırması worker ile aynı).
 *
 * S5-c' (2026-10-02): kuyruğa piyasa seçimi (`market`), REMATCH, LEAGUE ·
 * AROUND YOU (`/league`), kurul satırına kademe+plus (`kurul.kademe`),
 * `/me`de royale kürsü kozmetiği (bekleyen varsa geriye dönük basılır).
 */
import { NextFunction, Response } from 'express';
import { z } from 'zod';

import { HttpError } from '../../core/types/error';
import { AuthRequest } from '../../core/types/request';
import { terminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { gunBasi } from '../sk-terminal/terminal.rules';
import { arenaSimdi } from './arena.saat';
import logger from '../../core/config/logger';
import { arenaBoard } from './board.reader';
import { canliDuello, duelloGecmisi, duelloGorunum, pesEt } from './duel';
import { kurulaKademe } from './kurul.kademe';
import { ROYALE_KURSU_ANAHTARI, basilmisAnahtarlar, bekleyenRoyaleKursuleri, kozmetikDto, royaleKursuKozmetigi } from './m4.kozmetik';
import { DUELLO_PIYASALARI, DUELLO_SURELERI_S } from './mac.rules';
import { kuyrugaGir, kuyrukDurumu, kuyruktanCik, rovans } from './queue';
import { derece, dereceDto, ligCevresi } from './rating';
import { koltukAl, koltuktanKalk, royaleDurumu, royaleGecmisi, royaleGorunum } from './royale';

const kaynak = terminalFiyatKaynagi();

function uidOf(req: AuthRequest): string {
  const uid = req.user?.uid;
  if (!uid) throw new HttpError(401, 'Unauthorized');
  return uid;
}

type Isleyici = (req: AuthRequest, res: Response) => Promise<void> | void;

/** Terminalle aynı: istemciye ayrıntı taşıyan arena kodları gövdeye `details` ekler. */
const ACIK_AYRINTILI = new Set(['ARENA_BUSY', 'MARKET_OFFLINE', 'NO_BATTERY', 'NO_FUNDS', 'ROYALE_FULL', 'ROYALE_STARTED', 'ALREADY_SEATED', 'DUEL_OVER', 'DURATION_INVALID', 'MARKET_INVALID', 'DUEL_LIVE']);

const sar =
  (f: Isleyici) =>
  async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      await f(req, res);
    } catch (error) {
      if (error instanceof HttpError && error.code && ACIK_AYRINTILI.has(error.code) && error.details) {
        res.status(error.statusCode).json({ status: 'error', message: error.message, code: error.code, details: error.details });
        return;
      }
      next(error);
    }
  };

export const kuyrukSchema = z.object({
  body: z.object({
    durationS: z.number().int().refine((s) => DUELLO_SURELERI_S.includes(s), { message: `durationS must be one of ${DUELLO_SURELERI_S.join(', ')}` }),
    /** S5-c': BTC · ETH · SOL; yoksa ya da null ise sunucu rotasyonu. */
    market: z
      .string()
      .refine((m) => (DUELLO_PIYASALARI as readonly string[]).includes(m.toUpperCase()), { message: `market must be one of ${DUELLO_PIYASALARI.join(', ')}` })
      .nullish(),
  }),
});
export const kimlikSchema = z.object({ params: z.object({ id: z.string().min(1).max(64) }) });

/** Royale geçmişine kürsü kozmetiği (seçim deterministik; seri no basım kaydından, basılmadıysa null). */
async function kursuKozmetikleri<T extends { id: string; place: number | null; cosmeticRarity: string | null }>(uid: string, satirlar: T[]) {
  const basilmis = await basilmisAnahtarlar(satirlar.map((r) => ROYALE_KURSU_ANAHTARI(r.id, uid)));
  return satirlar.map((r) => {
    const id = royaleKursuKozmetigi(r.id, r.place, r.cosmeticRarity);
    const seri = basilmis.get(ROYALE_KURSU_ANAHTARI(r.id, uid))?.[0] ?? null;
    return { ...r, cosmetic: id ? kozmetikDto(id, seri) : null, cosmeticMinted: id ? seri != null : null };
  });
}

/** GET /sk/arena/me — derece, kuyruk, canlı maç, geçmiş. */
export const meHandler = sar(async (req, res) => {
  const uid = uidOf(req);
  const now = arenaSimdi();
  // Geriye dönük kürsü basımı (S5-f'ten kalan `cosmeticRarity` kayıtları): idempotent, okuma düşmez.
  try {
    await bekleyenRoyaleKursuleri(uid);
  } catch (error) {
    logger.warn('sk.arena.cosmetic_backfill_failed', { userId: uid, error: String((error as Error)?.message ?? error).slice(0, 200) });
  }
  const [d, q, duel, royale, dueller, royaleler] = await Promise.all([
    derece(uid),
    kuyrukDurumu(uid, now),
    canliDuello(uid),
    royaleDurumu(uid, kaynak, now),
    duelloGecmisi(uid),
    royaleGecmisi(uid),
  ]);
  res.json({
    rating: dereceDto(d),
    queue: q,
    duelId: duel?.id ?? null,
    royaleId: royale.current,
    durations: DUELLO_SURELERI_S,
    history: { duels: dueller, royales: await kursuKozmetikleri(uid, royaleler) },
    serverTime: now.toISOString(),
  });
});

export const kuyrukDurumuHandler = sar(async (req, res) => {
  res.json(await kuyrukDurumu(uidOf(req), arenaSimdi()));
});

export const kuyrugaGirHandler = sar(async (req, res) => {
  const market = typeof req.body.market === 'string' ? req.body.market.toUpperCase() : null;
  res.status(201).json(await kuyrugaGir(uidOf(req), req.body.durationS, kaynak, arenaSimdi(), market));
});

/** POST /sk/arena/duel/:id/rematch — aynı piyasa + süre ile yeniden kuyruk. */
export const rovansHandler = sar(async (req, res) => {
  res.status(201).json(await rovans(uidOf(req), req.params.id, kaynak, arenaSimdi()));
});

/** GET /sk/arena/league — LEAGUE · AROUND YOU: ELO'na yakın GERÇEK oyuncular (yoksa boş). */
export const ligHandler = sar(async (req, res) => {
  res.json(await ligCevresi(uidOf(req)));
});

export const kuyruktanCikHandler = sar(async (req, res) => {
  res.json(await kuyruktanCik(uidOf(req)));
});

export const duelloHandler = sar(async (req, res) => {
  res.json(await duelloGorunum(uidOf(req), req.params.id, kaynak, arenaSimdi()));
});

export const pesEtHandler = sar(async (req, res) => {
  res.json(await pesEt(uidOf(req), req.params.id, kaynak, arenaSimdi()));
});

export const royaleDurumuHandler = sar(async (req, res) => {
  res.json(await royaleDurumu(uidOf(req), kaynak, arenaSimdi()));
});

export const royaleKatilHandler = sar(async (req, res) => {
  res.status(201).json(await koltukAl(uidOf(req), kaynak, arenaSimdi()));
});

export const royaleAyrilHandler = sar(async (req, res) => {
  res.json(await koltuktanKalk(uidOf(req), arenaSimdi()));
});

export const royaleHandler = sar(async (req, res) => {
  res.json(await royaleGorunum(uidOf(req), req.params.id, kaynak, arenaSimdi()));
});

/** GET /sk/arena/board — bugünün (00:00 UTC) gerçek arena puanları (S5-0 `board.reader`). */
export const boardHandler = sar(async (req, res) => {
  const now = arenaSimdi();
  const b = await kurulaKademe(await arenaBoard({ dayStart: new Date(gunBasi(now.getTime())), now, viewerId: uidOf(req), top: 20 }), now);
  res.json({ windowStart: new Date(gunBasi(now.getTime())).toISOString(), ...b });
});
