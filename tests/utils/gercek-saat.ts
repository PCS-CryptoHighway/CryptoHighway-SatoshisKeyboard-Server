/**
 * Kaydırılamayan saate bağlı İDDİA (Blok 136 · 2026-10-09).
 *
 * `SK_TEST_NOW` (tests/setup/saat.ts) yalnız bu sürecin `Date`ini kaydırır. Postgres
 * `now()` / Prisma `@default(now())` / `@updatedAt` gerçek saatte kalır. İkisini
 * karşılaştıran iddia (ör. DB `createdAt` ile süreç "şimdi"si arasındaki pencere)
 * kaydırılmış koşuda ölçecek bir şey bulamaz: o koşuda KOŞMAZ — ölçülmedi sayılır,
 * yeşil değil. Testin geri kalanı ve yan etkileri her koşuda aynen işler (sonraki
 * testler ona dayanabilir; bütün testi atlamak onları düşürür — ölçüldü: sk-buyume H2–H5).
 *
 * Her kullanım `tests/sk/sk-saat-test.test.ts › GERCEK_SAAT`te dosya + sayı + gerekçe
 * ile durur; yeni, büyüyen ya da bayat kullanım nöbette kırmızı.
 */
export async function gercekSaatte(iddia: () => unknown): Promise<void> {
  if (process.env.SK_TEST_NOW) return;
  await iddia();
}
