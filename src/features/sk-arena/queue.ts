/**
 * Düello kuyruğu — `SkArenaQueue`, `clash.matchmaking` ikizi (M4 · S5-c, 2026-09-29; not §2.3 · §9 D6)
 *
 *  · BOT YOK, DÜRÜST BEKLEME: kuyrukta kaç gerçek oyuncu var, ne kadar
 *    bekledin, pencere ne — hepsi gerçek sayı (`kuyrukDurumu`). 10 dk sonra
 *    sıra kendiliğinden düşer (para henüz alınmamıştır, iade gerekmez).
 *  · Anahtar SÜRE + ETKİN PİYASA (60/180/300 s; S5-c' öncesi yalnız süreydi,
 *    piyasa her zaman rotasyondu). Aynı anahtarı bekleyen en yakın ELO'lu
 *    çift, pencere `50 × (1 + ⌊bekleme/10 s⌋)`.
 *  · ATOMİK SAHİPLENME: çift koşullu `deleteMany` ile alınır (`count !== 2`
 *    → başka tur aldı, sessizce geç). Kuruluş düşerse ödeyemeyen taraf
 *    kuyruktan çıkar ve haber alır, öteki `enqueuedAt`ı korunarak geri konur.
 *  · Canlı fiyat yoksa maç KURULMAZ (D5): kuyruk bekler, süre uzamaz;
 *    `kuyrugaGir` de 409 `MARKET_OFFLINE` — kimse kör kuyruğa alınmaz.
 *  · Ön kontrol: bankrol (1.000 $) ve batarya kuyruğa girerken de sınanır
 *    (402/409) ki eşleşme anında düşen taraf öteki oyuncunun beklemesini yakmasın.
 *  · PİYASA SEÇİMİ (S5-c', 2026-10-02; prototip ArenaDuel.tsx:44,205-210,
 *    229-230): oyuncu BTC · ETH · SOL seçebilir (`market`, add-only sütun);
 *    seçmezse sunucu rotasyonu VARSAYILAN kalır. Eşleşme anahtarı süre +
 *    ETKİN piyasa (`etkinPiyasa`): seçmeyen oyuncu o anki rotasyonu seçenle
 *    eşleşir. Canlı fiyat ve maç piyasası etkin piyasadır.
 *  · REMATCH (prototip ArenaDuel.tsx:190-191 `start(result.market,
 *    result.durationMs)`): biten düellonun piyasası ve süresiyle yeniden
 *    kuyruk — bot yok, rakip yine gerçek kuyruktan.
 *  · Batarya ön kontrolü kuşanılmış klavyenin kaldıracından (`mac.klavye`).
 */
import { HttpError, istemciHatasi } from '../../core/types/error';
import logger from '../../core/config/logger';
import prisma from '../../core/config/db';
import { skDegisti } from '../sk/sk.yayin';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { duelloKur, duelloPiyasasi, type Bekleyen } from './duel';
import type { MarketId } from '../sk-cekirdek/sk.config';
import { macKlavyesi, macKlavyesiHazirla } from './mac.klavye';
import { DUELLO_PIYASALARI, KUYRUK_SURESI_MS, MAC_BANKROLU_P1X, duelloPiyasasiGecerliMi, duelloSuresiGecerliMi, eslesmeAraligi, etkinPiyasa } from './mac.rules';
import { canliFiyat, hesapVarMi, mesgulHatasi, mesgulMu, piyasaKapali } from './mac.service';
import { derece } from './rating';

const kuyrukOdasi = (durationS: number) => `queue-${durationS}`;

export async function kuyrukDurumu(uid: string, now: Date) {
  const q = await prisma.skArenaQueue.findUnique({ where: { userId: uid } });
  const rotasyon = duelloPiyasasi(now);
  if (!q) return { inQueue: false as const, market: rotasyon, rotationMarket: rotasyon, markets: DUELLO_PIYASALARI };
  const market = etkinPiyasa(q.market, rotasyon);
  const bekleyenSn = Math.max(0, Math.floor((now.getTime() - q.enqueuedAt.getTime()) / 1000));
  // Aynı anahtarı (süre + etkin piyasa) bekleyen gerçek oyuncu sayısı.
  const ayniSure = await prisma.skArenaQueue.findMany({ where: { durationS: q.durationS }, select: { market: true } });
  return {
    inQueue: true as const,
    durationS: q.durationS,
    elo: q.elo,
    waitedSeconds: bekleyenSn,
    windowElo: eslesmeAraligi(bekleyenSn),
    expiresAt: new Date(q.enqueuedAt.getTime() + KUYRUK_SURESI_MS).toISOString(),
    queued: ayniSure.filter((x) => etkinPiyasa(x.market, rotasyon) === market).length,
    market,
    marketChoice: q.market ?? null,
    rotationMarket: rotasyon,
    markets: DUELLO_PIYASALARI,
  };
}

/** `market` verilmezse (null/undefined) sunucu rotasyonu. Geçersiz piyasa 422. */
export async function kuyrugaGir(uid: string, durationS: number, kaynak: TerminalFiyatKaynagi, now: Date, secim: string | null = null) {
  await hesapVarMi(uid);
  if (!duelloSuresiGecerliMi(durationS)) throw istemciHatasi(422, 'durationS must be 60, 180 or 300', { field: 'durationS' }, 'DURATION_INVALID');
  if (secim != null && !duelloPiyasasiGecerliMi(secim)) {
    throw istemciHatasi(422, `market must be one of ${DUELLO_PIYASALARI.join(', ')}`, { field: 'market', markets: DUELLO_PIYASALARI }, 'MARKET_INVALID');
  }
  const m = await mesgulMu(uid);
  if (m.duelId || m.royaleId) throw mesgulHatasi(m);
  const market = etkinPiyasa(secim, duelloPiyasasi(now));
  if ((await canliFiyat(kaynak, market, now.getTime())) == null) throw piyasaKapali(market);
  await onKontrol(uid, now);
  const d = await derece(uid);
  await prisma.skArenaQueue.upsert({
    where: { userId: uid },
    create: { userId: uid, durationS, elo: d.elo, enqueuedAt: now, market: secim },
    // `enqueuedAt` KORUNUR (clash kalıbı): yeniden basmak pencereyi sıfırlar, oyuncu asla eşleşemezdi.
    update: { durationS, elo: d.elo, market: secim },
  });
  await skDegisti('sk:arena', { matchId: kuyrukOdasi(durationS), kind: 'queued' }, { to: [uid] }, now);
  return kuyrukDurumu(uid, now);
}

/** REMATCH: biten (DONE/VOID) düellonun piyasası ve süresiyle yeniden kuyruk. */
export async function rovans(uid: string, duelId: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const d = await prisma.skDuel.findUnique({ where: { id: duelId }, select: { aUserId: true, bUserId: true, status: true, market: true, durationS: true } });
  if (!d || (d.aUserId !== uid && d.bUserId !== uid)) throw new HttpError(404, 'Duel not found', undefined, 'DUEL_NOT_FOUND');
  if (d.status === 'LIVE') throw istemciHatasi(409, 'The duel is still running', { status: d.status }, 'DUEL_LIVE');
  return kuyrugaGir(uid, d.durationS, kaynak, now, duelloPiyasasiGecerliMi(d.market) ? d.market : null);
}

/** Kuyruğa girmeden para ve batarya sınanır — kör bekleme yok. Batarya kuşanılmış klavyeden. */
async function onKontrol(uid: string, now: Date): Promise<void> {
  await macKlavyesiHazirla(uid, now);
  const [core, gold, klavye] = await Promise.all([
    prisma.memoryCore.findUnique({ where: { userId: uid }, select: { p1xBalance: true } }),
    prisma.userItem.aggregate({ where: { userId: uid, item: { itemCode: 'GOLD' } }, _sum: { quantity: true } }),
    macKlavyesi(prisma, uid, now),
  ]);
  if ((gold._sum.quantity ?? 0) < klavye.batteryGold) {
    throw istemciHatasi(409, `Not enough gold to load the battery (${klavye.batteryGold})`, { gold: klavye.batteryGold }, 'NO_BATTERY');
  }
  if (Number(core?.p1xBalance ?? 0) < MAC_BANKROLU_P1X) {
    throw istemciHatasi(402, 'Not enough virtual dollars for the match stake', { usd: MAC_BANKROLU_P1X / 100 }, 'NO_FUNDS');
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

  const rotasyon = duelloPiyasasi(now);
  const bekleyenler = await prisma.skArenaQueue.findMany({ orderBy: { enqueuedAt: 'asc' }, take: 200 });
  if (bekleyenler.length < 2) return [];

  // Fiyat yokken maç kurulmaz; kuyruk bekler (D5) — piyasa başına bir okuma.
  const fiyatlar = new Map<MarketId, number | null>();
  const canliMi = async (m: MarketId) => {
    if (!fiyatlar.has(m)) fiyatlar.set(m, await canliFiyat(kaynak, m, now.getTime()));
    return fiyatlar.get(m) != null;
  };

  const kurulan: Eslesme[] = [];
  const alinan = new Set<string>();
  for (const a of bekleyenler) {
    if (alinan.has(a.userId)) continue;
    const market = etkinPiyasa(a.market, rotasyon);
    if (!(await canliMi(market))) continue;
    const aralik = eslesmeAraligi(Math.floor((now.getTime() - a.enqueuedAt.getTime()) / 1000));
    let es: (typeof bekleyenler)[number] | null = null;
    for (const b of bekleyenler) {
      if (b.userId === a.userId || alinan.has(b.userId) || b.durationS !== a.durationS) continue;
      if (etkinPiyasa(b.market, rotasyon) !== market) continue;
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
        data: geriKonan.map((p) => ({ userId: p.userId, durationS: p.durationS, elo: p.elo, enqueuedAt: p.enqueuedAt, market: p.market })),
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
