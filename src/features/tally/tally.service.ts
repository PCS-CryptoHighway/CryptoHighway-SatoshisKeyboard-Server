/**
 * THE TALLY — ÇETELE SERVİSİ
 * ==========================================================================
 * Katalog sayıları taşır (`tally.katalogu.ts`); bu dosya OKUR, İZ BIRAKIR ve
 * NİŞAN ÇEKER. Hiçbir vuruş istemciden gelmez.
 *
 * ═══ VURUŞ NASIL DOĞAR ═══════════════════════════════════════════════════
 * Dört aile de CANLI alanlardan türer; çetelenin kendi sayacı YOKTUR:
 *   chain  ← UserMissionProgress.longestChainCount (geçilen eşikler)
 *   gild   ← UserItem.gildedAt (yaldızlanmış kimlik parçaları)
 *   relic  ← UserItem.acquisition EARNED_* VE Item.consumable değil
 *            (`kazanim.ts → relicSayilirMi`; GOLD/H2O relic değil, KARAR 126 c)
 *   line   ← beş parçası da KAZANILMIŞ kimlik hatları
 *
 * ═══ 🔴 AMA TÜREV TEK BAŞINA YETMEZ — İZ ŞART ════════════════════════════
 * `userItem.delete` ÜÇ yoldan çağrılıyor (exchange · item.service ·
 * refinement burnItem). Satır yok olunca saf türev de yok olur ve çetele
 * DÜŞER. Oysa çetelenin tek vaadi düşmemektir ("Nothing here was ever spent").
 * O yüzden her konu ilk görüldüğünde KALICI bir iz bırakılır:
 * `EconomyMutation` + `tally:<userId>:<aile>:<konu>` benzersiz anahtarı.
 * Toplam bu izlerden sayılır — kaynak silinse de iz kalır.
 *
 * İz PARA TAŞIMAZ: `deltaGold: 0`, `deltaP1x` hiç geçilmez. Emsal
 * `TRIAL_GRANT` — "currency YOK (audit + idempotency + KPI)".
 *
 * ═══ TEMBEL GÖZLEM, ARKA İŞ YOK ══════════════════════════════════════════
 * İzler okuma anında yazılır. Dört ayrı yazma noktasına kanca takmak
 * (recordActivity · masteryTick · drop · tahta ödülü) dört yeni sessiz kayıp
 * yüzeyi açardı; okuma anında gözlemek AYNI sonucu tek yerden verir ve
 * idempotent anahtar tekrarı imkânsız kılar.
 *
 * ═══ LFA'YA DOKUNMAZ ═════════════════════════════════════════════════════
 * combo/drop/tier/sıralama/quantum/pasif ne okunur ne yazılır.
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { IDENTITY_SETS } from '../leaderboard/leaderboard.service';
import { applyMutationTx } from '../memoryCore/economy.service';
// Kazanım kuralı TEK KAYNAK (`kazanim.ts`, KARAR 126 c): burada kopya yazılmaz.
// Relic = kazanılmış VE consumable değil; satın alınmış kopya ve para birimi yazmaz.
import { relicSayilirMi } from '../user/item/kazanim';
import {
  DUGUMLER,
  KIMLIK_ONEKLERI,
  TALLY_ANAHTAR_ONEKI,
  TAVAN,
  TallyFamily,
  ZINCIR_BASAMAKLARI,
  dugumBul,
  nisanAnahtari,
  vurusAnahtari,
  vurusDegeri,
} from './tally.katalogu';

export interface TallyOlayi {
  family: TallyFamily;
  subject: string;
  strokes: number;
}

export interface TallyNisani {
  knot: number;
  sigilId: string;
  drawnAt: string;
}

export interface TallyOkuma {
  strokes: number;
  events: TallyOlayi[];
  drawn: TallyNisani[];
  ceiling: number;
  knots: number[];
}

function kimlikParcasiMi(itemCode: string): boolean {
  return KIMLIK_ONEKLERI.some(o => itemCode.startsWith(o));
}

/**
 * Bugünkü canlı veriden HAK EDİLEN konular — (aile, konu) çiftleri.
 * Bu fonksiyon hiçbir şey YAZMAZ; yalnız "bugün ne görünüyor" der.
 */
async function bugunGorunenler(userId: string): Promise<Array<{ aile: TallyFamily; konu: string }>> {
  const [ilerleme, esyalar] = await Promise.all([
    prisma.userMissionProgress.findUnique({
      where: { userId },
      select: { longestChainCount: true },
    }),
    prisma.userItem.findMany({
      where: { userId },
      select: {
        acquisition: true,
        gildedAt: true,
        item: { select: { itemCode: true, consumable: true } },
      },
    }),
  ]);

  const cikti: Array<{ aile: TallyFamily; konu: string }> = [];

  // ── ZİNCİR: geçilen her eşik BİR KEZ ───────────────────────────────────
  const zincir = ilerleme?.longestChainCount ?? 0;
  for (const b of ZINCIR_BASAMAKLARI) {
    if (zincir >= b.esik) cikti.push({ aile: 'chain', konu: String(b.esik) });
  }

  // ── YALDIZ + RELIC: eşya başına BİR KEZ ────────────────────────────────
  const kazanilanKodlar = new Set<string>();
  for (const e of esyalar) {
    const kod = e.item?.itemCode;
    if (!kod) continue;
    if (e.gildedAt && kimlikParcasiMi(kod)) cikti.push({ aile: 'gild', konu: kod });
    if (relicSayilirMi(e.acquisition, e.item.consumable)) {
      cikti.push({ aile: 'relic', konu: kod });
      kazanilanKodlar.add(kod);
    }
  }

  // ── HAT: beş parçanın BEŞİ de KAZANILMIŞSA ─────────────────────────────
  // Satın alınarak tamamlanan hat kuşanılır ama çeteleye YAZMAZ: nişan bir
  // mülkiyet kanıtıdır ve kanıt satılamaz.
  for (const set of IDENTITY_SETS) {
    if (set.codes.every(k => kazanilanKodlar.has(k))) {
      cikti.push({ aile: 'line', konu: set.title });
    }
  }

  return cikti;
}

/** Bu kullanıcının KALICI vuruş izleri — kaynak silinse de burada durur. */
async function izleriOku(userId: string): Promise<TallyOlayi[]> {
  const satirlar = await prisma.economyMutation.findMany({
    where: { userId, idempotencyKey: { startsWith: TALLY_ANAHTAR_ONEKI } },
    select: { idempotencyKey: true },
  });
  const olaylar: TallyOlayi[] = [];
  for (const s of satirlar) {
    // `tally:<userId>:<aile>:<konu>` — konu içinde ':' OLMAZ (itemCode/eşik/hat).
    const p = s.idempotencyKey.split(':');
    if (p.length < 4) continue;
    const aile = p[2] as TallyFamily;
    const konu = p.slice(3).join(':');
    const vurus = vurusDegeri(aile, konu);
    if (vurus > 0) olaylar.push({ family: aile, subject: konu, strokes: vurus });
  }
  return olaylar;
}

/**
 * Eksik izleri yaz. Her biri AYRI transaction: biri düşerse ötekiler kalır
 * ve okuma yine döner — çetele bir okumanın hatasıyla boşalmaz.
 *
 * ⚠ NON-FATAL: yazma düşerse okuma DEVAM eder. Ama sessiz değil — her düşüş
 *   KENDİ satırıyla loglanır ([[feedback_nonfatal_sayilmali]]).
 */
async function izleriTamamla(
  userId: string,
  gorunen: Array<{ aile: TallyFamily; konu: string }>,
  mevcut: TallyOlayi[],
): Promise<number> {
  const yazili = new Set(mevcut.map(o => `${o.family}:${o.subject}`));
  let yazilan = 0;
  for (const g of gorunen) {
    if (yazili.has(`${g.aile}:${g.konu}`)) continue;
    const vurus = vurusDegeri(g.aile, g.konu);
    if (vurus <= 0) continue;
    try {
      await prisma.$transaction(async tx =>
        applyMutationTx(tx, {
          userId,
          kind: 'TALLY_MARK',
          source: 'GAMEPLAY',
          deltaGold: 0,
          idempotencyKey: vurusAnahtari(userId, g.aile, g.konu),
          description: `TALLY ${g.aile}:${g.konu} (+${vurus})`,
        }),
      );
      yazilan += 1;
    } catch (err) {
      logger.error('tally.mark.failed', { userId, aile: g.aile, konu: g.konu, err });
    }
  }
  return yazilan;
}

/** Çekilmiş nişanlar — `sigil:<userId>:<dugum>` anahtarlı satırlardan. */
async function cekilenNisanlar(userId: string): Promise<TallyNisani[]> {
  const satirlar = await prisma.economyMutation.findMany({
    where: { userId, idempotencyKey: { startsWith: `sigil:${userId}:` } },
    select: { idempotencyKey: true, createdAt: true },
  });
  const cikti: TallyNisani[] = [];
  for (const s of satirlar) {
    const dugum = Number(s.idempotencyKey.split(':').pop());
    const kayit = dugumBul(dugum);
    if (!kayit) continue;
    cikti.push({ knot: dugum, sigilId: kayit.sigilId, drawnAt: s.createdAt.toISOString() });
  }
  return cikti.sort((a, b) => a.knot - b.knot);
}

export async function cetelemiOku(userId: string): Promise<TallyOkuma> {
  const gorunen = await bugunGorunenler(userId);
  let izler = await izleriOku(userId);

  const yeni = await izleriTamamla(userId, gorunen, izler);
  if (yeni > 0) izler = await izleriOku(userId);

  const drawn = await cekilenNisanlar(userId);
  const strokes = izler.reduce((t, o) => t + o.strokes, 0);

  return {
    strokes,
    events: izler,
    drawn,
    ceiling: TAVAN,
    knots: DUGUMLER.map(d => d.esik),
  };
}

export interface CekimSonucu {
  drawn: boolean;
  replayed: boolean;
  knot: number;
  sigilId: string;
}

/**
 * NİŞAN ÇEK. Eşik SUNUCUDA doğrulanır; süre şartı YOKTUR — büyük ödül her
 * zaman orada durur ve kapanmaz.
 *
 * 🔴 NİŞAN BİR ITEM DEĞİLDİR ve para ÖDEMEZ. `deltaGold: 0`, `deltaP1x` hiç
 * geçilmez. Item olarak verilseydi `ensureTradePairForItem` ona bir GOLD
 * çifti açar ve kanıt Terminal'de satın alınabilir olurdu.
 */
export async function nisanCek(userId: string, dugum: number): Promise<CekimSonucu> {
  const kayit = dugumBul(dugum);
  if (!kayit) {
    throw new HttpError(400, 'Unknown knot', undefined, 'TALLY_UNKNOWN_KNOT');
  }

  const okuma = await cetelemiOku(userId);
  if (okuma.strokes < kayit.esik) {
    throw new HttpError(400, 'Knot not reached yet', undefined, 'TALLY_KNOT_NOT_REACHED');
  }

  const { mutationId, replayed } = await prisma.$transaction(async tx =>
    applyMutationTx(tx, {
      userId,
      kind: 'TALLY_MARK',
      source: 'GAMEPLAY',
      deltaGold: 0,
      idempotencyKey: nisanAnahtari(userId, dugum),
      description: `TALLY sigil ${kayit.sigilId} (knot ${dugum})`,
    }),
  );

  if (replayed) {
    logger.info('tally.sigil.replayed', { userId, knot: dugum, mutationId });
    return { drawn: false, replayed: true, knot: dugum, sigilId: kayit.sigilId };
  }

  logger.info('tally.sigil.drawn', { userId, knot: dugum, sigilId: kayit.sigilId, mutationId });
  return { drawn: true, replayed: false, knot: dugum, sigilId: kayit.sigilId };
}
