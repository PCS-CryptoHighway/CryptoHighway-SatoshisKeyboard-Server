/**
 * Offer Engine v1 — Dalga 9 (FAZ-1): sunucu-taraflı kişiselleştirilmiş
 * teklif rayı. iOS tek uçtan çeker; hangi teklif kime/hangi pencerede
 * TAMAMEN server kararıdır.
 *
 * Guardrail'ler (master plan):
 *  - OFFERS_ENABLED kapalıyken HERKESE boş ray (dark-launch; template'ler
 *    ayrıca active:false doğar — çifte karanlık).
 *  - GUARDRAIL #6: spendVelocityFlag yüksek kullanıcıda ray TAMAMEN boş
 *    (teklif asla güçlendirilmez).
 *  - Pencere DÜRÜST: endsAt kullanıcının İLK görüşünde bir kez yazılır ve
 *    ASLA uzatılmaz/sıfırlanmaz (sahte kıtlık yasak — pencere gerçek).
 *  - P1X teklifi temsil EDİLEMEZ (kind: PACK | GOLD | SUB).
 *  - PACK teklifi, o pack satın alınmışsa kalıcı gizlenir (packKey →
 *    PackDefinition → Purchase eşleşmesi; founder deseninin aynısı).
 */

import prisma from '../../core/config/db';
import { isPackBlocked, isProductBlocked } from '../purchase/storefront-guard';
import { CANLI_ODEME_FILTRESI } from '../analytics/funnel.service';
import logger from '../../core/config/logger';
import { evaluateFlagsForUser } from '../configuration/feature-flag.service';
import { TRIAL_KIND_REFORGE } from '../trial/trial.service';

export interface RailOffer {
  code: string;
  kind: string;
  title: string;
  line: string | null;
  priority: number;
  endsAt: string | null;
  payload: Record<string, unknown>;
}

export interface OfferRailResult {
  serverNow: string;
  offers: RailOffer[];
}

/**
 * Segment hedefleme kuralları (OfferTemplate.segmentJson). Hepsi opsiyonel;
 * tanımlı olanların HEPSİ sağlanmalı (AND). Kişiselleştirme derinliği
 * (FAZ-1 tam sürüm) — teklif kime/ne zaman görünür server kararı.
 *
 * GUARDRAIL: spendVelocityFlag yüksek kullanıcı zaten en üstte tamamen
 * suppress edilir (bu kurallar değerlendirilmeden); savunmasız kullanıcı
 * hiçbir kuralla HEDEFLENMEZ. lifetimeSpend hedeflemesi = payer cross-sell
 * (whale ladder, master plan §5), savunmasızlık sinyali DEĞİL.
 */
interface SegmentRules {
  /** First-purchase hunisi — yalnız hiç COMPLETED satın alması olmayan. */
  requiresNoPurchase?: boolean;
  /** Payer cross-sell — yalnız en az bir COMPLETED satın alması olan. */
  requiresPurchase?: boolean;
  /** Spend-tier hedefleme — lifetimeSpendUsd bu eşiği aşan payer'lar. */
  minLifetimeSpendUsd?: number;
  /** Yeni-oyuncu olgunluk gate — hesap en az N günlük (erken baskı yok). */
  minAccountAgeDays?: number;
  /** REFORGE TRIAL sonrası hedefleme — trial'ını TAMAMLAMIŞ (tüm hakları
   *  kullanmış) kullanıcı. Dürüst çerçeve: tadılan güce SAHİPLİK yolu;
   *  spendVelocityFlag rail-boş suppress'i bu kuraldan ÖNCE işler. */
  requiresReforgeTrialCompleted?: boolean;
}

const EVENT_TYPES = new Set(['view', 'tap', 'purchase', 'dismiss']);

/** Segment kurallarını değerlendirir — hepsi AND. Sinyaller rail başında
 *  tek sorguyla toplanır (per-template fetch yok). */
function passesSegment(
  rules: SegmentRules,
  ctx: {
    hasPurchase: boolean;
    lifetimeSpendUsd: number;
    accountAgeDays: number;
    reforgeTrialCompleted: boolean;
  },
): boolean {
  if (rules.requiresNoPurchase && ctx.hasPurchase) return false;
  if (rules.requiresPurchase && !ctx.hasPurchase) return false;
  if (rules.minLifetimeSpendUsd != null && ctx.lifetimeSpendUsd < rules.minLifetimeSpendUsd) {
    return false;
  }
  if (rules.minAccountAgeDays != null && ctx.accountAgeDays < rules.minAccountAgeDays) {
    return false;
  }
  if (rules.requiresReforgeTrialCompleted && !ctx.reforgeTrialCompleted) return false;
  return true;
}

export async function getOfferRail(
  userId: string,
  now: Date = new Date(),
): Promise<OfferRailResult> {
  const serverNow = now.toISOString();
  const empty: OfferRailResult = { serverNow, offers: [] };

  const flags = await evaluateFlagsForUser(userId);
  if (!flags.OFFERS_ENABLED?.enabled) return empty;

  // GUARDRAIL #6 — savunmasız kullanıcıda ray tamamen boş.
  const segment = await prisma.userSegment.findUnique({
    where: { userId },
    select: { spendVelocityFlag: true, lifetimeSpendUsd: true },
  });
  if (segment?.spendVelocityFlag) return empty;

  const templates = await prisma.offerTemplate.findMany({
    where: { active: true },
    orderBy: { priority: 'asc' },
  });
  if (templates.length === 0) return empty;

  const states = await prisma.userOfferState.findMany({
    where: { userId, templateId: { in: templates.map(t => t.id) } },
  });
  const stateByTemplate = new Map(states.map(s => [s.templateId, s]));

  // Segment sinyalleri — rail başında TEK toplama (per-template fetch yok):
  // satın alma geçmişi + spend tier + hesap yaşı.
  const [anyPurchase, user, completedTrial] = await Promise.all([
    // 🔴 KAPI A — "BU OYUNCU ÖDEDİ Mİ": yalnız CANLI satın alma sayar.
    // Eskiden `status: 'COMPLETED'` tek başınaydı ve TestFlight'ta yapılan
    // bir SANDBOX alımı `requiresNoPurchase` bayrağını yakıyordu; o oyuncu
    // canlıya geçtiğinde `starter_099` teklifini HİÇ görmüyordu.
    // Kural burada YAZILMAZ, `CANLI_ODEME_FILTRESI`nden gelir — ikinci bir
    // kopya bir gün ayrışır ([[feedback_muhur_kapsami_tiptir]]).
    prisma.purchase.findFirst({
      where: { userId, ...CANLI_ODEME_FILTRESI },
      select: { id: true },
    }),
    prisma.user.findUnique({ where: { id: userId }, select: { createdAt: true } }),
    // REFORGE TRIAL segment sinyali — tek sorgu (rail başı toplama deseni).
    prisma.userTrialGrant.findFirst({
      where: { userId, kind: TRIAL_KIND_REFORGE, completedAt: { not: null } },
      select: { id: true },
    }),
  ]);
  const segmentCtx = {
    hasPurchase: anyPurchase != null,
    lifetimeSpendUsd: Number(segment?.lifetimeSpendUsd ?? 0),
    accountAgeDays: user?.createdAt
      ? (now.getTime() - user.createdAt.getTime()) / (24 * 60 * 60 * 1000)
      : 0,
    reforgeTrialCompleted: completedTrial != null,
  };

  // ─────────────────────────────────────────────────────────────────────────
  // PACK TOPLU ÇEKİMİ (2026-08-17) — N+1 KAPANDI.
  //
  // Bu dosya kuralını YUKARIDA kendisi yazmış: *"rail başında TEK toplama
  // (per-template fetch yok)"*. PACK bloğu tam o kuralı ihlal ediyordu:
  // her PACK şablonu için İKİ ayrı sorgu (`packDefinition.findUnique` +
  // `purchase.findFirst`). Ray, ölçülen EN YÜKSEK TRAFİKLİ para yüzeyi
  // (`offers_rail_view` 499 olay) — yani N+1'in en pahalı yeri burasıydı.
  //
  // Maliyet: N şablon × 2 sorgu × her ray görüntülemesi → artık 2 sorgu, SABİT.
  // Davranış BİREBİR korunur ve refactor'den ÖNCE dört testle çivilendi
  // (pasif pack gizlenir · aktif girer · satın alınmış gizlenir · yetim
  // payload girmez) — o davranışların test kapsaması SIFIRDI.
  const packKeys = templates
    .filter(t => t.kind === 'PACK')
    .map(t => ((t.payloadJson ?? {}) as Record<string, unknown>).packKey)
    .filter((k): k is string => typeof k === 'string');

  const packByKey = new Map<string, { id: string; active: boolean }>();
  const purchasedPackIds = new Set<string>();
  if (packKeys.length > 0) {
    const packs = await prisma.packDefinition.findMany({
      where: { key: { in: packKeys } },
      select: { id: true, key: true, active: true },
    });
    for (const p of packs) packByKey.set(p.key, { id: p.id, active: p.active });

    if (packs.length > 0) {
      // ⚠ KAPI B — "BU PAKETE SAHİP Mİ": burada `isTest` filtresi YOK ve
      // bu bir atlama DEĞİL, bir AYRIM. A kapısı bir ÖDEME DAVRANIŞI sorar
      // (sandbox'ta gerçek karar verilmez ⇒ sayılmaz); B kapısı bir MÜLKİYET
      // sorar — ve sandbox alımında da teslimat GERÇEKTEN yapılır, oyuncu
      // paketin içeriğine sahip olur. Sahip olduğu paketi ona yeniden
      // satmak, bir teklif değil bir mükerrer tahsilat davetidir.
      //
      // 🔒 Bir sonraki denetim "ikizi de düzelt" derse: HAYIR, gerekçe bu.
      const alinanlar = await prisma.purchase.findMany({
        where: {
          userId,
          status: 'COMPLETED',
          type: 'PACK',
          packId: { in: packs.map(p => p.id) },
        },
        select: { packId: true },
      });
      for (const a of alinanlar) if (a.packId) purchasedPackIds.add(a.packId);
    }
  }

  const offers: RailOffer[] = [];

  for (const t of templates) {
    const rules = (t.segmentJson ?? {}) as SegmentRules;
    if (!passesSegment(rules, segmentCtx)) continue;

    const payload = (t.payloadJson ?? {}) as Record<string, unknown>;

    // D1 (PARA YOLU KALKANI) — ihlal kümesindeki SATIŞ kartı raya HİÇ
    // girmez: düğme görünmez, "VIEW → satmayan sekme" ölü ucu doğmaz.
    // SKU'suz navigasyon karoları (packKey+appleProductId yok) kapsam DIŞI
    // (denetçi RET düzeltmesi: navigasyon satış değildir).
    if (typeof payload.appleProductId === 'string' && isProductBlocked(payload.appleProductId)) {
      continue;
    }
    if (typeof payload.packKey === 'string' && isPackBlocked(payload.packKey)) {
      continue;
    }

    // PACK teklifi: o pack satın alınmışsa kalıcı gizle.
    if (t.kind === 'PACK' && typeof payload.packKey === 'string') {
      // Sorgu YOK — yukarıdaki tek toplama yeter (davranış birebir aynı).
      const pack = packByKey.get(payload.packKey);
      if (!pack || !pack.active) continue;
      if (purchasedPackIds.has(pack.id)) continue;
    }

    let state = stateByTemplate.get(t.id);
    if (!state) {
      // İlk görüş — kişisel pencere BİR KEZ yazılır.
      const endsAt =
        t.windowHours != null
          ? new Date(now.getTime() + t.windowHours * 60 * 60 * 1000)
          : null;
      state = await prisma.userOfferState.create({
        data: { userId, templateId: t.id, endsAt },
      });
    } else {
      if (state.purchasedAt) continue;
      if (state.endsAt && now >= state.endsAt) continue; // pencere DÜRÜSTÇE kapandı
      await prisma.userOfferState.update({
        where: { id: state.id },
        data: { lastShownAt: now, impressions: { increment: 1 } },
      });
    }

    if (state.endsAt && now >= state.endsAt) continue;

    offers.push({
      code: t.code,
      kind: t.kind,
      title: t.title,
      line: t.line,
      priority: t.priority,
      endsAt: state.endsAt?.toISOString() ?? null,
      payload,
    });
  }

  return { serverNow, offers };
}

/**
 * Huni telemetrisi + purchase'ta kalıcı gizleme.
 *
 * ✅ KAPANDI (2026-08-16) — bu yorumun kendi şartı tetiklendi.
 *
 * 2026-08-12 denetimi şunu yazmıştı: fonksiyon HER çağrıda bir `OfferEvent`
 * satırı yaratır, istemci retry'ı huni sayılarını şişirir; gerçek idempotency
 * için (userId, templateCode, type) unique kısıt + upsert gerekir. Ve şartını
 * da koymuştu: **"Bir okuyucu yazılmadan ÖNCE bu kısıt eklenmelidir; aksi
 * hâlde ilk oran raporu YANLIŞ DOĞAR."**
 *
 * Okuyucu 2026-08-15'te yazıldı (kişi bazlı huni raporu) → şart tetiklendi.
 * PROD ÖLÇÜMÜ: 605 satır, BENZERSİZ (kişi, teklif, tip) **32** → %95 şişme;
 * tek bir kişinin `gold_best_rate` görüntülemesi **244 satırdı**. Bu tablodan
 * okunacak bir teklif dönüşümü 19 KAT yanlış çıkardı — dün huni raporunda
 * kapatılan "olay ≠ kişi" tuzağının ikinci tablodaki hâli.
 *
 * ARTIK: bir satır = "bu kişi bu teklifi bir kez gördü/tıkladı/aldı".
 * `createdAt` İLK kez demektir; upsert onu DEĞİŞTİRMEZ (huninin sorusu
 * "ne zaman İLK gördü", "en son ne zaman" değil).
 *
 * `purchase` dalındaki gizleme zaten idempotent (`updateMany` + `purchasedAt: null` filtresi).
 */
export async function recordOfferEvent(
  userId: string,
  templateCode: string,
  type: string,
): Promise<void> {
  if (!EVENT_TYPES.has(type)) return; // bilinmeyen tip sessizce yok sayılır

  // Aynı (kişi, teklif, tip) için İKİNCİ satır YARATILMAZ; var olan satıra
  // dokunulmaz — `createdAt` İLK görüşü tutar ve tazelenmez. ON CONFLICT DO
  // NOTHING: boş update'li upsert SELECT + INSERT koşar, eşzamanlı ilk yazımda
  // P2002 atardı.
  await prisma.offerEvent.createMany({ data: { userId, templateCode, type }, skipDuplicates: true });

  if (type === 'purchase') {
    const template = await prisma.offerTemplate.findUnique({
      where: { code: templateCode },
      select: { id: true },
    });
    if (template) {
      await prisma.userOfferState.updateMany({
        where: { userId, templateId: template.id, purchasedAt: null },
        data: { purchasedAt: new Date() },
      });
    }
  }

  logger.info('offerEngine.event', { userId, templateCode, type });
}
