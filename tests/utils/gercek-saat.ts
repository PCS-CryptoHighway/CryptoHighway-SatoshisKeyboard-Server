/**
 * Kaydırılamayan saate bağlı test (Blok 136 · 2026-10-09).
 *
 * `SK_TEST_NOW` (tests/setup/saat.ts) yalnız bu sürecin `Date`ini kaydırır. Postgres
 * `now()` / Prisma `@default(now())` / `@updatedAt` gerçek saatte kalır. İkisini
 * karşılaştıran test (ör. DB `createdAt` ile süreç "şimdi"si arasındaki pencere)
 * kaydırılmış koşuda ölçecek bir şey bulamaz: o koşuda ATLANIR — ölçülmedi sayılır,
 * yeşil değil. Gerçek saatte aynen koşar.
 *
 * Her kullanım `tests/sk/sk-saat-test.test.ts › GERCEK_SAAT`te dosya + sayı + gerekçe
 * ile durur; yeni, büyüyen ya da bayat kullanım nöbette kırmızı.
 */
export const itGercekSaat: typeof it = process.env.SK_TEST_NOW ? it.skip : it;
