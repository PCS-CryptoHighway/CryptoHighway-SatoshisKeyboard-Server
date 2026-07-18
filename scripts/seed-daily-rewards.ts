/**
 * FAZ-2 — Daily Return 28-gün ödül takvimi seed'i (yeniden çalıştırılabilir).
 *
 *   npx tsx scripts/seed-daily-rewards.ts
 *
 * DAILY_RETURN_CALENDAR (daily-return.config.ts) tek kaynaktır; bu script
 * DB'yi o sabite upsert'ler. Çalıştırmadan ÖNCE her itemCode'un Item
 * tablosunda mevcut + ACTIVE olduğunu doğrular — eksikse HATA ile çıkar
 * (runtime'da addUserItemByCode 404'ünü seed anında yakala).
 */

import prisma from '../src/core/config/db';
import { DAILY_RETURN_CALENDAR, DAILY_RETURN_GOLD_TOTAL } from '../src/features/daily-return/daily-return.config';

async function main() {
  // İçerik doğrulaması — takvimdeki her item gerçek ve aktif olmalı.
  const codes = [...new Set(DAILY_RETURN_CALENDAR.flatMap(s => s.items.map(i => i.itemCode)))];
  for (const code of codes) {
    const item = await prisma.item.findUnique({ where: { itemCode: code } });
    if (!item) throw new Error(`Takvimdeki item DB'de yok: ${code}`);
    if (item.status !== 'ACTIVE') throw new Error(`Takvimdeki item ACTIVE değil: ${code} (${item.status})`);
  }

  const goldSum = DAILY_RETURN_CALENDAR.reduce((a, s) => a + s.gold, 0);
  if (goldSum !== DAILY_RETURN_GOLD_TOTAL) {
    throw new Error(`Gold toplamı sabitle uyuşmuyor: ${goldSum} != ${DAILY_RETURN_GOLD_TOTAL}`);
  }

  for (const slot of DAILY_RETURN_CALENDAR) {
    await prisma.dailyReturnSlot.upsert({
      where: { day: slot.day },
      update: { gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
      create: { day: slot.day, gold: slot.gold, itemsJson: slot.items, milestone: slot.milestone },
    });
  }

  const count = await prisma.dailyReturnSlot.count();
  console.log(`Seed tamam: ${count} slot, toplam ${goldSum} Gold, item kodları: ${codes.join(', ')}`);
}

main()
  .catch(e => {
    console.error('SEED HATASI:', e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    process.exit();
  });
