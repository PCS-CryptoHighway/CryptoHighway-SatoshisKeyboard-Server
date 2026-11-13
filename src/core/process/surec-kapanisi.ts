/**
 * Süreç kapanışı — worker sürecinin TEK ortak SIGTERM/SIGINT yolu (X207, 2026-11-13)
 * ══════════════════════════════════════════════════════════════════════════
 *
 * Kusur: her işçi `process.once('SIGTERM', () => this.stop())` ile yalnız kendi
 * döngüsünü durduruyordu; süreci kapatan kimse yoktu → açık Redis/Prisma
 * bağlantıları ve zamanlayıcılar süreci ayakta tutuyor, ts-node-dev yeniden
 * başlatması (ve deploy) sonsuza dek bekliyordu (11-13 18:30: «stopping...»
 * sonrası 60+ sn; ikinci SIGTERM ile kapandı).
 *
 * Kural (sırası bağlayıcı):
 *  1. İlk sinyalde bütün işçilerin durdurucusu çağrılır — yeni iş başlamaz
 *     (zamanlayıcı temizlenir, BullMQ `worker.close()` yeni iş almaz).
 *  2. Uçuştaki iş YARIDA KESİLMEZ: `ucustakiIs` ile kayda alınmış her tur ve
 *     BullMQ'nun etkin işi (`close()` bekler) biter — YA DA `KAPANIS_SURESI_MS`
 *     dolar; hangisi önceyse.
 *  3. Sonra Redis/Prisma bağlantıları kapanır (aynı son tarih içinde).
 *  4. `process.exit(0)` — her şey süresinde bittiyse. Süre dolduysa bitmeyenler
 *     loglanır ve `process.exit(1)` (yarım kalan iş olabilir: PM2/deploy bunu
 *     görsün). Kapanış sırasında İKİNCİ sinyal → hemen `exit(1)`.
 *
 * Son tarih 10 sn: işçi turları 0,1–10 sn periyotlu ve tek turu saniyeler
 * içinde biter; BullMQ işleri kısa. Süreç yöneticisinin öldürme süresi
 * (PM2 `kill_timeout`, varsayılan 1,6 sn) bundan uzun olmalı (üretim M9 notu).
 */
import type { EventEmitter } from 'events';

export const KAPANIS_SURESI_MS = 10_000;

/** Durdurulacak bir şey: işçi (yeni iş almayı bırakır) ya da kaynak (bağlantı). */
export type Durdurucu = { ad: string; dur: () => unknown };

type Gunluk = {
  info: (m: string, meta?: Record<string, unknown>) => unknown;
  warn: (m: string, meta?: Record<string, unknown>) => unknown;
  error: (m: string, meta?: Record<string, unknown>) => unknown;
};

// ── Uçuştaki işler ─────────────────────────────────────────────────────────
const ucusta = new Set<Promise<unknown>>();

/**
 * Bir işçi turunu kayda alır: kapanış onu bitmeden süreci kapatmaz. Söz aynen
 * döner (hata yutulmaz); kayıt söz yerleşince silinir.
 */
export function ucustakiIs<T>(is: Promise<T>): Promise<T> {
  const izlenen: Promise<unknown> = is.then(
    () => undefined,
    () => undefined,
  );
  ucusta.add(izlenen);
  void izlenen.then(() => ucusta.delete(izlenen));
  return is;
}

export function ucustakiIsSayisi(): number {
  return ucusta.size;
}

/** Uçuştaki bütün işler (beklerken eklenenler dahil) bitince çözülür. */
export async function ucustakilerBitsin(): Promise<void> {
  while (ucusta.size > 0) await Promise.all([...ucusta]);
}

// ── Kapanış ────────────────────────────────────────────────────────────────
export type KapanisAyari = {
  /** Önce durdurulanlar (yeni iş almayı bırakır, etkin işi bitirir). */
  isciler: Durdurucu[];
  /** İşçiler bittikten sonra kapananlar (Redis, Prisma). */
  kaynaklar: Durdurucu[];
  logger: Gunluk;
  sureMs?: number;
  cik?: (kod: number) => void;
  surec?: Pick<EventEmitter, 'on'>;
  sinyaller?: NodeJS.Signals[];
};

const SURE_DOLDU = Symbol('sure-doldu');

/** Her durdurucuyu çağırır; hatası loglanır, kapanışı durdurmaz. Bitmeyenlerin adını döner. */
async function hepsiniDurdur(liste: Durdurucu[], sonTarih: Promise<typeof SURE_DOLDU>, logger: Gunluk, ek?: () => Promise<void>): Promise<string[]> {
  const biten = new Set<string>();
  const isler = liste.map(async (d) => {
    try {
      await d.dur();
    } catch (e) {
      logger.error('[Kapanis] durdurma hatası', { ad: d.ad, error: String((e as Error)?.message ?? e) });
    }
    biten.add(d.ad);
  });
  let ekBitti = !ek;
  const hepsi = Promise.all([...isler, ek ? ek().then(() => void (ekBitti = true)) : undefined]);
  await Promise.race([hepsi, sonTarih]);
  const bitmeyen = liste.filter((d) => !biten.has(d.ad)).map((d) => d.ad);
  if (!ekBitti) bitmeyen.push(`uçuştaki iş ×${ucustakiIsSayisi()}`);
  return bitmeyen;
}

/**
 * Sinyalleri bağlar; döndürdüğü `kapat` testten de çağrılabilir. Bir kez koşar.
 */
export function surecKapanisiKur(a: KapanisAyari): { kapat: (sinyal: string) => Promise<number> } {
  const sureMs = a.sureMs ?? KAPANIS_SURESI_MS;
  const cik = a.cik ?? ((kod: number) => process.exit(kod));
  const surec = a.surec ?? process;
  let suruyor: Promise<number> | null = null;

  const kapat = (sinyal: string): Promise<number> => {
    if (suruyor) {
      a.logger.warn('[Kapanis] ikinci sinyal — hemen çıkılıyor', { sinyal });
      cik(1);
      return suruyor;
    }
    suruyor = (async () => {
      const bas = Date.now();
      a.logger.info('[Kapanis] başladı', { sinyal, isci: a.isciler.length, sureMs });
      let zaman: NodeJS.Timeout | undefined;
      const sonTarih = new Promise<typeof SURE_DOLDU>((c) => {
        zaman = setTimeout(() => c(SURE_DOLDU), sureMs);
      });
      const bitmeyen = await hepsiniDurdur(a.isciler, sonTarih, a.logger, ucustakilerBitsin);
      bitmeyen.push(...(await hepsiniDurdur(a.kaynaklar, sonTarih, a.logger)));
      if (zaman) clearTimeout(zaman);
      const kod = bitmeyen.length === 0 ? 0 : 1;
      if (kod === 0) a.logger.info('[Kapanis] bitti', { sinyal, ms: Date.now() - bas });
      else a.logger.error('[Kapanis] süre doldu — bitmeyenler', { sinyal, ms: Date.now() - bas, bitmeyen });
      cik(kod);
      return kod;
    })();
    return suruyor;
  };

  for (const s of a.sinyaller ?? (['SIGTERM', 'SIGINT'] as NodeJS.Signals[])) {
    surec.on(s, () => void kapat(s));
  }
  return { kapat };
}
