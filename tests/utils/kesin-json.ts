/**
 * Kesin Json nöbetinin ortak ölçüsü (DENETIM-PRISMA-JSON-2026-10-02).
 *
 * Prisma Json YAZIMI her double'ı 16 anlamlı haneye kırpar; bu yüzden Prisma ile
 * yazılmış bir sütunda 17 hane GEREKTİREN sayı hiç bulunamaz. Ham `::jsonb`
 * yazımında bulunur. `onYediHane` bu farkı sayar: gerçek bir turdan sonra > 0
 * çıkması, yazımın Prisma'dan geçmediğinin (kırpmaya duyarlı) kanıtıdır.
 */
import prisma from '../../src/core/config/db';
import { KESIN_JSON_SUTUNLARI, type KesinJsonSutunu, type KesinJsonTablosu } from '../../src/utils/kesinJson';

/** 16 haneye yuvarlanınca değişen sayı (Prisma'nın kırpacağı değer). */
export const kirpilir = (v: number): boolean => Number.isFinite(v) && Number(v.toPrecision(16)) !== v;

/** Değerin içindeki, 16 haneye kırpılınca değişen sayıların adedi. */
export function onYediHane(x: unknown): number {
  if (typeof x === 'number') return kirpilir(x) ? 1 : 0;
  if (Array.isArray(x)) return x.reduce((n: number, v) => n + onYediHane(v), 0);
  if (x && typeof x === 'object') return Object.values(x).reduce((n: number, v) => n + onYediHane(v), 0);
  return 0;
}

/** Prisma Json yazımının etkisi: her double 16 anlamlı haneye. */
export const kirp = <T>(o: T): T => JSON.parse(JSON.stringify(o), (_k, v) => (typeof v === 'number' ? Number(v.toPrecision(16)) : v));

/** Sütunun Postgres metni (`::text`) — Prisma okumasından bağımsız, `JSON.parse` birebir. */
export async function hamJsonlar<T extends KesinJsonTablosu>(
  tablo: T,
  sutun: KesinJsonSutunu<T>,
): Promise<{ id: string; deger: unknown }[]> {
  if (!(KESIN_JSON_SUTUNLARI[tablo] as readonly string[]).includes(sutun)) throw new RangeError(`${tablo}.${sutun}`);
  const satirlar = await prisma.$queryRawUnsafe<{ id: string; t: string | null }[]>(
    `SELECT "id", "${sutun}"::text AS t FROM "${tablo}" WHERE "${sutun}" IS NOT NULL ORDER BY "id"`,
  );
  return satirlar.map((r) => ({ id: r.id, deger: JSON.parse(r.t as string) }));
}

/** Tablonun sütunundaki bütün satırlarda kırpmaya duyarlı sayı adedi. */
export async function sutundaOnYediHane<T extends KesinJsonTablosu>(tablo: T, sutun: KesinJsonSutunu<T>): Promise<{ satir: number; hane17: number }> {
  const r = await hamJsonlar(tablo, sutun);
  return { satir: r.length, hane17: r.reduce((n, x) => n + onYediHane(x.deger), 0) };
}
