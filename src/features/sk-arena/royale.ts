/**
 * Royale — saat hizalı 10 dk slot, 20 koltuk, her 60 s en düşük equity çıkar
 * (M4 · S5-c, 2026-09-29; not §2.3 · §4.2 · §4.5 · §9 D5 D6 D7)
 *
 *  · SLOT: `royaleSchedule(now)` → sonraki 10 dk sınırı; satır `slotAt`
 *    tekil, koltuk alınırken doğar (`SkRoyale` LOBBY; yarışsız, `lobiSatiri`).
 *    Piyasa `royaleMarket`.
 *  · KOLTUK (`koltukAl`): bankrol + batarya TEK transaction; başlamadan
 *    kalkılırsa (`koltuktanKalk`) iade (m9-store.02) ve koltuk satırı
 *    SİLİNİR. Aynı slota yeniden oturmak yeni satır + yeni stake'tir;
 *    mutasyon anahtarı `…:<royaleId>:<joinedAt ms>:<uid>` ile tekilleşir —
 *    `<royaleId>:<uid>` anahtarı replay eder, ikinci koltuk bedava olurdu.
 *    `refunded=true` yalnız İPTAL iadesinin izidir (geçmişte CANCELLED görünür).
 *  · BAŞLANGIÇ (worker, `slotAt`): gerçek koltuk < 2 → CANCELLED + herkese
 *    iade (D6; bot yok). Canlı fiyat yoksa bekler, süre UZAMAZ; kopuş ≥ 60 s
 *    → CANCELLED + iade (D5).
 *  · ELENME (`nextOutAt`, 60 s): `nextOut` prototip AYNEN (eşitlikte sonra
 *    oturan çıkar); çıkanın açık pozisyonu tik fiyatından zorla kapanır,
 *    `placeForOut(çıkan sayısı, koltuk sayısı)` · `royaleGold` ·
 *    `royalePoints` · `royaleCosmetic` (M2 yok → yalnız kayıt), kalan nakit
 *    MAIN'e. Son kalan 1. olur, maç DONE. Worker geç kaldıysa kaçırılan
 *    aralıklar aynı fiyatla art arda işlenir (prototip `guard` döngüsü).
 *  · Oyun ortası kopuş ≥ 60 s → CANCELLED: henüz elenmemiş koltuklara stake
 *    + batarya iade; elenmiş koltuklar zaten ödenmiştir (ikinci ödeme yok).
 *  · ELO OYNAMAZ (prototip: royale lige dokunmaz).
 *  · KLAVYE (LFK/Arena/Royale uçları, 2026-10-02): kaldıraç ve batarya
 *    düelloyla AYNI kural — `mac.klavye.macKlavyesi` (kuşanılmış klavye,
 *    `SK_TERMINAL_KLAVYE_ENABLED` kapalıyken Fun 1,0× / 1 gold = bugünkü K1).
 *    Koltuk alınırken anlık görüntü `SkRoyaleSeat.{tier,plus,leverage,
 *    batteryGold}`; terminal royale pozisyonunu bu kaldıraçla açar
 *    (`royaleKaldiraci`), iadeler ÖDENEN bataryayı verir (eski koltuk null → K1).
 */
import { Prisma, type SkRoyale, type SkRoyaleSeat } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, istemciHatasi } from '../../core/types/error';
import { skDegisti, skOdasi } from '../sk/sk.yayin';
import type { TerminalFiyatKaynagi } from '../sk-terminal/terminal.fiyat';
import { pozisyonDto } from '../sk-terminal/terminal.service';
import { ARENA, nextOut, placeForOut, royaleCosmetic, royaleGold, royalePoints, royaleSchedule, type Contender } from './arena.rules';
import { macKlavyesi, macKlavyesiHazirla, macPozisyonKlavyesi, type MacKlavyesi } from './mac.klavye';
import { KOPUS_VOID_MS, MAC_BANKROLU_P1X, MAC_BATARYASI_GOLD, ROYALE_KOLTUK_SAYISI, pnlYuzdesi, royaleBaslangici } from './mac.rules';
import { FUN_KALDIRACI } from '../sk-terminal/terminal.rules';
import {
  acikKaldiysaDur,
  acikPozisyonlariKapat,
  canliFiyat,
  dec,
  hesapVarMi,
  iadeEt,
  kapatVeYaz,
  macSatirlari,
  mesgulHatasi,
  mesgulMu,
  odemeYap,
  oyuncuDurumu,
  p1xUsd,
  piyasaKapali,
  stakeAl,
} from './mac.service';

const bulunamadi = () => new HttpError(404, 'Royale not found', undefined, 'ROYALE_NOT_FOUND');
type Koltuk = SkRoyaleSeat;

export function royaleTakvimi(now: Date) {
  const s = royaleSchedule(now.getTime());
  return { slotAt: new Date(s.startsAt), lobbyOpenAt: new Date(s.lobbyOpensAt), market: s.market };
}

/**
 * Sonraki slotun satırı (yoksa doğar). `upsert({ update: {} })` DEĞİL: Prisma onu
 * SELECT + INSERT koşar; iki oyuncu slota ilk kez aynı anda oturunca ikincisi
 * P2002 (`slotAt`) ile 500 alıyordu (I5-d, 2026-10-01). `INSERT … ON CONFLICT DO
 * NOTHING` öbür transaction'ın satırını bekler, hata atmaz; satır sonra okunur ve
 * çağıran onu `FOR UPDATE` kilitleyip durumu kilidin altında yeniden okur.
 */
async function lobiSatiri(tx: Prisma.TransactionClient, now: Date): Promise<SkRoyale> {
  const t = royaleTakvimi(now);
  await tx.skRoyale.createMany({
    data: { slotAt: t.slotAt, lobbyOpenAt: t.lobbyOpenAt, market: t.market, bankrollP1x: String(MAC_BANKROLU_P1X), status: 'LOBBY' },
    skipDuplicates: true,
  });
  return tx.skRoyale.findUniqueOrThrow({ where: { slotAt: t.slotAt } });
}

const aktifKoltuk = (k: Koltuk) => !k.refunded;
/** Koltuğun klavyesi (koltuk alınırkenki anlık görüntü; eski satırda Fun 1,0× / K1) — düello `you.keyboard` biçimi. */
const koltukKlavyesi = (k: Koltuk): MacKlavyesi => ({
  tier: (k.tier as MacKlavyesi['tier']) ?? null,
  plus: k.plus ?? null,
  leverage: dec(k.leverage) ?? FUN_KALDIRACI,
  batteryGold: k.batteryGold ?? MAC_BATARYASI_GOLD,
});
const ayaktaMi = (k: Koltuk) => !k.refunded && k.outAt == null;

// ── GET /royale ──────────────────────────────────────────────────────────────
export async function royaleDurumu(uid: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const t = royaleTakvimi(now);
  const [lobi, benimki, price] = await Promise.all([
    prisma.skRoyale.findUnique({ where: { slotAt: t.slotAt }, include: { seats: true } }),
    prisma.skRoyaleSeat.findFirst({ where: { userId: uid, refunded: false, royale: { status: { in: ['LOBBY', 'LIVE'] } } }, select: { royaleId: true, outAt: true } }),
    canliFiyat(kaynak, t.market, now.getTime()),
  ]);
  const koltuklar = (lobi?.seats ?? []).filter(aktifKoltuk);
  return {
    next: {
      id: lobi?.id ?? null,
      slotAt: t.slotAt.toISOString(),
      lobbyOpenAt: t.lobbyOpenAt.toISOString(),
      startsInMs: Math.max(0, t.slotAt.getTime() - now.getTime()),
      market: t.market,
      live: price != null,
      seatCount: koltuklar.length,
      seatsMax: ROYALE_KOLTUK_SAYISI,
      seated: koltuklar.some((k) => k.userId === uid),
    },
    current: benimki?.royaleId ?? null,
    bankrollUsd: MAC_BANKROLU_P1X / 100,
    eliminationMs: ARENA.eliminationMs,
  };
}

// ── POST /royale/join ────────────────────────────────────────────────────────
export async function koltukAl(uid: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const m = await mesgulMu(uid);
  if (m.queue || m.duelId || m.royaleId) throw mesgulHatasi(m);
  const t = royaleTakvimi(now);
  if ((await canliFiyat(kaynak, t.market, now.getTime())) == null) throw piyasaKapali(t.market);
  await macKlavyesiHazirla(uid, now);

  const royaleId = await prisma.$transaction(async (tx) => {
    const r = await lobiSatiri(tx, now);
    // Satır kilidi: koltuk sayımı yarışmaz (aynı anda 20. ve 21. koltuk).
    await tx.$queryRaw`SELECT 1 FROM "SkRoyale" WHERE "id" = ${r.id} FOR UPDATE`;
    const guncel = await tx.skRoyale.findUniqueOrThrow({ where: { id: r.id } });
    if (guncel.status !== 'LOBBY' || now.getTime() >= guncel.slotAt.getTime()) {
      throw istemciHatasi(409, 'The royale has already started', { slotAt: guncel.slotAt.toISOString() }, 'ROYALE_STARTED');
    }
    if (guncel.seatCount >= ROYALE_KOLTUK_SAYISI) throw istemciHatasi(409, 'Every seat is taken', { seats: ROYALE_KOLTUK_SAYISI }, 'ROYALE_FULL');
    const eski = await tx.skRoyaleSeat.findUnique({ where: { royaleId_userId: { royaleId: r.id, userId: uid } } });
    if (eski) throw istemciHatasi(409, 'You already have a seat', { royaleId: r.id }, 'ALREADY_SEATED');
    const k = await macKlavyesi(tx, uid, now);
    await stakeAl(tx, uid, `${r.id}:${now.getTime()}`, `royale ${t.market} ${t.slotAt.toISOString()} ${k.leverage}x`, k.batteryGold);
    await tx.skRoyaleSeat.create({
      data: { royaleId: r.id, userId: uid, joinedAt: now, tier: k.tier, plus: k.plus, leverage: k.leverage.toFixed(2), batteryGold: k.batteryGold, keyboardId: k.keyboardId },
    });
    await tx.skRoyale.update({ where: { id: r.id }, data: { seatCount: { increment: 1 } } });
    return r.id;
  });
  await skDegisti('sk:arena', { matchId: royaleId, kind: 'royale_lobby' }, { room: skOdasi(royaleId), to: [uid] }, now);
  return royaleGorunum(uid, royaleId, kaynak, now);
}

// ── POST /royale/leave ───────────────────────────────────────────────────────
export async function koltuktanKalk(uid: string, now: Date) {
  await hesapVarMi(uid);
  const koltuk = await prisma.skRoyaleSeat.findFirst({ where: { userId: uid, refunded: false, outAt: null, royale: { status: { in: ['LOBBY', 'LIVE'] } } }, include: { royale: true } });
  if (!koltuk) return { removed: false, refunded: false };
  if (koltuk.royale.status !== 'LOBBY' || now.getTime() >= koltuk.royale.slotAt.getTime()) {
    // Başladıktan sonra koltuk bırakılmaz: pozisyon açıksa elenene dek oyundasın (prototip `leaveRoyale`).
    throw istemciHatasi(409, 'The royale has started; you keep your seat until you are out', { royaleId: koltuk.royaleId }, 'ROYALE_STARTED');
  }
  await prisma.$transaction(async (tx) => {
    // Koltuk satırı SİLİNİR: yeniden oturmak yeni satır + yeni stake'tir (`refunded` yalnız iptalin izidir).
    const w = await tx.skRoyaleSeat.deleteMany({ where: { royaleId: koltuk.royaleId, userId: uid, refunded: false, outAt: null } });
    if (w.count === 0) return;
    await tx.skRoyale.update({ where: { id: koltuk.royaleId }, data: { seatCount: { decrement: 1 } } });
    await iadeEt(tx, uid, `${koltuk.royaleId}:${koltuk.joinedAt.getTime()}`, 'royale seat left before the start', koltuk.batteryGold);
  });
  await skDegisti('sk:arena', { matchId: koltuk.royaleId, kind: 'royale_lobby' }, { room: skOdasi(koltuk.royaleId), to: [uid] }, now);
  return { removed: true, refunded: true };
}

// ── GET /royale/:id ──────────────────────────────────────────────────────────
export async function royaleGorunum(uid: string, id: string, kaynak: TerminalFiyatKaynagi, now: Date) {
  await hesapVarMi(uid);
  const r = await prisma.skRoyale.findUnique({ where: { id }, include: { seats: true } });
  if (!r) throw bulunamadi();
  const koltuklar = r.seats.filter(aktifKoltuk);
  const [price, satirlar, kullanicilar] = await Promise.all([
    r.status === 'LIVE' ? canliFiyat(kaynak, r.market, now.getTime()) : Promise.resolve(null),
    macSatirlari(r.id),
    prisma.user.findMany({ where: { id: { in: koltuklar.map((k) => k.userId) } }, select: { id: true, username: true } }),
  ]);
  const ad = new Map(kullanicilar.map((u) => [u.id, u.username]));
  const bankrol = dec(r.bankrollP1x) ?? MAC_BANKROLU_P1X;
  const satirDto = koltuklar.map((k) => {
    const o = oyuncuDurumu(satirlar.get(k.userId) ?? [], bankrol, price, now.getTime());
    const canli = r.status === 'LIVE' && k.outAt == null;
    const equity = canli ? o.equityP1x : (dec(k.equityP1x) ?? o.nakitP1x);
    return {
      userId: k.userId,
      handle: ad.get(k.userId) ?? '',
      you: k.userId === uid,
      joinedAt: k.joinedAt.toISOString(),
      equityUsd: p1xUsd(equity),
      pnlPct: equity == null ? null : pnlYuzdesi(equity, bankrol),
      out: k.outAt != null,
      outAt: k.outAt?.toISOString() ?? null,
      place: k.place,
      gold: k.gold,
      points: k.points,
      cosmeticRarity: k.cosmeticRarity,
      hasPosition: o.aciklar.length > 0,
      keyboard: koltukKlavyesi(k),
      _keyboardId: k.keyboardId,
      _o: o,
    };
  });
  // Ayaktakiler equity'ye göre, sonra çıkanlar sıraya göre.
  satirDto.sort((x, y) => {
    if (x.out !== y.out) return x.out ? 1 : -1;
    if (!x.out) return (y.equityUsd ?? -Infinity) - (x.equityUsd ?? -Infinity);
    return (x.place ?? 99) - (y.place ?? 99);
  });
  const ben = satirDto.find((s) => s.you) ?? null;
  return {
    id: r.id,
    status: r.status,
    market: r.market,
    slotAt: r.slotAt.toISOString(),
    lobbyOpenAt: r.lobbyOpenAt.toISOString(),
    startsInMs: Math.max(0, r.slotAt.getTime() - now.getTime()),
    nextOutAt: r.nextOutAt?.toISOString() ?? null,
    nextOutInMs: r.nextOutAt ? Math.max(0, r.nextOutAt.getTime() - now.getTime()) : null,
    eliminationMs: ARENA.eliminationMs,
    bankrollUsd: bankrol / 100,
    live: price != null,
    seatCount: koltuklar.length,
    seatsMax: ROYALE_KOLTUK_SAYISI,
    standing: satirDto.filter((s) => !s.out).length,
    seats: satirDto.map(({ _o, _keyboardId, ...s }) => s),
    you: ben
      ? { userId: ben.userId, place: ben.place, out: ben.out, gold: ben.gold, points: ben.points, cosmeticRarity: ben.cosmeticRarity, cashUsd: ben._o.nakitP1x / 100, keyboard: ben.keyboard, position: ben._o.acikSatir ? { ...pozisyonDto(ben._o.acikSatir, now.getTime()), keyboard: await macPozisyonKlavyesi(ben._keyboardId) } : null }
      : null,
  };
}

// ── Worker ───────────────────────────────────────────────────────────────────
export type RoyaleTikSonucu = 'idle' | 'started' | 'cancelled' | 'tick' | 'out' | 'ended' | 'waiting';

export async function royaleTik(r: SkRoyale, kaynak: TerminalFiyatKaynagi, now: Date, kopusMs: number): Promise<RoyaleTikSonucu> {
  if (r.status === 'LOBBY') {
    if (now.getTime() < r.slotAt.getTime()) return 'idle';
    const koltuklar = await prisma.skRoyaleSeat.findMany({ where: { royaleId: r.id, refunded: false } });
    if (royaleBaslangici(koltuklar.length) === 'CANCELLED') {
      await royaleIptal(r.id, now, `NOT_ENOUGH_SEATS ${koltuklar.length}`);
      return 'cancelled';
    }
    const price = await canliFiyat(kaynak, r.market, now.getTime());
    if (price == null) {
      if (Math.max(kopusMs, now.getTime() - r.slotAt.getTime()) >= KOPUS_VOID_MS) {
        await royaleIptal(r.id, now, 'MARKET_OFFLINE at start');
        return 'cancelled';
      }
      return 'waiting';
    }
    const w = await prisma.skRoyale.updateMany({
      where: { id: r.id, status: 'LOBBY' },
      data: { status: 'LIVE', nextOutAt: new Date(r.slotAt.getTime() + ARENA.eliminationMs) },
    });
    if (w.count === 0) return 'idle';
    await skDegisti('sk:arena', { matchId: r.id, kind: 'tick' }, { room: skOdasi(r.id), to: koltuklar.map((k) => k.userId) }, now);
    logger.info('sk.arena.royale.live', { royaleId: r.id, seats: koltuklar.length, market: r.market });
    return 'started';
  }
  if (r.status !== 'LIVE') return 'idle';

  const price = await canliFiyat(kaynak, r.market, now.getTime());
  if (price == null) {
    if (kopusMs >= KOPUS_VOID_MS) {
      await royaleIptal(r.id, now, `MARKET_OFFLINE ${Math.round(kopusMs / 1000)}s`);
      return 'cancelled';
    }
    return 'waiting';
  }
  if (!r.nextOutAt || now.getTime() < r.nextOutAt.getTime()) {
    await equityYaz(r, price, now);
    await skDegisti('sk:arena', { matchId: r.id, kind: 'tick' }, { room: skOdasi(r.id) }, now);
    return 'tick';
  }
  return elemeDongusu(r, price, now);
}

async function equityYaz(r: SkRoyale, price: number, now: Date): Promise<void> {
  const [koltuklar, satirlar] = await Promise.all([prisma.skRoyaleSeat.findMany({ where: { royaleId: r.id, refunded: false, outAt: null } }), macSatirlari(r.id)]);
  const bankrol = dec(r.bankrollP1x) ?? MAC_BANKROLU_P1X;
  await Promise.all(
    koltuklar.map((k) => {
      const e = oyuncuDurumu(satirlar.get(k.userId) ?? [], bankrol, price, now.getTime()).equityP1x;
      if (e == null) return Promise.resolve();
      return prisma.skRoyaleSeat.updateMany({ where: { royaleId: r.id, userId: k.userId, outAt: null }, data: { equityP1x: e.toFixed(6) } });
    }),
  );
}

/** Kaçırılan her aralık için bir elenme; son kalan 1. */
async function elemeDongusu(r0: SkRoyale, price: number, now: Date): Promise<RoyaleTikSonucu> {
  let r = r0;
  let sonuc: RoyaleTikSonucu = 'tick';
  const bankrol = dec(r.bankrollP1x) ?? MAC_BANKROLU_P1X;
  for (let guard = 0; r.status === 'LIVE' && r.nextOutAt && now.getTime() >= r.nextOutAt.getTime() && guard < ROYALE_KOLTUK_SAYISI; guard++) {
    const at = r.nextOutAt;
    const koltuklar = await prisma.skRoyaleSeat.findMany({ where: { royaleId: r.id, refunded: false }, orderBy: { joinedAt: 'asc' } });
    const ayakta = koltuklar.filter(ayaktaMi);
    if (ayakta.length <= 1) {
      await royaleBitir(r, koltuklar, price, now);
      return 'ended';
    }
    const satirlar = await macSatirlari(r.id);
    const alan: Contender[] = ayakta.map((k) => {
      const e = oyuncuDurumu(satirlar.get(k.userId) ?? [], bankrol, price, now.getTime()).equityP1x ?? 0;
      return { id: k.userId, pnlPct: pnlYuzdesi(e, bankrol), out: false };
    });
    const cikan = nextOut(alan);
    if (!cikan) break;
    const cikanSayisi = koltuklar.filter((k) => !k.refunded && k.outAt != null).length;
    const place = placeForOut(cikanSayisi, koltuklar.length);
    // Elenenin açığı kapanır; arada açılan emir sonuç kilidinde yakalanır → yeniden kapat ve dene.
    const yazildi = await kapatVeYaz(r.id, () => acikPozisyonlariKapat(r.id, price, now, [cikan]), () => prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "SkRoyale" WHERE "id" = ${r.id} FOR UPDATE`;
      await acikKaldiysaDur(tx, r.id, [cikan]);
      const satirlarim = await tx.activeMission.findMany({ where: { matchId: r.id, userId: cikan }, select: { status: true, baseEnergy: true, payoutP1x: true } });
      const nakit = oyuncuDurumu(satirlarim as never, bankrol, null, 0).nakitP1x;
      const w = await tx.skRoyaleSeat.updateMany({
        where: { royaleId: r.id, userId: cikan, outAt: null, refunded: false },
        data: { outAt: at, place, gold: royaleGold(place), points: royalePoints(place), cosmeticRarity: royaleCosmetic(place), equityP1x: nakit.toFixed(6) },
      });
      if (w.count === 0) return false;
      await odemeYap(tx, cikan, r.id, nakit, royaleGold(place), `royale ${r.market} place ${place}`);
      await tx.skRoyale.update({ where: { id: r.id }, data: { nextOutAt: new Date(at.getTime() + ARENA.eliminationMs) } });
      return true;
    }));
    if (!yazildi) break;
    await skDegisti('sk:arena', { matchId: r.id, kind: 'royale_out' }, { room: skOdasi(r.id), to: [cikan] }, now);
    logger.info('sk.arena.royale.out', { royaleId: r.id, userId: cikan, place });
    sonuc = 'out';
    r = await prisma.skRoyale.findUniqueOrThrow({ where: { id: r.id } });
    if (ayakta.length - 1 <= 1) {
      const kalanlar = await prisma.skRoyaleSeat.findMany({ where: { royaleId: r.id, refunded: false }, orderBy: { joinedAt: 'asc' } });
      await royaleBitir(r, kalanlar, price, now);
      return 'ended';
    }
  }
  return sonuc;
}

async function royaleBitir(r: SkRoyale, koltuklar: Koltuk[], price: number, now: Date): Promise<void> {
  const bankrol = dec(r.bankrollP1x) ?? MAC_BANKROLU_P1X;
  const kazanan = koltuklar.find(ayaktaMi) ?? null;
  await kapatVeYaz(r.id, () => (kazanan ? acikPozisyonlariKapat(r.id, price, now, [kazanan.userId]) : Promise.resolve(0)), () => prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "SkRoyale" WHERE "id" = ${r.id} FOR UPDATE`;
    const w = await tx.skRoyale.updateMany({ where: { id: r.id, status: 'LIVE' }, data: { status: 'DONE', nextOutAt: null } });
    if (w.count === 0) return;
    if (!kazanan) return;
    await acikKaldiysaDur(tx, r.id, [kazanan.userId]);
    const satirlarim = await tx.activeMission.findMany({ where: { matchId: r.id, userId: kazanan.userId }, select: { status: true, baseEnergy: true, payoutP1x: true } });
    const nakit = oyuncuDurumu(satirlarim as never, bankrol, null, 0).nakitP1x;
    await tx.skRoyaleSeat.updateMany({
      where: { royaleId: r.id, userId: kazanan.userId, outAt: null, refunded: false },
      data: { outAt: now, place: 1, gold: royaleGold(1), points: royalePoints(1), cosmeticRarity: royaleCosmetic(1), equityP1x: nakit.toFixed(6) },
    });
    await odemeYap(tx, kazanan.userId, r.id, nakit, royaleGold(1), `royale ${r.market} winner`);
  }));
  await skDegisti('sk:arena', { matchId: r.id, kind: 'ended' }, { room: skOdasi(r.id), to: koltuklar.map((k) => k.userId) }, now);
  logger.info('sk.arena.royale.done', { royaleId: r.id, winner: kazanan?.userId ?? null });
}

/** CANCELLED: elenmemiş koltuklara bankrol + batarya iadesi; elenmişler zaten ödendi. */
export async function royaleIptal(id: string, now: Date, sebep: string): Promise<boolean> {
  const iadeAlanlar = await prisma.$transaction(async (tx) => {
    const r = await tx.skRoyale.findUnique({ where: { id } });
    if (!r || (r.status !== 'LOBBY' && r.status !== 'LIVE')) return null;
    const w = await tx.skRoyale.updateMany({ where: { id, status: r.status }, data: { status: 'CANCELLED', nextOutAt: null } });
    if (w.count === 0) return null;
    const koltuklar = await tx.skRoyaleSeat.findMany({ where: { royaleId: id, refunded: false, outAt: null } });
    for (const k of koltuklar) {
      await tx.skRoyaleSeat.update({ where: { royaleId_userId: { royaleId: id, userId: k.userId } }, data: { refunded: true } });
      await iadeEt(tx, k.userId, `${id}:${k.joinedAt.getTime()}`, `royale cancelled: ${sebep}`, k.batteryGold);
    }
    return koltuklar.map((k) => k.userId);
  });
  if (!iadeAlanlar) return false;
  await skDegisti('sk:arena', { matchId: id, kind: 'royale_cancelled' }, { room: skOdasi(id), to: iadeAlanlar }, now);
  logger.warn('sk.arena.royale.cancelled', { royaleId: id, sebep, refunded: iadeAlanlar.length });
  return true;
}

/** Vadesi gelmiş royale satırları (LOBBY slotu geçmiş ya da LIVE). */
export async function isleneceklRoyaleler(now: Date): Promise<SkRoyale[]> {
  return prisma.skRoyale.findMany({
    where: { OR: [{ status: 'LIVE' }, { status: 'LOBBY', slotAt: { lte: now } }] },
    orderBy: { slotAt: 'asc' },
  });
}

export async function royaleGecmisi(uid: string, limit = 20) {
  const rows = await prisma.skRoyaleSeat.findMany({
    where: { userId: uid, royale: { status: { in: ['DONE', 'CANCELLED'] } } },
    include: { royale: true },
    orderBy: { joinedAt: 'desc' },
    take: limit,
  });
  return rows.map((k) => {
    const bankrol = dec(k.royale.bankrollP1x) ?? MAC_BANKROLU_P1X;
    const e = dec(k.equityP1x);
    return {
      id: k.royaleId,
      status: k.royale.status,
      market: k.royale.market,
      slotAt: k.royale.slotAt.toISOString(),
      seatCount: k.royale.seatCount,
      place: k.place,
      gold: k.gold,
      points: k.points,
      cosmeticRarity: k.cosmeticRarity,
      pnlPct: e == null ? null : pnlYuzdesi(e, bankrol),
    };
  });
}
