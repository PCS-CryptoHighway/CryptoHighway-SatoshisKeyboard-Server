/**
 * Düello kuyruğu — `SkArenaQueue`, `clash.matchmaking` ikizi (M4 · S5-c, 2026-09-29; not §2.3 · §9 D6)
 *
 *  · BOT YOK, DÜRÜST BEKLEME: kuyrukta kaç gerçek oyuncu var, ne kadar
 *    bekledin, pencere ne — hepsi gerçek sayı (`kuyrukDurumu`). 10 dk sonra
 *    sıra kendiliğinden düşer (para henüz alınmamıştır, iade gerekmez).
 *  · Anahtar SÜREDİR (60/180/300 s): şema (S5-0) piyasa sütunu taşımaz;
 *    piyasa sunucu rotasyonu (`duelloPiyasasi`). Aynı süreyi bekleyen en
 *    yakın ELO'lu çift, pencere `50 × (1 + ⌊bekleme/10 s⌋)`.
 *  · ATOMİK SAHİPLENME: çift koşullu `deleteMany` ile alınır (`count !== 2`
 *    → başka tur aldı, sessizce geç). Kuruluş düşerse ödeyemeyen taraf
 *    kuyruktan çıkar ve haber alır, öteki `enqueuedAt`ı korunarak geri konur.
 *  · Canlı fiyat yoksa maç KURULMAZ (D5): kuyruk bekler, süre uzamaz;
 *    `kuyrugaGir` de 409 `MARKET_OFFLINE` — kimse kör kuyruğa alınmaz.
 *  · Ön kontrol: bankrol (1.000 $) ve batarya kuyruğa girerken de sınanır
 *    (402/409) ki eşleşme anında düşen taraf öteki oyuncunun beklemesini yakmasın.
 */
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import prisma from '../../core/config/db';
import { skDegisti } from '../sk/sk.yayin';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { duelloKur, duelloPiyasasi, type Bekleyen } from './duel';
import { KUYRUK_SURESI_MS, MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD, duelloSuresiGecerliMi, eslesmeAraligi } from './mac.rules';
import { canliFiyat, hesapVarMi, mesgulHatasi, mesgulMu, piyasaKapali } from './mac.service';
import { derece } from './rating';

const kuyrukOdasi = (durationS: number) => `queue-${durationS}`;

export async function kuyrukDurumu(uid: string, now: Date) {
  const q = await prisma.skArenaQueue.findUnique({ where: { userId: uid } });
  const market = duelloPiyasasi(now);
  if (!q) return { inQueue: false as const, market };
  const bekleyenSn = Math.max(0, Math.floor((now.getTime() - q.enqueuedAt.getTime()) / 1000));
  const ayniSure = await prisma.skArenaQueue.count({ where: { durationS: q.durationS } });
  return {
    inQueue: true as const,
    durationS: q.durationS,
    elo: q.elo,
    waitedSeconds: bekleyenSn,
    windowElo: eslesmeAraligi(bekleyenSn),
    expiresAt: new Date(q.enqueuedAt.getTime() + KUYRUK_SURESI_MS).toISOString(),
    queued: ayniSure,
    market,
  };
}

export async function kuyrugaGir(uid: string, durationS: number, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  if (!duelloSuresiGecerliMi(durationS)) throw new HttpError(422, 'durationS must be 60, 180 or 300', { field: 'durationS' }, 'DURATION_INVALID');
  const m = await mesgulMu(uid);
  if (m.duelId || m.royaleId) throw mesgulHatasi(m);
  const market = duelloPiyasasi(now);
  if ((await canliFiyat(kaynak, market, now.getTime())) == null) throw piyasaKapali(market);
  await onKontrol(uid);
  const d = await derece(uid);
  await prisma.skArenaQueue.upsert({
    where: { userId: uid },
    create: { userId: uid, durationS, elo: d.elo, enqueuedAt: now },
    // `enqueuedAt` KORUNUR (clash kalıbı): yeniden basmak pencereyi sıfırlar, oyuncu asla eşleşemezdi.
    update: { durationS, elo: d.elo },
  });
  await skDegisti('sk:arena', { matchId: kuyrukOdasi(durationS), kind: 'queued' }, { to: [uid] }, now);
  return kuyrukDurumu(uid, now);
}

/** Kuyruğa girmeden para ve batarya sınanır — kör bekleme yok. */
async function onKontrol(uid: string): Promise<void> {
  const [core, gold] = await Promise.all([
    prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } }),
    prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode: 'GOLD' } }, _sum: { quantity: true } }),
  ]);
  if ((gold._sum.quantity ?? 0) < MAC_BATARYASI_GOLD) {
    throw new HttpError(409, `Not enough gold to load the battery (${MAC_BATARYASI_GOLD})`, { gold: MAC_BATARYASI_GOLD }, 'NO_BATTERY');
  }
  if (Number(core?.p1xBalance ?? 0) < MAC_BANKROLU_P1X) {
    throw new HttpError(402, 'Not enough virtual dollars for the match bankroll', { usd: MAC_BANKROLU_P1X / 100 }, 'NO_FUNDS');
  }
}

export async function kuyruktanCik(uid: string): Promise<{ removed: boolean }> {
  const r = await prisma.skArenaQueue.deleteMany({ where: { userId: uid } });
  return { removed: r.count > 0 };
}

export type Eslesme = { duelId: string; a: string; b: string; durationS: number };

/** Bir tur: süresi dolanları düşür, canlı fiyat varsa süre başına en uzun bekleyenden eşleştir. */
export async function eslestirBirTur(kaynak: TerminalFiyatKaynagi, now: Date): Promise<Eslesme[]> {
  const sinir = new Date(now.getTime() - KUYRUK_SURESI_MS);
  const dolanlar = await prisma.skArenaQueue.findMany({ where: { enqueuedAt: { lt: sinir } }, select: { userId: true, durationS: true } });
  if (dolanlar.length) {
    await prisma.skArenaQueue.deleteMany({ where: { userId: { in: dolanlar.map((d) => d.userId) } } });
    for (const d of dolanlar) await skDegisti('sk:arena', { matchId: kuyrukOdasi(d.durationS), kind: 'ended' }, { to: [d.userId] }, now);
  }

  const market = duelloPiyasasi(now);
  const price = await canliFiyat(kaynak, market, now.getTime());
  if (price == null) return []; // fiyat yokken maç kurulmaz; kuyruk bekler

  const bekleyenler = await prisma.skArenaQueue.findMany({ orderBy: { enqueuedAt: 'asc' }, take: 200 });
  if (bekleyenler.length < 2) return [];

  const kurulan: Eslesme[] = [];
  const alinan = new Set<string>();
  for (const a of bekleyenler) {
    if (alinan.has(a.userId)) continue;
    const aralik = eslesmeAraligi(Math.floor((now.getTime() - a.enqueuedAt.getTime()) / 1000));
    let es: (typeof bekleyenler)[number] | null = null;
    for (const b of bekleyenler) {
      if (b.userId === a.userId || alinan.has(b.userId) || b.durationS !== a.durationS) continue;
      if (Math.abs(b.elo - a.elo) > aralik) continue;
      if (!es || Math.abs(b.elo - a.elo) < Math.abs(es.elo - a.elo)) es = b;
    }
    if (!es) continue;

    const sahiplen = await prisma.skArenaQueue.deleteMany({ where: { userId: { in: [a.userId, es.userId] } } });
    if (sahiplen.count !== 2) continue; // başka tur aldı
    alinan.add(a.userId);
    alinan.add(es.userId);

    try {
      const d = await duelloKur({ userId: a.userId, elo: a.elo }, { userId: es.userId, elo: es.elo }, a.durationS, market, now);
      kurulan.push({ duelId: d.id, a: a.userId, b: es.userId, durationS: a.durationS });
    } catch (err) {
      // Ödeyemeyen taraf kuyruktan düşer ve haber alır; öteki bekleme süresi korunarak geri konur.
      const suclu = err instanceof HttpError ? (err.details?.userId as string | undefined) : undefined;
      const geriKonan = [a, es].filter((p) => p.userId !== suclu);
      await prisma.skArenaQueue.createMany({
        data: geriKonan.map((p) => ({ userId: p.userId, durationS: p.durationS, elo: p.elo, enqueuedAt: p.enqueuedAt })),
        skipDuplicates: true,
      });
      for (const p of geriKonan) alinan.delete(p.userId);
      if (suclu) await skDegisti('sk:arena', { matchId: kuyrukOdasi(a.durationS), kind: 'ended' }, { to: [suclu] }, now);
      logger.warn('sk.arena.matchmaking.rejected', { a: a.userId, b: es.userId, suclu, err: String((err as Error)?.message ?? err).slice(0, 120) });
    }
  }
  return kurulan;
}

/** `Bekleyen` tipi dışarıya (test). */
export type { Bekleyen };
