/**
 * TRAIN · TUR ATAMASI — SAF (Blok 517 A3, 2026-10-27) — KARAR-NOTU-517 §2 · KUYRUK 24.
 *
 * Aile için TEK kural: bir kayıt SAYILDIĞI ANDA (seçim var ve «none/YOK»
 * değil — pilot `counted`, P15:464 · P03:436 · P18:527) bir `{turNo, yer}`
 * alır; yer kayda yazılır ve bir daha değişmez. Sıradaki yer, seferde bugüne
 * kadar verilmiş EN BÜYÜK yerden türer (geçerli kayıt sayısından değil):
 * sonradan VOID olan kayıt yerinde kalır, sonrakileri kaydırmaz, boşalan yer
 * yeniden verilmez. Tur tamam = BOYU yer verilmiş ve hepsi terminal.
 *
 * Kalıplar tur/yer hesabını yalnız bu modül üzerinden yapar (nöbet:
 * `tests/sk/sk-train-tur-atama.test.ts` kaynak taraması).
 */

export interface TurYeri {
  turNo: number;
  yer: number;
}

/** JSON'dan okunan değer geçerli bir yer mi (pozitif tamsayılar); değilse null. */
export function gecerliTurYeri(x: unknown): TurYeri | null {
  if (!x || typeof x !== 'object') return null;
  const { turNo, yer } = x as Record<string, unknown>;
  return Number.isSafeInteger(turNo) && Number.isSafeInteger(yer) && (turNo as number) >= 1 && (yer as number) >= 1
    ? { turNo: turNo as number, yer: yer as number }
    : null;
}

const sira = (y: TurYeri, boyu: number) => (y.turNo - 1) * boyu + y.yer;

/** Verilmiş en büyük yerden sonraki yer; hiç yoksa {1, 1}. */
export function siradakiTurYeri(verilenler: readonly (TurYeri | null | undefined)[], boyu: number): TurYeri {
  if (!Number.isSafeInteger(boyu) || boyu < 1) throw new RangeError(`tur boyu geçersiz: ${boyu}`);
  let enBuyuk: TurYeri | null = null;
  for (const y of verilenler) if (y && (!enBuyuk || sira(y, boyu) > sira(enBuyuk, boyu))) enBuyuk = y;
  if (!enBuyuk) return { turNo: 1, yer: 1 };
  return enBuyuk.yer < boyu ? { turNo: enBuyuk.turNo, yer: enBuyuk.yer + 1 } : { turNo: enBuyuk.turNo + 1, yer: 1 };
}

/** Yaz-bir-kez: kayıtta farklı bir yer zaten yazılıysa RangeError. */
export function turYeriniYaz<T extends { turYeri?: unknown }>(kayit: T, yer: TurYeri): T & { turYeri: TurYeri } {
  const onceki = gecerliTurYeri(kayit.turYeri);
  if (onceki && (onceki.turNo !== yer.turNo || onceki.yer !== yer.yer)) {
    throw new RangeError(`tur yeri bir kez yazılır: {${onceki.turNo},${onceki.yer}} → {${yer.turNo},${yer.yer}}`);
  }
  return { ...kayit, turYeri: { turNo: yer.turNo, yer: yer.yer } };
}

/**
 * Kayıtların yerleri, kayıt sırasıyla. Yeri yazılmamış ama SAYILAN eski kayıt
 * (A3 öncesi) sırası geldiğinde en büyük verilenden sonraki yeri SANAL alır
 * (göç yok; eski kayıtlar yeni kayıtlardan önce gelir). Sayılmayan → null.
 */
export function yerleriCoz<T>(kayitlar: readonly T[], yerOf: (k: T) => TurYeri | null, sayildiMi: (k: T) => boolean, boyu: number): (TurYeri | null)[] {
  const verilen: TurYeri[] = [];
  return kayitlar.map((k) => {
    const y = yerOf(k) ?? (sayildiMi(k) ? siradakiTurYeri(verilen, boyu) : null);
    if (y) verilen.push(y);
    return y;
  });
}

export function turUyeleri<T extends { turYeri: TurYeri | null }>(kayitlar: readonly T[], turNo: number): T[] {
  return kayitlar.filter((k) => k.turYeri?.turNo === turNo).sort((a, b) => a.turYeri!.yer - b.turYeri!.yer);
}

/** Tur tamam: BOYU yer verilmiş ve hepsi terminal (VOID dâhil). */
export function turTamamMi(kayitlar: readonly { turYeri: TurYeri | null; terminal: boolean }[], turNo: number, boyu: number): boolean {
  const u = turUyeleri(kayitlar, turNo);
  return u.length >= boyu && u.every((k) => k.terminal);
}

/** n'inci kaydın turu (P04: her kayıt yer alır → `ceil(n/boyu)`). */
export const siraninTuru = (n: number, boyu: number): number => Math.ceil(n / boyu);

/**
 * Blok 532: n'inci kaydın yeri (P04: her kayıt yer alır) → `{ceil(n/boyu), ((n−1) mod boyu)+1}`.
 * `siradakiTurYeri` ile aynı sıra: n'inci kayıt, n−1 kayıttan sonra verilen yerdir.
 */
export function siraninTurYeri(n: number, boyu: number): TurYeri {
  if (!Number.isSafeInteger(n) || n < 1) throw new RangeError(`sıra geçersiz: ${n}`);
  if (!Number.isSafeInteger(boyu) || boyu < 1) throw new RangeError(`tur boyu geçersiz: ${boyu}`);
  return { turNo: siraninTuru(n, boyu), yer: ((n - 1) % boyu) + 1 };
}

/**
 * Motor kancası (iki motor aynı noktada çağırır: karar adımı eklendikten
 * sonra, yazımdan önce, sefer kilidi altında). Önceki durum yer taşımıyorsa
 * ve yeni durum SAYILIYORSA, kardeşlerin (aynı sefer + aynı kalıp, sıra
 * sırasıyla, bu tur hariç) yerlerinden sıradaki yeri yeni duruma yazar.
 */
export function turYeriAta<S>(
  kanca: { boyu: number; sayildiMi: (durumVerisi: S) => boolean },
  oncekiDurum: S,
  yeniDurum: S,
  kardesler: readonly S[],
): S {
  if (gecerliTurYeri((oncekiDurum as { turYeri?: unknown } | null)?.turYeri)) return yeniDurum;
  if (!kanca.sayildiMi(yeniDurum)) return yeniDurum;
  const yerler = yerleriCoz(kardesler, (d) => gecerliTurYeri((d as { turYeri?: unknown } | null)?.turYeri), kanca.sayildiMi, kanca.boyu);
  return turYeriniYaz(yeniDurum as S & { turYeri?: unknown }, siradakiTurYeri(yerler, kanca.boyu)) as S;
}
