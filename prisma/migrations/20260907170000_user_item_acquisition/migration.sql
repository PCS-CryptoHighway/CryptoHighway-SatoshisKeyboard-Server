-- PK-doktrin-09 / 1. madde — KAZANIM İZİ. Kazanılmış parça ile satın alınmış
-- parça ekranda BİREBİR AYNI görünüyordu; oyuncunun kanıtı hiçbir yerde
-- tutulmuyordu.
--
-- NİYE İKİNCİ BİR KOLON (`origin` ZATEN VAR):
-- `origin` "bu kopya NAKİT rayında mı geldi, Gold rayında satılabilir mi"
-- sorusudur ve karışımda EN KISITLAYICI olan (`PURCHASE`) yapışır — para
-- güvenliği. `acquisition` ise "oyuncu bunu KAZANDI mı" sorusudur ve karışımda
-- EN GÜÇLÜ KAZANIM yapışır — mülkiyet kanıtı. İKİ KAFES ZIT YÖNLERDEDİR;
-- tek alan ikisini birden taşıyamaz. Gerekçenin tamamı:
-- src/features/user/item/kazanim.ts
--
-- BACKFILL DÜRÜSTLÜĞÜ: mevcut satırların NASIL geldiği kayıtlı değil. Hepsine
-- `EARNED_DROP` yazmak bir KANIT UYDURMAK olurdu ([[user_zorluk_gece_bekcisi]]
-- "sahte olamaz"). Bu yüzden bilinmeyen satır `UNKNOWN` doğar ve UNKNOWN
-- ROZET BASMAZ. Tek istisna ÖLÇÜLEBİLİR olandır: `origin='PURCHASE'` satırları
-- gerçek parayla geldiğini KAYITLI biliyor.
--
-- IF NOT EXISTS: göç iki kez koşarsa düşmez (M-2 dersi).
ALTER TABLE "UserItem" ADD COLUMN IF NOT EXISTS "acquisition" TEXT NOT NULL DEFAULT 'UNKNOWN';
ALTER TABLE "UserItem" ADD COLUMN IF NOT EXISTS "sourceLabel" TEXT;

-- Ölçülebilir tek backfill. `origin` sözlüğü iki değerlidir (EARNED|PURCHASE);
-- EARNED satırları için elimizde HİÇBİR kanıt yok, bu yüzden UNKNOWN kalırlar.
UPDATE "UserItem" SET "acquisition" = 'PURCHASED_CASH'
 WHERE "origin" = 'PURCHASE' AND "acquisition" = 'UNKNOWN';

-- Rozet sorgusu: kazanılmış satırlar. Kısmi indeks — tablo büyürken tarama
-- yalnız rozet basan satırlara iner.
CREATE INDEX IF NOT EXISTS "idx_useritem_acquisition_earned"
    ON "UserItem" ("userId", "acquisition")
 WHERE "acquisition" LIKE 'EARNED%';
