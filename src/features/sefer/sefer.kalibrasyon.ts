/**
 * SEFER KALİBRASYONU — merdivenin motoru (KARAR 128 · Blok 421;
 * `OLCUM-420-SEFER-SLOT3-2026-10-23.md` §4 a · §6).
 *
 * ═══ NİYE VAR ═══════════════════════════════════════════════════════════════
 * Merdiven (`KALIBRASYON_BASAMAKLARI`) 97ce8cd4'ten beri ekranda: dört basamak,
 * her basamakta «YATIR» ve hedef zincir. Motor basamağı 0'da sabit tutuyordu,
 * gerekçe «zincir sayacının kalıcı yazıcısı yok». Ölçüm 420: sayaç VAR — ALL_TIME
 * `LfaLeaderboard.playCount`, yalnız temiz LFA koşusu yazar, Gold dokunamaz.
 * Eksik olan oyuncunun ADIMIYDI: yatırım ve pencere. Bu dosya onu yazar.
 *
 * ═══ YASALAR ════════════════════════════════════════════════════════════════
 * ① SAYAÇ, ZAMANLAYICI DEĞİL — pencere ilerlemesi `playCount − taban`.
 *    Taban yatırım anında yazılır; ondan önceki zincir sayılmaz («bu pencerede»).
 *    GOLD · nakit · bekleme sayacı ilerletmez (`sayaciIlerletirMi` yalnız ZINCIR).
 * ② SIRAYLA, İADESİZ — açık pencere en çok bir tane; hedef her zaman
 *    `basamak + 1`. Bedel P1X'tir (emek parası, sink) ve geri verilmez.
 * ③ YALNIZ YUKARI — mühür `basamak < hedef` koşullu yazımdır; basamak düşmez.
 * ④ BAYRAK KAPALI = BUGÜN — `SK_SEFER_KALIBRASYON_ENABLED` kapalıyken basamak
 *    0 okunur, yatır ucu 404, durum gövdesi bugünkü anahtarları taşır.
 *
 * ═══ ÖDEME ══════════════════════════════════════════════════════════════════
 * Pencereyi açan koşullu yazım ile P1X düşümü AYNI işlemdedir: bakiye yetmezse
 * ikisi birden geri sarılır. Anahtar `sefer-kalibrasyon:<uid>:<hedef>` —
 * basamak başına bir kez; iki eşzamanlı istekten yalnız biri pencereyi açar.
 */
import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';
import { skModulAcikMi } from '../sk/sk.service';
import { getStartsOfAllTime } from '../../utils/time';

import { kalibrasyonBasamagiBilgisi, kalibrasyonTamamMi } from './sefer.hesap';
import { KALIBRASYON_BASAMAKLARI } from './sefer.icerik';

/** Kapalı doğar (M9 kuralı). Kapalıyken davranış bugünkü gibidir. */
export const SEFER_KALIBRASYON_BAYRAGI = 'SK_SEFER_KALIBRASYON_ENABLED';

const EN_UST_BASAMAK = Math.max(...KALIBRASYON_BASAMAKLARI.map(k => k.basamak));

export const kalibrasyonOdemeAnahtari = (userId: string, hedefBasamak: number): string =>
  `sefer-kalibrasyon:${userId}:${hedefBasamak}`;

export interface KalibrasyonPenceresi {
  readonly hedefBasamak: number;
  /** Pencerede atılan temiz LFA zinciri (`playCount − taban`, ≥ 0). */
  readonly atilan: number;
  readonly hedef: number;
}

export interface KalibrasyonDurumu {
  readonly basamak: number;
  readonly pencere: KalibrasyonPenceresi | null;
}

export const kalibrasyonAcikMi = (userId: string): Promise<boolean> =>
  skModulAcikMi(userId, SEFER_KALIBRASYON_BAYRAGI);

/** Temiz LFA zinciri — ALL_TIME `playCount` (lfa.socket bayraksız dal → leaderboard.handler). */
async function lfaZinciri(userId: string): Promise<number> {
  const satir = await prisma.lfaLeaderboard.findUnique({
    where: {
      userId_periodType_periodStart: { userId, periodType: 'ALL_TIME', periodStart: getStartsOfAllTime() },
    },
    select: { playCount: true },
  });
  return satir?.playCount ?? 0;
}

/**
 * Oyuncunun merdiveni. Açık pencerenin hedefi dolduysa basamak BURADA mühürlenir
 * (okuma anı; ayrı bir iş kuyruğu yok). Mühür koşullu yazımdır: yarışan iki okuma
 * aynı basamağı iki kez yazamaz, basamak düşemez.
 */
export async function kalibrasyonOku(userId: string): Promise<KalibrasyonDurumu> {
  const satir = await prisma.seferKalibrasyon.findUnique({ where: { userId } });
  if (!satir) return { basamak: 0, pencere: null };
  if (satir.hedefBasamak === null || satir.taban === null) {
    return { basamak: satir.basamak, pencere: null };
  }

  const hedefBasamak = satir.hedefBasamak;
  const hedef = kalibrasyonBasamagiBilgisi(hedefBasamak).zincirHedefi;
  const atilan = Math.max(0, (await lfaZinciri(userId)) - satir.taban);
  if (!kalibrasyonTamamMi(atilan, hedefBasamak)) {
    return { basamak: satir.basamak, pencere: { hedefBasamak, atilan, hedef } };
  }

  const muhur = await prisma.seferKalibrasyon.updateMany({
    where: { userId, hedefBasamak, basamak: { lt: hedefBasamak } },
    data: { basamak: hedefBasamak, hedefBasamak: null, taban: null },
  });
  if (muhur.count > 0) logger.info('sefer.kalibrasyon.muhurlendi', { userId, basamak: hedefBasamak, atilan });
  const son = await prisma.seferKalibrasyon.findUniqueOrThrow({ where: { userId }, select: { basamak: true } });
  return { basamak: son.basamak, pencere: null };
}

export interface KalibrasyonYatirSonucu {
  readonly hedefBasamak: number;
  readonly bedelP1x: number;
  readonly durum: KalibrasyonDurumu;
}

/** POST /sefer/kalibrasyon — sıradaki basamağın penceresini açar, bedeli düşer. */
export async function kalibrasyonYatir(userId: string): Promise<KalibrasyonYatirSonucu> {
  if (!(await kalibrasyonAcikMi(userId))) {
    throw new HttpError(404, 'Not found', undefined, 'SEFER_KALIBRASYON_KAPALI');
  }
  // Önce dolmuş pencere mühürlensin: hedef her zaman güncel `basamak + 1`.
  const once = await kalibrasyonOku(userId);
  if (once.pencere) {
    throw new HttpError(409, 'A calibration window is already open', undefined, 'SEFER_KALIBRASYON_PENCERE_ACIK');
  }
  if (once.basamak >= EN_UST_BASAMAK) {
    throw new HttpError(409, 'Calibration is at its top rung', undefined, 'SEFER_KALIBRASYON_TAVAN');
  }

  const hedefBasamak = once.basamak + 1;
  const bedelP1x = kalibrasyonBasamagiBilgisi(hedefBasamak).bedelP1x;
  const taban = await lfaZinciri(userId);

  await prisma.$transaction(async tx => {
    await tx.seferKalibrasyon.createMany({ data: [{ userId }], skipDuplicates: true });
    // Pencereyi AÇAN koşullu yazım — işlemin ilk yazısı; yarışın kaybedeni burada düşer.
    const ac = await tx.seferKalibrasyon.updateMany({
      where: { userId, basamak: once.basamak, hedefBasamak: null },
      data: { hedefBasamak, taban, yatirildiAt: new Date() },
    });
    if (ac.count !== 1) {
      throw new HttpError(409, 'A calibration window is already open', undefined, 'SEFER_KALIBRASYON_PENCERE_ACIK');
    }
    await applyMutationTx(tx, {
      userId,
      kind: 'SEFER_KALIBRASYON',
      source: 'GAMEPLAY',
      deltaP1x: -bedelP1x,
      idempotencyKey: kalibrasyonOdemeAnahtari(userId, hedefBasamak),
      refId: userId,
      description: `Sefer calibration rung ${hedefBasamak}`,
    });
  });

  logger.info('sefer.kalibrasyon.yatirildi', { userId, hedefBasamak, bedelP1x, taban });
  return { hedefBasamak, bedelP1x, durum: await kalibrasyonOku(userId) };
}
