/**
 * KURUCU SAYACI — doğrulanmış koltukların SUNUCU sayısı (indeks 11.2 · D5, 2026-09-10)
 *
 * ── NE SAYAR ──────────────────────────────────────────────────────────────
 * `PreRegistration` tablosunun satır sayısı. Bu tabloya yazan TEK yer
 * `preRegistrationVerify` (pre-registration.service.ts): istek COMPLETED
 * olduktan sonra, aynı transaction içinde `tx.preRegistration.upsert`.
 * `PreRegistrationRequest` (PENDING/EXPIRED dahil her istek) BURADA SAYILMAZ —
 * formun vaadi "verify your email to be counted" → sayılan şey DOĞRULANMIŞ
 * koltuktur. Kanıt (2026-09-10): `grep -rn 'preRegistration\.\(create\|upsert\)' src`
 * → tek isabet, service'in verify transaction'ı. Okuma `getPreRegistrationCount`
 * üzerinden: "koltuk nedir" tanımı tek yerde kalsın.
 *
 * ── NEDEN ÖNBELLEK ────────────────────────────────────────────────────────
 * Landing en yüksek trafikli yüzey; her görüntülemede COUNT(*) atmak ölçümü
 * ölçtüğü şeyi yavaşlatır. 5 dk modül-içi bellek. Süre dolunca TEK UÇUŞ:
 * eşzamanlı N istek aynı sözü bekler, N sorgu doğurmaz.
 *
 * ── NEDEN `null` (ve NEDEN 0 DEĞİL) ───────────────────────────────────────
 * DB hatası / zaman aşımı "sıfır" DEĞİLDİR. "Ölçülemedi" ile "0" aynı şekle
 * sahip olamaz — çağıran `null` görünce SATIRI HİÇ BASMAZ (landing.route
 * `koltukSatiri`). Hata 30 sn negatif-önbellekte tutulur: düşen bir DB'ye
 * landing her isabette yeniden asılmasın.
 *
 * ── NEDEN ZAMAN AŞIMI ─────────────────────────────────────────────────────
 * Sayaç sayfanın ÖNÜNDE okunur (SSR). DB asılırsa sayfa asılmasın: 1500 ms'de
 * `null`a düşer; sayfa sayaçsız ama AYAKTA gider. Geç gelen cevap YOK SAYILIR
 * (önbelleğe yazılmaz) — o cevabın hangi anın gerçeği olduğu belirsizdir.
 */
import logger from '../../core/config/logger';
import { getPreRegistrationCount } from '../pre-registration/pre-registration.service';

/**
 * early-user-reward.service `EARLY_USER_TOTAL_SLOTS` (= 10_000) ile AYNI sayı.
 * Oradan import EDİLMİYOR: o servis bildirim kuyruğu + eşya + abonelik
 * grant'ını taşır ve landing PUBLIC SINIRDIR (tests/core/public-boundary-
 * query-cast kapsamı o dosyalara genişlerdi). site.route.ts de aynı sebeple
 * sabiti yalnız anar. Parite nöbeti: tests/app/acilis-sayfasi-gorsel-sayac.
 */
export const KURUCU_KONTENJANI = 10_000;

export const SAYAC_TTL_MS = 5 * 60_000;
export const SAYAC_HATA_TTL_MS = 30_000;
export const SAYAC_ZAMAN_ASIMI_MS = 1_500;

type Kaynak = () => Promise<number>;
type Ayar = { ttlMs?: number; hataTtlMs?: number; zamanAsimiMs?: number };

const mesaj = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * Fabrika: kaynak + süreler dışarıdan verilir ki nöbet DB'siz, deterministik
 * koşabilsin (asılan kaynak · reddeden kaynak · sayan kaynak). Üretim örneği
 * aşağıda (`kurucuSayaci`).
 */
export function kurucuSayaciKur(kaynak: Kaynak, ayar: Ayar = {}) {
  const ttl = ayar.ttlMs ?? SAYAC_TTL_MS;
  const hataTtl = ayar.hataTtlMs ?? SAYAC_HATA_TTL_MS;
  const zamanAsimi = ayar.zamanAsimiMs ?? SAYAC_ZAMAN_ASIMI_MS;

  let onbellek: { deger: number | null; sonaErme: number } | null = null;
  let ucus: Promise<number | null> | null = null;

  const zamanAsimliOku = (): Promise<number | null> =>
    new Promise(resolve => {
      const t = setTimeout(() => {
        logger.warn('kurucuSayaci.zamanAsimi', { ms: zamanAsimi });
        resolve(null);
      }, zamanAsimi);
      t.unref?.();
      kaynak().then(
        n => {
          clearTimeout(t);
          // Sayaç bir tam sayıdır; başka her şey "ölçülemedi"dir.
          resolve(Number.isInteger(n) && n >= 0 ? n : null);
        },
        err => {
          clearTimeout(t);
          logger.warn('kurucuSayaci.okunamadi', { hata: mesaj(err) });
          resolve(null); // ölçülemedi — 0 DEĞİL
        },
      );
    });

  const oku = (): Promise<number | null> => {
    if (onbellek && onbellek.sonaErme > Date.now()) return Promise.resolve(onbellek.deger);
    if (ucus) return ucus;
    ucus = zamanAsimliOku().then(deger => {
      onbellek = { deger, sonaErme: Date.now() + (deger === null ? hataTtl : ttl) };
      ucus = null;
      return deger;
    });
    return ucus;
  };

  /** Yalnız nöbet için: önbelleği ve uçuşu boşaltır. */
  const sifirla = () => {
    onbellek = null;
    ucus = null;
  };

  return { oku, sifirla };
}

/** Üretim örneği — doğrulanmış tabloyu sayar (bkz. başlık). */
export const kurucuSayaci = kurucuSayaciKur(getPreRegistrationCount);

/** Landing'in okuduğu tek kapı: sayı ya da `null` (ölçülemedi). ASLA atmaz. */
export const okuDogrulanmisKurucuSayisi = (): Promise<number | null> => kurucuSayaci.oku();
