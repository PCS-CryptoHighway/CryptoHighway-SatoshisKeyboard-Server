/**
 * AV DEFTERİ (THE HUNT) — hedef bildirme, okuma, bırakma.
 *
 * ═══ ÜÇ YASA, ÜÇÜ DE BU DOSYADA ═══════════════════════════════════════════
 *  1. SLOT KAZANIMLA AÇILIR. Taban 1 (herkes), ikincisi seri YA DA mühürlü
 *     tahta, üçüncüsü İKİSİ BİRDEN. Slot açan bir ürün YOKTUR.
 *  2. HAK GÜNÜN İLK ZİNCİRİNDEN DOĞAR. Boş slota ilk bildirim BEDELSİZDİR
 *     (yoksa boş durum kilitli bir kapı olurdu); bir kez kullanılmış slota
 *     yeni hedef hak ister. Bırakmak hak istemez.
 *  3. MESAFE OKUNUR, ÜRETİLMEZ. İlk mesafe bildirim anında DONAR; menzil
 *     onun %10'udur. Sonradan yeniden hesaplansaydı hedef yaklaştıkça menzil
 *     de kaçar ve haber hiç gelmezdi.
 *
 * ⚠ EKONOMİYE DOKUNMAZ: bu dosyada tek bir P1X/Gold hareketi yoktur. Defter
 *   ödül ÜRETMEZ; yalnız niyeti kaydeder ve mesafeyi söyler.
 */
import { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { ErrorCode, HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';

import {
  bildirebilirMi,
  bugunZincirVarMi,
  gunDamgasi,
  hakHarcarMi,
  hakHukmu,
  menzildeMi,
  slotSayisi,
  type HakHukmu,
} from './hunt.hesap';

/** Mühürlü tahta sayısı — yalnız DAĞITIMI TAMAMLANMIŞ kapanmış dönem. */
async function muhurluTahtaVarMi(userId: string): Promise<boolean> {
  const kapananlar = await prisma.lfaLeaderboard.findMany({
    where: { userId },
    select: { periodType: true, periodStart: true },
    orderBy: { periodStart: 'desc' },
    take: 24,
  });
  if (kapananlar.length === 0) return false;
  const dagitim = await prisma.leaderboardRewardDistribution.findFirst({
    where: {
      leaderboardId: 'lfa',
      status: { startsWith: 'COMPLETED' },
      OR: kapananlar.map(k => ({ periodType: k.periodType, periodStart: k.periodStart })),
    },
    select: { id: true },
  });
  return dagitim !== null;
}

export interface OyuncuHakDurumu {
  readonly slotTavani: number;
  readonly seriGun: number;
  readonly muhurluTahta: boolean;
  readonly bugunZincirVar: boolean;
  readonly bugunHarcandi: boolean;
}

async function oyuncuDurumu(userId: string, simdi: Date): Promise<OyuncuHakDurumu> {
  const [ilerleme, tahta, bugunkuHak] = await Promise.all([
    prisma.userMissionProgress.findUnique({
      where: { userId },
      select: { currentStreak: true, dailyChainCount: true, dailyChainDate: true },
    }),
    muhurluTahtaVarMi(userId),
    prisma.userHunt.findFirst({
      where: { userId, hakGunu: gunDamgasi(simdi) },
      select: { id: true },
    }),
  ]);
  const seriGun = ilerleme?.currentStreak ?? 0;
  return {
    slotTavani: slotSayisi({ seriGun, muhurluTahta: tahta }),
    seriGun,
    muhurluTahta: tahta,
    bugunZincirVar: bugunZincirVarMi(
      ilerleme?.dailyChainCount ?? 0,
      ilerleme?.dailyChainDate ?? null,
      simdi,
    ),
    bugunHarcandi: bugunkuHak !== null,
  };
}

// ═══ DURUM ═════════════════════════════════════════════════════════════════

export interface HuntSatiri {
  readonly slot: number;
  readonly hedefTuru: string | null;
  readonly hedefKodu: string | null;
  readonly categoryId: string | null;
  readonly ilkMesafe: string | null;
  readonly ilanTarihi: Date | null;
  readonly menzilBildirildi: boolean;
  /** Slot DAHA ÖNCE kullanıldı mı — ilk bildirimin bedelsizliğini belirler. */
  readonly kullanildi: boolean;
}

export interface HuntDurumu {
  readonly slotlar: HuntSatiri[];
  readonly slotTavani: number;
  readonly seriGun: number;
  readonly muhurluTahta: boolean;
  readonly bugunZincirVar: boolean;
  readonly bugunHarcandi: boolean;
}

export async function huntDurumu(userId: string, simdi = new Date()): Promise<HuntDurumu> {
  const [durum, satirlar] = await Promise.all([
    oyuncuDurumu(userId, simdi),
    prisma.userHunt.findMany({ where: { userId }, orderBy: { slot: 'asc' } }),
  ]);
  return {
    slotlar: satirlar.map((s: (typeof satirlar)[number]) => ({
      slot: s.slot,
      hedefTuru: s.hedefTuru,
      hedefKodu: s.hedefKodu,
      categoryId: s.categoryId,
      ilkMesafe: s.ilkMesafe ? s.ilkMesafe.toFixed(0) : null,
      ilanTarihi: s.ilanTarihi,
      menzilBildirildi: s.menzilBildirildi,
      kullanildi: true, // satırın VARLIĞI kullanımın kendisidir
    })),
    slotTavani: durum.slotTavani,
    seriGun: durum.seriGun,
    muhurluTahta: durum.muhurluTahta,
    bugunZincirVar: durum.bugunZincirVar,
    bugunHarcandi: durum.bugunHarcandi,
  };
}

// ═══ BİLDİR ════════════════════════════════════════════════════════════════

export interface HuntBildirimi {
  readonly slot: number;
  readonly hedefTuru: string;
  readonly hedefKodu: string;
  readonly categoryId: string | null;
  /** Bildirim anındaki mesafe — istemci ÜRETMEZ, sunucu doğrular. */
  readonly ilkMesafe: string;
}

export interface HuntBildirimSonucu {
  readonly slot: number;
  readonly hukum: HakHukmu;
  readonly hakHarcandi: boolean;
}

/** Yalnız negatif olmayan TAM SAYI dizesi (P1X milyarları aşar → BigInt ölçeği). */
const TAMSAYI = /^\d{1,38}$/;

export async function huntBildir(
  userId: string,
  g: HuntBildirimi,
  simdi = new Date(),
): Promise<HuntBildirimSonucu> {
  if (!Number.isInteger(g.slot) || g.slot < 1) {
    throw new HttpError(422, 'slot must be a positive integer', undefined, ErrorCode.VALIDATION_ERROR);
  }
  if (!TAMSAYI.test(g.ilkMesafe)) {
    throw new HttpError(422, 'ilkMesafe must be a non-negative integer', undefined, ErrorCode.VALIDATION_ERROR);
  }

  const durum = await oyuncuDurumu(userId, simdi);
  if (g.slot > durum.slotTavani) {
    throw new HttpError(422, 'That slot is not open yet', undefined, ErrorCode.VALIDATION_ERROR);
  }

  const mevcut = await prisma.userHunt.findUnique({
    where: { userId_slot: { userId, slot: g.slot } },
    select: { id: true },
  });

  const hukum = hakHukmu({
    bugunZincirVar: durum.bugunZincirVar,
    bugunHarcandi: durum.bugunHarcandi,
    slotDahaOnceKullanildi: mevcut !== null,
  });
  if (!bildirebilirMi(hukum)) {
    // Ret sebebi ADIYLA döner — sessiz bir "olmadı" bir kural değildir.
    throw new HttpError(
      422,
      hukum === 'HAK_YOK'
        ? 'Close a chain today first. The right is born there.'
        : "Today's right is spent. It returns with tomorrow's first chain.",
      undefined,
      ErrorCode.VALIDATION_ERROR,
    );
  }

  const harcar = hakHarcarMi(hukum);
  const veri = {
    hedefTuru: g.hedefTuru,
    hedefKodu: g.hedefKodu,
    categoryId: g.categoryId,
    ilkMesafe: new Prisma.Decimal(g.ilkMesafe),
    ilanTarihi: simdi,
    // Hak harcanmadıysa gün damgası YAZILMAZ: yazsaydık bedelsiz ilk bildirim
    // günün hakkını sessizce yer ve oyuncu bir hedef karşılığında iki şey
    // kaybederdi.
    hakGunu: harcar ? gunDamgasi(simdi) : null,
    // YENİ HEDEF = YENİ HABER. Menzil bildirimi ömür boyu tekti; o "ömür"
    // hedefin ömrüdür, oyuncunun değil.
    menzilBildirildi: false,
  };

  await prisma.userHunt.upsert({
    where: { userId_slot: { userId, slot: g.slot } },
    create: { userId, slot: g.slot, ...veri },
    update: veri,
  });

  logger.info('hunt.bildirildi', {
    userId, slot: g.slot, hedefTuru: g.hedefTuru, hukum, hakHarcandi: harcar,
  });
  return { slot: g.slot, hukum, hakHarcandi: harcar };
}

// ═══ BIRAK ═════════════════════════════════════════════════════════════════

/**
 * Hedefi bırakır. HAK İSTEMEZ — vazgeçmek bir bedel değildir.
 *
 * ⚠ SATIR SİLİNMEZ, BOŞALIR. Silseydik slot "hiç kullanılmamış" hâline döner
 *   ve "bırak + bildir" ikilisi değiştirmenin hakkını atlardı.
 */
export async function huntBirak(userId: string, slot: number): Promise<{ slot: number }> {
  const mevcut = await prisma.userHunt.findUnique({
    where: { userId_slot: { userId, slot } },
    select: { id: true, hedefKodu: true },
  });
  if (!mevcut || mevcut.hedefKodu === null) {
    throw new HttpError(404, 'No target on that slot', undefined, ErrorCode.ENTITY_NOT_FOUND);
  }
  await prisma.userHunt.update({
    where: { userId_slot: { userId, slot } },
    data: {
      hedefTuru: null,
      hedefKodu: null,
      categoryId: null,
      ilkMesafe: null,
      ilanTarihi: null,
      menzilBildirildi: false,
      // `hakGunu` DOKUNULMAZ: bugünün hakkı harcandıysa bırakmak onu geri
      // getirmez — yoksa bildir/bırak/bildir döngüsüyle hak sınırsızlaşırdı.
    },
  });
  logger.info('hunt.birakildi', { userId, slot });
  return { slot };
}

// ═══ MENZİL ════════════════════════════════════════════════════════════════

/**
 * Hedef menzile girdi mi — ve haber DAHA ÖNCE verilmediyse işaretler.
 *
 * @returns haber ŞİMDİ doğduysa `true`; zaten verilmişse ya da menzil yoksa
 *          `false`. Çağıran bunu bildirim göndermek için kullanır.
 */
export async function menzilIsaretle(
  userId: string,
  slot: number,
  guncelMesafe: bigint,
): Promise<boolean> {
  const satir = await prisma.userHunt.findUnique({
    where: { userId_slot: { userId, slot } },
    select: { ilkMesafe: true, menzilBildirildi: true, hedefKodu: true },
  });
  if (!satir || satir.hedefKodu === null || satir.ilkMesafe === null) return false;
  if (satir.menzilBildirildi) return false;
  if (!menzildeMi(BigInt(satir.ilkMesafe.toFixed(0)), guncelMesafe)) return false;

  // Yarışta tek haber: `menzilBildirildi = false` koşulu güncellemenin İÇİNDE.
  const yazilan = await prisma.userHunt.updateMany({
    where: { userId, slot, menzilBildirildi: false },
    data: { menzilBildirildi: true },
  });
  return yazilan.count === 1;
}
