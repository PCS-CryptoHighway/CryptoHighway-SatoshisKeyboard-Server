/**
 * TRAIN · ZORUNLU AKIŞ (forceOrder) KAYDI — SAF (Blok 517 A2, 2026-10-27) —
 * `KARAR-NOTU-517-OYUN-DILIMI-2026-10-27.md` §1 · KUYRUK 16 · D7 şart 1 + 2.
 *
 * Bu dosya Redis'e DOKUNMAZ ve saat okumaz: mesaj ayrıştırma, anahtar adları,
 * Lua betikleri (metin), bekleme aritmetiği, kapsam ve kaynak seçimi kuralları.
 * İşçi (`workers/sk-zorunlu-akis.worker.ts`) yazar, okuyucu
 * (`zorunlu-akis.okuyucu.ts`) okur; ikisi de kuralı buradan alır.
 *
 * Gerçeklik sınırı (§0): Binance tasfiye akışı sembol başına 1000 ms'de YALNIZ
 * SON tasfiyeyi yayınlar ⇒ her toplam ALT SINIRDIR. Kamu geçmiş ucu yok ⇒
 * geri doldurma 0; kopuş deliği kalıcıdır ve okuyucu orayı «kısmi» der.
 */

/** Dinlenen semboller (D7 ders 2 · az başla). Genişletme ölçümle, ayrı karar. */
export const LIQ_SYMS = ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'] as const;
export type LiqSym = (typeof LIQ_SYMS)[number];

/** Sembol başına akış + 1 sn nabız (`!forceOrder@arr` değil — yalnız gereken veri, D7 ders 3). */
export const LIQ_AKIS_URL =
  'wss://fstream.binance.com/market/stream?streams=btcusdt@forceOrder/ethusdt@forceOrder/solusdt@forceOrder/btcusdt@markPrice@1s';

/** Canlı önek; testler ve canlı kanıt kendi öneklerini verir. */
export const LIQ_ONEK = 'sk:liq';
/** Ham olay saklama: 3 sa (pilot `LIQ_KEEP_MS`, P15:403). */
export const LIQ_KEEP_MS = 3 * 3600000;
/** Dakika toplamı ve kapsam aralıkları: 7 gün. */
export const LIQ_DK_TTL_S = 7 * 86400;
export const LIQ_KAPSAM_KEEP_MS = 7 * 86400000;
/** Sessizlik eşiği (pilot :439 10 sn) — nabız akışına bakar. */
export const SESSIZ_MS = 10_000;
export const BEKCI_MS = 2_000;
export const BAYRAK_MS = 15_000;
export const OZET_MS = 60_000;
/** `fails` yalnız bu kadar canlı kalan bağlantıda sıfırlanır (çırpınma sayacı sıfırlayamaz). */
export const CANLI_SIFIR_MS = 60_000;
export const TAVAN_FAILS = 10;
export const SOGUMA_MS = 5 * 60000;
/** Ham yolun budama payı: budamanın yarıda kestiği pencere ham yoldan okunmaz. */
export const HAM_PAY_MS = 60_000;
export const DK_MS = 60_000;
export const MIKRO = 1e6;

export const liqAnahtar = (onek: string) => ({
  ham: (sym: string) => `${onek}:ham:${sym}`,
  dk: (sym: string, dkMs: number) => `${onek}:dk:${sym}:${dkMs}`,
  kapsam: `${onek}:kapsam`,
  kapsamAcik: `${onek}:kapsam:acik`,
  durum: `${onek}:durum`,
});

export type Yon = 'BUY' | 'SELL';
export interface TasfiyeOlayi {
  sym: LiqSym;
  T: number;
  S: Yon;
  usdMikro: number;
  E: number;
}
export type AkisMesaji = { tur: 'nabiz' } | { tur: 'tasfiye'; olay: TasfiyeOlayi } | { tur: 'atla' };

const sonluPozitif = (x: number) => Number.isFinite(x) && x > 0;

/**
 * Birleşik akış çerçevesi `{stream, data}` → nabız / tasfiye / atla.
 * Tasfiye ayrıştırması pilot `onForce` aynen: `q = z‖q`, `p = ap‖p`, ikisi > 0.
 */
export function akisMesajiCoz(ham: string): AkisMesaji {
  let c: unknown;
  try {
    c = JSON.parse(ham);
  } catch {
    return { tur: 'atla' };
  }
  const d = (c as { data?: Record<string, unknown> } | null)?.data;
  if (!d || typeof d !== 'object') return { tur: 'atla' };
  if (d.e === 'markPriceUpdate') return { tur: 'nabiz' };
  if (d.e !== 'forceOrder') return { tur: 'atla' };
  const o = d.o as Record<string, unknown> | undefined;
  if (!o || typeof o !== 'object') return { tur: 'atla' };
  const sym = o.s as string;
  if (!(LIQ_SYMS as readonly string[]).includes(sym)) return { tur: 'atla' };
  const q = +((o.z as string) || (o.q as string));
  const p = +((o.ap as string) || (o.p as string));
  if (!sonluPozitif(q) || !sonluPozitif(p)) return { tur: 'atla' };
  const T = +(o.T as number) || +(d.E as number);
  const E = +(d.E as number) || T;
  if (!sonluPozitif(T)) return { tur: 'atla' };
  const S = o.S;
  if (S !== 'BUY' && S !== 'SELL') return { tur: 'atla' };
  const usdMikro = Math.round(q * p * MIKRO);
  if (!Number.isSafeInteger(usdMikro) || usdMikro <= 0) return { tur: 'atla' };
  return { tur: 'tasfiye', olay: { sym: sym as LiqSym, T, S, usdMikro, E } };
}

/** Ham ZSET üyesi `T|S|usdMikro|E` (tekrar-güvenli kimlik). */
export const hamUye = (o: TasfiyeOlayi) => `${o.T}|${o.S}|${o.usdMikro}|${o.E}`;
export function hamUyeCoz(u: string): { T: number; S: Yon; usdMikro: number } | null {
  const [t, s, m] = u.split('|');
  const T = Number(t);
  const usdMikro = Number(m);
  if (!Number.isFinite(T) || (s !== 'BUY' && s !== 'SELL') || !Number.isSafeInteger(usdMikro)) return null;
  return { T, S: s, usdMikro };
}

export const dakikaBasi = (ms: number) => Math.floor(ms / DK_MS) * DK_MS;

/** Yeniden bağlanma beklemesi: `min(15 sn, 1,5 sn × fails)` (pilot `perpAkis`). */
export const yenidenBaglanmaMs = (fails: number) => Math.min(15_000, 1_500 * Math.max(1, fails));

/**
 * YAZ betiği — olay ve `kapsam:acik.son` AYNI atomik çağrıda (DÜZELT-2).
 * KEYS: acik, ham, dk · ARGV: from, now, tasfiye(0/1), T, uye, yon(b/s), usdMikro, budamaOncesi, dkTtl.
 * Döner: eklendi (0/1). `ZADD NX` 0 ise toplam DEĞİŞMEZ (aynı olay iki kez gelirse).
 */
export const LIQ_YAZ_LUA = `
redis.call('HSET', KEYS[1], 'from', ARGV[1], 'son', ARGV[2])
if ARGV[3] ~= '1' then return 0 end
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', '(' .. ARGV[8])
local eklendi = redis.call('ZADD', KEYS[2], 'NX', ARGV[4], ARGV[5])
if eklendi == 1 then
  redis.call('HINCRBY', KEYS[3], ARGV[6] .. 'm', ARGV[7])
  redis.call('HINCRBY', KEYS[3], 'n' .. ARGV[6], 1)
  redis.call('EXPIRE', KEYS[3], ARGV[9])
end
return eklendi
`;

/**
 * KAPAT betiği — açık aralığı Redis'teki SON BAŞARILI `son` ile kapatır.
 * KEYS: acik, kapsam · ARGV: sebep, budamaOncesi.
 * `acik` yoksa no-op (idempotent: terminate + close ikinci kapanış yazmaz).
 * Döner: {from, son} ya da nil.
 */
export const LIQ_KAPAT_LUA = `
local from = redis.call('HGET', KEYS[1], 'from')
local son = redis.call('HGET', KEYS[1], 'son')
if not from or not son then
  redis.call('DEL', KEYS[1])
  return nil
end
redis.call('ZADD', KEYS[2], from, from .. ':' .. son .. ':' .. ARGV[1])
redis.call('DEL', KEYS[1])
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', '(' .. ARGV[2])
return {from, son}
`;

export type KapanisSebebi = 'sessiz' | 'kopus' | 'redis' | 'bayrak' | 'dur' | 'yeniden-baslama';

export interface KapsamAraligi {
  from: number;
  to: number;
  sebep: string;
}
export function kapsamUyeCoz(u: string): KapsamAraligi | null {
  const [f, t, ...s] = u.split(':');
  const from = Number(f);
  const to = Number(t);
  if (!Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  return { from, to, sebep: s.join(':') };
}

/**
 * KISMİ KURALI (§1.5, DÜZELT-1). Kapanmış aralığın bitişi kayıtlı `to`; açık
 * aralığın bitişi taze ise (`simdi − son ≤ SESSIZ_MS`) `simdi`, bayatsa `son`.
 * Pencere TEK aralıkla örtülüyorsa tam; değilse kısmi. `kapsamBas` = `to`yu
 * örten aralığın başı (yoksa null).
 */
export function kapsamHesapla(
  kapali: readonly KapsamAraligi[],
  acik: { from: number; son: number } | null,
  from: number,
  to: number,
  simdi: number,
): { kismi: boolean; kapsamBas: number | null } {
  if (to > simdi) throw new RangeError(`to (${to}) > simdi (${simdi}): gelecek ölçülmez`);
  const araliklar = kapali.map((a) => ({ from: a.from, bitis: a.to }));
  if (acik) araliklar.push({ from: acik.from, bitis: simdi - acik.son <= SESSIZ_MS ? simdi : acik.son });
  const tam = araliklar.some((a) => a.from <= from && a.bitis >= to);
  const orten = araliklar.filter((a) => a.from <= to && a.bitis >= to).sort((x, y) => y.from - x.from)[0];
  return { kismi: !tam, kapsamBas: orten ? orten.from : null };
}

/**
 * KAYNAK SEÇİMİ (şart 1). `from ≥ simdi − 3 sa + 60 sn` → ham; daha eski →
 * yalnız dakikaya hizalı `from` ve `to+1` ile `dk`; hizasız eski sınır → null
 * («ölçülemedi», uydurma oran yok).
 */
export function kaynakSec(from: number, to: number, simdi: number): 'ham' | 'dk' | null {
  if (from >= simdi - LIQ_KEEP_MS + HAM_PAY_MS) return 'ham';
  if (from % DK_MS === 0 && (to + 1) % DK_MS === 0) return 'dk';
  return null;
}

/** `dk` yolu kovaları: `from … to−59999`, adım 1 dk. */
export function dkKovalari(from: number, to: number): number[] {
  const k: number[] = [];
  for (let m = from; m <= to - (DK_MS - 1); m += DK_MS) k.push(m);
  return k;
}
