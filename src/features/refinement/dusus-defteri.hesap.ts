/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SINANMA DEFTERİ — SAF ÇEKİRDEK (THE PROVING · 2026-09-12)
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Bu dosyada VERİTABANI YOKTUR. Girdi bir satır dizisi, çıktı bir OKUMADIR.
 * Sebep: defterin tek iddiası bir SAYI iddiasıdır ("%25 dendi, senin %17")
 * ve sayı iddiası ancak saf bir fonksiyonda ADIYLA sınanabilir. Prisma'ya
 * bağlı bir hesap, yanlış sayıyı "veri öyleymiş" diye saklar.
 *
 * ⚠ BU DOSYA İÇERİĞİ YENİDEN YAZMAZ, İTHAL EDER. Merdiven ve bant
 *   parametreleri `src/content/deneme-ve-dusus-defteri/…icerik.ts` içinde
 *   YAŞAR; buradaki ikinci bir kopya, bildirimi sessizce bayatlatırdı
 *   ([[feedback_muhur_kapsami_tiptir]] · tek kaynak kuralı).
 *
 * ═══ ÜÇ KURAL ══════════════════════════════════════════════════════════════
 *
 * ① İKİ ÖLÇEK TEK ORTALAMAYA GİRMEZ. Reforge'un gösterdiği şey bir OLASILIK
 *   (0-100), Terminal'in gösterdiği şey bir FİYAT EŞİĞİdir. İkisini toplamak
 *   "%X gösterildi, %Y yaşadın" cümlesini ANLAMSIZ yapardı
 *   ([[feedback_olcek_sessiz_yuvarlar]]). Bu çekirdek YALNIZ `ORAN` satırlarını
 *   toplar; düşüş satırları defterde görünür ama ortalamaya GİRMEZ.
 *
 * ② KÜÇÜK N YÜZDE YAZMAZ. 4 denemede ilan edilen %25'in HİÇ tutmama olasılığı
 *   %31,64'tür — yani "hiç tutmadı" cümlesi o sayıda ŞANSIN KENDİSİDİR, bir
 *   ölçüm değil. Merdivenin ilk basamağı bu yüzden yüzde BASMAZ; ham sayı
 *   basar ve sebebini söyler.
 *
 * ③ GEÇMİŞ UYDURULMAZ. Defter yalnız YAZICI indikten sonraki satırları bilir.
 *   `acilisTarihi` o ilk satırın tarihidir ve ekranda SÖYLENİR — "senin
 *   geçmişin daha uzun, defter buradan başlıyor".
 */

import {
  SAYIM_MERDIVENI,
  BANT_PARAMETRELERI,
  type SayimKademesi,
} from '../../content/deneme-ve-dusus-defteri/deneme-ve-dusus-defteri.icerik';

/** Defterin tek satır tipi — DB satırının saf yansıması. */
export interface DenemeSatiri {
  /** O an oyuncuya GÖSTERİLEN oran (0-100, ondalıklı). */
  readonly effectiveChance: number;
  /** Zarın cevabı. */
  readonly success: boolean;
  readonly createdAt: Date;
}

export interface DefterOkumasi {
  /** Kaç deneme yazıldı. */
  readonly deneme: number;
  /** Kaçı tuttu. */
  readonly karsilik: number;
  /**
   * İLAN EDİLEN oranların ortalaması (0-100). Satır başına gösterilen sayı
   * farklıdır (seviye · scroll · kurban), o yüzden tek bir "ilan" yoktur —
   * ortalama ALINIR ve bu ekranda söylenir.
   */
  readonly gosterilen: number | null;
  /** YAŞANAN oran (0-100) — karşılık / deneme. */
  readonly senin: number | null;
  /** %95 iki yönlü yarım genişlik (puan). */
  readonly bantPuan: number | null;
  /** Bu sayıda yüzde basılır mı. */
  readonly yuzdeGoster: boolean;
  /** "kanıt" dili açıldı mı. */
  readonly kanitDili: boolean;
  /** Hangi merdiven kademesindeyiz. */
  readonly kademe: SayimKademesi;
  /** Defterin ilk satırının tarihi — YOKSA defter hiç açılmamıştır. */
  readonly acilisTarihi: Date | null;
}

/**
 * Binom %95 yarım genişliği, PUAN cinsinden.
 *
 * ⚠ `p` SABİTTİR ve bu bilinçli: tabana oturmuş ilan edilen oran %25'tir ve
 *   belirsizlik ORADA en geniştir. Gözlenen orandan hesaplamak, az denemede
 *   "0/4 gördüm ⇒ bant sıfır" gibi bir YALAN üretirdi.
 */
export function bantGenisligi(deneme: number): number {
  if (deneme <= 0) return 0;
  const { p, z } = BANT_PARAMETRELERI;
  return z * Math.sqrt((p * (1 - p)) / deneme) * 100;
}

/**
 * Sayı için DOĞRU merdiven kademesi — eşiğini geçen EN YÜKSEK basamak.
 *
 * ⚠ Merdiven boş olamaz; boş bir merdivende bu fonksiyon bir kademe
 *   UYDURMAZ, patlar. Sessiz bir varsayılan, defterin yüzde basıp basmama
 *   kararını görünmez kılardı ([[feedback_vakum_basari]]).
 */
export function kademeSec(deneme: number): SayimKademesi {
  if (SAYIM_MERDIVENI.length === 0) {
    throw new Error('SAYIM_MERDIVENI BOŞ — defter kademe uyduramaz.');
  }
  let secili = SAYIM_MERDIVENI[0];
  for (const k of SAYIM_MERDIVENI) {
    if (deneme >= k.enAzDeneme) secili = k;
  }
  return secili;
}

/**
 * Satırlardan OKUMA üretir.
 *
 * ⚠ SIFIR DENEME BİR HATA DEĞİL BİR HÂLDİR: defter henüz açılmamıştır ve
 *   ekran bunu söyler. Bu yüzden `gosterilen`/`senin` `null` döner — `0`
 *   dönmek "%0 gösterildi" diye okunurdu ve bu bir YALANDIR.
 */
export function defteriOku(satirlar: readonly DenemeSatiri[]): DefterOkumasi {
  const deneme = satirlar.length;
  const kademe = kademeSec(deneme);

  if (deneme === 0) {
    return {
      deneme: 0,
      karsilik: 0,
      gosterilen: null,
      senin: null,
      bantPuan: null,
      yuzdeGoster: false,
      kanitDili: false,
      kademe,
      acilisTarihi: null,
    };
  }

  const karsilik = satirlar.reduce((n, s) => n + (s.success ? 1 : 0), 0);
  const ilanToplam = satirlar.reduce((t, s) => t + s.effectiveChance, 0);
  const acilis = satirlar.reduce<Date>(
    (en, s) => (s.createdAt < en ? s.createdAt : en),
    satirlar[0].createdAt,
  );

  return {
    deneme,
    karsilik,
    // Yüzde BASILMAYAN kademede bile sayılar hesaplanır — ekran onları
    // göstermez ama defterin kendisi körleşmez.
    gosterilen: ilanToplam / deneme,
    senin: (karsilik / deneme) * 100,
    bantPuan: bantGenisligi(deneme),
    yuzdeGoster: kademe.yuzdeGoster,
    kanitDili: kademe.kanitDili,
    kademe,
    acilisTarihi: acilis,
  };
}
