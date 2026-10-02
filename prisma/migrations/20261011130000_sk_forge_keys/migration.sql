-- SK (2.0) · S2-k Quantum Reforge KEYS + aynı-eşya malzemesi + hediye paketi
-- (dal `sk-forge-keys`, 2026-10-02; denetim DENETIM-EKSILTME-2026-10-01 S2-k).
--
-- 🔒 YALNIZ EKLEME: iki enum değeri + üç nullable/DEFAULT'lu sütun + bir kısmi
--   tekil indeks. Hiçbir sütun, değer, indeks silinmez ya da daraltılmaz;
--   mevcut satırlara veri yazılmaz.
--   · `SkKeyboardStatus` + `CONSUMED`: Quantum Reforge'da malzeme olarak
--     harcanan aynı-eşya kopyası (prototip "The copy is used up"). Satır
--     SİLİNMEZ — vuruş defteri (`SkForgeLog`) ona bağlı kalır.
--   · `SkPackCurrency` + `KEYS`: paket KEYS fiyatı (prototip 1,5 / 2,5 KEYS);
--     tutar `price`/`chainFee` sütunlarında keyUnits (1 KEYS = 1e8; 2,51e8 Int'e sığar).
--   · `SkWallet.giftPackOpenedAt`: cüzdan başına bir kez ücretsiz Cosmetic Pack.
--   · `SkForgeLog.materialKeyboardId`: vuruşta harcanan aynı-eşya kopyası (yoksa
--     NULL = Copy Scroll). FK YOK: `keyboard` ilişkisi adsız ve tek; ikinci
--     ilişki mevcut satırı değiştirmeyi gerektirirdi (add-only).
--   · `SkPackOpening.gift` + kısmi tekil: oyuncu başına tek hediye açılışı.
--
-- ⚠ Ad: `sk`deki en son göç `20261010120000_sk_m5`; bu dilime atanan damga
--   `20261011130000` (orkestra). ⚠ IDEMPOTENT: `IF NOT EXISTS` kalıbı.

ALTER TYPE "SkKeyboardStatus" ADD VALUE IF NOT EXISTS 'CONSUMED';

ALTER TYPE "SkPackCurrency" ADD VALUE IF NOT EXISTS 'KEYS';

ALTER TABLE "SkWallet" ADD COLUMN IF NOT EXISTS "giftPackOpenedAt" TIMESTAMP(3);

ALTER TABLE "SkForgeLog" ADD COLUMN IF NOT EXISTS "materialKeyboardId" TEXT;

ALTER TABLE "SkPackOpening" ADD COLUMN IF NOT EXISTS "gift" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS "SkPackOpening_one_gift_per_user" ON "SkPackOpening"("userId") WHERE "gift";
