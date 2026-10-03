/**
 * Pro (MARKET) liderliğinin konum yüzdesi — TEK kural (DENETIM-FLOAT-2026-10-02 › A).
 *
 * Önce: tekil kapanış yüzdeyi tam (`Number(toString())`), "hepsini kapat"
 * `toFixed(2)` ile gönderiyordu → aynı pozisyon kapanış biçimine göre farklı
 * `avgPnlPercent` (ölçüldü: 3 000 oyuncuda 2 425 ortalama farklı, ödül
 * sıralamasında 126 rank değişti).
 *
 * Şimdi: `craftedP1x` önce SÜTUN ölçeğine (`Decimal(36,6)`, Postgres yarımı
 * sıfırdan uzağa yuvarlar = `ROUND_HALF_UP`) getirilir — toplu CH_13 yolu
 * bellekteki yuvarlanmamış PnL'i taşır, tekil yol saklanmış satırı; ikisi
 * böylece aynı sayıdan başlar. Sonuç Decimal DİZESİ olarak taşınır (JS
 * `number`'a çevrilmez); `MarketLeaderboard` sütunu 4 haneye kendisi yuvarlar.
 */
import { Prisma } from '@prisma/client';

export const SUTUN_OLCEGI = 6;

export function pnlYuzdesi(craftedP1x: Prisma.Decimal.Value, baseEnergy: Prisma.Decimal.Value): string {
  const crafted = new Prisma.Decimal(craftedP1x).toDecimalPlaces(SUTUN_OLCEGI, Prisma.Decimal.ROUND_HALF_UP);
  return crafted.div(baseEnergy).mul(100).toString();
}
