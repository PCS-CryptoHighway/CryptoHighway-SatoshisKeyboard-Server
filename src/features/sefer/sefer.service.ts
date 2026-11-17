/**
 * SEFER (THE OUTBOUND) — kalıcılık ve para yolu.
 *
 * ═══ NİYE VAR ═══════════════════════════════════════════════════════════════
 * Saf kural (`sefer.hesap.ts`) ve içerik (`sefer.icerik.ts`) 48b44e5'te inmişti
 * ve HİÇBİR YERDEN ÇAĞRILMIYORDU: rota yok, tablo yok, equip kilidi yok.
 * Yani hat yazılmıştı ve oyuncu tek bir parçasını bile yollayamıyordu.
 *
 * ═══ ÜÇ YASA ════════════════════════════════════════════════════════════════
 * ① FERAGAT GERÇEK — seferdeki parça KUŞANILAMAZ. Kilit bir kontrol değil,
 *    `Sefer.acikAnahtar` üstündeki `@unique`tir; equip yolu da ayrıca reddeder.
 *    Feragat gerçek değilse "oynanmayan varlık" cümlesi yalandır.
 * ② SÖZ DEĞİŞMEZ — kırılım GÖNDERİM anında yazılır ve toplarken YENİDEN
 *    HESAPLANMAZ. Oyuncu gönderirken hangi sayıyı gördüyse onu alır; seri
 *    kırılsa, sıralama düşse bile. Sonradan hesaplanan bir getiri, verilen
 *    sözün geri alınabilmesidir.
 * ③ ERKEN TOPLAMA YOK — `donus` geçmeden toplanamaz ve `donus` ASLA
 *    uzatılmaz/kısaltılmaz. Kısaltan bir ürün de YOKTUR: bu dosyada Gold ya
 *    da nakit alan hiçbir dal yoktur (`sayaciIlerletirMi` yalnız ZINCIR).
 *
 * ═══ ÖDEME ══════════════════════════════════════════════════════════════════
 * P1X `applyMutationTx` üstünden, idempotent anahtarla. Aynı sefer iki kez
 * ödenemez — anahtar seferin kimliğidir.
 */
import type { Prisma } from '@prisma/client';

import prisma from '../../core/config/db';
import { HttpError } from '../../core/types/error';
import logger from '../../core/config/logger';
import { applyMutationTx } from '../memoryCore/economy.service';
import { lfaSira } from '../leaderboard/leaderboard.service';
import { skModulAcikMi } from '../sk/sk.service';

import { kalibrasyonAcikMi, kalibrasyonOku, type KalibrasyonDurumu } from './sefer.kalibrasyon';

import {
  SEFER_TAVAN_SAAT,
  donusZamani,
  pencereAcikMi,
  seferEUygunMu,
  seferGetirisi,
  seferNesneRedi,
  slotSayisi,
  temelSaatlik,
  type SeferKirilimi,
} from './sefer.hesap';
import { SEFER_METINLERI } from './sefer.icerik';

/** Ödeme anahtarı — seferin kimliği. Aynı sefer iki kez ödenemez. */
export const seferOdemeAnahtari = (seferId: string): string => `sefer:${seferId}`;

// ─── Oyuncunun canlı girdileri ───────────────────────────────────────────────

/**
 * KARAR 127 (Blok 419) — sıralama girdisinin bayrağı. KAPALI doğar; kapalıyken
 * `enIyiSiralama` bugünkü gibi `null` kalır (Slot 2 kapalı, SIRALAMA ×1,00).
 */
export const SEFER_SIRALAMA_BAYRAGI = 'SK_SEFER_SIRALAMA_ENABLED';

/** Günün UTC başlangıcı — `simdi`nin içinde olduğu AÇIK günlük dönem. */
function gunBasiUtc(simdi: Date): Date {
  return new Date(Date.UTC(simdi.getUTCFullYear(), simdi.getUTCMonth(), simdi.getUTCDate()));
}

/**
 * Oyuncunun EN İYİ günlük sırası (KARAR 127; `OLCUM-418-SEFER-SLOT2-2026-10-23.md` §2).
 *
 * Yeni sayaç İCAT EDİLMEZ: kapanmış dönemin satırı `LfaLeaderboard`ta kalır, sırayı
 * listeyle aynı anahtarla `lfaSira` verir (bot hariç). Sayılan dönem üç şartı birden taşır:
 *   · GÜNLÜK — söz «günlük tablo» der; haftalık/aylık bu yuvayı açmaz.
 *   · KAPANMIŞ — açık dönemin sırası bir söylentidir, kayıt değil.
 *   · DAĞITIMI COMPLETED — «bir kez ödediğinde» yalnız dağıtım tamamlandıysa doğrudur
 *     (`getLfaSealedRanks` ile aynı mühür kuralı).
 * `lfaSira` `null` dönerse (bot kalkanı okunamadı) o dönem SAYILMAZ: uydurma sıra yok.
 * ⚠ Ödül misafiri de dışlar, `lfaSira` dışlamaz → sıra en çok birkaç basamak KÖTÜ
 *   sayılabilir, asla vaatten iyi değil (test R7).
 */
export async function enIyiGunlukSira(userId: string, simdi = new Date()): Promise<number | null> {
  const satirlar = await prisma.lfaLeaderboard.findMany({
    where: { userId, periodType: 'DAILY', periodStart: { lt: gunBasiUtc(simdi) } },
    select: { periodStart: true },
  });
  if (satirlar.length === 0) return null;

  const defter = await prisma.leaderboardRewardDistribution.findMany({
    where: { leaderboardId: 'lfa', periodType: 'DAILY', periodStart: { in: satirlar.map(s => s.periodStart) } },
    select: { periodStart: true, status: true },
  });
  const muhurlu = new Set(
    defter.filter(d => d.status.startsWith('COMPLETED')).map(d => d.periodStart.getTime()),
  );

  let enIyi: number | null = null;
  for (const s of satirlar) {
    if (!muhurlu.has(s.periodStart.getTime())) continue;
    const sira = await lfaSira(userId, 'DAILY', s.periodStart);
    if (!sira) continue;
    if (enIyi === null || sira.rank < enIyi) enIyi = sira.rank;
  }
  return enIyi;
}

interface OyuncuDurumu {
  readonly seriGun: number;
  readonly enIyiSiralama: number | null;
  readonly kalibrasyonBasamagi: number;
}

/**
 * Oyuncunun sefer girdilerini CANLI kolonlardan okur. Hiçbiri bu hat için
 * doğmuş yeni bir sayaç değildir — üçü de zaten yazılan alanlardır.
 *
 * `kalibrasyonBasamagi` (KARAR 128 · Blok 421) `SK_SEFER_KALIBRASYON_ENABLED`
 *   açıksa merdivenin MÜHÜRLÜ basamağıdır (`kalibrasyonOku`); kapalıysa bugünkü
 *   0. Basamağı ilerleten tek şey ZİNCİRDİR (`sayaciIlerletirMi`): pencere
 *   ilerlemesi `playCount − taban`, yalnız temiz LFA koşusu yazar. Basamak
 *   burada uydurulmaz — taban oranı şişirip hak edilmemiş bir sayı ödemesin.
 * `enIyiSiralama` (KARAR 127) bayrak açıksa `enIyiGunlukSira`dan gelir; aynı değer
 *   yuvayı (`slotSayisi`) ve çarpanı (`seferGetirisi`) besler. Bayrak kapalıysa `null`.
 */
async function oyuncuDurumu(userId: string, simdi = new Date()): Promise<OyuncuDurumu> {
  const ilerleme = await prisma.userMissionProgress.findUnique({
    where: { userId },
    select: { currentStreak: true },
  });
  const siralamaAcik = await skModulAcikMi(userId, SEFER_SIRALAMA_BAYRAGI);
  return {
    seriGun: ilerleme?.currentStreak ?? 0,
    enIyiSiralama: siralamaAcik ? await enIyiGunlukSira(userId, simdi) : null,
    // KARAR 128 (Blok 421): bayrak açıksa merdivenin mühürlü basamağı; kapalıysa bugünkü 0.
    kalibrasyonBasamagi: (await kalibrasyonAcikMi(userId)) ? (await kalibrasyonOku(userId)).basamak : 0,
  };
}

// ─── GÖNDER ──────────────────────────────────────────────────────────────────

export interface SeferGonderSonucu {
  readonly seferId: string;
  readonly donus: Date;
  readonly kirilim: SeferKirilimi;
}

export async function seferGonder(
  userId: string,
  userItemId: string,
  saat: number,
): Promise<SeferGonderSonucu> {
  if (!Number.isInteger(saat) || saat <= 0 || saat > SEFER_TAVAN_SAAT) {
    throw new HttpError(422, `saat must be between 1 and ${SEFER_TAVAN_SAAT}`, undefined, 'SEFER_SAAT');
  }

  const durum = await oyuncuDurumu(userId);

  // Pencere seri gününe göre açılır — kapalı pencere SESSİZCE kabul edilmez.
  if (!pencereAcikMi(saat, durum.seriGun)) {
    throw new HttpError(422, 'This window is not open at your streak day', undefined, 'SEFER_PENCERE_KAPALI');
  }

  const parca = await prisma.userItem.findFirst({
    where: { id: userItemId, userId },
    select: { id: true, level: true, acquisition: true, item: { select: { itemCode: true, consumable: true, gameId: true } } },
  });
  if (!parca) {
    throw new HttpError(404, 'Item not found', undefined, 'SEFER_ITEM_YOK');
  }

  // 🔴 YOL YALNIZ KAZANILMIŞI ALIR. Satın alınmış parça sefere ÇIKMAZ:
  //    ekonomik getiri gerçek parayla alınabilir olurdu (pay-to-win).
  if (!seferEUygunMu(parca.acquisition)) {
    throw new HttpError(422, 'The road takes only what you won', undefined, 'SEFER_KAZANILMAMIS');
  }

  // 🔴 YOL YALNIZ TEÇHİZAT ALIR (KARAR 125). Tüketilen eşya (GOLD · scroll) kuşanılmaz → feragati yok,
  //    seferdeyken harcanabilir. Üstelik GOLD bakiyesi tek satırdır ve tek kazanılmış birim izi bütün yığına
  //    yayar: satın alınmış GOLD kazanılmışın arkasına saklanırdı. Oran · formül · bakiye değişmez.
  const nesneRedi = seferNesneRedi(parca.item);
  if (nesneRedi === 'SEFER_TUKETILIR') {
    throw new HttpError(422, SEFER_METINLERI.tuketilirRetEn, undefined, 'SEFER_TUKETILIR');
  }
  if (nesneRedi === 'SEFER_TECHIZAT_DEGIL') {
    throw new HttpError(422, SEFER_METINLERI.techizatDegilRetEn, undefined, 'SEFER_TECHIZAT_DEGIL');
  }

  const acikSayisi = await prisma.sefer.count({ where: { userId, claimedAt: null } });
  const tavan = slotSayisi(durum);
  if (acikSayisi >= tavan) {
    throw new HttpError(422, 'No open slot', undefined, 'SEFER_SLOT_YOK');
  }

  // Kuşanılmış parça sefere çıkamaz — feragat ÖNCE yapılır.
  const kusanik = await prisma.userItemEquipment.findFirst({ where: { userItemId } });
  if (kusanik) {
    throw new HttpError(422, 'Unequip it first', undefined, 'SEFER_KUSANIK');
  }

  const kirilim = seferGetirisi({
    saat,
    itemLevel: parca.level,
    siralama: durum.enIyiSiralama,
    seriGun: durum.seriGun,
    kalibrasyonBasamagi: durum.kalibrasyonBasamagi,
  });

  const baslangic = new Date();
  try {
    const sefer = await prisma.sefer.create({
      data: {
        userId,
        userItemId,
        saat,
        baslangic,
        donus: donusZamani(baslangic, saat),
        kalibrasyonBasamagi: durum.kalibrasyonBasamagi,
        kirilim: kirilim as unknown as Prisma.InputJsonValue,
        // 🔴 YAPISAL KİLİT: açıkken anahtar = parça kimliği (`@unique`).
        acikAnahtar: userItemId,
      },
      select: { id: true, donus: true },
    });
    logger.info('sefer.gonderildi', { userId, userItemId, saat, seferId: sefer.id });
    return { seferId: sefer.id, donus: sefer.donus, kirilim };
  } catch (e) {
    // Unique ihlali = parça ZATEN seferde. Yarış da bu dalda kapanır.
    if ((e as { code?: string }).code === 'P2002') {
      throw new HttpError(409, 'Already out on the road', undefined, 'SEFER_ZATEN_ACIK');
    }
    throw e;
  }
}

// ─── DURUM ───────────────────────────────────────────────────────────────────

export interface SeferSatiri {
  readonly id: string;
  readonly userItemId: string;
  readonly saat: number;
  readonly baslangic: Date;
  readonly donus: Date;
  readonly dondu: boolean;
  readonly kirilim: SeferKirilimi;
}

export interface SeferDurumu {
  readonly acik: SeferSatiri[];
  readonly slotTavani: number;
  readonly seriGun: number;
  readonly kalibrasyonBasamagi: number;
  readonly temelSaatlikP1x: number;
  /** KARAR 128 — yalnız bayrak açıkken gövdede; kapalıyken alan YOKTUR (bugünkü gövde). */
  readonly kalibrasyon?: KalibrasyonDurumu;
}

export async function seferDurumu(userId: string, simdi = new Date()): Promise<SeferDurumu> {
  const durum = await oyuncuDurumu(userId, simdi);
  const satirlar = await prisma.sefer.findMany({
    where: { userId, claimedAt: null },
    orderBy: { donus: 'asc' },
  });
  return {
    acik: satirlar.map((s: (typeof satirlar)[number]) => ({
      id: s.id,
      userItemId: s.userItemId,
      saat: s.saat,
      baslangic: s.baslangic,
      donus: s.donus,
      dondu: simdi.getTime() >= s.donus.getTime(),
      kirilim: s.kirilim as unknown as SeferKirilimi,
    })),
    slotTavani: slotSayisi(durum),
    seriGun: durum.seriGun,
    kalibrasyonBasamagi: durum.kalibrasyonBasamagi,
    temelSaatlikP1x: temelSaatlik(durum.kalibrasyonBasamagi),
    ...((await kalibrasyonAcikMi(userId)) ? { kalibrasyon: await kalibrasyonOku(userId) } : {}),
  };
}

// ─── TOPLA ───────────────────────────────────────────────────────────────────

export interface SeferToplamaSonucu {
  readonly seferId: string;
  readonly toplandi: boolean;
  readonly tekrar: boolean;
  readonly odenenP1x: number;
}

export async function seferTopla(
  userId: string,
  seferId: string,
  simdi = new Date(),
): Promise<SeferToplamaSonucu> {
  const sefer = await prisma.sefer.findFirst({ where: { id: seferId, userId } });
  if (!sefer) throw new HttpError(404, 'Outbound not found', undefined, 'SEFER_YOK');

  if (sefer.claimedAt) {
    return { seferId, toplandi: false, tekrar: true, odenenP1x: 0 };
  }
  if (simdi.getTime() < sefer.donus.getTime()) {
    // ERKEN TOPLAMA YOK ve kısaltan bir ürün de yok.
    throw new HttpError(422, 'Not back yet', undefined, 'SEFER_DONMEDI');
  }

  // 🔴 SÖZ DEĞİŞMEZ: kırılım gönderim anında yazıldı, burada YENİDEN
  //    HESAPLANMAZ. Seri kırılmış olsa bile ödenen sayı odur.
  const kirilim = sefer.kirilim as unknown as SeferKirilimi;

  const sonuc = await prisma.$transaction(async (tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0]) => {
    // 🔴 FERAGAT GERÇEK OLMALI (KARAR 126 b): parça oyuncuda değilse ya da adedi < 1 ise ÖDEME YOK. Sefer kapanır,
    //    slot boşalır; oran ve kırılım değişmez. Geçitler seferdeki satırı zaten reddeder — bu, görmedikleri bir
    //    yolun (sistem iadesi, 126 öncesi açılmış sefer) ikinci kemeridir.
    const parcaYerinde = await tx.userItem.count({ where: { id: sefer.userItemId, userId, quantity: { gte: 1 } } });
    if (parcaYerinde === 0) {
      await tx.sefer.updateMany({
        where: { id: seferId, claimedAt: null },
        data: { claimedAt: simdi, acikAnahtar: null },
      });
      return { replayed: false, odenmedi: true };
    }

    const { replayed } = await applyMutationTx(tx, {
      userId,
      kind: 'GENERIC_REWARD',
      source: 'GAMEPLAY',
      deltaP1x: kirilim.toplamP1x,
      idempotencyKey: seferOdemeAnahtari(seferId),
      description: `SEFER ${sefer.saat}h · ${kirilim.kademe}`,
      refId: seferId,
    });

    // Kapanış: `acikAnahtar` NULL'a düşer → parça yeniden kuşanılabilir.
    await tx.sefer.updateMany({
      where: { id: seferId, claimedAt: null },
      data: { claimedAt: simdi, acikAnahtar: null },
    });

    return { replayed, odenmedi: false };
  });

  if (sonuc.odenmedi) {
    logger.warn('sefer.parca_yok', { userId, seferId, userItemId: sefer.userItemId });
    return { seferId, toplandi: false, tekrar: false, odenenP1x: 0 };
  }

  logger.info('sefer.toplandi', {
    userId,
    seferId,
    p1x: kirilim.toplamP1x,
    tekrar: sonuc.replayed,
  });
  return {
    seferId,
    toplandi: !sonuc.replayed,
    tekrar: sonuc.replayed,
    odenenP1x: kirilim.toplamP1x,
  };
}

/**
 * EQUIP KİLİDİ — seferdeki parça kuşanılamaz.
 *
 * Kuşanma yolundan çağrılır. `false` dönerse equip reddedilir. Bu, `@unique`
 * kilidinin İKİNCİ yarısıdır: indeks iki seferi engeller, bu da seferdeki
 * parçanın sahaya geri dönmesini. İkisi olmadan "feragat" bir söz olur.
 */
/**
 * YOLDAKİ PARÇA OYUNDAN ÇIKAMAZ (KARAR 126 b; Blok 410b) — adedi azaltan her geçit çağırır: transfer (hediye ·
 * takas · pazar teslimi), SK hediye, ilan rezervasyonu (pazar + eski vitrin), yakma/feda, tüketim. Equip kilidi
 * tek başına feragat değildi: seferdeki teçhizat başka oyuncuya geçiyor ve dönüşte yine ödeniyordu (ölçüm 411 S1).
 * `db` çağıranın işlemidir — kontrol ile düşüm aynı işlemde kalır.
 */
export async function seferAcikKapisi(
  db: Pick<Prisma.TransactionClient, 'sefer'>,
  userItemId: string,
): Promise<void> {
  const n = await db.sefer.count({ where: { userItemId, claimedAt: null } });
  if (n > 0) throw new HttpError(422, 'Already out on the road', undefined, 'SEFER_ACIK');
}

export async function seferdeMi(userItemId: string): Promise<boolean> {
  const n = await prisma.sefer.count({ where: { userItemId, claimedAt: null } });
  return n > 0;
}
