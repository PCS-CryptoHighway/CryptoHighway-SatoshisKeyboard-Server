/**
 * THE TALLY — ÇETELE KATALOĞU (sunucu tarafı tek kaynak)
 * ==========================================================================
 * iOS aynası: `ContentPacks/toplama-hatti/toplama-hatti-icerik.json`.
 * Bu dosya o bildirimin sunucu yarısıdır ve SAYILARI TAŞIR; servis yalnız
 * okur ve uygular.
 *
 * ═══ ÜÇ KURAL ════════════════════════════════════════════════════════════
 * 1. **ÇETELE KENDİ SAYACINI TUTMAZ.** Dört ailenin dördü de ZATEN canlı
 *    alanlardan türer: `UserMissionProgress.longestChainCount` ·
 *    `UserItem.gildedAt` · `UserItem.acquisition` · kimlik setleri. İkinci
 *    bir sayaç yazsaydık iki gerçek doğardı ([[feedback_ikiz_ekran]]).
 *
 * 2. **YENİ TABLO YOK, MIGRATION YOK.** İz `EconomyMutation.idempotencyKey
 *    @unique` ile tutulur — `defter` hattının 2026-09-10'da kurduğu kanon.
 *    Bu, bir kolaylık değil bir ZORUNLULUK: `userItem.delete` üç yoldan
 *    çağrılıyor (exchange · item.service · refinement burnItem) ve satır yok
 *    olunca "bir zamanlar kazanılmıştı" izi de yok oluyor. Çeteleye yazılan
 *    vuruş ASLA düşmemeli; düşmemesini sağlayan şey bu benzersiz anahtardır.
 *
 * 3. **LFA'YA DOKUNMAZ.** combo/drop/tier/sıralama/quantum/pasif okunmaz,
 *    yazılmaz. Çetele LFA'nın ETRAFINA kurulur.
 *
 * ═══ 🔴 NİŞAN BİR ITEM DEĞİLDİR ══════════════════════════════════════════
 * `lfa.drop.ts → ensureTradePairForItem` HER Item için bir GOLD çifti açar.
 * Nişanı Item olarak verseydik, Terminal'de Gold'la satın alınabilirdi ve
 * "kanıt satılamaz" sınırı SESSİZCE çökerdi. Nişan bir kayıttır; parası,
 * SKU'su, jetonu, hızlandırıcısı YOKTUR.
 */

/** Vuruş ailesi — dördü de kazanımdır, hiçbiri satın alınamaz. */
export type TallyFamily = 'chain' | 'gild' | 'relic' | 'line';

/**
 * `EconomyMutation.idempotencyKey` öneki — `defter:` ile ÇAKIŞMAZ.
 *
 * ⚠ AYRACI KENDİ TAŞIR. Eskiden `'tally'` idi ve iki nokta her çağrı yerinde
 * elle ekleniyordu; üç yerden biri unutsa anahtar ailesi sessizce ikiye
 * ayrılır ve `startsWith` filtresi yarısını kaçırırdı. Bir ön ek, nereye
 * kadar uzandığını kendisi bilmelidir.
 */
export const TALLY_ANAHTAR_ONEKI = 'tally:';

/**
 * ZİNCİR EŞİKLERİ — olay değil EŞİK konudur. Aynı Omegatsu iki kez sayılamaz
 * çünkü bir eşik bir kez geçilir. Liste istemcinin başarım eşikleriyle
 * (AchievementsViewModel: 1 · 10 · 100 · 500 · 1000) BİREBİRDİR.
 */
export const ZINCIR_BASAMAKLARI: ReadonlyArray<{ esik: number; vurus: number }> = [
  { esik: 1, vurus: 10 },
  { esik: 10, vurus: 20 },
  { esik: 100, vurus: 40 },
  { esik: 500, vurus: 60 },
  { esik: 1000, vurus: 80 },
];

/** Yaldızlanan her kimlik parçası. Yaldız SATIN ALINAMAZ — kullanımla gelir. */
export const YALDIZ_VURUSU = 30;

/** İlk kez KAZANILAN her relic (EARNED_*). Satın alınan kopya yazmaz. */
export const RELIC_VURUSU = 10;

/** Beş parçası da KAZANILMIŞ her hat. Satın alınarak tamamlanan hat yazmaz. */
export const HAT_VURUSU = 50;

/** Kimlik parçası önekleri — `identity-mastery.service.ts` ile aynı küme. */
export const KIMLIK_ONEKLERI = ['BUSHIDO_', 'TEMPEST_', 'TETSU_'] as const;

/**
 * SEKİZ DÜĞÜM. Tavan 1000'dir ve KAPANMAZ: süre şartı yok, "son şans" yok.
 * Ulaşılabilir toplam 1190 — yani son düğüm tek bir yoldan değil, birden
 * çok yoldan gelinebilir (bir eksende son olmak öteki eksende ilk olmayı
 * engellemez).
 */
export const DUGUMLER: ReadonlyArray<{ dugum: number; esik: number; sigilId: string }> = [
  { dugum: 1, esik: 10, sigilId: 'one-stroke' },
  { dugum: 2, esik: 30, sigilId: 'the-gate' },
  { dugum: 3, esik: 60, sigilId: 'gilt-stroke' },
  { dugum: 4, esik: 100, sigilId: 'the-shelf' },
  { dugum: 5, esik: 200, sigilId: 'the-count' },
  { dugum: 6, esik: 350, sigilId: 'the-patient-hand' },
  { dugum: 7, esik: 600, sigilId: 'the-long-wall' },
  { dugum: 8, esik: 1000, sigilId: 'full-tally' },
];

export const TAVAN = 1000;

/** Vuruş izinin anahtarı — KONU başına BİR satır (eşik · itemCode · hat). */
export function vurusAnahtari(userId: string, aile: TallyFamily, konu: string): string {
  return `${TALLY_ANAHTAR_ONEKI}${userId}:${aile}:${konu}`;
}

/** Çekilen nişanın anahtarı — çekim idempotent, çekilen nişan geri alınmaz. */
export function nisanAnahtari(userId: string, dugum: number): string {
  return `sigil:${userId}:${dugum}`;
}

/** Kapalı küme sorgusu — katalogda olmayan bir düğüm çekilemez. */
export function dugumBul(dugum: number) {
  return DUGUMLER.find(d => d.dugum === dugum);
}

/** Bir aile+konu çiftinin vuruş değeri. Bilinmeyen aile 0 döner (uydurma yok). */
export function vurusDegeri(aile: TallyFamily, konu: string): number {
  switch (aile) {
    case 'chain': {
      const esik = Number(konu);
      return ZINCIR_BASAMAKLARI.find(b => b.esik === esik)?.vurus ?? 0;
    }
    case 'gild':
      return YALDIZ_VURUSU;
    case 'relic':
      return RELIC_VURUSU;
    case 'line':
      return HAT_VURUSU;
    default:
      return 0;
  }
}
