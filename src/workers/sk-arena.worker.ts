/**
 * SK ARENA WORKER — eşleşme (2 s) + düello/royale tiki (1 s) (M4 · S5-c, 2026-09-29)
 *
 * Kalıp `sk-arcade.worker`: tek süreç, `setInterval`, `mesgul` koruması,
 * hata tiki durdurmaz. Fiyat terminalin okuyucusu (`terminal.fiyat`, ≤ 5 s
 * tazelik; yedek fiyat yok).
 *
 *  · Her tik: vadesi gelmiş royaleler (lobi → LIVE/CANCELLED, elenme),
 *    canlı düellolar (equity, bitiş, VOID), VOID/CANCELLED maçların açık
 *    pozisyonlarının süpürülmesi (ilk canlı tikte kapanır; ödeme yok).
 *  · Her 2 s: kuyruk eşleştirme (`eslestirBirTur`).
 *  · KOPUŞ BELLEĞİ: piyasa başına son canlı tik anı; fiyat yokken geçen
 *    süre `kopusMs` olarak servislere gider (≥ 60 s → VOID + iade, D5).
 *    Süreç yeni açıldıysa sayaç açılıştan başlar (geçmiş uydurulmaz).
 *  · NABIZ: `health:heartbeat:skArena` (ts), `/health` `workers.skArena`.
 *
 * Testler `tikle()`yi enjekte saat ve kaynakla çağırır; döngü test ortamında kurulmaz.
 */
import logger from '../core/config/logger';
import { publisher } from '../core/config/redis';
import prisma from '../core/config/db';
import { MARKETS } from '../features/sk-cekirdek/sk.config';
import { arenaSimdi } from '../features/sk-arena/arena.saat';
import { duelloTik } from '../features/sk-arena/duel';
import { bekleyenSerileriIsle } from '../features/sk-arena/m4.seri';
import { acikPozisyonlariKapat, canliFiyat } from '../features/sk-arena/mac.service';
import { eslestirBirTur } from '../features/sk-arena/queue';
import { isleneceklRoyaleler, royaleTik } from '../features/sk-arena/royale';
import { terminalFiyatKaynagi, type TerminalFiyatKaynagi } from '../features/sk-terminal/terminal.fiyat';
import { ucustakiIs } from '../core/process/surec-kapanisi';

export const SK_ARENA_TIK_MS = 1_000;
export const SK_ARENA_ESLESME_MS = 2_000;
export const SK_ARENA_HEARTBEAT_KEY = 'health:heartbeat:skArena';
const HEARTBEAT_TTL_SEC = 30;

export type ArenaBellek = { baslangic: number; sonCanli: Map<string, number>; sonEslesme: number };

export function yeniBellek(now: number): ArenaBellek {
  return { baslangic: now, sonCanli: new Map(), sonEslesme: 0 };
}

/** Piyasa başına kopuş süresi; canlı tik görülünce sıfırlanır. */
async function kopuslar(kaynak: TerminalFiyatKaynagi, bellek: ArenaBellek, now: number): Promise<Map<string, number>> {
  const m = new Map<string, number>();
  for (const p of MARKETS) {
    const f = await canliFiyat(kaynak, p.id, now);
    if (f != null) bellek.sonCanli.set(p.id, now);
    m.set(p.id, now - (bellek.sonCanli.get(p.id) ?? bellek.baslangic));
  }
  return m;
}

export type TikOzeti = { eslesen: number; duello: number; royale: number; supurulen: number };

export async function tikle(kaynak: TerminalFiyatKaynagi, now: Date = arenaSimdi(), bellek: ArenaBellek = varsayilanBellek): Promise<TikOzeti> {
  const bas = Date.now();
  const t = now.getTime();
  const kopus = await kopuslar(kaynak, bellek, t);
  const ozet: TikOzeti = { eslesen: 0, duello: 0, royale: 0, supurulen: 0 };

  if (t - bellek.sonEslesme >= SK_ARENA_ESLESME_MS) {
    bellek.sonEslesme = t;
    ozet.eslesen = (await eslestirBirTur(kaynak, now)).length;
  }

  for (const r of await isleneceklRoyaleler(now)) {
    const s = await royaleTik(r, kaynak, now, kopus.get(r.market) ?? 0);
    if (s !== 'idle' && s !== 'waiting') ozet.royale += 1;
  }

  const dueller = await prisma.skDuel.findMany({ where: { status: 'LIVE' }, orderBy: { endsAt: 'asc' } });
  for (const d of dueller) {
    const s = await duelloTik(d, kaynak, now, kopus.get(d.market) ?? 0);
    if (s !== 'waiting') ozet.duello += 1;
  }

  ozet.supurulen = await voidPozisyonlariniSupur(kaynak, now);
  // S5-c': bu turun ödemelerinin tek Daily Streak işleri (commit sonrası; iş tur dışına taşmaz).
  await bekleyenSerileriIsle();

  publisher
    .setEx(SK_ARENA_HEARTBEAT_KEY, HEARTBEAT_TTL_SEC, String(t))
    .catch((e: unknown) => logger.error('sk.arena.heartbeat.failed', { err: String(e) }));
  const is = ozet.eslesen + ozet.duello + ozet.royale + ozet.supurulen;
  if (is > 0) logger.info('sk.arena.tick.duration', { durationMs: Date.now() - bas, ...ozet });
  return ozet;
}

/** VOID/CANCELLED maçın (düello · royale · odak seansı) açık pozisyonu: ilk canlı tikte kapanır (defter kaydı; para yolu yok). */
async function voidPozisyonlariniSupur(kaynak: TerminalFiyatKaynagi, now: Date): Promise<number> {
  const aciklar = await prisma.activeMission.findMany({
    where: { status: 'OPEN', matchId: { not: null } },
    select: { matchId: true, symbol: true },
    distinct: ['matchId'],
  });
  let n = 0;
  for (const a of aciklar) {
    const id = a.matchId as string;
    const [duel, royale, odak] = await Promise.all([
      prisma.skDuel.findUnique({ where: { id }, select: { status: true } }),
      prisma.skRoyale.findUnique({ where: { id }, select: { status: true } }),
      prisma.skFocusSession.findUnique({ where: { id }, select: { status: true } }), // M4 · S5-f: LSA odak seansı (VOID)
    ]);
    const bitmis = duel ? duel.status !== 'LIVE' : royale ? royale.status === 'CANCELLED' || royale.status === 'DONE' : odak ? odak.status !== 'OPEN' : false;
    if (!bitmis) continue;
    const price = await canliFiyat(kaynak, a.symbol, now.getTime());
    if (price == null) continue;
    n += await acikPozisyonlariKapat(id, price, now);
  }
  return n;
}

const varsayilanBellek = yeniBellek(Date.now());

export function startSkArenaWorker(kaynak: TerminalFiyatKaynagi = terminalFiyatKaynagi(), periyotMs = SK_ARENA_TIK_MS): () => void {
  let mesgul = false;
  let ustUsteHata = 0;
  const bellek = yeniBellek(Date.now());
  const zamanlayici = setInterval(() => {
    if (mesgul) return;
    mesgul = true;
    ucustakiIs(tikle(kaynak, arenaSimdi(), bellek))
      .then(() => {
        ustUsteHata = 0;
      })
      .catch((error) => {
        ustUsteHata += 1;
        logger.error('sk.arena.tick_failed', { ustUsteHata, error: String((error as Error)?.message ?? error) });
      })
      .finally(() => {
        mesgul = false;
      });
  }, periyotMs);
  logger.info('[SkArenaWorker] started', { periyotMs, eslesmeMs: SK_ARENA_ESLESME_MS });
  return () => clearInterval(zamanlayici);
}
