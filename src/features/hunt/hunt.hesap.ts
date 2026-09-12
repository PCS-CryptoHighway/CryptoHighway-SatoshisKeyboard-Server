/**
 * AV DEFTERİ (THE HUNT) — saf kural çekirdeği.
 *
 * ═══ TEZ ═══════════════════════════════════════════════════════════════════
 * Rastgeleliğin üstüne oyuncunun kendi iradesi konur ve NİYET KAYDEDİLİR:
 * hedef bildirilir, ve elde edilemeyen şey bile ödül değil PUSULA olur.
 * Daralma bir şans değil bir BEYANIN karşılığıdır.
 *
 * ═══ NİYE SAF ══════════════════════════════════════════════════════════════
 * Burada Prisma yok, ağ yok, tarih üretimi yok. Girdi sayılar ve tarihler;
 * çıktı HÜKÜMLER. Böylece her kural DB olmadan mutasyonla sınanabiliyor —
 * emsal: `sefer.hesap.ts`.
 *
 * ═══ SATILMAZ ══════════════════════════════════════════════════════════════
 * Slot açan, hak üreten, mesafe kısaltan, menzili yaklaştıran HİÇBİR ÜRÜN
 * YOKTUR. Üçü de kazanımla açılır ve bu dosyada Gold/nakit/abonelik geçen tek
 * bir dal bulunmaz.
 */

/** Slot açılış kipi. `HERHANGI` = anahtarlardan biri · `HEPSI` = tümü. */
export type AnahtarKipi = 'ACIK' | 'HERHANGI' | 'HEPSI';

/**
 * Slot merdiveni — içerik kanonunun (`src/content/av-defteri`) AYNASI.
 * Eşik burada İCAT EDİLMEZ: `SERI` eşiği `STREAK_LEVEL_2` (316) ve o sayı
 * `mission.progress.service.ts`in kendi sabitidir.
 */
export const SLOT_KIPLERI: readonly { slot: number; kip: AnahtarKipi }[] = [
  { slot: 1, kip: 'ACIK' },       // Gün 1 · herkes · tek hedef
  { slot: 2, kip: 'HERHANGI' },   // seri YA DA mühürlü tahta
  { slot: 3, kip: 'HEPSI' },      // seri VE mühürlü tahta
] as const;

/** `STREAK_LEVEL_2` aynası — kaynağı `mission.progress.service.ts`. */
export const SERI_ESIGI = 316;

/**
 * "Menzile girdi" = ilk mesafenin bu oranı ya da azı kaldı. SABİT ve İLAN
 * EDİLMİŞ: zar yok, kişiye göre kaymaz, satın alınarak yaklaşmaz.
 */
export const MENZIL_KALAN_ORAN = 0.1;

export interface SlotGirdisi {
  /** Canlı seri günü (`UserMissionProgress.currentStreak`). */
  readonly seriGun: number;
  /** Adıyla kapanmış, DAĞITIMI TAMAMLANMIŞ bir aylık tahta var mı. */
  readonly muhurluTahta: boolean;
}

/**
 * Kaç hedef aynı anda taşınabilir (1-3).
 *
 * ⚠ TABAN 1 ve bu bir cömertlik değil bir YASA: boş durum kilitli bir kapı
 *   olamaz. Sıfır slotla doğan bir defter, kendi boş ekranını satan bir duvar
 *   olurdu.
 */
export function slotSayisi(g: SlotGirdisi): number {
  const seri = Number.isFinite(g.seriGun) && g.seriGun >= SERI_ESIGI;
  const tahta = g.muhurluTahta === true;
  let n = 1;                              // ACIK — herkes
  if (seri || tahta) n += 1;              // HERHANGI
  if (seri && tahta) n += 1;              // HEPSI
  return n;
}

// ═══ BİLDİRİM HAKKI ════════════════════════════════════════════════════════

export interface HakGirdisi {
  /** Bugün en az bir zincir kapandı mı (`dailyChainCount` bugüne aitse ≥ 1). */
  readonly bugunZincirVar: boolean;
  /** Bugünün hakkı ZATEN harcandı mı. */
  readonly bugunHarcandi: boolean;
  /** Hedef konulacak slot DAHA ÖNCE hiç kullanıldı mı. */
  readonly slotDahaOnceKullanildi: boolean;
}

export type HakHukmu =
  | 'BEDELSIZ'      // slot hiç kullanılmamış — ilk bildirim hak harcamaz
  | 'HAK_VAR'       // hak doğmuş ve harcanmamış
  | 'HAK_YOK'       // bugün zincir kapanmadı
  | 'HAK_HARCANDI'; // bugünün hakkı kullanıldı

/**
 * Bildirim yapılabilir mi ve hakka mal olur mu.
 *
 * 🔴 SIRA ÖNEMLİ: BEDELSİZ dalı EN ÖNCE bakılır. Hak kapısı önce sorulsaydı,
 *   hiç zincir kapatmamış bir oyuncu ilk hedefini bile koyamazdı — defter
 *   kendini oynamadan açılmayan bir kapıya çevirirdi.
 *
 * 🔴 BIRAKMAK HAK İSTEMEZ ama bırakılmış bir slota YENİ hedef İSTER: yoksa
 *   "bırak + bildir" ikilisi değiştirmenin hakkını atlardı. Bu yüzden ölçülen
 *   şey slotun DOLU olması değil, BİR KEZ KULLANILMIŞ olmasıdır.
 */
export function hakHukmu(g: HakGirdisi): HakHukmu {
  if (!g.slotDahaOnceKullanildi) return 'BEDELSIZ';
  if (!g.bugunZincirVar) return 'HAK_YOK';
  if (g.bugunHarcandi) return 'HAK_HARCANDI';
  return 'HAK_VAR';
}

export function bildirebilirMi(h: HakHukmu): boolean {
  return h === 'BEDELSIZ' || h === 'HAK_VAR';
}

export function hakHarcarMi(h: HakHukmu): boolean {
  return h === 'HAK_VAR';
}

// ═══ MESAFE ve MENZİL ══════════════════════════════════════════════════════

/**
 * Menzile girildi mi — mesafe ilk mesafenin %10'una ya da altına indi.
 *
 * ⚠ İKİ KAPI birden: (a) ilk mesafe POZİTİF olmalı — sıfır ya da negatif bir
 *   ilk mesafe her ölçümü "menzilde" gösterirdi ve haber ANINDA yalan olurdu;
 *   (b) mesafe negatife düşerse (hedef aşıldı) menzil EVETTİR.
 */
export function menzildeMi(ilkMesafe: bigint, mesafe: bigint): boolean {
  if (ilkMesafe <= 0n) return false;
  if (mesafe <= 0n) return true;
  // Kesirsiz karşılaştırma: mesafe ≤ ilk × 0.1  ⟺  mesafe × 10 ≤ ilk
  return mesafe * 10n <= ilkMesafe;
}

/**
 * İki sunucu sayısının FARKI — hesap değil OKUMA.
 * Negatif fark 0'a kırpılır: "eksi mesafe" diye bir şey yoktur, hedef ya
 * uzaktadır ya ulaşılmıştır.
 */
export function mesafe(hedefDegeri: bigint, elindeki: bigint): bigint {
  const fark = hedefDegeri - elindeki;
  return fark > 0n ? fark : 0n;
}

// ═══ GÜN SINIRI ════════════════════════════════════════════════════════════

/**
 * UTC gün damgası (`YYYY-AA-GG`). Hak günlüktür ve gün SUNUCUNUN günüdür:
 * cihazın yerel günü sorulsaydı saat dilimi seçerek günde iki hak alınırdı
 * (bu depo aynı kusuru streak rozetinde bir kez ödedi).
 */
export function gunDamgasi(t: Date): string {
  return t.toISOString().slice(0, 10);
}

/** `dailyChainCount` BUGÜNE mi ait — tarihsiz sayı bayat mı taze mi bilinmez. */
export function bugunZincirVarMi(
  dailyChainCount: number,
  dailyChainDate: Date | null,
  simdi: Date,
): boolean {
  if (!dailyChainDate) return false;
  if (!Number.isFinite(dailyChainCount) || dailyChainCount < 1) return false;
  return gunDamgasi(dailyChainDate) === gunDamgasi(simdi);
}
