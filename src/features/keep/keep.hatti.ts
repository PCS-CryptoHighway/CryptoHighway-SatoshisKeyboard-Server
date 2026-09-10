/**
 * THE KEEP — HAT MATEMATİĞİ (saf fonksiyonlar, prisma YOK)
 *
 * Katalog `keep.katalogu.ts`te; burası yalnız o katalogu OKUYAN kurallardır.
 * Veritabanı açmadan sınanabilsin diye saf tutuldu — nöbetin gerçekten
 * yazılabilmesinin tek sebebi budur.
 *
 * ═══ 🔴 İKİ KAPI ŞARTI (ölçüldü) ═══════════════════════════════════════════
 * (a) PUAN İSTEMCİDEN ALINAMAZ. iOS’taki 22 sayaç cihazda hesaplanıyor
 *     (`Achievement.swift`: "Client-side achievement system. No backend
 *     migration required"; `reward|grant|claim` = 0 isabet). Kasa SUNUCUDA
 *     kurulur; istemci yalnız GÖSTERİR.
 * (b) HAT `SeasonXpEvent` BORU HATTINI TÜKETMEZ. O defterin `dedupeKey`i
 *     quest ile ORTAKTIR; aynı anahtarı paylaşsaydık aynı Omegatsu iki kez
 *     sayılır ya da sezon puanını sessizce yerdi. Bu yüzden hat KENDİ
 *     anahtarını taşır: `keep:` öneki.
 */

import {
  KEEP_BASAMAKLARI,
  KEEP_KAYNAKLARI,
  type KeepBasamak,
  type KeepKaynak,
  type KeepKaynakKodu,
} from './keep.katalogu';

/**
 * Dedupe anahtarının öneki. `SeasonXpEvent`/quest anahtarlarıyla ÇAKIŞAMAZ.
 * Anahtar KULLANICI + ÖZNE başınadır — satır başına DEĞİL. (İdempotency
 * kapsamı yanlış seçilirse "tekrar-güvenli" kod aynı özneye iki kez öder.)
 */
export const KEEP_DEDUPE_ONEKI = 'keep';

/** Yasak önekler — hattın anahtarı bunlardan biriyle başlayamaz. */
export const YABANCI_DEDUPE_ONEKLERI = ['season', 'quest', 'hxp', 'tycoon'] as const;

/**
 * Dedupe anahtarı: `keep:<userId>:<kaynak>:<ozne>`.
 * Aynı özne ikinci kez puan yazamaz; yeniden deneme güvenlidir.
 */
export function keepDedupeAnahtari(
  userId: string,
  kaynak: KeepKaynakKodu,
  ozne: string,
): string {
  return `${KEEP_DEDUPE_ONEKI}:${userId}:${kaynak}:${ozne}`;
}

/** Hattın tavanı — en yüksek eşik. Ekranda GÖRÜNÜR (zorluk gizlenemez). */
export function keepTavani(): number {
  return KEEP_BASAMAKLARI.reduce((en, b) => Math.max(en, b.esik), 0);
}

/**
 * Verilen puanla açılmış EN ÜST basamak. Hiçbiri açılmadıysa `null` —
 * ZeroLaw gereği çağıran taraf rakam değil KELİME basar.
 */
export function acikBasamak(puan: number): KeepBasamak | null {
  let sonuc: KeepBasamak | null = null;
  for (const b of KEEP_BASAMAKLARI) {
    if (puan >= b.esik) sonuc = b;
  }
  return sonuc;
}

/** Sıradaki basamak; tavandaysa `null` (ve tavanda DURUR, sarmaz). */
export function sonrakiBasamak(puan: number): KeepBasamak | null {
  for (const b of KEEP_BASAMAKLARI) {
    if (puan < b.esik) return b;
  }
  return null;
}

/**
 * Sıradaki basamağa kalan puan. Tavandaysa 0.
 * ⚠ Bu bir DURUM satırıdır ("N / 36"), çabanın ortasındaki bir geri sayım
 * SORUSU değil — "SAYMA YOK" kuralının kapsam sınırı bunu açıkça ayırıyor.
 */
export function kalanPuan(puan: number): number {
  const s = sonrakiBasamak(puan);
  return s ? Math.max(0, s.esik - puan) : 0;
}

/** Belirli bir kaynağın tanımı. */
export function kaynakTanimi(kod: KeepKaynakKodu): KeepKaynak | undefined {
  return KEEP_KAYNAKLARI.find(k => k.kod === kod);
}

/**
 * Yalnız ZİNCİR ile beslenen kaynaklardan toplanabilecek EN YÜKSEK puan.
 * Tekrarlı kaynaklar (`enFazla === null`) burada TAVANSIZ sayılmaz: yalnız
 * gerçekten ölçülmüş bir üst sınırla çarpılır, yoksa hesap kendini kandırır.
 *
 * @param yaldizlanabilirItemSayisi Aynı anda takılabilen ve yaldızlanabilen
 *   kimlik item’ı sayısı. Ölçüm: `badge.service.ts → REQUIRED_ITEMS = 3`.
 */
export function zincirleUlasilabilirPuan(yaldizlanabilirItemSayisi = 3): number {
  let toplam = 0;
  for (const k of KEEP_KAYNAKLARI) {
    if (k.besleyici !== 'ZINCIR') continue;
    const kez = k.enFazla ?? yaldizlanabilirItemSayisi;
    toplam += k.puan * kez;
  }
  return toplam;
}

/**
 * SET_SEALED tek atıştır ve zincir gerektirmez (3 item TAKMAK yeter), ama
 * besleyicisi SAHIPLIK’tir. İlk basamakların ulaşılabilirliğini ölçerken
 * onu ayrıca eklemek gerekir — bu fonksiyon o "erken sahiplik" payını verir.
 */
export function erkenSahiplikPuani(): number {
  const set = kaynakTanimi('SET_SEALED');
  return set ? set.puan * (set.enFazla ?? 1) : 0;
}

/**
 * 🔴 ULAŞILABİLİRLİK YASASI — ölçümün kodlanmış hâli.
 *
 * İlk `n` basamak, RELİK BEKLEMEDEN alınabilmelidir. Gerekçe ölçüldü: ilk
 * relik için beklenen ≈ 903 Omegatsu (combo 0’da tüketilebilir-olmayan tier
 * toplamı %0,1108). Ters kurulursa hat DOĞDUĞU AN ÖLÜR.
 */
export function ilkBasamaklarRelikBeklemedenAcilirMi(n = 3): boolean {
  const butce = zincirleUlasilabilirPuan() + erkenSahiplikPuani();
  const hedef = KEEP_BASAMAKLARI.filter(b => b.sira <= n).reduce(
    (en, b) => Math.max(en, b.esik),
    0,
  );
  return butce >= hedef;
}

/** Yasak ödül birimleri — hat KOZMETİK öder, para ödemez. */
export const YASAK_ODUL_BIRIMLERI = [
  'P1X',
  'GOLD',
  'USD',
  'DIAMOND',
  'GEM',
  'ELMAS',
  'CASH',
] as const;

/**
 * Geri sayım / sahte aciliyet sözlüğü (EN + TR). Katalogdaki oyuncuya görünen
 * HİÇBİR metin bunlardan birini taşıyamaz.
 * ⚠ Sözlük ELLE değil DESENDEN türetilmiş olmalı diye sabit tutuldu ve
 * nöbette tek kaynak olarak okunur — kural iki yerde durursa mutasyon yeşil
 * kalır.
 */
export const GERI_SAYIM_SOZLUGU = [
  'last chance',
  'son şans',
  'son sans',
  'expires',
  'expiring',
  'süre doluyor',
  'sure doluyor',
  'countdown',
  'geri sayım',
  'geri sayim',
  'hurry',
  'acele',
  'limited time',
  'sınırlı süre',
  'sinirli sure',
  'ends in',
  'bitiyor',
  'son gün',
  'son gun',
  'only today',
  'sadece bugün',
  'sadece bugun',
] as const;

/**
 * ⚠ İSTİSNA: mantra ve lore, yasağın KENDİSİNİ söyleyebilmek için "expires"
 * kelimesini olumsuz kalıpta taşır ("NOTHING HERE EXPIRES"). Bu bir baskı
 * cümlesi değil, baskının REDDİDİR. Nöbet bu iki kalıbı ayrı tanır — kör bir
 * kelime yasağı, yasağı ilan eden cümleyi öldürürdü.
 */
export const GERI_SAYIM_REDDI_KALIPLARI = [
  'nothing here expires',
  'it does not close at',
  'so nothing here can run out',
] as const;

/** Metin geri sayım dili taşıyor mu (reddi kalıpları düşüldükten SONRA). */
export function geriSayimDiliVarMi(metin: string): boolean {
  let govde = metin.toLowerCase();
  for (const red of GERI_SAYIM_REDDI_KALIPLARI) {
    govde = govde.split(red).join(' ');
  }
  return GERI_SAYIM_SOZLUGU.some(k => govde.includes(k));
}
