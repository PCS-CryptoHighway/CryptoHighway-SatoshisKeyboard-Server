import { z } from 'zod';

/**
 * Çapa `username`dir — ham `userId` NE İSTENİR NE KABUL EDİLİR.
 *
 * Sebep ölçümdür: sıralama satırı iç anahtarı bilerek siler
 * (`leaderboard.service.ts` → `delete r._userId`), arkadaş satırı ise
 * `friend.id` taşır. Uç `username` üzerinden konuşunca tahta satırına iç
 * anahtarı geri koymak GEREKMEZ — ve bir kimlik sızıntısı yolu hiç doğmaz.
 */
export const seyirciRequestSchema = z.object({
  params: z
    .object({
      username: z.string().trim().min(1).max(64),
    })
    .strict(),
});
