/**
 * Kum havuzu hesabı — presenter'ın sahne hesabı (M5 · S6-c, 2026-10-01; not §3 · §8 D3).
 *
 * `SkKumHavuzu` satırı ELLE yazılır (DB; üretimde Reader). Bu hesap saat
 * ofseti ve sonuç zorlamayı kullanabilir; karşılığında board · kesim · ödül
 * okumalarında YOKTUR. Dışlama OKUMA tarafındadır: oyunun kendi satırları
 * (koşu, maç, pozisyon) yazılır ve gerçektir, yalnız sıralamaya girmez.
 *
 * `disla()` TEK yardımcıdır; bağlı olduğu iki yer (dar dokunuş, DURUM istisna
 * tablosu):
 *   · M3 kesim — `sk-kesim/kesim.kaynak.ts` › `kaynakTak`: her kulvar kaynağı
 *     takılırken sarılır → canlı board, `boards/me`, donan sıra ve ödeme aynı
 *     süzgeçten geçer.
 *   · M4 board — `sk-arena/board.reader.ts` › `kurul`: LFK · Merge Fall · Arena.
 */
import prisma from '../../core/config/db';

export async function kumHavuzuMu(userId: string): Promise<boolean> {
  return (await prisma.skKumHavuzu.count({ where: { userId } })) > 0;
}

/** Kum havuzu hesaplarının satırlarını atar; sıra ve öteki satırlar aynen kalır. */
export async function disla<T extends { userId: string }>(satirlar: readonly T[]): Promise<T[]> {
  if (satirlar.length === 0) return [];
  const idler = [...new Set(satirlar.map((s) => s.userId))];
  const kum = await prisma.skKumHavuzu.findMany({ where: { userId: { in: idler } }, select: { userId: true } });
  if (kum.length === 0) return [...satirlar];
  const dis = new Set(kum.map((k) => k.userId));
  return satirlar.filter((s) => !dis.has(s.userId));
}
