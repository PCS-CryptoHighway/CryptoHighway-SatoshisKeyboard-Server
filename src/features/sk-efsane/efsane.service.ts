/**
 * Satoshi's Keyboard · konsey · oy · hall — sunucu (M3 · S3-B, 2026-09-28)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kaynak: `M3-MIMARI-NOTU.md` §4.1 sk-efsane · §5.8 · §9 D6–D8. Kurallar
 * prototipten (`sk-topluluk/*.rules.ts`) aynen, servis adımları
 * `efsane.rules.ts`; dış kaynaklar `efsane.kaynaklar.ts`.
 *
 *  · BEKÇİ: bedel `LEGEND_PRICE_KEY` (0,21 KEYS) gerçek KEYS bakiyesinden ve
 *    bir PAL'in yakılmasıyla; kalkan `protectionFor` ile YALNIZ kesimin Craft
 *    ödülünden (`kalkanUygula`, kesim çağırır). Bekçi yoksa BOŞ TAHT + bedel +
 *    kural görünür (D6). `worldKeepers`/`contenders` girmez: kayıt yalnız
 *    gerçek devirlerden doğar.
 *  · KONSEY: 21 koltuk = gerçek PAL sahipleri, CH Daily Streak'iyle
 *    (`council()` sırası). PAL sahibi yoksa 21 BOŞ koltuk + koşul (D8).
 *  · OY: haftalık (`voteWeek`); öneriler yalnız Reader kararıyla yazılmış
 *    satırlardan (`authoredBy 'reader'` + `kararRef`); hafta boşsa "no
 *    proposal this week". Ağırlık `voteWeightKey(forge, kilit)`; ağırlığı
 *    olmayan oy veremez. Sonuç gerçek sayılar + TAVSİYE dili (D8).
 *  · HALL: sezon `DEMO.seasons.lengthDays`; şampiyon yalnız gerçek kulvar
 *    skorundan; ilk sezon bitene dek "no champions yet".
 *
 * Gerekçeler (KARAR 16, tam yol):
 *  - D6 `/Users/Shared/Masters/strategic-marketing/Live-Captions&Screens/Strategic Marketing/Live Call Recordings /POWER UP CALLS/POWER UP CALL ARCHIVE/POWER UP #602 - Today we kill a fear/02-ALTYAZI.md`
 *    (gizli değer fark edilmez → boş taht, bedel ve kural görünür)
 *  - D8 `/Users/Shared/Masters/strategic-marketing/Live-Captions&Screens/Strategic Marketing/Live Call Recordings /POWER UP CALLS/POWER UP CALL ARCHIVE/POWER UP #620 - Tao Of Marketing Live Examples 09 - Linkedin Leadership coaches/02-ALTYAZI.md` L34
 *    (topluluk oylar, lider seçer → sonuç tavsiyedir)
 *
 * Saat: her fonksiyon `now` alır (testler enjekte eder).
 */
import { Prisma, SkKeeperDurumu, SkOneriDurumu, SkSezonDurumu } from '@prisma/client';

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError, oyuncuHatasi } from '../../core/types/error';
import { playerSeat, voteWeek, voteWeightKey, type PalOwner, type PlayerSeat } from '../sk-topluluk/community.rules';
import { DAY_MS, nextCutoffAt, utcMidnight } from '../sk-topluluk/competition.rules';
import { daysHeld, LEGEND_PRICE_KEY, PROTECTION_KEY, protectionFor } from '../sk-topluluk/legend.rules';
import { KEY_PER_KEYS } from '../sk-cekirdek/sk.config';
import { keysMetni } from '../sk-forge/engel.rules'; // KARAR 79: KEYS tek biçimleyiciden
import { sayiMetni, type SayiDili } from '../sk-cekirdek/sayi.rules';
import { bagliMi, HESAP_GEREKLI_METNI, HESAP_GEREKLI_METNI_TR } from '../sk-ilerleme/hesap';
import {
  claimCheck,
  councilSeats,
  liveStreak,
  seasonWindow,
  seatHandovers,
  tallyVotes,
  type ClaimBlock,
  type SeatRow,
} from './efsane.rules';
import { URETIM_KAYNAKLARI, type EfsaneKaynaklari } from './efsane.kaynaklar';
import { yayinla } from '../sk/sk.yayin'; // M3 birleşim: S4-A yayın yardımcısı

type Tx = Prisma.TransactionClient;

export const DEVIR_ANAHTARI = (no: number) => `sk-legend-claim:${no}`;
export const KILIT_ANAHTARI = (voteId: string) => `sk-vote-lock:${voteId}`;
export const IADE_ANAHTARI = (voteId: string) => `sk-vote-return:${voteId}`;

/** Koşul metinleri — ekran bunları olduğu gibi yazar (kilit görünür, koşul yazılı). */
export const KOSUL = {
  seat: 'A seat needs a Primal Ancient Legendary keyboard and an unbroken Daily Streak.',
  noKeys: 'KEYS are not in the game yet, so the throne cannot change hands.',
  noKeyboards: 'Primal Ancient Legendary keyboards are not in the game yet, so every seat is empty.',
  noProposal: 'No proposal this week.',
  advisory: "The community votes; applying the result is the company's call, and it says so publicly.",
  shield: "The shield is paid only from a Ranked reward at the cutoff; KEYS from a wallet can't buy it.",
  season1: 'Season 1 has not started.',
  noChampions: 'Season in progress · no champions yet.',
  noLaneSource: 'The ranked lanes were not running this season, so no champion was written.',
  partialLanes: 'The ranked lanes ran for part of this season, so no champion was written.',
} as const;

const ret = (status: number, code: string, message: string, details?: Record<string, unknown>) =>
  new HttpError(status, message, details, code);

const iso = (d: Date | number | null | undefined) => (d == null ? null : new Date(d).toISOString());
const keys = (u: bigint | number) => Number(u) / KEY_PER_KEYS;

async function hesapVarMi(uid: string): Promise<void> {
  const u = await prisma.user.findUnique({ where: { id: uid }, select: { id: true } });
  if (!u) throw ret(409, 'ACCOUNT_REQUIRED', 'Create the account first');
}

async function adlar(ids: Array<string | null>): Promise<Map<string, string>> {
  const tekil = [...new Set(ids.filter((x): x is string => x != null))];
  if (tekil.length === 0) return new Map();
  const r = await prisma.user.findMany({ where: { id: { in: tekil } }, select: { id: true, username: true } });
  return new Map(r.map((u) => [u.id, u.username]));
}

/** Modül cron'ları yalnız şemsiye VE modül bayrağı açıkken koşar (kapalı doğar). */
export const SK_EFSANE_BAYRAGI = 'SK_LEGEND_ENABLED';

// ════════════════════════════════════════════════════════════════════════════
// BEKÇİ (legend)
// ════════════════════════════════════════════════════════════════════════════

export interface BekciSatiri {
  no: number;
  handle: string | null;
  since: string;
  until: string | null;
  daysHeld: number;
  how: string;
  palSerial: number | null;
  you: boolean;
}

export interface EfsaneGovdesi {
  keeper: null | (BekciSatiri & { protected: boolean; protectedUntil: string | null });
  price: { keyUnits: number; keys: number };
  shield: { maxKeyUnits: number; source: 'craft-reward'; rule: string };
  nextCutoffAt: string;
  record: BekciSatiri[];
  claim: {
    requirements: { pal: boolean; keys: boolean; shieldDown: boolean; wallet: boolean };
    block: ClaimBlock | null;
    canClaim: boolean;
    haveKeyUnits: number | null;
    needKeyUnits: number;
    /** EN (eski istemciler); `reasonText.en` ile aynı. */
    reason: string | null;
    /** KARAR 79 F-1 (Blok 113): gerekçe EN + TR, tek fonksiyondan (`sebepMetni`). */
    reasonText: Iki | null;
  };
  sources: { keys: boolean; keyboards: boolean };
}

async function devirDurumu(tx: Tx, uid: string, k: EfsaneKaynaklari, now: Date, keyboardId?: string) {
  const aktif = await tx.skKeeper.findFirst({ where: { status: SkKeeperDurumu.ACTIVE } });
  const shielded = aktif?.protectedUntil != null && aktif.protectedUntil > now;
  const [wallet, pal, bakiye] = await Promise.all([
    bagliMi(uid, tx), // KARAR 36 tek tanım (`sk-ilerleme/hesap.ts`)
    k.klavye ? k.klavye.pal(tx, uid, keyboardId) : Promise.resolve(null),
    k.keys ? k.keys.bakiye(tx, uid) : Promise.resolve(null),
  ]);
  const c = claimCheck({
    isKeeper: aktif?.userId === uid,
    walletConnected: wallet,
    hasPal: k.klavye ? pal != null : null,
    keyUnits: bakiye == null ? null : Number(bakiye),
    keeperShielded: shielded,
  });
  return { aktif, shielded, pal, bakiye, ...c };
}

type Iki = { en: string; tr: string };

/** Devrin bedeli: key adedi (tam sayı) + KEYS karşılığı (tek biçimleyici, KARAR 79 a); her dil kendi ayracıyla. */
const devirBedeli = (dil: SayiDili) => `${sayiMetni(LEGEND_PRICE_KEY, dil, { max: 0 })} key (${keysMetni(LEGEND_PRICE_KEY, dil)})`;

/**
 * Devir gerekçesi EN + TR (DERSLER KARAR 79 F-1, Blok 113): oyuncuya giden her
 * gerekçe bu tek fonksiyondan; EN eski cümleyle bayt bayt. TR terimleri onaylı
 * ⓘ `legend` ile (koruyucu · kalkan · kesim · klavye — KARAR 57 d).
 * TR: KARAR 23 bağımsız TR denetimini bekler (yazan onaylamaz).
 */
const SEBEP: Record<ClaimBlock, Iki> = {
  ALREADY_KEEPER: { en: 'You already hold it.', tr: 'Zaten senin elinde.' },
  NO_KEYS: { en: `Not enough KEYS: the handoff costs ${devirBedeli('en')}.`, tr: `KEYS yetmiyor: devir ${devirBedeli('tr')} tutar.` },
  WALLET_REQUIRED: { en: `${HESAP_GEREKLI_METNI}.`, tr: HESAP_GEREKLI_METNI_TR },
  KEEPER_PROTECTED: { en: 'The keeper is shielded until the next cutoff.', tr: 'Koruyucu sonraki kesime dek kalkanlı.' },
  NOT_PAL_OWNER: { en: 'A Primal Ancient Legendary keyboard is needed.', tr: 'Bir Primal Ancient Legendary klavye gerekir.' },
};

/** Kaynak kurulu değilken (S3-B'nin doğduğu hâl) gerekçe; EN `KOSUL`la aynı. */
const KAYNAKSIZ: Record<'noKeys' | 'noKeyboards', Iki> = {
  noKeys: { en: KOSUL.noKeys, tr: 'KEYS henüz oyunda değil, bu yüzden taht el değiştiremez.' },
  noKeyboards: { en: KOSUL.noKeyboards, tr: 'Primal Ancient Legendary klavyeler henüz oyunda değil, bu yüzden her koltuk boş.' },
};

export function sebepMetni(block: ClaimBlock | null, k: EfsaneKaynaklari): Iki | null {
  if (block === 'NO_KEYS' && !k.keys) return KAYNAKSIZ.noKeys;
  if (block === 'NOT_PAL_OWNER' && !k.klavye) return KAYNAKSIZ.noKeyboards;
  return block ? SEBEP[block] : null;
}

/**
 * Devir reddi (409, kod = engel): oyuncu cümlesi `details: {reason, requirements,
 * protectedUntil, en, tr}` istemciye açık (DERSLER KARAR 84 b + 85 d). `requirements`
 * ve `protectedUntil` `GET /sk/legend`in zaten gösterdiği değerlerdir (iç bilgi yok).
 */
export function devirReddi(
  block: ClaimBlock,
  k: EfsaneKaynaklari,
  ek: { requirements: unknown; protectedUntil: string | null },
): HttpError {
  return oyuncuHatasi(409, block, { reason: block, requirements: ek.requirements, protectedUntil: ek.protectedUntil }, sebepMetni(block, k)!);
}

export async function efsaneyiOku(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<EfsaneGovdesi> {
  await hesapVarMi(uid);
  const [kayit, d] = await Promise.all([
    prisma.skKeeper.findMany({ orderBy: { no: 'desc' } }),
    prisma.$transaction((tx) => devirDurumu(tx, uid, k, now)),
  ]);
  const ad = await adlar(kayit.map((r) => r.userId));
  const satir = (r: (typeof kayit)[number]): BekciSatiri => ({
    no: r.no,
    handle: r.userId ? ad.get(r.userId) ?? null : null,
    since: r.since.toISOString(),
    until: iso(r.until),
    daysHeld: daysHeld({ since: r.since.getTime(), until: r.until?.getTime() ?? null }, now.getTime()),
    how: r.how,
    palSerial: r.palSerial,
    you: r.userId === uid,
  });
  const record = kayit.map(satir);
  const aktif = kayit.find((r) => r.status === SkKeeperDurumu.ACTIVE) ?? null;
  const gerekce = sebepMetni(d.block, k);
  return {
    keeper: aktif ? { ...satir(aktif), protected: d.shielded, protectedUntil: iso(aktif.protectedUntil) } : null,
    price: { keyUnits: LEGEND_PRICE_KEY, keys: keys(LEGEND_PRICE_KEY) },
    shield: { maxKeyUnits: PROTECTION_KEY, source: 'craft-reward', rule: KOSUL.shield },
    nextCutoffAt: new Date(nextCutoffAt(now.getTime())).toISOString(),
    record,
    claim: {
      requirements: d.requirements,
      block: d.block,
      canClaim: d.block == null,
      haveKeyUnits: d.bakiye == null ? null : Number(d.bakiye),
      needKeyUnits: LEGEND_PRICE_KEY,
      reason: gerekce?.en ?? null,
      reasonText: gerekce,
    },
    sources: { keys: k.keys != null, keyboards: k.klavye != null },
  };
}

export interface DevirSonucu {
  no: number;
  since: string;
  paidKeyUnits: number;
  palSerial: number;
  fromNo: number | null;
}

/**
 * Taht devri. Tek transaction + danışma kilidi: iki oyuncu aynı anda
 * talip olursa biri bekler, sonra koşulları YENİDEN okur (kalkan, bekçi).
 * Kısmi tekil indeks (`SkKeeper_one_active`) ikinci güvencedir.
 */
export async function tahtiAl(
  uid: string,
  keyboardId: string | undefined,
  now: Date = new Date(),
  k: EfsaneKaynaklari = URETIM_KAYNAKLARI,
): Promise<DevirSonucu> {
  await hesapVarMi(uid);
  let kaybeden = null as string | null;
  const sonuc = await prisma.$transaction(async (tx) => {
    kaybeden = null;
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sk-legend-throne'))`;
    const d = await devirDurumu(tx, uid, k, now, keyboardId);
    if (d.block) {
      // KARAR 85: gerekçe EN + TR hata gövdesinde (`details.en/tr`); `GET /sk/legend`
      // › `claim.reasonText` aynı fonksiyondan (`sebepMetni`).
      throw devirReddi(d.block, k, { requirements: d.requirements, protectedUntil: iso(d.aktif?.protectedUntil) });
    }
    // `claimCheck` geçtiyse iki kaynak da kurulu ve PAL var.
    const keysK = k.keys!;
    const klavyeK = k.klavye!;
    const pal = d.pal!;
    const son = await tx.skKeeper.aggregate({ _max: { no: true } });
    const no = (son._max.no ?? 0) + 1;

    await keysK.dus(tx, {
      userId: uid,
      keyUnits: BigInt(LEGEND_PRICE_KEY),
      kind: 'SK_LEGEND_CLAIM',
      idempotencyKey: DEVIR_ANAHTARI(no),
      refId: `keeper-${no}`,
      description: `SK legend: Keeper No. ${no} pays ${keysMetni(LEGEND_PRICE_KEY, 'en')} (for-sale stock)`,
    });
    const yanan = await klavyeK.yak(tx, uid, pal.keyboardId);
    if (d.aktif) {
      if (d.aktif.userId) {
        await klavyeK.efsaneyiDusur(tx, d.aktif.userId);
        kaybeden = d.aktif.userId;
      }
      await tx.skKeeper.update({ where: { id: d.aktif.id }, data: { status: SkKeeperDurumu.HANDED, until: now } });
    }
    const how = d.aktif
      ? `Claimed from Keeper No. ${d.aktif.no} on a day without a shield`
      : 'First to pay 21,000,000 key with a Primal Ancient Legendary';
    await tx.skKeeper.create({
      data: { no, userId: uid, since: now, how, palSerial: yanan.serial, paidKeyUnits: BigInt(LEGEND_PRICE_KEY) },
    });
    logger.info('sk.legend.claimed', { no, fromNo: d.aktif?.no ?? null });
    return { no, since: now.toISOString(), paidKeyUnits: LEGEND_PRICE_KEY, palSerial: yanan.serial, fromNo: d.aktif?.no ?? null };
  });
  await yayinla('sk:legend', { no: sonuc.no }, now); // M3 birleşim: S4-A `sk` konusu
  // Efsane #8 (DERSLER KARAR 28): kaybedilen klavyedeki açık pozisyon kayıp
  // anının tikiyle kapanır (`terminal.efsane`). Devir geri alınmaz; adım
  // düşerse terminal gözcüsü 2 sn içinde aynı sonucu yazar.
  if (kaybeden) {
    try {
      const { efsaneKaybindaKapat } = await import('../sk-terminal/terminal.efsane');
      await efsaneKaybindaKapat(now, { uid: kaybeden });
    } catch (e) {
      logger.error('sk.legend.lost_close_failed', { no: sonuc.no, err: String(e) });
    }
    // KARAR 75 (b): manipülasyon pozisyonu terminalle aynı klavye kuralı — kaybedilen
    // klavyeyle açılmış manip pozisyonu da `legend-lost` kapanır (`manip.deneme`).
    // Ayrı adım: biri düşerse öteki yine koşar; gözcü nabzı ikisini de 2 sn içinde tamamlar.
    try {
      const { efsaneKaybindaManipleriKapat } = await import('../sk-piyasa/manip.deneme');
      await efsaneKaybindaManipleriKapat(now, { uid: kaybeden });
    } catch (e) {
      logger.error('sk.legend.lost_manip_close_failed', { no: sonuc.no, err: String(e) });
    }
  }
  return sonuc;
}

/** Kalkan oyuncunun eylemi DEĞİLDİR: yalnız kesim Craft ödülünden keser. */
export async function kalkanIstegi(uid: string, now: Date = new Date()): Promise<never> {
  await hesapVarMi(uid);
  throw ret(409, 'SHIELD_FROM_CRAFT_ONLY', KOSUL.shield, { nextCutoffAt: new Date(nextCutoffAt(now.getTime())).toISOString() });
}

/**
 * KESİM KANCASI (S3-A çağırır, ödül gönderilmeden ÖNCE): bekçi bu kesimde
 * bir Craft KEYS ödülü kazandıysa kalkan `protectionFor(ödül)` kadar kesilir
 * ve bekçi bir sonraki kesime dek korunur. Aynı kesim iki kez kesmez.
 * Döner: ödülden düşülecek keyUnits (bekçi değilse ya da ödül yoksa 0).
 */
export async function kalkanUygula(
  tx: Tx,
  a: { userId: string; cutoffAt: Date; craftRewardKeyUnits: bigint },
): Promise<bigint> {
  const aktif = await tx.skKeeper.findFirst({ where: { status: SkKeeperDurumu.ACTIVE, userId: a.userId } });
  if (!aktif) return 0n;
  if (aktif.lastShieldWindow && aktif.lastShieldWindow.getTime() === a.cutoffAt.getTime()) return 0n;
  const p = protectionFor(Number(a.craftRewardKeyUnits));
  if (!p.protected) return 0n;
  const fee = BigInt(p.feeKey);
  await tx.skKeeper.update({
    where: { id: aktif.id },
    data: {
      protectedUntil: new Date(a.cutoffAt.getTime() + DAY_MS),
      lastShieldWindow: a.cutoffAt,
      shieldKeyUnits: { increment: fee },
    },
  });
  return fee;
}

// ════════════════════════════════════════════════════════════════════════════
// KONSEY (council)
// ════════════════════════════════════════════════════════════════════════════

type Sahip = PalOwner & { userId: string };

async function palSahipleri(k: EfsaneKaynaklari, now: Date): Promise<Sahip[] | null> {
  if (!k.klavye) return null;
  const ids = await prisma.$transaction((tx) => k.klavye!.palSahipleri(tx));
  if (ids.length === 0) return [];
  const p = await prisma.userMissionProgress.findMany({
    where: { userId: { in: ids } },
    select: { userId: true, currentStreak: true, lastActiveDate: true },
  });
  const seri = new Map(p.map((x) => [x.userId, liveStreak(x.currentStreak, x.lastActiveDate?.getTime() ?? null, now.getTime())]));
  // `handle` = kullanıcı kimliği (council() beraberliği onunla sıralar; ekrana ad basılır).
  return ids.map((id) => ({ userId: id, handle: id, streak: seri.get(id) ?? 0, lastBreakDay: 0, forgeKeys: 0 }));
}

export interface KonseyGovdesi {
  available: boolean;
  condition: string;
  seats: Array<{ seat: number; empty: true } | { seat: number; empty: false; handle: string | null; streak: number; you: boolean }>;
  filled: number;
  waitlist: Array<{ handle: string | null; streak: number; you: boolean }>;
  changes: Array<{ day: string; seat: number; lost: string | null; to: string | null; toStreak: number | null }>;
}

export async function konseyiOku(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<KonseyGovdesi> {
  await hesapVarMi(uid);
  const sahipler = await palSahipleri(k, now);
  const r = councilSeats(sahipler ?? []);
  const gecmis = await konseyDegisimleri(now);
  const ad = await adlar([
    ...r.seats.map((s) => ('empty' in s ? null : s.handle)),
    ...r.waitlist.map((w) => w.handle),
    ...gecmis.flatMap((c) => [c.lost, c.to]),
  ]);
  return {
    available: sahipler != null,
    condition: sahipler == null ? KOSUL.noKeyboards : KOSUL.seat,
    seats: r.seats.map((s) =>
      'empty' in s ? { seat: s.seat, empty: true as const } : { seat: s.seat, empty: false as const, handle: ad.get(s.handle) ?? null, streak: s.streak, you: s.handle === uid },
    ),
    filled: r.filled,
    waitlist: r.waitlist.map((w) => ({ handle: ad.get(w.handle) ?? null, streak: w.streak, you: w.handle === uid })),
    changes: gecmis.map((c) => ({ ...c, lost: ad.get(c.lost) ?? null, to: c.to ? ad.get(c.to) ?? null : null })),
  };
}

/** Son 8 günün fotoğraflarından koltuk devirleri (en yenisi önce). */
async function konseyDegisimleri(now: Date) {
  const bas = new Date(utcMidnight(now.getTime()) - 7 * DAY_MS);
  const satirlar = await prisma.skCouncilSeat.findMany({ where: { day: { gte: bas } }, orderBy: [{ day: 'asc' }, { seat: 'asc' }] });
  const gunler = new Map<number, SeatRow[]>();
  for (const s of satirlar) {
    const g = gunler.get(s.day.getTime()) ?? [];
    g.push({ seat: s.seat, handle: s.userId, streak: s.streak });
    gunler.set(s.day.getTime(), g);
  }
  const sirali = [...gunler.entries()].sort((a, b) => a[0] - b[0]);
  const out: Array<{ day: string; seat: number; lost: string; to: string | null; toStreak: number | null }> = [];
  for (let i = 1; i < sirali.length; i++) {
    const [gun, bugun] = sirali[i]!;
    const [onceki, dun] = sirali[i - 1]!;
    if (gun - onceki !== DAY_MS) continue; // arada fotoğraf yoksa değişim günü bilinmez — uydurulmaz
    for (const c of seatHandovers(dun, bugun)) out.push({ day: new Date(gun).toISOString(), ...c });
  }
  return out.reverse();
}

export async function koltugumuOku(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<{ available: boolean; condition: string } & PlayerSeat> {
  await hesapVarMi(uid);
  const sahipler = await palSahipleri(k, now);
  const p = await prisma.userMissionProgress.findUnique({ where: { userId: uid }, select: { currentStreak: true, lastActiveDate: true } });
  const streak = liveStreak(p?.currentStreak ?? 0, p?.lastActiveDate?.getTime() ?? null, now.getTime());
  const hasPal = sahipler != null && sahipler.some((s) => s.userId === uid);
  return {
    available: sahipler != null,
    condition: sahipler == null ? KOSUL.noKeyboards : KOSUL.seat,
    ...playerSeat(sahipler ?? [], hasPal, streak),
  };
}

/** Cron `sk.council.snapshot` (00:05 UTC): günün konseyini yazar; tekrar koşu aynı günü yazmaz. */
export async function konseyFotografi(now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<{ ok: boolean; yazilan: number; sebep?: string }> {
  const sahipler = await palSahipleri(k, now);
  if (sahipler == null) return { ok: true, yazilan: 0, sebep: 'NOT_AVAILABLE' };
  const day = new Date(utcMidnight(now.getTime()));
  const r = councilSeats(sahipler);
  const dolu = r.seats.filter((s): s is Exclude<typeof s, { empty: true }> => !('empty' in s));
  const w = await prisma.skCouncilSeat.createMany({
    data: dolu.map((s) => ({ day, seat: s.seat, userId: s.handle, streak: s.streak })),
    skipDuplicates: true,
  });
  return { ok: true, yazilan: w.count };
}

// ════════════════════════════════════════════════════════════════════════════
// OY (vote)
// ════════════════════════════════════════════════════════════════════════════

export interface OneriGirdisi {
  topic: 'theme' | 'cosmetic' | 'module' | 'markets';
  title: string;
  body?: string;
  appliedBy: 'code' | 'promise';
  kararRef: string;
  weekOf: Date;
  options: Array<{ key: string; label: string; detail: string; by?: string }>;
}

/**
 * Reader'ın öneri listesinden bir satır yazar (`scripts/sk-oy-onerisi.ts`).
 * `kararRef` boş olamaz: kaynağı yazılmamış öneri girmez (D8 · kaynak izi).
 */
export async function oneriYaz(o: OneriGirdisi): Promise<{ id: string }> {
  if (!o.kararRef.trim()) throw ret(400, 'KARAR_REF_REQUIRED', 'A proposal needs the decision it comes from');
  if (o.options.length < 2) throw ret(400, 'OPTIONS_REQUIRED', 'A proposal needs at least two options');
  const w = voteWeek(o.weekOf.getTime());
  const p = await prisma.skProposal.create({
    data: {
      topic: o.topic,
      title: o.title,
      body: o.body ?? null,
      appliedBy: o.appliedBy,
      authoredBy: 'reader',
      kararRef: o.kararRef,
      weekStart: new Date(w.opensAt),
      endsAt: new Date(w.endsAt),
      options: { create: o.options.map((x, i) => ({ key: x.key, label: x.label, detail: x.detail, by: x.by ?? null, order: i })) },
    },
  });
  return { id: p.id };
}

async function agirlikKaynagi(tx: Tx, uid: string, k: EfsaneKaynaklari): Promise<bigint> {
  let forge = k.klavye ? await k.klavye.forgeKeyUnits(tx, uid) : 0n;
  // ⓘ legend.weight: bekçinin ağırlığına devir bedeli (0,21 KEYS) de eklenir.
  const bekci = await tx.skKeeper.findFirst({ where: { status: SkKeeperDurumu.ACTIVE, userId: uid }, select: { paidKeyUnits: true } });
  if (bekci) forge += bekci.paidKeyUnits;
  return forge;
}

export interface OyGovdesi {
  week: { opensAt: string; endsAt: string };
  empty: boolean;
  message: string | null;
  advisory: string;
  proposals: Array<{
    id: string;
    topic: string;
    title: string;
    body: string | null;
    appliedBy: string;
    kararRef: string;
    endsAt: string;
    options: Array<{ id: string; key: string; label: string; detail: string; by: string | null; weightKeyUnits: number; voters: number }>;
    myVote: null | { optionId: string; weightKeyUnits: number; lockedKeyUnits: number; lockedUntil: string };
  }>;
  myWeight: { forgeKeyUnits: number; keysAvailable: boolean; keyboardsAvailable: boolean };
}

export async function oylariOku(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<OyGovdesi> {
  await hesapVarMi(uid);
  await oylariKapat(now, k);
  const w = voteWeek(now.getTime());
  const oneriler = await prisma.skProposal.findMany({
    where: { weekStart: new Date(w.opensAt), status: SkOneriDurumu.OPEN },
    include: { options: { orderBy: { order: 'asc' } }, votes: true },
    orderBy: { createdAt: 'asc' },
  });
  const forge = await prisma.$transaction((tx) => agirlikKaynagi(tx, uid, k));
  return {
    week: { opensAt: new Date(w.opensAt).toISOString(), endsAt: new Date(w.endsAt).toISOString() },
    empty: oneriler.length === 0,
    message: oneriler.length === 0 ? KOSUL.noProposal : null,
    advisory: KOSUL.advisory,
    proposals: oneriler.map((p) => {
      const t = tallyVotes(
        p.options.map((o) => o.id),
        p.votes.map((v) => ({ optionKey: v.optionId, weightKey: Number(v.weightKeyUnits) })),
      );
      const benim = p.votes.find((v) => v.userId === uid);
      return {
        id: p.id,
        topic: p.topic,
        title: p.title,
        body: p.body,
        appliedBy: p.appliedBy,
        kararRef: p.kararRef,
        endsAt: p.endsAt.toISOString(),
        options: p.options.map((o) => {
          const s = t.options.find((x) => x.key === o.id)!;
          return { id: o.id, key: o.key, label: o.label, detail: o.detail, by: o.by, weightKeyUnits: s.weightKey, voters: s.voters };
        }),
        myVote: benim
          ? { optionId: benim.optionId, weightKeyUnits: Number(benim.weightKeyUnits), lockedKeyUnits: Number(benim.lockedKeyUnits), lockedUntil: benim.lockedUntil.toISOString() }
          : null,
      };
    }),
    myWeight: { forgeKeyUnits: Number(forge), keysAvailable: k.keys != null, keyboardsAvailable: k.klavye != null },
  };
}

export async function oyVer(
  uid: string,
  optionId: string,
  lockKeyUnits: number,
  now: Date = new Date(),
  k: EfsaneKaynaklari = URETIM_KAYNAKLARI,
): Promise<{ id: string; proposalId: string; optionId: string; weightKeyUnits: number; lockedKeyUnits: number; lockedUntil: string }> {
  await hesapVarMi(uid);
  const secenek = await prisma.skProposalOption.findUnique({ where: { id: optionId }, include: { proposal: true } });
  if (!secenek) throw ret(404, 'OPTION_NOT_FOUND', 'Option not found');
  const p = secenek.proposal;
  if (p.status !== SkOneriDurumu.OPEN || now < p.weekStart || now >= p.endsAt) {
    throw ret(409, 'VOTE_CLOSED', 'This vote is not open', { opensAt: p.weekStart.toISOString(), endsAt: p.endsAt.toISOString() });
  }
  const kilit = BigInt(Math.max(0, Math.floor(lockKeyUnits)));
  try {
    const oy = await prisma.$transaction(async (tx) => {
      const zaten = await tx.skVote.findUnique({ where: { proposalId_userId: { proposalId: p.id, userId: uid } }, select: { id: true } });
      if (zaten) throw ret(409, 'ALREADY_VOTED', 'You already voted on this proposal', { voteId: zaten.id });
      if (kilit > 0n) {
        if (!k.keys) throw ret(409, 'NO_KEYS', KOSUL.noKeys);
        const b = await k.keys.bakiye(tx, uid);
        if (b < kilit) throw ret(409, 'NO_KEYS', 'Not enough KEYS to lock', { haveKeyUnits: Number(b) });
      }
      const forge = await agirlikKaynagi(tx, uid, k);
      const agirlik = BigInt(voteWeightKey(Number(forge), Number(kilit)));
      if (agirlik <= 0n) throw ret(409, 'NO_WEIGHT', "Vote weight is KEYS: a keyboard's reforge KEYS or KEYS locked here. You have none yet.");
      const v = await tx.skVote.create({
        data: { proposalId: p.id, optionId, userId: uid, forgeKeyUnits: forge, lockedKeyUnits: kilit, weightKeyUnits: agirlik, lockedUntil: p.endsAt },
      });
      if (kilit > 0n) {
        await k.keys!.dus(tx, {
          userId: uid,
          keyUnits: kilit,
          kind: 'SK_VOTE_LOCK',
          idempotencyKey: KILIT_ANAHTARI(v.id),
          refId: v.id,
          description: `SK vote lock until ${p.endsAt.toISOString()}`,
        });
      }
      return { id: v.id, proposalId: p.id, optionId, weightKeyUnits: Number(agirlik), lockedKeyUnits: Number(kilit), lockedUntil: p.endsAt.toISOString() };
    });
    await yayinla('sk:vote', { proposalId: p.id }, now); // M3 birleşim: S4-A `sk` konusu
    return oy;
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      throw ret(409, 'ALREADY_VOTED', 'You already voted on this proposal');
    }
    throw e;
  }
}

/**
 * Cron `sk.vote.settle` (Pazartesi 00:00 UTC) + okumada tembel: süresi
 * dolan önerileri sayar (sonuç seçeneklere dondurulur), sonra süresi dolan
 * kilitleri iade eder. İkisi de idempotent.
 */
export async function oylariKapat(now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<{ kapanan: number; iade: number }> {
  const bekleyen = await prisma.skProposal.findMany({ where: { status: SkOneriDurumu.OPEN, endsAt: { lte: now } }, select: { id: true } });
  let kapanan = 0;
  for (const { id } of bekleyen) {
    const ok = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SkProposal" WHERE "id" = ${id} FOR UPDATE`;
      const p = await tx.skProposal.findUniqueOrThrow({ where: { id }, include: { options: true, votes: true } });
      if (p.status !== SkOneriDurumu.OPEN) return false;
      const t = tallyVotes(
        p.options.map((o) => o.id),
        p.votes.map((v) => ({ optionKey: v.optionId, weightKey: Number(v.weightKeyUnits) })),
      );
      for (const o of t.options) {
        await tx.skProposalOption.update({ where: { id: o.key }, data: { weightKeyUnits: BigInt(o.weightKey), voters: o.voters } });
      }
      await tx.skProposal.update({
        where: { id },
        data: {
          status: SkOneriDurumu.SETTLED,
          winnerOptionId: t.winner,
          tie: t.tie,
          totalWeightKeyUnits: BigInt(t.totalWeightKey),
          voters: t.voters,
          settledAt: now,
        },
      });
      return true;
    });
    if (ok) kapanan++;
  }

  let iade = 0;
  const kilitli = await prisma.skVote.findMany({
    where: { returnedAt: null, lockedKeyUnits: { gt: 0 }, lockedUntil: { lte: now } },
    select: { id: true },
  });
  if (kilitli.length > 0 && !k.keys) {
    // Kilit yalnız KEYS kaynağıyla yazılabilir; kaynak yokken kilit görünüyorsa bu bir tutarsızlıktır.
    logger.error('sk.vote.return_without_keys_source', { adet: kilitli.length });
    return { kapanan, iade };
  }
  for (const { id } of kilitli) {
    const ok = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "SkVote" WHERE "id" = ${id} FOR UPDATE`;
      const v = await tx.skVote.findUniqueOrThrow({ where: { id } });
      if (v.returnedAt) return false;
      await k.keys!.ekle(tx, {
        userId: v.userId,
        keyUnits: v.lockedKeyUnits,
        kind: 'SK_VOTE_RETURN',
        idempotencyKey: IADE_ANAHTARI(v.id),
        refId: v.id,
        description: 'SK vote ended: locked KEYS come back',
      });
      await tx.skVote.update({ where: { id }, data: { returnedAt: now } });
      return true;
    });
    if (ok) iade++;
  }
  return { kapanan, iade };
}

export interface OySonucuGovdesi {
  advisory: string;
  results: Array<{
    id: string;
    topic: string;
    title: string;
    weekStart: string;
    endsAt: string;
    kararRef: string;
    appliedBy: string;
    voters: number;
    totalWeightKeyUnits: number;
    tie: boolean;
    winner: null | { id: string; label: string; share: number };
    options: Array<{ id: string; label: string; weightKeyUnits: number; voters: number }>;
  }>;
}

export async function oySonuclari(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<OySonucuGovdesi> {
  await hesapVarMi(uid);
  await oylariKapat(now, k);
  const r = await prisma.skProposal.findMany({
    where: { status: SkOneriDurumu.SETTLED },
    include: { options: { orderBy: { order: 'asc' } } },
    orderBy: [{ weekStart: 'desc' }, { createdAt: 'asc' }],
    take: 20,
  });
  return {
    advisory: KOSUL.advisory,
    results: r.map((p) => {
      const toplam = Number(p.totalWeightKeyUnits ?? 0n);
      const kazanan = p.options.find((o) => o.id === p.winnerOptionId) ?? null;
      return {
        id: p.id,
        topic: p.topic,
        title: p.title,
        weekStart: p.weekStart.toISOString(),
        endsAt: p.endsAt.toISOString(),
        kararRef: p.kararRef,
        appliedBy: p.appliedBy,
        voters: p.voters ?? 0,
        totalWeightKeyUnits: toplam,
        tie: p.tie,
        winner: kazanan ? { id: kazanan.id, label: kazanan.label, share: toplam > 0 ? Number(kazanan.weightKeyUnits ?? 0n) / toplam : 0 } : null,
        options: p.options.map((o) => ({ id: o.id, label: o.label, weightKeyUnits: Number(o.weightKeyUnits ?? 0n), voters: o.voters ?? 0 })),
      };
    }),
  };
}

// ════════════════════════════════════════════════════════════════════════════
// HALL (sezon · şampiyon)
// ════════════════════════════════════════════════════════════════════════════

/**
 * Cron `sk.season.roll` (her gün 00:15 UTC) + okumada tembel. İlk sezon
 * modülün ilk koştuğu günün UTC başında doğar. Vadesi gelen sezon kapanır:
 * şampiyonlar kulvar kaynağından yazılır; kaynak yoksa ya da kulvarlar
 * sezonun yalnız bir kısmında koştuysa (DERSLER KARAR 28 d) şampiyonsuz
 * kapanır ve nedeni `championsNote`a yazılır. Kaçan sezonlar sırayla kapanır.
 */
export async function sezonDevri(now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<{ acilan: number; kapanan: number }> {
  let acilan = 0;
  let kapanan = 0;
  await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('sk-season-roll'))`;
    let canli = await tx.skSeason.findFirst({ where: { status: SkSezonDurumu.LIVE }, orderBy: { no: 'desc' } });
    if (!canli) {
      const herhangi = await tx.skSeason.count();
      if (herhangi > 0) return; // hepsi kapalı ve canlı yok: elle müdahale — uydurma sezon açılmaz
      const w = seasonWindow(now.getTime());
      canli = await tx.skSeason.create({ data: { no: 1, from: new Date(w.from), to: new Date(w.to) } });
      acilan++;
    }
    while (canli.to <= now) {
      const tam = k.sampiyon ? await k.sampiyon.tamKostu(tx, canli.from, canli.to) : false;
      const sonuclar = k.sampiyon && tam ? await k.sampiyon.sezon(tx, canli.from, canli.to) : null;
      if (sonuclar && sonuclar.length > 0) {
        await tx.skChampion.createMany({
          data: sonuclar.map((s) => ({ seasonId: canli!.id, lane: s.lane, rank: s.rank, userId: s.userId, score: s.score })),
          skipDuplicates: true,
        });
      }
      await tx.skSeason.update({
        where: { id: canli.id },
        data: {
          status: SkSezonDurumu.CLOSED,
          closedAt: now,
          championsNote: !k.sampiyon ? KOSUL.noLaneSource : !tam ? KOSUL.partialLanes : null,
        },
      });
      kapanan++;
      const w = seasonWindow(canli.to.getTime());
      canli = await tx.skSeason.create({ data: { no: canli.no + 1, from: new Date(w.from), to: new Date(w.to) } });
      acilan++;
    }
  });
  return { acilan, kapanan };
}

export interface HallGovdesi {
  live: null | { no: number; from: string; to: string; daysLeft: number };
  message: string | null;
  lanes: ['tradeAvg', 'account'];
  seasons: Array<{
    no: number;
    from: string;
    to: string;
    note: string | null;
    champions: Array<{ lane: string; rank: number; handle: string | null; score: number; you: boolean }>;
  }>;
}

export async function hallOku(uid: string, now: Date = new Date(), k: EfsaneKaynaklari = URETIM_KAYNAKLARI): Promise<HallGovdesi> {
  await hesapVarMi(uid);
  await sezonDevri(now, k);
  const sezonlar = await prisma.skSeason.findMany({ include: { champions: { orderBy: [{ lane: 'asc' }, { rank: 'asc' }] } }, orderBy: { no: 'desc' } });
  const canli = sezonlar.find((s) => s.status === SkSezonDurumu.LIVE) ?? null;
  const kapali = sezonlar.filter((s) => s.status === SkSezonDurumu.CLOSED);
  const ad = await adlar(kapali.flatMap((s) => s.champions.map((c) => c.userId)));
  return {
    live: canli
      ? { no: canli.no, from: canli.from.toISOString(), to: canli.to.toISOString(), daysLeft: Math.max(0, Math.ceil((canli.to.getTime() - now.getTime()) / DAY_MS)) }
      : null,
    message: !canli && kapali.length === 0 ? KOSUL.season1 : kapali.length === 0 ? KOSUL.noChampions : null,
    lanes: ['tradeAvg', 'account'],
    seasons: kapali.map((s) => ({
      no: s.no,
      from: s.from.toISOString(),
      to: s.to.toISOString(),
      note: s.championsNote,
      champions: s.champions.map((c) => ({ lane: c.lane, rank: c.rank, handle: c.userId ? ad.get(c.userId) ?? null : null, score: c.score, you: c.userId === uid })),
    })),
  };
}

