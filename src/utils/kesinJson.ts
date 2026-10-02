/**
 * Kayıpsız Json yazımı — Prisma `Json` YAZIMI JS double'ını 16 anlamlı haneye
 * kırpar (DENETIM-PRISMA-JSON-2026-10-02 › M1/M2: `0.1 + 0.2 → 0.3`,
 * `291.57555175935573 → 291.5755517593557`; 17 hane gereken her değer).
 * `JSON.stringify` en kısa gidiş-dönüş gösterimini verir; metin ham SQL ile
 * `::jsonb` olarak yazılır. Postgres jsonb'yi ve Prisma OKUMASINI birebir taşır
 * (M7) → okuma yolları değişmez.
 *
 * Kalıp (sk-train `jsonbYaz`): satır Prisma ile yer tutucuyla (`{}` / `[]` /
 * `Prisma.DbNull`) AYNI transaction'da yazılır, ardından bu yardımcı gerçek
 * değeri koyar. Okuma bekleyen çağıran satırı yeniden okur.
 *
 * Tablo ve sütun adları SQL'e metin olarak girer → yalnız aşağıdaki sabit
 * listeden (derleme anında tip, koşuda yeniden denetlenir). Değer parametredir.
 * Nöbet: tests/sk/prisma-json-kesinlik.test.ts (bu listedeki sütunlara Prisma
 * nesnesiyle yazım yok + kırpmaya duyarlı gerçek turlar).
 */
import { Prisma, PrismaClient } from '@prisma/client';

export const KESIN_JSON_SUTUNLARI = {
  SkStrike: ['position', 'result'],
  SkCutoff: ['lines'],
  SkLfkRun: ['resultJson'],
  SkFocusSession: ['resultJson'],
  SkLfkForgeLog: ['beforeJson', 'afterJson', 'resultJson'],
  SkAgentMessage: ['data'],
  ActiveMission: ['feeSnapshot'],
  SkTreasuryDaily: ['byKind'],
} as const;

export type KesinJsonTablosu = keyof typeof KESIN_JSON_SUTUNLARI;
export type KesinJsonSutunu<T extends KesinJsonTablosu> = (typeof KESIN_JSON_SUTUNLARI)[T][number];

type Db = PrismaClient | Prisma.TransactionClient;

/** `JSON.stringify` — sonlu olmayan sayı (NaN/∞ → sessizce `null`) ve `undefined` reddedilir. */
export function kesinJsonMetni(deger: unknown): string {
  const metin = JSON.stringify(deger, (_k, v) => {
    if (typeof v === 'number' && !Number.isFinite(v)) throw new RangeError(`kesinJson: sonlu olmayan sayı (${v})`);
    if (typeof v === 'bigint') throw new RangeError('kesinJson: bigint Json değildir');
    return v;
  });
  if (metin === undefined) throw new RangeError('kesinJson: değer yok (undefined)');
  return metin;
}

/**
 * `tablo` satırının (`"id" = id`) verilen Json sütunlarını kayıpsız yazar —
 * tek UPDATE. Satır yoksa (0 satır) hata: yer tutucu yazımı atlanmış demektir.
 */
export async function kesinJsonYaz<T extends KesinJsonTablosu>(
  db: Db,
  tablo: T,
  id: string,
  alanlar: Partial<Record<KesinJsonSutunu<T>, unknown>>,
): Promise<void> {
  const izinli = KESIN_JSON_SUTUNLARI[tablo] as readonly string[] | undefined;
  if (!izinli) throw new RangeError(`kesinJson: tablo listede yok: ${String(tablo)}`);
  const atamalar = Object.entries(alanlar as Record<string, unknown>).map(([sutun, deger]) => {
    if (!izinli.includes(sutun)) throw new RangeError(`kesinJson: sütun listede yok: ${tablo}.${sutun}`);
    return Prisma.sql`${Prisma.raw(`"${sutun}"`)} = ${kesinJsonMetni(deger)}::jsonb`;
  });
  if (atamalar.length === 0) throw new RangeError(`kesinJson: ${tablo} için sütun verilmedi`);
  const n = await db.$executeRaw`UPDATE ${Prisma.raw(`"${tablo}"`)} SET ${Prisma.join(atamalar, ', ')} WHERE "id" = ${id}`;
  if (n !== 1) throw new Error(`kesinJson: ${tablo} ${id} yazılamadı (${n} satır)`);
}
