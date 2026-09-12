/**
 * COMMUNITY — SALUTE (Tanıklık). Order Feed'in TEK oyuncu fiili.
 *
 * ═══ ÖLÇÜLEN KUSUR (2026-09-10) ══════════════════════════════════════════
 * `OrderHubView.swift` → `reaction|Reaction|SALUTE|salute|onTapGesture`
 * **0 isabet**. `/orders` router'ında **tek uç** vardı: `GET /standings`.
 * Yani tarikatın topluluk akışı yapısal olarak SALT-OKURDU — oyunun fiilleri
 * vardı, oyuncunun sözü yoktu. Bu bir cila kalemi değil BAĞ kalemidir: bağ
 * kurmayan oyuncu ödemez.
 *
 * ═══ KAZANILIR, SATILMAZ (anayasa) ═══════════════════════════════════════
 * Tanıklık HAKKI LFA'dan gelir ve YALNIZ oradan:
 *   günlük kota = min(SALUTE_DAILY_CAP, bugünkü BİYOLOJİK LFA koşusu)
 * `LfaLeaderboard` DAILY satırının `playCount`'u okunur. **0 koşu = 0
 * tanıklık.** Altınla, P1X'le, IAP'la, VIP'le, reklamla ARTIRILAMAZ — bu
 * dosyada öyle bir yol yoktur ve `salute-kazanim-yolu` nöbeti bunu çivi
 * gibi tutar. `playCount` bayraklı (biyolojik olmayan) koşuyu HİÇ saymaz
 * (`lfa.socket.ts` `isFlagged` dalı kuyruğa girmez) → hileli koşu tanıklık
 * KAZANDIRMAZ.
 *
 * ═══ ÖDÜL TANIK OLUNANA GİDER, VERENE DEĞİL — VE MUSLUK DEĞİLDİR ═════════
 * Salute hiçbir para birimi, puan, sıralama ya da drop üretmez. Tek getirisi
 * TANINMADIR: tanık olunan oyuncunun kendi satırındaki sayı ve "seni gören
 * biri vardı" satırı. Sosyal dokunuşa bağlanmış bir Gold musluğu, alt-hesap
 * çiftlikleriyle YAPISAL bir sessiz kayıp olurdu (merdiven 1. basamak).
 * Verene sıfır ödül → "beğeni ticareti" için ekonomik sebep yok.
 *
 * ═══ İKİ YAPISAL KAPI (koruma zamanlamaya bırakılmadı) ═══════════════════
 * 1. `@@unique([feedEventId, fromUserId])` — aynı ana iki kez tanıklık YOK.
 *    Tekrar dokunuş bir HATA değil, İDEMPOTENT no-op'tur (kota harcanmaz).
 * 2. `@@unique([fromUserId, dayKeyUtc, slot])` — `slot`, yazım anındaki
 *    harcanmış kota indeksidir. İki eşzamanlı istek AYNI slot'u dener,
 *    biri unique ihlaliyle düşer. Kota aşımı `count`+`create` yarışıyla
 *    değil ŞEMAYLA imkânsızdır. (`Promise.all` ile kurulmuş bir yarış
 *    testinin mutasyonu kaçırdığı bu depoda yaşandı.)
 *
 * ═══ NEDEN MİSAFİR/BOT HARİÇ TUTULMADI ═══════════════════════════════════
 * `getExcludedRewardUserIds` ÖDÜL HAVUZU kapısıdır (Gold/rank iter). Salute
 * ödül havuzuna dokunmaz. Misafir de gerçek insandır ve LFA oynar; onu
 * tanıklıktan çıkarmak SESSİZ KAYIP olurdu. Çiftlik savunması ekonomik
 * değil FİİLİDİR: kota LFA koşusu ister — bot da fiilen oynamak zorunda
 * kalır, ve kendi anına tanıklık YASAKTIR (`SALUTE_SELF`).
 *
 * Karanlık: `ORDERS_ENABLED` (standings ile AYNI kapı — ikiz ekran kuralı).
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { toUtcMidnight } from '../../utils/time';
import { resolveUserOrderForSalute } from './orders.service';

/** Bir günde verilebilecek EN ÇOK tanıklık. Tavan, kotanın kendisi DEĞİL. */
export const SALUTE_DAILY_CAP = 5;
/** Bir biyolojik LFA koşusu kaç tanıklık hakkı doğurur. */
export const SALUTE_PER_LFA_RUN = 1;
/** Feed penceresiyle AYNI: son 3 gün (getOrderStandings ile tek gerçek). */
export const SALUTE_FEED_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;

export interface SaluteAllowance {
  /** Günlük tavan (sabit). */
  cap: number;
  /** Bugün LFA'da fiilen kazanılan hak. */
  earned: number;
  /** Bugün harcanan. */
  spent: number;
  /** Kalan (earned - spent, negatife düşmez). */
  remaining: number;
  /** Bugünkü biyolojik LFA koşusu — "0 koşu = 0 tanıklık" oyuncuya SÖYLENİR. */
  lfaRunsToday: number;
}

export interface SaluteFeedItem {
  id: string;
  username: string;
  kind: string;
  label: string;
  at: string;
  /** Bu ana kaç kişi tanık oldu. */
  salutes: number;
  /** Ben tanık oldum mu (buton hâli). */
  saluted: boolean;
  /** Bu an BENİM anım mı — kendi anına tanıklık yasaktır, buton çıkmaz. */
  mine: boolean;
}

export interface SaluteFeedView {
  items: SaluteFeedItem[];
  allowance: SaluteAllowance;
  /** ② ÖDÜL TANIK OLUNANA GİDER: son 3 günde BENİM anlarıma gelen tanıklık. */
  witnessed: number;
}

async function ordersEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.ORDERS_ENABLED?.enabled === true;
}

/**
 * BUGÜNKÜ TANIKLIK HAKKI — tek kaynak: LFA.
 *
 * `LfaLeaderboard` DAILY satırı `lfa.socket.ts`'te koşu bitişinde kuyruğa
 * giren `lfa-score` işinden doğar; `periodStart` UTC gece yarısıdır
 * (`getPeriodStartsForDate`), burada da AYNI `toUtcMidnight` kullanılır —
 * ölçek kaymasın diye kural iki yerde YAZILMAZ, aynı yardımcı çağrılır.
 */
export async function getSaluteAllowance(
  userId: string,
  now: Date = new Date(),
): Promise<SaluteAllowance> {
  const dayKeyUtc = toUtcMidnight(now);
  const [daily, spent] = await Promise.all([
    prisma.lfaLeaderboard.findUnique({
      where: {
        userId_periodType_periodStart: { userId, periodType: 'DAILY', periodStart: dayKeyUtc },
      },
      select: { playCount: true },
    }),
    prisma.orderSalute.count({ where: { fromUserId: userId, dayKeyUtc } }),
  ]);
  const lfaRunsToday = daily?.playCount ?? 0;
  const earned = Math.min(SALUTE_DAILY_CAP, lfaRunsToday * SALUTE_PER_LFA_RUN);
  return {
    cap: SALUTE_DAILY_CAP,
    earned,
    spent,
    remaining: Math.max(0, earned - spent),
    lfaRunsToday,
  };
}

/** Feed + tanıklık durumu — Order Hub'ın dokunulabilir akışı. */
export async function getSaluteFeed(
  userId: string,
  now: Date = new Date(),
): Promise<{ available: boolean; feed?: SaluteFeedView }> {
  if (!(await ordersEnabled(userId))) return { available: false };
  const myOrder = await resolveUserOrderForSalute(userId);
  if (!myOrder) return { available: true, feed: { items: [], allowance: await getSaluteAllowance(userId, now), witnessed: 0 } };

  const since = new Date(now.getTime() - SALUTE_FEED_WINDOW_MS);
  const events = await prisma.orderFeedEvent.findMany({
    where: { order: myOrder, createdAt: { gte: since } },
    orderBy: { createdAt: 'desc' },
    take: 25,
    select: { id: true, userId: true, username: true, kind: true, label: true, createdAt: true },
  });

  const ids = events.map(e => e.id);
  const [counts, mineRows, allowance, witnessed] = await Promise.all([
    ids.length
      ? prisma.orderSalute.groupBy({ by: ['feedEventId'], where: { feedEventId: { in: ids } }, _count: { _all: true } })
      : Promise.resolve([] as { feedEventId: string; _count: { _all: number } }[]),
    ids.length
      ? prisma.orderSalute.findMany({
          where: { feedEventId: { in: ids }, fromUserId: userId },
          select: { feedEventId: true },
        })
      : Promise.resolve([] as { feedEventId: string }[]),
    getSaluteAllowance(userId, now),
    prisma.orderSalute.count({ where: { toUserId: userId, createdAt: { gte: since } } }),
  ]);

  const countMap = new Map(counts.map(c => [c.feedEventId, c._count._all]));
  const mineSet = new Set(mineRows.map(m => m.feedEventId));

  return {
    available: true,
    feed: {
      items: events.map(e => ({
        id: e.id,
        username: e.username,
        kind: e.kind,
        label: e.label,
        at: e.createdAt.toISOString(),
        salutes: countMap.get(e.id) ?? 0,
        saluted: mineSet.has(e.id),
        mine: e.userId === userId,
      })),
      allowance,
      witnessed,
    },
  };
}

export interface SaluteResult {
  feedEventId: string;
  salutes: number;
  saluted: true;
  /** Tekrar dokunuş → `false`; kota harcanmadı, sayı artmadı. */
  fresh: boolean;
  allowance: SaluteAllowance;
}

/**
 * Bir Order anına TANIKLIK ET.
 *
 * Dallar AYRI AYRI sayılabilir olsun diye her red kendi `code`'unu taşır —
 * "bazen düşer" ile "hiç çalışmaz" aynı görünmesin (non-fatal sayılmalı).
 */
/**
 * KULLANILMAMIŞ EN KÜÇÜK SLOT — saf çekirdek, sınanabilir.
 *
 * 🔴 NİYE AYRI VE NİYE SAF: bu kuralın iki yarısı var ve ikisi de bir
 *   KUSURDAN doğdu (2026-09-12):
 *
 *   ① Slot bir SAYIMDAN seçiliyordu (`allowance.spent`). Eşzamanlı istekler
 *      aynı sayıyı okuyup aynı slot'a yazmaya çalışıyor, benzersizlik kısıtı
 *      birini geçiriyor ve kod ORADA VAZGEÇİYORDU — oyuncu kota 2 iken tek
 *      hak kullanabiliyordu. Sessiz kayıp.
 *   ② İlk düzeltmemde sınırı `cap` (günlük TAVAN) yaptım ve DEPLOY KAPISI
 *      YAKALADI: kota 2 iken beş eşzamanlı istek DÖRT satır yazdı. Sınır
 *      `earned` olmalı — oyuncunun O AN kazandığı hak.
 *
 * ⚠ Eşzamanlılık dalı yalnız GERÇEK yarışta koşar ve izole süitte
 *   üretilemez; bu yüzden kural buraya SAF olarak çıkarıldı ve doğrudan
 *   sınanır ([[feedback_koruma_zamanlamaya_birakilmaz]]).
 */
export function ilkBosSlot(dolu: number[], sinir: number): number | null {
  const kume = new Set(dolu);
  for (let i = 0; i < sinir; i += 1) if (!kume.has(i)) return i;
  return null;
}

export async function saluteFeedEvent(
  userId: string,
  feedEventId: string,
  now: Date = new Date(),
): Promise<SaluteResult> {
  if (!(await ordersEnabled(userId))) {
    throw new HttpError(403, 'Orders unavailable', { code: 'ORDERS_DARK' }, 'ORDERS_DARK');
  }
  const myOrder = await resolveUserOrderForSalute(userId);
  if (!myOrder) {
    throw new HttpError(403, 'No order', { code: 'SALUTE_NO_ORDER' }, 'SALUTE_NO_ORDER');
  }

  const event = await prisma.orderFeedEvent.findUnique({
    where: { id: feedEventId },
    select: { id: true, order: true, userId: true },
  });
  // Başka tarikatın anı ile HİÇ OLMAYAN an aynı cevabı verir — varlık sızdırmaz.
  if (!event || event.order !== myOrder) {
    throw new HttpError(404, 'Moment not found', { code: 'SALUTE_NOT_FOUND' }, 'SALUTE_NOT_FOUND');
  }
  if (event.userId === userId) {
    // Kendine tanıklık tanıklık değildir (çiftlik kapısı).
    throw new HttpError(409, 'Cannot salute your own moment', { code: 'SALUTE_SELF' }, 'SALUTE_SELF');
  }

  const dayKeyUtc = toUtcMidnight(now);

  // İDEMPOTENS ÖNCE: tekrar dokunuş kota harcamaz ve "kota bitti" DEMEZ.
  const already = await prisma.orderSalute.findUnique({
    where: { feedEventId_fromUserId: { feedEventId, fromUserId: userId } },
    select: { id: true },
  });
  if (already) {
    const [salutes, allowance] = await Promise.all([
      prisma.orderSalute.count({ where: { feedEventId } }),
      getSaluteAllowance(userId, now),
    ]);
    return { feedEventId, salutes, saluted: true, fresh: false, allowance };
  }

  const allowance = await getSaluteAllowance(userId, now);
  if (allowance.remaining <= 0) {
    // Sessiz değil: oyuncuya "bugün kaç koşu yaptın" ile birlikte söylenir.
    logger.info('orders.salute.no_quota', {
      userId,
      lfaRunsToday: allowance.lfaRunsToday,
      spent: allowance.spent,
    });
    throw new HttpError(
      403,
      'Witness is earned in LFA',
      { code: 'SALUTE_NO_QUOTA', lfaRunsToday: allowance.lfaRunsToday, cap: allowance.cap, spent: allowance.spent },
      'SALUTE_NO_QUOTA',
    );
  }

  // ═══ SLOT ÇEKİŞMESİ TEKRAR DENENİR — HAK KAYBOLMAZ (2026-09-12) ═══════
  //
  // 🔴 ESKİ HÂL SESSİZ KAYIP ÜRETİYORDU: `slot` bir OKUMADAN seçiliyor ve
  //   eşzamanlı beş istek de `spent = 0` okuyup `slot: 0` yazmaya
  //   çalışıyordu. Benzersizlik kısıtı birini geçirir, dördünü P2002 ile
  //   reddeder — ve kod O NOKTADA VAZGEÇİYORDU. Kota 2 olmasına rağmen
  //   İKİNCİ HAK HİÇ KULLANILMIYORDU: oyuncu hızlı dokunduğu için KENDİ
  //   KAZANDIĞI hakkı kaybediyordu.
  //
  // ⚠ İKİ P2002 AYNI ŞEY DEĞİLDİR:
  //   · (feedEventId, fromUserId) → aynı ana ikinci dokunuş = İDEMPOTENS,
  //     tekrar denenmez, sahip olunan satır döner.
  //   · (fromUserId, dayKeyUtc, slot) → SLOT ÇEKİŞMESİ; hak duruyor, taze
  //     okumayla sonraki slot denenir.
  //
  // ⚠ NASIL BULUNDU: kapı koşumunda Y-S10 kırıldı, izole koşumda 6/6 geçti.
  //   Dağılım ölçüldü — "bir kez geçti" bir dağılım değildir
  //   ([[feedback_flaky_test_is_signal]]).
  //
  // ⚠ SLOT SAYIMDAN DEĞİL BOŞ YERDEN SEÇİLİR. İlk düzeltmem `spent`i
  //   yeniden okuyordu; `spent` de aynı satırları saydığı için sayı
  //   değişmiyor ve döngü boşa dönüyordu. Ayrıca satırlarda BOŞLUK varsa
  //   (slot 1 dolu, slot 0 boş) `spent = 1` DOLU slot'u işaret eder ve yazım
  //   hiç tutmaz. Doğru kural: [0, cap) içinde bu kullanıcının bugün
  //   KULLANMADIĞI en küçük slot.
  const bosSlot = async (sinir: number): Promise<number | null> => {
    const dolu = await prisma.orderSalute.findMany({
      where: { fromUserId: userId, dayKeyUtc },
      select: { slot: true },
    });
    return ilkBosSlot(dolu.map(d => d.slot), sinir);
  };
  let yazildi = false;
  let deneme = 0;
  let slot = (await bosSlot(allowance.earned)) ?? allowance.spent;
  let kalanHak = allowance;
  while (!yazildi && deneme < kalanHak.cap) {
    deneme += 1;
    try {
      await prisma.orderSalute.create({
        data: {
          feedEventId,
          fromUserId: userId,
          toUserId: event.userId,
          order: myOrder,
          dayKeyUtc,
          slot, // 0..cap-1 — yarış bu alanda kilitlenir
        },
      });
      yazildi = true;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code !== 'P2002') throw err;

      // AYNI ANA ikinci dokunuş mu — o zaman bu bir yarış değil, idempotens.
      const owned = await prisma.orderSalute.findUnique({
        where: { feedEventId_fromUserId: { feedEventId, fromUserId: userId } },
        select: { id: true },
      });
      if (owned) {
        const [salutes, fresh] = await Promise.all([
          prisma.orderSalute.count({ where: { feedEventId } }),
          getSaluteAllowance(userId, now),
        ]);
        return { feedEventId, salutes, saluted: true, fresh: false, allowance: fresh };
      }

      // SLOT ÇEKİŞMESİ: hak duruyorsa sonraki slot'u dene.
      logger.info('orders.salute.slot_race', { userId, feedEventId, slot, deneme });
      kalanHak = await getSaluteAllowance(userId, now);
      if (kalanHak.remaining <= 0) {
        throw new HttpError(
          403,
          'Witness is earned in LFA',
          {
            code: 'SALUTE_NO_QUOTA',
            lfaRunsToday: kalanHak.lfaRunsToday,
            cap: kalanHak.cap,
            spent: kalanHak.spent,
          },
          'SALUTE_NO_QUOTA',
        );
      }
      const sonraki = await bosSlot(kalanHak.earned);
      if (sonraki === null) break; // kazanılmış hak doldu — dürüst cevap
      slot = sonraki;
    }
  }

  if (!yazildi) {
    // cap kadar denendi ve hâlâ yer yok — dürüst cevap, sessiz kayıp değil.
    logger.info('orders.salute.race_exhausted', { userId, feedEventId, deneme });
    throw new HttpError(409, 'Try again', { code: 'SALUTE_RACE' }, 'SALUTE_RACE');
  }

  const [salutes, after] = await Promise.all([
    prisma.orderSalute.count({ where: { feedEventId } }),
    getSaluteAllowance(userId, now),
  ]);
  return { feedEventId, salutes, saluted: true, fresh: true, allowance: after };
}
