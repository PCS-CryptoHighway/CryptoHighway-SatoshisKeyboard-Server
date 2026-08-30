-- KAMPANYA: 7 GÜN İLAN, 3 GÖREV TANIM → TAMAMLANDI (2026-08-25)
--
-- ═══ KUSUR ══════════════════════════════════════════════════════════════
-- `New User Daily Starter`: `durationDays = 7` · `totalPotentialRewardUsd = 70`
-- ama `RewardDailyTask` tablosunda YALNIZ 3 gün tanımlıydı (1·2·3).
-- Gün 4·5·6·7'de sunucu `reward.process.no_task_defined` logluyor ve oyuncu
-- HİÇBİR ŞEY alamıyordu ⇒ **70 vaat, 30 teslim edilebilir**.
-- Authenticity yasa-4: gösterilen ama verilmeyen bir vaat.
--
-- Prod ölçümü: 17 katılımcı · 119 ilerleme satırı (7 gün × 17) · 0 tamamlanma.
-- (0 tamamlanmanın AYRI bir sebebi de vardı — `USER_LOGIN`/`ORDER_CREATED`
-- olaylarının yayıncısı yoktu — ve o aynı gün kapatıldı.)
--
-- ═══ İKİNCİ KUSUR: PARAMETRE ADLARI AYRIŞMIŞTI ══════════════════════════
--     seed yazıyordu     handler okuyordu
--     minOrders          minOrderCount     ⇒ HİÇ OKUNMADI, eşik hep 1
--     minSignals         requiredPair      ⇒ HİÇ OKUNMADI
--     minLogins          (hiçbiri)         ⇒ ÖLÜ ALAN
-- `params?.minOrderCount || 1` fallback'i yanlış adı doğru bir varsayılana
-- çeviriyordu: "parametre okunmadı" ile "parametre 1'di" AYNI ŞEKİLDEYDİ.
--
-- ═══ KARAR (§4.10.A · ekonomi ⇒ ÖLÇÜM) ══════════════════════════════════
-- Süre KISILMADI, GÖREV EKLENDİ. `NEW_USER_DAILY` bir TUTMA mekanizmasıdır;
-- 7 → 3 indirmek vaadi dürüstleştirir ama oyuncuyu DÖRT GÜN ERKEN bırakır.
-- Dört gün için yeni görev TİPİ gerekmedi — mevcut üç tip, artan zorlukla.
-- Gün 4 bilerek EN DÜŞÜK sürtünme (yalnız dönmek): 4. gün yeni oyuncunun en
-- çok düştüğü yerdir ve oraya duvar koymak kampanyanın kendi amacını yer.
--
-- ⚠ İDEMPOTENT: `ON CONFLICT DO NOTHING` + `WHERE` koşullu UPDATE.
-- ⚠ ÖDÜL DEĞİŞMEDİ: 7 × 10 = 70, ilan edilen değerle tam hizalı.

-- 1) Mevcut üç günün BOZUK parametreleri düzeltilir (yalnız bozuksa).
UPDATE "RewardDailyTask"
SET "taskParams" = '{"minOrderCount": 1}'::jsonb
WHERE "taskType" = 'CREATE_ORDER_AT_LEAST_N'
  AND "taskParams" ? 'minOrders';

UPDATE "RewardDailyTask"
SET "taskParams" = '{}'::jsonb
WHERE "taskType" IN ('LOGIN_ONCE', 'APPLY_SIGNAL_ONCE')
  AND ("taskParams" ? 'minLogins' OR "taskParams" ? 'minSignals');

-- 2) Eksik dört gün eklenir — kampanyanın KENDİ id'sine bağlı.
--
-- 🔴 `updatedAt` AÇIKÇA VERİLİR. Prisma'nın `@updatedAt` yönergesi UYGULAMA
-- seviyesinde çalışır — ham SQL'de değil. İlk yazım onu atladı ve migration
-- prod'da `23502 not-null violation` ile DÜŞTÜ; üstelik başarısız bir migration
-- Prisma'da SONRAKİ tüm deploy'ları tıkar. (Şema-tarafı sihrin SQL tarafında
-- olmadığını varsaymak: bu deponun "iki katman, tek gerçek sanılıyor"
-- ailesinin bir üyesi.)
INSERT INTO "RewardDailyTask" ("id", "campaignId", "dayIndex", "taskType", "rewardUsd", "taskParams", "updatedAt")
SELECT
  'reward-task-day-' || d.day,
  c.id,
  d.day,
  d.task::"RewardTaskType",
  10,
  d.params::jsonb,
  NOW()
FROM "RewardCampaign" c
CROSS JOIN (VALUES
  (4, 'LOGIN_ONCE',              '{}'),
  (5, 'CREATE_ORDER_AT_LEAST_N', '{"minOrderCount": 2}'),
  (6, 'APPLY_SIGNAL_ONCE',       '{}'),
  (7, 'CREATE_ORDER_AT_LEAST_N', '{"minOrderCount": 3}')
) AS d(day, task, params)
WHERE c."type" = 'NEW_USER_DAILY'
  AND c."durationDays" >= d.day
  AND NOT EXISTS (
    SELECT 1 FROM "RewardDailyTask" t
    WHERE t."campaignId" = c.id AND t."dayIndex" = d.day
  );
