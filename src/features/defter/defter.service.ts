/**
 * WHAT REMAINS — SIFIRLANMAYAN DEFTER SERVİSİ
 * ==========================================================================
 * Katalog içeriği taşır (`defter.katalogu.ts`), bu dosya yalnız OKUR ve ÖDER.
 *
 * ═══ ÜÇ KURAL ════════════════════════════════════════════════════════════
 * 1. **DEFTER KENDİ SAYACINI TUTMAZ.** Sayılar zaten canlı iki kaynaktan
 *    gelir: `UserMissionProgress` (zincir/nöbet toplamları) ve `UserRecord`
 *    (monotonik yüksek-su işaretleri). İkinci bir sayaç yazsaydık iki gerçek
 *    doğardı ve biri sessizce ayrışırdı ([[feedback_ikiz_ekran]]).
 *
 * 2. **ÖDENEN BASAMAĞIN İZİ EKONOMİNİN KENDİ DEFTERİDİR.** Yeni tablo YOK,
 *    migration YOK: `EconomyMutation.idempotencyKey @unique` zaten atomik
 *    sahiplenme yapıyor (`createMany({ skipDuplicates })` → `ON CONFLICT DO
 *    NOTHING`). Aynı basamağı iki cihazdan aynı anda istemek ikinci isteği
 *    `replayed` yapar — çift ödeme İMKÂNSIZ. "Alınan basamak bir daha
 *    sıfırlanmaz" cümlesini taşıyan şey bu benzersizlik kısıtıdır.
 *
 * 3. **LFA'YA DOKUNMAZ.** Bu dosya combo/drop/tier/sıralama/quantum/pasif
 *    OKUMAZ bile yazmaz. Defter LFA'nın ETRAFINA kurulur.
 *
 * ⚠ MİSAFİR AYRIMI: sayaç İLERLER, para ÖDENMEZ — `mission.progress
 *   .service.ts`in aynı doktrini. Ama burada kural İKİ YERDE de görünür:
 *   okuma ucu `odulUygun:false` ile ÖNCEDEN SÖYLER, claim ucu 403 ile
 *   durdurur. Emek harcandıktan SONRA söylemek, hiç söylememenin pahalı
 *   biçimidir (`account-link.guard.ts` → `isRewardEligibleUser` künyesi).
 */

import prisma from '../../core/config/db';
import logger from '../../core/config/logger';
import { HttpError } from '../../core/types/error';
import { applyMutationTx } from '../memoryCore/economy.service';
import { assertLinkedAccount, isRewardEligibleUser } from '../user/account-link.guard';
import { rekorlariOku } from '../user/user-record.service';
import {
  DEFTER_ANAHTAR_ONEKI,
  DEFTER_BASAMAKLARI,
  DEFTER_SAYACLARI,
  DefterBasamak,
  DefterSayacKodu,
  basamakBul,
  basamakUlasildi,
  odemeAnahtari,
} from './defter.katalogu';

export interface DefterSayacDurumu {
  kod: DefterSayacKodu;
  /** Ham değer — `PEAK_COMBO` 51 milyarı aşabildiği için dize. */
  deger: string;
  tur: string;
}

export interface DefterBasamakDurumu {
  kod: string;
  esik: number;
  /** Bu basamağın sayacındaki güncel değer (tavanlanmamış ham sayı). */
  ilerleme: number;
  ulasildi: boolean;
  toplandi: boolean;
  odulGold: number;
}

export interface DefterOkuma {
  sayaclar: DefterSayacDurumu[];
  basamaklar: DefterBasamakDurumu[];
  /** Misafir/doğrulanmamış hesap: basamak görünür ama ÖDENMEZ — önceden söylenir. */
  odulUygun: boolean;
  sunucuZamani: string;
}

export interface DefterToplamaSonucu {
  toplandi: boolean;
  /** Aynı basamak daha önce alınmış — para İKİNCİ KEZ ÖDENMEDİ. */
  tekrar: boolean;
  basamakKodu: string;
  odulGold: number;
}

/** Ömür sayaçlarının ham hâli — tek okuma noktası. */
async function sayaclariTopla(userId: string): Promise<Record<DefterSayacKodu, number>> {
  const [ilerleme, rekorlar] = await Promise.all([
    prisma.userMissionProgress.findUnique({
      where: { userId },
      select: { totalExecutions: true, longestChainCount: true, longestStreak: true },
    }),
    rekorlariOku(userId),
  ]);

  // 🔴 SATIR YOKSA SIFIR — ama "sıfır" ile "bilinmiyor" AYNI ŞEY DEĞİL:
  // hiç oynamamış oyuncunun satırı yoktur ve bu gerçekten sıfırdır
  // (`recordActivity` ilk zincirde satırı upsert eder). Boş durumu ZeroLaw
  // kelimesiyle söylemek EKRANIN işidir, servisin değil.
  const peakCombo = Number.parseInt(rekorlar['lfa.peakCombo'] ?? '0', 10);

  return {
    CHAINS: ilerleme?.totalExecutions ?? 0,
    DEEPEST_CHAIN: ilerleme?.longestChainCount ?? 0,
    LONGEST_WATCH: ilerleme?.longestStreak ?? 0,
    PEAK_COMBO: Number.isFinite(peakCombo) ? peakCombo : 0,
  };
}

/** Bu kullanıcının ALDIĞI basamakların kodları — ekonominin kendi defterinden. */
async function alinanBasamaklar(userId: string): Promise<Set<string>> {
  const satirlar = await prisma.economyMutation.findMany({
    where: { userId, idempotencyKey: { startsWith: `${DEFTER_ANAHTAR_ONEKI}:` } },
    select: { idempotencyKey: true },
  });
  const kumeler = new Set<string>();
  for (const s of satirlar) {
    // `defter:<userId>:<basamakKodu>` — son parça basamak kodudur.
    const parcalar = s.idempotencyKey.split(':');
    const kod = parcalar[parcalar.length - 1];
    if (kod) kumeler.add(kod);
  }
  return kumeler;
}

export async function defteriOku(userId: string): Promise<DefterOkuma> {
  const [sayaclar, alinan, odulUygun] = await Promise.all([
    sayaclariTopla(userId),
    alinanBasamaklar(userId),
    isRewardEligibleUser(userId),
  ]);

  return {
    sayaclar: DEFTER_SAYACLARI.map(s => ({
      kod: s.kod,
      deger: String(sayaclar[s.kod] ?? 0),
      tur: s.tur,
    })),
    basamaklar: DEFTER_BASAMAKLARI.map(b => ({
      kod: b.kod,
      esik: b.esik,
      ilerleme: sayaclar[b.sayac] ?? 0,
      ulasildi: basamakUlasildi(b, sayaclar[b.sayac] ?? 0),
      toplandi: alinan.has(b.kod),
      odulGold: b.odulGold,
    })),
    odulUygun,
    sunucuZamani: new Date().toISOString(),
  };
}

/**
 * Basamağı topla. Eşik SUNUCUDA doğrulanır — istemci bir sayı gönderemez.
 *
 * Sıra ŞARTI YOK: basamaklar birbirinden bağımsızdır. 1.000'i geçmiş ama
 * 50'yi hiç almamış bir oyuncu 50'yi de alır — kazanılmış bir hak, sonra
 * kazanılan bir hak yüzünden kaybolmaz.
 */
export async function basamakTopla(
  userId: string,
  basamakKodu: string,
): Promise<DefterToplamaSonucu> {
  const basamak: DefterBasamak | undefined = basamakBul(basamakKodu);
  if (!basamak) throw new HttpError(404, 'Rung not found', undefined, 'DEFTER_RUNG_UNKNOWN');

  // Misafir/doğrulanmamış hesap: 403 + ACCOUNT_LINK_REQUIRED (tek predikat).
  await assertLinkedAccount(userId);

  const sayaclar = await sayaclariTopla(userId);
  const deger = sayaclar[basamak.sayac] ?? 0;
  if (!basamakUlasildi(basamak, deger)) {
    throw new HttpError(400, 'Rung not reached yet', undefined, 'DEFTER_RUNG_NOT_REACHED');
  }

  // 🔴 P1X ASLA: `deltaP1x` HİÇ geçilmez (0 bile değil — alan yoktur).
  // Ödül yalnız Gold; item listesi katalogda boştur ve buraya taşınmaz.
  const { mutationId, replayed } = await prisma.$transaction(async tx =>
    applyMutationTx(tx, {
      userId,
      kind: 'GENERIC_REWARD',
      source: 'GAMEPLAY',
      deltaGold: basamak.odulGold,
      idempotencyKey: odemeAnahtari(userId, basamak.kod),
      description: `WHAT REMAINS rung ${basamak.kod} (${basamak.adEn})`,
    }),
  );

  if (replayed) {
    logger.info('defter.rung.replayed', { userId, rung: basamak.kod, mutationId });
    return { toplandi: false, tekrar: true, basamakKodu: basamak.kod, odulGold: basamak.odulGold };
  }

  logger.info('defter.rung.claimed', {
    userId,
    rung: basamak.kod,
    gold: basamak.odulGold,
    mutationId,
  });
  return { toplandi: true, tekrar: false, basamakKodu: basamak.kod, odulGold: basamak.odulGold };
}
