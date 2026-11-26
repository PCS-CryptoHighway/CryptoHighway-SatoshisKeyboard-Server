/**
 * TRAIN · P15 (`sikisma`) OKUMALARI — S-P15-2 (P15-PLAN §3 «Kural» · «Uçlar» · d1 E2 / K3 / K4)
 *
 * Kalıp saf kalır; asenkron okumalar (zorunlu akış Redis'i, perp açık kline taker payı, son zorunlu emirler)
 * burada, ENJEKTE EDİLEBİLİR tek arayüzle (`P15Okuyuculari`): kayıt eki, sunucu işi ve testler aynı yolu kullanır.
 *
 *  · `p15IcKarari`  — donmuş rozet + taker payı. HATA ATMAZ: akış okunamazsa (Redis kopuk, `to > simdi`
 *                     RangeError, eski hizasız pencere) → `part` (K4, dürüst «kısmen ölçüldü»); taker okunamazsa null.
 *  · `p15Nobet`     — nöbetin akış kısmı (kapsam · son emirler · bu mum); 1 sn paylaşılan bellek (`perpCanliPaylasimli`
 *                     emsali), okuma hatası nöbeti düşürmez (o parça null / boş).
 */
import logger from '../../core/config/logger';
import { perpTakerPayiBellekli } from './p15.perp';
import type { TakerPayi } from './perp.kaynak';
import type { AkisRozeti } from './train.schema';
import { akisRozeti } from './kalip/sikisma';
import { LIQ_SYMS, type LiqSym } from './zorunlu-akis.kayit';
import { akisOku, kapsamOku, sonZorunluEmirler, type AkisOkumasi, type SonZorunluEmir } from './zorunlu-akis.okuyucu';

export interface P15Okuyuculari {
  /** `zorunlu-akis.okuyucu` › `akisOku` (yon +1 → sıkışan BUY). Atabilir; çağıran yutar. */
  akisOku(sembol: string, yon: 1 | -1, from: number, to: number, simdi: number): Promise<AkisOkumasi | null>;
  /** `perp.kaynak` › `perpTakerPayi` (açık perp kline `[9] ÷ [5]`). */
  takerPayi(sembol: string, aralik: string, acilisMs: number): Promise<TakerPayi | null>;
  sonEmirler(semboller: readonly string[], n: number, simdi: number): Promise<SonZorunluEmir[]>;
  /** X20 · `zorunlu-akis.okuyucu` › `kapsamOku` — yalnız kapsam (sembolsüz, 2 Redis okuması). Atabilir; çağıran yutar. */
  kapsamOku(from: number, to: number, simdi: number): Promise<{ kismi: boolean; kapsamBas: number | null }>;
}

const liqSym = (s: string): s is LiqSym => (LIQ_SYMS as readonly string[]).includes(s);

/** Üretim okuyucuları: işçinin dinlemediği sembol (LIQ_SYMS dışı) → okuma yok (null → `part`), uydurma sıfır değil. */
export function varsayilanP15Okuyuculari(): P15Okuyuculari {
  return {
    akisOku: async (s, yon, from, to, simdi) => (liqSym(s) ? akisOku(s, yon, from, to, simdi) : null),
    // S-P15-M2: 3 sn ortak bellek + IP bütçesi (`p15.perp.ts`); ağırlık 1/okuma.
    // #436 istisna: Binance IP bütçesi / önbellek ömrü borsanın duvar saatiyle sayılır; sunum ofseti buraya girmez (Train duvar saatinde, #436 yol 1).
    takerPayi: (s, aralik, acilisMs) => perpTakerPayiBellekli(s, aralik, acilisMs, Date.now()),
    sonEmirler: (ss, n, simdi) => sonZorunluEmirler(ss.filter(liqSym), n, simdi),
    kapsamOku: (from, to, simdi) => kapsamOku(from, to, simdi),
  };
}

export interface P15IcKarari {
  akis: AkisRozeti;
  takerPayi: number | null;
}

/** Pencere `[kirilimMumMs, to]` akışı + kırılım mumunun taker payı → iç karar. Hata atmaz (K4). */
export async function p15IcKarari(
  o: P15Okuyuculari,
  c: { sembol: string; yon: 1 | -1; kirilimMumMs: number },
  aralik: string,
  to: number,
  simdi: number,
): Promise<P15IcKarari> {
  const [okuma, taker] = await Promise.all([
    o.akisOku(c.sembol, c.yon, c.kirilimMumMs, to, simdi).catch((error) => {
      logger.warn('sk.train.p15_akis_okunamadi', { sembol: c.sembol, error: String((error as Error)?.message ?? error) });
      return null;
    }),
    o.takerPayi(c.sembol, aralik, c.kirilimMumMs).catch(() => null),
  ]);
  return { akis: akisRozeti(okuma), takerPayi: taker ? taker.pay : null };
}

const ROZET_MEMO_MS = 1000;
let rozetMemo = new WeakMap<P15Okuyuculari, Map<string, { anMs: number; p: Promise<P15IcKarari> }>>();

/**
 * S-P15-M2 (denetim N3 · d1 E2 c): açık çağrının CANLI rozeti (bekleme) — pencere [kırılım mumu, şimdi]; aynı çağrı için
 * 1 sn paylaşılır (her GET /sefer'de yeni Redis + taker okuması yok). Seçimde donan rozet bu bellekten GEÇMEZ (`p15IcKarari`).
 */
export function p15CanliRozet(o: P15Okuyuculari, c: { sembol: string; yon: 1 | -1; kirilimMumMs: number }, aralik: string, simdi: number): Promise<P15IcKarari> {
  const m = rozetMemo.get(o) ?? new Map<string, { anMs: number; p: Promise<P15IcKarari> }>();
  rozetMemo.set(o, m);
  const anahtar = `${c.sembol}|${c.yon}|${c.kirilimMumMs}|${aralik}`;
  const v = m.get(anahtar);
  if (v && simdi - v.anMs < ROZET_MEMO_MS && simdi >= v.anMs) return v.p;
  const p = p15IcKarari(o, c, aralik, simdi, simdi);
  m.set(anahtar, { anMs: simdi, p });
  for (const [k, x] of m) if (simdi - x.anMs > 60_000) m.delete(k);
  return p;
}

export interface P15NobetAkisi {
  akisKapsam: { tam: boolean; kapsamBas: number | null } | null;
  sonEmirler: SonZorunluEmir[];
  buMum: Array<{
    sembol: string; mumMs: number; short$: number | null; long$: number | null; nShort: number | null; nLong: number | null; kismi: boolean; takerPayi: number | null;
  }>;
}

const NOBET_MEMO_MS = 1000;
const nobetMemo = new Map<string, { anMs: number; p: Promise<P15NobetAkisi> }>();

/**
 * Nöbetin akış kısmı: açık mumun açılışından şimdiye (`mumMs`) sembol başına zorla çıkan short (BUY) / long (SELL),
 * taker payı; kapsam = ilk sembolün okumasının `kismi`si (tek WS bağlantısı üç sembolü birlikte dinler);
 * son emirler ≤ `n`. Aynı (semboller · mum) için 1 sn paylaşılır.
 */
export function p15Nobet(o: P15Okuyuculari, semboller: readonly string[], aralik: string, ivMs: number, simdi: number, n = 4): Promise<P15NobetAkisi> {
  const mumMs = Math.floor(simdi / ivMs) * ivMs;
  const anahtar = `${semboller.join(',')}|${aralik}|${mumMs}`;
  const m = nobetMemo.get(anahtar);
  if (m && simdi - m.anMs < NOBET_MEMO_MS && simdi >= m.anMs) return m.p;
  const p = (async (): Promise<P15NobetAkisi> => {
    const okumalar = await Promise.all(
      semboller.map((s) => o.akisOku(s, 1, mumMs, simdi, simdi).catch(() => null)),
    );
    const takerler = await Promise.all(semboller.map((s) => o.takerPayi(s, aralik, mumMs).catch(() => null)));
    const sonEmirler = await o.sonEmirler(semboller, n, simdi).catch(() => [] as SonZorunluEmir[]);
    const ilk = okumalar[0] ?? null;
    return {
      akisKapsam: ilk ? { tam: !ilk.kismi, kapsamBas: ilk.kapsamBas } : null,
      sonEmirler: sonEmirler.slice(0, n),
      buMum: semboller.map((s, i) => {
        const r = okumalar[i] ?? null;
        return {
          sembol: s, mumMs,
          short$: r ? r.sikisan$ : null, long$: r ? r.karsi$ : null, nShort: r ? r.nSikisan : null, nLong: r ? r.nKarsi : null,
          kismi: r ? r.kismi : true,
          takerPayi: takerler[i] ? takerler[i]!.pay : null,
        };
      }),
    };
  })();
  nobetMemo.set(anahtar, { anMs: simdi, p });
  for (const [k, v] of nobetMemo) if (simdi - v.anMs > 60_000) nobetMemo.delete(k);
  return p;
}

const KART_MEMO_MS = 1000;
let kartMemo = new WeakMap<P15Okuyuculari, Map<string, { anMs: number; p: Promise<{ tam: boolean; kapsamBas: number | null } | null> }>>();

/**
 * X20 · S-P15-K (P15-PLAN §2 kare 1, pilot :697): ders kartının akış kapsam satırı — açık mumun açılışından şimdiye dinleme
 * tek aralıkla örtülüyor mu (nöbetin `akisKapsam`ıyla aynı pencere). Ham olay okumaz, taker/son emir okumaz: 2 Redis okuması;
 * aynı (okuyucu · mum) için 1 sn paylaşılır → `GET /dersler` seli Redis'e en çok saniyede 2 okuma bindirir. HATA ATMAZ:
 * okunamazsa null (kart «—»).
 */
export function p15KartKapsam(o: P15Okuyuculari, ivMs: number, simdi: number): Promise<{ tam: boolean; kapsamBas: number | null } | null> {
  const mumMs = Math.floor(simdi / ivMs) * ivMs;
  const m = kartMemo.get(o) ?? new Map<string, { anMs: number; p: Promise<{ tam: boolean; kapsamBas: number | null } | null> }>();
  kartMemo.set(o, m);
  const anahtar = `${ivMs}|${mumMs}`;
  const v = m.get(anahtar);
  if (v && simdi - v.anMs < KART_MEMO_MS && simdi >= v.anMs) return v.p;
  const p = Promise.resolve()
    .then(() => o.kapsamOku(mumMs, simdi, simdi))
    .then((k) => ({ tam: !k.kismi, kapsamBas: k.kapsamBas }))
    .catch((error) => {
      logger.warn('sk.train.p15_kart_kapsam_okunamadi', { error: String((error as Error)?.message ?? error) });
      return null;
    });
  m.set(anahtar, { anMs: simdi, p });
  for (const [k, x] of m) if (simdi - x.anMs > 60_000) m.delete(k);
  return p;
}

/** Testler: kart kapsam belleğini boşalt. */
export function p15KartBelleginiSil(): void {
  kartMemo = new WeakMap();
}

/** Testler: paylaşılan nöbet belleğini boşalt. */
export function p15NobetBelleginiSil(): void {
  nobetMemo.clear();
  rozetMemo = new WeakMap();
}
