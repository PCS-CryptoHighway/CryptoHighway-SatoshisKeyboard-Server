/**
 * Kampanya açıklamasını oyuncunun diline ve kampanyanın kendi sayılarına
 * göre kurar. SAF: prisma/express yok — tohum da uç da aynı kapıdan geçer.
 *
 * Metin kaynağı: `src/content/odul-kampanya/odul-kampanya.icerik.ts`.
 */
import { KAMPANYA_METINLERI } from '../../../content/odul-kampanya/odul-kampanya.icerik';
import { sanalDolarMetni } from '../../sk-cekirdek/para.rules';

export interface KampanyaSayilari {
  /** Günlük ödül, P1X (defter birimi). */
  gunlukP1x: number;
  /** Kampanya süresi, gün. */
  gun: number;
}

/**
 * Kayıtlı kampanya için açıklama; kayıt yoksa ya da sayı geçersizse `null`
 * (çağıran DB'deki metni olduğu gibi bırakır — boş metin uydurulmaz).
 * TR yalnız `onayli` iken döner; `pending` iken EN.
 */
export function kampanyaAciklamasi(
  kampanyaId: string,
  locale: string | undefined,
  sayilar: KampanyaSayilari,
): string | null {
  const metin = KAMPANYA_METINLERI[kampanyaId];
  if (!metin) return null;
  if (!Number.isFinite(sayilar.gunlukP1x) || sayilar.gunlukP1x <= 0) return null;
  if (!Number.isInteger(sayilar.gun) || sayilar.gun <= 0) return null;
  // Sayı cümlenin dilinde yazılır (KARAR 52 b): TR `pending` iken cümle EN,
  // tutar da EN.
  const dil = locale === 'tr' && metin.tr.durum === 'onayli' ? 'tr' : 'en';
  const sablon = dil === 'tr' ? metin.tr.aciklama : metin.en.aciklama;
  return sablon
    .replace(/\{gunluk\}/g, sanalDolarMetni(sayilar.gunlukP1x, dil))
    .replace(/\{gun\}/g, String(sayilar.gun));
}

/**
 * Günlük ödül: kampanyanın görevleri AYNI ödülü taşıyorsa o değer, yoksa
 * `null` (ortalama bir vaat değildir — uydurma yok).
 */
export function tekGunlukOdul(gorevOdulleri: Array<{ toString(): string } | number>): number | null {
  if (gorevOdulleri.length === 0) return null;
  const degerler = gorevOdulleri.map(d => Number(d.toString()));
  if (degerler.some(d => !Number.isFinite(d))) return null;
  return degerler.every(d => d === degerler[0]) ? degerler[0] : null;
}
