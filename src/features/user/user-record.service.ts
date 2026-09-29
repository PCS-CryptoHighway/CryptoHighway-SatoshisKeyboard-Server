/**
 * KULLANICI REKOR DEFTERİ — kullanıcı başına MONOTONİK yüksek-su işareti
 * =====================================================================
 * 20.46 (2026-09-06). Kusur: oyuncunun tüm-zamanlar rekoru YALNIZ telefonda
 * duruyordu (`UserDefaults.lfaPeakCombo`). 20.33 rekoru hesaba bağladı ama
 * taşınabilir yapmadı: telefon değişince / uygulama silinip kurulunca /
 * ikinci cihazdan girilince rekor GELMİYOR. Zorluk mülkiyet kanıtıdır (TME) —
 * mülk taşınabilmelidir.
 *
 * ═══ ÜÇ KURAL ════════════════════════════════════════════════════════════
 * 1. **ANAHTAR KÜMESİ KAPALI.** `REKOR_ANAHTARLARI` dışında hiçbir şey
 *    yazılamaz. Bu tablo genel amaçlı bir çöplük DEĞİLDİR: her yeni anahtar
 *    bilinçli bir karardır (ve testi vardır).
 * 2. **YALNIZ YÜKSELİR.** Yazım tek bir SQL ifadesinde `GREATEST(...)` ile
 *    yapılır — oku-değiştir-yaz yarışı YOK, düşürme YOK. Bir rekor geri
 *    alınamaz; alınabilseydi "rekor" olmazdı.
 * 3. **EKONOMİYE DOKUNMAZ.** Burada duran hiçbir sayı ödül/fiyat/sıralama
 *    üretmez. Sıralama sunucunun kendi çiğ APS'sidir ve DEĞİŞMEDİ; bu defter
 *    yalnız oyuncunun kendi geçmişini TAŞIR. Rekor satılmaz, rekorla ödül
 *    verilmez (para etiği).
 *
 * ⚠ `source`: rekorun otoritesi. `server` = koşunun kendi ölçümü (LFA soket
 *    yolu). `client` = 20.46 ÖNCESİ kazanılmış, cihazda duran rekorun BİR KEZ
 *    taşınması (aksi hâlde mevcut her oyuncu geçmişini kaybederdi). İkisi
 *    ayrı tutulur ki "kaç rekor gerçekten ölçüldü" sorusu SAYILABİLSİN.
 */
import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '../../core/config/db';

/** Kapalı anahtar kümesi — yeni anahtar = bilinçli karar + test. */
export const REKOR_ANAHTARLARI = [
  /** LFA tüm-zamanlar zincir (combo) zirvesi — koşu içi tepe, sunucu ölçer. */
  'lfa.peakCombo',
  /** LFA tüm-zamanlar en yüksek skoru (çiğ tap sayısı). */
  'lfa.bestScore',
  /**
   * TÖREN ÇAPALARI (20.48 · `ilk_iddia_capasi` A şıkkı). Değer 0→1 ve GERİ
   * DÖNMEZ: "olan oldu". Oyuncuya açık bir **"İLK"** beyanı yapan iki tören
   * (`THE FIRST FALL` · `THE FIRST EDGE`) buraya çapalanır; çapa cihazda
   * kalırsa sil/yeniden kur ya da ikinci cihaz aynı cümleyi İKİNCİ KEZ söyler
   * ve bir "ilk" iki kez söylenirse yalan olur.
   *
   * `ceremony.firstFall` SUNUCU tarafından da yazılır (gerçek LIQUIDATION
   * kapanışında) — geçiş anını sunucu üretir. `ceremony.firstEdge`in eşiği
   * (kâr ve |pnl%| >= 50) bir GÖRÜNTÜ ölçeğidir ve iOS'ta TEK yerde yaşar;
   * sunucuya kopyalamak aynı gerçeğin iki kopyası olurdu (bu deponun defalarca
   * ödediği kusur sınıfı) ⇒ onun geçiş anı istemcide üretilir, defter yalnız
   * TAŞIR.
   */
  'ceremony.firstFall',
  'ceremony.firstEdge',
  /**
   * ÇIPLAK ZİNCİR (BARE CHAIN) — Omegatsu eşiğine HİÇBİR ŞEY KUŞANMADAN
   * ulaşıldı. Değer 0→1 ve geri dönmez; `GREATEST` zaten bunu garanti eder.
   *
   * ⚠ Bu bir ÖDÜL DEĞİL BİR KAYITTIR. Çentik hiçbir P1X, Gold, item, sıra ya
   *   da çarpan üretmez — para etiği gereği zorluk satılamadığı gibi zorluk
   *   ÖDÜLLENDİRİLMEZ de; yalnız kimin yaptığı yazılır.
   *
   * ⚠ KAYNAK DAİMA `server`: koşu boyunca kuşanımın boş kaldığını sunucu
   *   kendi gördüğünden okur (`lfa.ciplak-zincir.ts` tanığı). İstemci beyanı
   *   YOKTUR — beyan edilseydi yemin bir onay kutusuna dönerdi.
   *
   * ⚠ BAYRAKLI KOŞU YAZAMAZ: çentik `isFlagged` dalının DIŞINDA, temiz koşu
   *   kolunda yazılır (sıralama yazımıyla aynı kapı).
   */
  'vow.bareChain',
] as const;

export type RekorAnahtari = (typeof REKOR_ANAHTARLARI)[number];

export type RekorKaynagi = 'server' | 'client';

/**
 * SUNUCU MÜHÜRLÜ ANAHTARLAR — yalnız `source='server'` yazabilir.
 *
 * 🔴 NEDEN VAR: `POST /users/me/records/seed` ucu 20.46'da BİLEREK istemciye
 *   açıldı; gerekçesi künyede yazılı ve hâlâ geçerli — defter ekonomi üretmez
 *   ve alternatif mevcut her oyuncunun geçmişini silmekti. Ama o gerekçe
 *   ÖLÇÜLEN rekorlar (zirve combo, en iyi skor) içindir.
 *
 *   `vow.bareChain` bir ölçüm değil bir YEMİNDİR ve yeminin tek kanıtı
 *   sunucunun koşu boyunca gördüğüdür ("Nothing to declare"). İstemciye açık
 *   bırakılsaydı çentik bir `UserDefaults` satırı yazarak alınabilirdi: zorluk
 *   beyanla kazanılmış olurdu, yaşanarak değil.
 *
 * ⚠ Kapı BURADA, yazım fonksiyonunun İÇİNDE — uçta değil. Uca konsaydı ikinci
 *   bir çağrı yeri açıldığı gün sessizce delinirdi.
 */
export const SUNUCU_MUHURLU: readonly RekorAnahtari[] = ['vow.bareChain'] as const;

export function sunucuMuhurluMu(k: string): boolean {
  return (SUNUCU_MUHURLU as readonly string[]).includes(k);
}

/** Yalnız negatif olmayan TAM SAYI dizesi (combo 51 milyarı aşabilir → BigInt). */
const TAMSAYI = /^\d{1,38}$/;

export function gecerliRekorAnahtari(k: string): k is RekorAnahtari {
  return (REKOR_ANAHTARLARI as readonly string[]).includes(k);
}

/**
 * Yüksek-su işaretini yükseltir. Mevcut değer daha büyükse HİÇBİR ŞEY olmaz.
 *
 * Tek ifade + `GREATEST` bilinçli: oku-değiştir-yaz yapsaydık iki eşzamanlı
 * koşu birbirinin rekorunu ezebilirdi (aynı sınıf: 20.38 WATCH yarışı).
 * @returns yazıldıysa yeni değer, yazılmadıysa null
 */
export async function yuksekSuIsaretiYaz(
  userId: string,
  key: string,
  value: string,
  source: RekorKaynagi = 'server',
): Promise<string | null> {
  if (!gecerliRekorAnahtari(key)) {
    throw new Error(`REKOR_ANAHTARI_GECERSIZ: ${key}`);
  }
  if (!TAMSAYI.test(value)) {
    throw new Error('REKOR_DEGERI_GECERSIZ');
  }
  // Mühürlü anahtara istemci yazamaz — yemin beyan edilmez, görülür.
  if (source !== 'server' && sunucuMuhurluMu(key)) {
    throw new Error(`REKOR_ANAHTARI_SUNUCU_MUHURLU: ${key}`);
  }
  if (value === '0') return null; // sıfır bir rekor değildir

  // ON CONFLICT + GREATEST: atomik, monotonik, yarışsız.
  // ⚠ SAAT DİLİMİ: sütunlar `timestamp(3)` (dilimsiz, UTC); çıplak `NOW()` oturumun
  // YEREL saatini yazardı (Europe/Istanbul → 3 sa ileride). Hep UTC'ye sabit.
  const satirlar = await prisma.$queryRaw<{ value: Prisma.Decimal }[]>`
    INSERT INTO "UserRecord" ("id", "userId", "key", "value", "source", "createdAt", "updatedAt")
    VALUES (${randomUUID()}, ${userId}, ${key}, ${value}::numeric, ${source}, (NOW() AT TIME ZONE 'UTC'), (NOW() AT TIME ZONE 'UTC'))
    ON CONFLICT ("userId", "key") DO UPDATE
      SET "value" = GREATEST(EXCLUDED."value", "UserRecord"."value"),
          "source" = CASE
            WHEN EXCLUDED."value" > "UserRecord"."value" THEN EXCLUDED."source"
            ELSE "UserRecord"."source"
          END,
          "updatedAt" = (NOW() AT TIME ZONE 'UTC')
    RETURNING "value"
  `;
  const yeni = satirlar[0]?.value?.toFixed(0) ?? null;
  return yeni === value ? yeni : null;
}

/** Kullanıcının tüm rekorları — `{ 'lfa.peakCombo': '51000000000', … }`. */
export async function rekorlariOku(userId: string): Promise<Record<string, string>> {
  const satirlar = await prisma.userRecord.findMany({
    where: { userId, key: { in: [...REKOR_ANAHTARLARI] } },
    select: { key: true, value: true },
  });
  const cikti: Record<string, string> = {};
  for (const s of satirlar) cikti[s.key] = s.value.toFixed(0);
  return cikti;
}
