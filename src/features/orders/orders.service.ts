/**
 * COMMUNITY — Doctrine Orders (aidiyet mekaniği).
 *
 * Kuşanılan doktrin = ait olunan Order (BUSHIDO/TEMPEST/TETSU). Order
 * SERVER-AUTHORITATIVE: sahip olunan kimlik item'larından türer (client-trusted
 * DEĞİL — leaderboard identity-badge deseniyle aynı). Her gerçek oyun eylemi
 * haftalık Order katkısına akar; haftalık Convergence 3 Order'ı PER-CAPITA
 * normalize ile yarıştırır (azınlık doktrin cezalanmaz). Katkı yalnız GAMEPLAY
 * (para değil → pay-to-win yok). Karanlık: ORDERS_ENABLED flag.
 *
 * Guardrail: chat/UGC yok (bu servis sosyal metin üretmez); LFA-freeze'e temas
 * yok (yalnız metric event'leri okur); ödül/settlement Faz 3 (ayrı).
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { getExcludedRewardUserIds } from '../user/account-link.guard';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { applyMutation } from '../memoryCore/economy.service';
import { EffortMetric, isEffortMetric } from '../season/effort-metrics.config';

export type OrderKey = 'BUSHIDO' | 'TEMPEST' | 'TETSU';
const ORDER_KEYS: OrderKey[] = ['BUSHIDO', 'TEMPEST', 'TETSU']; // kanonik tiebreak sırası

/**
 * Metric → Order katkı puanı (küçük ağırlık; cap YOK — kolektif emek, ödül Faz 3 capped).
 *
 * 🔴 ANAHTAR TİPİ `string` DEĞİL `EffortMetric` (2026-08-22) — `XP_CONFIG` ile
 * AYNI ortak sözlükten. `Partial<>` KASITLIDIR ve bugünün gerçeğidir: sözlükte
 * beş metrik var, Order rayı bunların DÖRDÜNÜ ödüyor — **LOGIN bilerek DIŞARIDA**
 * (Order katkısı "kolektif emek"tir; uygulamayı açmak emek değildir, sezon rayı
 * onu zaten 100 HXP ile karşılıyor). `Partial` sayesinde bu eksiklik meşru kalır
 * ama UYDURMA bir anahtar yine TS hatası verir. Değerler birebir korundu.
 */
export const ORDER_POINTS: Readonly<Partial<Record<EffortMetric, number>>> = {
  OMEGATSU_COMPLETE: 1,
  LFA_DROP: 2,
  TRADE_COMPLETE: 2,
  FIGHTARENA_BOUT: 2,
};

async function ordersEnabled(userId: string): Promise<boolean> {
  const flags = await evaluateFlagsForUser(userId);
  return flags.ORDERS_ENABLED?.enabled === true;
}

/** Haftanın Pazartesi-UTC tarihi (ISO date) — deterministik weekKey. */
export function utcWeekKey(now: Date): string {
  const day = now.getUTCDay(); // 0=Paz..6=Cts
  const diff = day === 0 ? 6 : day - 1; // Pazartesi'ye uzaklık
  const monday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - diff));
  return monday.toISOString().slice(0, 10);
}

const HAFTA_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * `weekKey` haftasının Convergence KESİM anı (ISO 8601, UTC) — `OrderStandings.settlementAt`.
 *
 * ═══ KESİM NEREDE (2026-10-02 ölçüldü) ═══════════════════════════════════
 * Hafta anahtarının TEK kaynağı `utcWeekKey`tir; üç yol da onu okur:
 *  - katkı `tickOrderContribution` → `utcWeekKey(now)` haftasına yazılır,
 *  - standings `getOrderStandings` → `utcWeekKey(now)` haftasını gösterir,
 *  - ödül işi `settleDueConvergences` → `weekKey < utcWeekKey(now)` olan
 *    haftayı "vadesi gelmiş" sayar.
 * Yani kesim = anahtarın döndüğü an = bir sonraki Pazartesi 00:00 UTC. O
 * andan sonraki katkı yeni haftaya akar; sonuç donmuştur. Gold + Crest'i
 * yazan `orders.settle` cron'u (`jobs/scheduler.ts`, günlük 02:15 UTC)
 * donmuş sonucu kesimden SONRAKİ ilk tikte öder — o saat ödeme gecikmesidir,
 * kesim değil. 02:15'i yollamak, son 2 sa 15 dk'da yapılan katkıyı bu haftaya
 * sayılıyormuş gibi gösterirdi; iOS aynı ekranda "CLOSES IN"i zaten
 * `weekKey + 7 gün 00:00 UTC`den hesaplıyor (tek rol, tek an).
 *
 * Kesim `utcWeekKey`e KARŞI doğrulanır: anahtar tam bu anda dönmüyorsa (geçersiz
 * anahtar, Pazartesi olmayan tarih, ya da `utcWeekKey`in sınırı kaydırılmış)
 * `null` döner — iOS kartı karanlık kalır, uydurma geri sayım yok.
 */
export function convergenceSettlementAt(weekKey: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekKey)) return null;
  const bas = Date.parse(`${weekKey}T00:00:00.000Z`);
  if (!Number.isFinite(bas)) return null;
  const kesim = bas + HAFTA_MS;
  if (utcWeekKey(new Date(bas)) !== weekKey) return null;
  if (utcWeekKey(new Date(kesim - 1)) !== weekKey || utcWeekKey(new Date(kesim)) === weekKey) return null;
  return new Date(kesim).toISOString();
}

// ── Order türetme (server-authoritative, hafif cache) ────────────────────────

/** Order → halk adı (feed "joined the Stormborn" vb). */
function orderPeople(order: OrderKey): string {
  switch (order) {
    case 'BUSHIDO': return 'the Still Hand';
    case 'TEMPEST': return 'the Stormborn';
    case 'TETSU': return 'the Unbroken';
  }
}

const orderCache = new Map<string, { order: OrderKey | null; joined: boolean; at: number }>();
const ORDER_CACHE_MS = 5 * 60 * 1000; // 5 dk — Order nadiren değişir (item kazanımı)
// #182: girişi silen süpürme yoktu (anahtar = userId, süreç ömrünce büyür; pm2 max_memory_restart bütün WS'leri koparır). Dakikalık süpürme (unref) + 50.000 tavanı (en eski giriş atılır).
export const ORDER_CACHE_TAVANI = 50_000;
/** `Date.now() - at >= ORDER_CACHE_MS` olan girişleri siler. */
export function __orderOnbellekSupur(now: number = Date.now()): void {
  for (const [k, v] of orderCache) if (now - v.at >= ORDER_CACHE_MS) orderCache.delete(k);
}
export const __orderOnbellekBoyutu = () => orderCache.size;
export function __orderOnbellekYaz(userId: string, kayit: { order: OrderKey | null; joined: boolean; at: number }): void {
  if (!orderCache.has(userId) && orderCache.size >= ORDER_CACHE_TAVANI) {
    const enEski = orderCache.keys().next().value;
    if (enEski !== undefined) orderCache.delete(enEski);
  }
  orderCache.set(userId, kayit);
}
setInterval(() => __orderOnbellekSupur(), 60_000).unref?.();

/** Test yardımcısı — cache temizle. */
export function __resetOrderCache(): void {
  orderCache.clear();
}

/** Order + ilk-katılım durumu (cache'li; membership sorgusu cache-miss'te bir kez). */
async function resolveUserOrderState(userId: string): Promise<{ order: OrderKey | null; joined: boolean }> {
  const cached = orderCache.get(userId);
  if (cached && Date.now() - cached.at < ORDER_CACHE_MS) return { order: cached.order, joined: cached.joined };

  const items = await prisma.userItem.findMany({
    where: {
      userId,
      quantity: { gt: 0 },
      item: {
        OR: [
          { itemCode: { startsWith: 'BUSHIDO_' } },
          { itemCode: { startsWith: 'TEMPEST_' } },
          { itemCode: { startsWith: 'TETSU_' } },
        ],
      },
    },
    select: { item: { select: { itemCode: true } } },
  });

  const counts: Record<OrderKey, number> = { BUSHIDO: 0, TEMPEST: 0, TETSU: 0 };
  for (const it of items) {
    const c = it.item.itemCode;
    if (c.startsWith('BUSHIDO_')) counts.BUSHIDO++;
    else if (c.startsWith('TEMPEST_')) counts.TEMPEST++;
    else if (c.startsWith('TETSU_')) counts.TETSU++;
  }
  // En çok sahip olunan hat; eşitlikte kanonik sıra (BUSHIDO>TEMPEST>TETSU).
  const dominant = ORDER_KEYS.reduce<OrderKey>(
    (best, k) => (counts[k] > counts[best] ? k : best),
    'BUSHIDO',
  );
  const order = counts[dominant] > 0 ? dominant : null;

  const membership = order
    ? await prisma.orderMembership.findUnique({ where: { userId }, select: { id: true } })
    : null;
  const joined = membership != null;

  __orderOnbellekYaz(userId, { order, joined, at: Date.now() });
  return { order, joined };
}

async function resolveUserOrder(userId: string): Promise<OrderKey | null> {
  return (await resolveUserOrderState(userId)).order;
}

/**
 * SALUTE hattı için AYNI türetmenin dışa açık ucu (`orders.salute.service`).
 * Ayrı bir kopya YAZILMAZ: "hangi tarikattansın" sorusunun tek cevabı burasıdır
 * ve cache'i de burada paylaşılır — ikinci bir türetme, ikinci bir gerçek olurdu.
 */
export async function resolveUserOrderForSalute(userId: string): Promise<OrderKey | null> {
  return resolveUserOrder(userId);
}

// ── Katkı (fire-and-forget) ──────────────────────────────────────────────────

export async function tickOrderContribution(
  userId: string,
  metric: string,
  now: Date = new Date(),
): Promise<void> {
  try {
    if (!(await ordersEnabled(userId))) return;
    // 🔴 ORTAK SÖZLÜK KAPISI (2026-08-22) — sezon/etkinlik raylarıyla AYNI.
    // `if (!points) return` KALIYOR ve gereklidir: sözlükte olan ama Order'ın
    // ödemediği metrik (LOGIN) meşru biçimde `undefined` döner.
    if (!isEffortMetric(metric)) return;
    const points = ORDER_POINTS[metric];
    if (!points) return;
    const state = await resolveUserOrderState(userId);
    const order = state.order;
    if (!order) return; // henüz bir hat kuşanmamış → Order yok (aidiyet KAZANILIR)

    // İlk katılım → sıcak karşılama feed'i (bir kez; membership @unique + cache).
    if (!state.joined) {
      try {
        await prisma.orderMembership.create({ data: { userId, order } });
        void recordOrderFeedEvent(userId, 'JOIN', `joined ${orderPeople(order)}`, now);
      } catch {
        /* yarış: zaten üye */
      }
      const c = orderCache.get(userId);
      if (c) c.joined = true;
    }

    const weekKey = utcWeekKey(now);
    await prisma.orderContribution.upsert({
      where: { order_weekKey_userId: { order, weekKey, userId } },
      update: { points: { increment: points } },
      create: { order, weekKey, userId, points },
    });
  } catch (err) {
    logger.warn('orders.tick_failed', { userId, metric, err: String(err) });
  }
}

// ── Order Feed (Faz 2 — sosyal-kanıt) ────────────────────────────────────────

/**
 * Rezonanslı bir Order anını feed'e yazar (büyük chain, nadir drop). SUNUCU-
 * ÜRETİMLİ (kullanıcı metni yok → moderasyon-free). Fire-and-forget; flag
 * kapalıyken / Order yoksa no-op.
 */
export async function recordOrderFeedEvent(
  userId: string,
  kind: string,
  label: string,
  now: Date = new Date(),
): Promise<void> {
  try {
    if (!(await ordersEnabled(userId))) return;
    const order = await resolveUserOrder(userId);
    if (!order) return;
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, name: true },
    });
    const username = user?.name ?? user?.username ?? 'A member';
    await prisma.orderFeedEvent.create({ data: { order, userId, username, kind, label } });
  } catch (err) {
    logger.warn('orders.feed_failed', { userId, kind, err: String(err) });
  }
}

// ── Standings (haftalık Convergence) ─────────────────────────────────────────

export interface OrderStanding {
  order: OrderKey;
  points: number;
  members: number;
  perCapita: number;
}

export interface OrderFeedItem {
  username: string;
  kind: string;
  label: string;
  at: string;
}

export interface OrderVanguardItem {
  rank: number;
  name: string;
  points: number;
  isMe: boolean;
}

export interface OrderStandings {
  available: boolean;
  weekKey?: string;
  /**
   * `weekKey` haftasının kesim anı, ISO 8601 UTC (`convergenceSettlementAt`).
   * `null` = türetilemedi → istemci geri sayım göstermez. `available:false`ta yok.
   */
  settlementAt?: string | null;
  orders?: OrderStanding[];
  me?: { order: OrderKey; points: number; rank: number | null } | null;
  /** Senin Order'ının son rezonanslı anları (sosyal-kanıt — "yalnız değilsin"). */
  feed?: OrderFeedItem[];
  /** Senin Order'ının bu haftaki top-3 katkıcısı (Vanguard — grup içi tanınma). */
  vanguard?: OrderVanguardItem[];
  /** Senin Order'ının EN SON kazandığı Convergence (varsa) — zafer seremonisi tetiği. */
  lastWin?: { weekKey: string; order: OrderKey } | null;
  /** Kazanılan Crest sayısı — "kaç kez kolektifi zafere taşıdım" prestiji. */
  crests?: number;
}

/** Bir haftanın per-order toplamları (per-capita sıralı). Standings + settlement paylaşır. */
/**
 * ÖDÜL HAVUZUNDAN HARİÇ TUTULANLAR — bot ∪ misafir (2026-08-28).
 *
 * ═══ NEDEN VAR ═══════════════════════════════════════════════════════════
 * `account-link.guard`in kendi başlığı riski ADIYLA yazmış:
 *   *"getExcludedRewardUserIds: İTEN yollar (leaderboard/etkinlik dağıtımı).
 *     Üç dağıtım noktası da bunu kullanır; **biri unutulursa** misafir ödül
 *     alır ve GERÇEK oyuncunun rank'ini iter."*
 *
 * 🔴 UNUTULAN ORDERS'TI. `settleConvergence` üyeleri çıplak seçiyordu
 * (`points > 0`, başka koşul yok) ve `computeOrderTotals` kazananı KİŞİ
 * BAŞINA hesaplıyor — yani bot/misafir hem ödül ALIR hem hangi Order'ın
 * kazandığını DEĞİŞTİRİRDİ. Leaderboard · mission-leaderboard · events ·
 * lfa-worker dördü de kapıyı soruyordu; Orders sonradan doğdu ve listeye
 * yazılmadı ([[feedback_muhur_kapsami_tiptir]]).
 *
 * ⚠ MARUZİYET BUGÜN SIFIR (prod ölçümü 2026-08-28: 5 katkıcının 5'i de
 * gerçek — bot 0, misafir 0). Ama `GUEST_ENABLED` %100 CANLI: ilk misafir
 * oynadığı an havuza girer. Kusur GİZLİ, yok değil.
 *
 * ⚠ `null` SEMANTİĞİ EMSALDEN ALINDI, icat edilmedi
 * (`leaderboard.reward.service:313`): küme okunamazsa UYARILIR ve DEVAM
 * EDİLİR — gerçek oyuncunun ödülü, bot listesi erişilemez diye bloklanmaz.
 */
async function haricTutulanlar(baglam: string): Promise<string[]> {
  const kume = await getExcludedRewardUserIds();
  if (!kume) {
    logger.warn('orders.excluded_unavailable', { baglam });
    return [];
  }
  return [...kume];
}

/** Havuz koşulu TEK YERDE — üç sorgu da bunu kullanır, kural kopyalanmaz. */
function havuzKosulu(weekKey: string, haric: string[]) {
  return haric.length > 0 ? { weekKey, userId: { notIn: haric } } : { weekKey };
}

async function computeOrderTotals(weekKey: string, haric: string[] = []): Promise<OrderStanding[]> {
  const grouped = await prisma.orderContribution.groupBy({
    by: ['order'],
    where: havuzKosulu(weekKey, haric),
    _sum: { points: true },
    _count: { userId: true },
  });
  return ORDER_KEYS.map(o => {
    const g = grouped.find(x => x.order === o);
    const points = g?._sum.points ?? 0;
    const members = g?._count.userId ?? 0;
    return { order: o, points, members, perCapita: members > 0 ? Math.round(points / members) : 0 };
  }).sort((a, b) => b.perCapita - a.perCapita || b.points - a.points); // Convergence lideri: per-capita
}

export async function getOrderStandings(userId: string, now: Date = new Date()): Promise<OrderStandings> {
  if (!(await ordersEnabled(userId))) return { available: false };
  const weekKey = utcWeekKey(now);

  // Gösterim de AYNI havuzdan okunur: leaderboard emsali bot/misafiri
  // sıralamadan da çıkarıyor. Ödülde çıkarıp gösterimde bırakmak, oyuncuya
  // kazanmadığı bir sıralama göstermek olurdu.
  const haric = await haricTutulanlar('standings');
  const orders = await computeOrderTotals(weekKey, haric);

  const myOrder = await resolveUserOrder(userId);
  let me: OrderStandings['me'] = null;
  let feed: OrderFeedItem[] | undefined;
  let vanguard: OrderVanguardItem[] | undefined;

  if (myOrder) {
    const mine = await prisma.orderContribution.findUnique({
      where: { order_weekKey_userId: { order: myOrder, weekKey, userId } },
      select: { points: true },
    });
    const myPoints = mine?.points ?? 0;
    const higher = await prisma.orderContribution.count({
      where: { ...havuzKosulu(weekKey, haric), order: myOrder, points: { gt: myPoints } },
    });
    me = { order: myOrder, points: myPoints, rank: myPoints > 0 ? higher + 1 : null };

    // Feed (son 3 gün) + Vanguard (bu hafta top-3) — Order'ının canlılığı.
    //
    // 🔴 HAVUZ ASİMETRİSİ KAPANDI (2026-09-12). Bu iki sorgu `haric`
    //   listesini OKUMUYORDU; totaller ve rank ise okuyordu. Sonuç ORDER HUB
    //   ekranında GÖRÜLDÜ (`karne/probe/orderhub.png`): aynı kartta
    //   "YOUR CONTRIBUTION — NOT YET" yazarken Vanguard'da 262 puanlık bir
    //   satır duruyordu. Üstelik bu dosyanın 25 satır yukarısındaki yorum
    //   yasayı zaten yazmıştı: *"Ödülde çıkarıp gösterimde bırakmak, oyuncuya
    //   kazanmadığı bir sıralama göstermek olurdu."* Yorum mekanizma değildir.
    //   İkinci yüzey aynı kusuru taşıyordu: mağazadaki "X leads the Vanguard —
    //   rise to meet them" cümlesi, lider hariç tutulan bir hesapsa oyuncuya
    //   BİR BOTA yetişmesini söyler — sahte sosyal kanıt bu depoda yasaktır.
    const feedKosulu = haric.length > 0
      ? { order: myOrder, userId: { notIn: haric }, createdAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) } }
      : { order: myOrder, createdAt: { gte: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) } };
    const [recent, top] = await Promise.all([
      prisma.orderFeedEvent.findMany({
        where: feedKosulu,
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: { username: true, kind: true, label: true, createdAt: true },
      }),
      prisma.orderContribution.findMany({
        where: { ...havuzKosulu(weekKey, haric), order: myOrder },
        orderBy: { points: 'desc' },
        take: 3,
        select: { userId: true, points: true },
      }),
    ]);
    feed = recent.map(f => ({ username: f.username, kind: f.kind, label: f.label, at: f.createdAt.toISOString() }));

    if (top.length > 0) {
      const vusers = await prisma.user.findMany({
        where: { id: { in: top.map(t => t.userId) } },
        select: { id: true, username: true, name: true },
      });
      const vmap = new Map(vusers.map(u => [u.id, u]));
      vanguard = top.map((t, i) => {
        const u = vmap.get(t.userId);
        return { rank: i + 1, name: u?.name ?? u?.username ?? 'Member', points: t.points, isMe: t.userId === userId };
      });
    }
  }

  // En son Convergence zaferi (senin Order'ın kazandıysa) + Crest prestiji.
  let lastWin: OrderStandings['lastWin'] = null;
  let crests: number | undefined;
  if (myOrder) {
    const [win, crestCount] = await Promise.all([
      prisma.orderConvergenceResult.findFirst({
        where: { winningOrder: myOrder },
        orderBy: { weekKey: 'desc' },
        select: { weekKey: true },
      }),
      prisma.userOrderCrest.count({ where: { userId } }),
    ]);
    if (win) lastWin = { weekKey: win.weekKey, order: myOrder };
    crests = crestCount;
  }

  const settlementAt = convergenceSettlementAt(weekKey);
  return { available: true, weekKey, settlementAt, orders, me, feed, vanguard, lastWin, crests };
}

// ── Convergence settlement (Faz 3) ───────────────────────────────────────────

/** Kazanan Order üyelerine capped "biz kazandık" token'ı (prestij asıl ödül). */
const WINNING_MEMBER_GOLD = 250;

/**
 * Bir haftanın Convergence'ını settle eder — idempotent (weekKey @unique
 * rezervasyonu). Kazanan = PER-CAPITA lideri (azınlık doktrin de kazanır).
 * Katkı yapan üyelere capped Gold (applyMutation idempotent). Katkı yoksa NONE.
 */
export async function settleConvergence(weekKey: string, now: Date = new Date()): Promise<number> {
  const haric = await haricTutulanlar('settle');
  const totals = await computeOrderTotals(weekKey, haric);
  const winner = totals.find(t => t.members > 0);

  // weekKey'i atomik rezerve et (unique) — çift settle yok.
  let alreadyReserved = false;
  try {
    await prisma.orderConvergenceResult.create({
      data: {
        weekKey,
        winningOrder: winner?.order ?? 'NONE',
        winningPerCapita: winner?.perCapita ?? 0,
        memberCount: winner?.members ?? 0,
        rewardedCount: 0,
      },
    });
  } catch {
    alreadyReserved = true;
  }
  if (!winner) return 0;

  const members = await prisma.orderContribution.findMany({
    // Ödenecek küme de AYNI havuz koşulundan geçer — kazananı bir kümeyle
    // seçip başka bir kümeye ödemek, kapıyı yarım uygulamak olurdu.
    where: { ...havuzKosulu(weekKey, haric), order: winner.order, points: { gt: 0 } },
    select: { userId: true },
  });

  // ═══ N-24 (2026-08-11) — KISMİ DAĞITIM ARTIK KALICI DEĞİL ═══
  //
  // Eski hâl rezervasyon çakışmasında koşulsuz `return 0` diyordu. Ama
  // rezervasyon ödüllerden ÖNCE yazılıyor ve aşağıdaki döngü per-üye
  // `catch` ile hatayı YUTUYOR (:354 — yani kısmi dağıtım ÖNGÖRÜLEN bir
  // durum). Süreç 50 üyenin 3'ünü ödüllendirdikten sonra yeniden başlarsa:
  // satır zaten var → `return 0` → kalan 47 üye ödülünü **HİÇBİR ZAMAN**
  // alamıyordu. Geri dönüş yolu da yoktu.
  //
  // Yeniden girmek GÜVENLİ: her grant `idempotencyKey`
  // `order:settle:<weekKey>:<userId>` taşıyor ve Crest `upsert`.
  // Yani tekrar koşmak çift ödeme üretemez; yalnız eksikleri kapatır.
  //
  // Karşılaştırma `memberCount` ile YAPILMAZ: o alan `_count.userId`
  // (puanı 0 olanlar dahil), ödül kümesi ise `points > 0`. İkisi eşit
  // olmayabilir ve eşitlik beklemek turu sonsuza dek "eksik" gösterirdi.
  if (alreadyReserved) {
    const prior = await prisma.orderConvergenceResult.findUnique({
      where: { weekKey },
      select: { rewardedCount: true },
    });
    if (!prior || prior.rewardedCount >= members.length) return 0;
    logger.warn('orders.settle.resuming_partial', {
      weekKey,
      rewardedBefore: prior.rewardedCount,
      eligible: members.length,
    });
  }

  let rewarded = 0;
  for (const m of members) {
    try {
      await applyMutation({
        userId: m.userId,
        kind: 'ORDER_REWARD',
        source: 'GAMEPLAY',
        deltaGold: WINNING_MEMBER_GOLD,
        idempotencyKey: `order:settle:${weekKey}:${m.userId}`,
        refId: weekKey,
        description: `Order Convergence win ${weekKey} (${winner.order})`,
      });
      // Kazanılan Crest onuru (satılmaz; idempotent — unique userId+weekKey).
      // yoksa doğar, yarışsız (ON CONFLICT DO NOTHING): boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda P2002 atardı.
      await prisma.userOrderCrest.createMany({ data: { userId: m.userId, weekKey, order: winner.order }, skipDuplicates: true });
      rewarded++;
    } catch (err) {
      logger.warn('orders.settle_grant_failed', { weekKey, userId: m.userId, err: String(err) });
    }
  }
  await prisma.orderConvergenceResult.update({ where: { weekKey }, data: { rewardedCount: rewarded } });
  logger.info('orders.convergence.settled', { weekKey, winner: winner.order, rewarded });
  return rewarded;
}

/** Bir settle turunun özeti — cron yok sayabilir, test ÖLÇER. */
export interface SettleDueSummary {
  attempted: number;
  settled: number;
  failed: number;
}

/**
 * Tamamlanmış + settle edilmemiş haftaları settle eder (cron).
 *
 * ═══ PK-guvenlik-04 (2026-08-22) — İKİ SESSİZ KAYIP KAPATILDI ═══
 *
 * (1) EN ESKİ HAFTA KALICI OLARAK DÜŞÜYORDU. Eski sorgu
 *     `orderBy: { weekKey: 'desc' }, take: 4` idi. Kuyruk 4 haftadan uzun
 *     düşerse (cron duruşu, uzun deploy penceresi, DB bakımı) en eski
 *     haftalar bir daha ASLA görülmüyordu: kazanan Order'ın o haftaki
 *     üyeleri kazandıkları Gold'u ve Crest'i hiçbir zaman alamıyordu ve
 *     bu kayıp hiçbir yere yazılmıyordu.
 *     Sıra artık `asc` — kuyruk BAŞTAN boşalır, en eski hafta önce ödenir.
 *     Sınır tamamen kaldırıldı, çünkü `asc` + sınır aynı kusuru öbür uçtan
 *     üretirdi: sorgu settle EDİLMİŞ haftaları da döndürdüğü için ilk N
 *     hafta her turda yeniden dönerdi ve N+1'inci hafta hiç sıra alamazdı.
 *     Birikmiş hafta ödemek yeni para BASMAZ: her grant `applyMutation`
 *     idempotent (`order:settle:<weekKey>:<userId>`), üye × hafta başına
 *     250 Gold ile capped ve yalnız o hafta katkı yapmış üyeye gider —
 *     yani hak edilmiş ama ödenmemiş olan ödenir. Zaten settle edilmiş
 *     haftalar `settleConvergence` içinde erken çıkar (rezervasyon satırı
 *     + rewardedCount karşılaştırması), maliyeti birkaç sorgudur.
 *
 * (2) BİR HAFTANIN PATLAMASI TÜM TURU SESSİZCE ÖLDÜRÜYORDU. Gövdenin
 *     TAMAMI tek bir `try { … } catch { logger.error('orders.settle_due_failed') }`
 *     içindeydi: ilk hatadan SONRAKİ haftalar hiç denenmiyor, dışarıya da
 *     tek satırlık bir error'dan başka hiçbir sinyal çıkmıyordu — bir hafta
 *     boyunca hiç settle edilmemiş olmak ile her şeyin yolunda gitmesi
 *     dışarıdan AYNI görünüyordu. Artık her hafta KENDİ try/catch'inde:
 *     patlayan hafta atlanır, kalanlar settle edilir, düşen hafta
 *     `orders.settle_due.week_failed` ile ADIYLA raporlanır ve tur sonunda
 *     `orders.settle_due.summary` özeti basılır.
 *
 * Hafta listesi `distinct` yerine `groupBy` ile alınır: tekilleştirme DB
 * tarafında GROUP BY olarak yapılır, hafta başına tek satır döner (katkı
 * satırı sayısından bağımsız).
 */
export async function settleDueConvergences(now: Date = new Date()): Promise<SettleDueSummary> {
  const current = utcWeekKey(now);
  const weeks = await prisma.orderContribution.groupBy({
    by: ['weekKey'],
    where: { weekKey: { lt: current } },
    orderBy: { weekKey: 'asc' }, // EN ESKİ ÖNCE — kuyruk baştan boşalır
  });

  let settled = 0;
  let failed = 0;
  for (const w of weeks) {
    try {
      await settleConvergence(w.weekKey, now);
      settled++;
    } catch (err) {
      failed++;
      // Görünür sinyal: BU hafta düştü, tur devam ediyor (sessiz ölüm yok).
      logger.error('orders.settle_due.week_failed', { weekKey: w.weekKey, err: String(err) });
    }
  }

  const summary: SettleDueSummary = { attempted: weeks.length, settled, failed };
  logger.info('orders.settle_due.summary', summary);
  return summary;
}
