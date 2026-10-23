-- KARAR 129 (Blok 423) GÖSTERGELERİ — zinciri yalnız LFA Omegatsu sayar.
-- SALT OKUNUR: tek READ ONLY işlem; hiçbir satır yazmaz.
-- Kullanım:  psql -h 127.0.0.1 -p 5433 -d cryptohighway_sk -v kesim="'2026-10-23'" -f tools/izleme/zincir-karar129.sql
-- `kesim` = KARAR 129'un indiği UTC gün. Kesimden ÖNCEKİ satırlar eski sayımdır
-- ve silinmez (a3); göstergeler yalnız kesimden SONRAKİ büyümeyi sorar.
\if :{?kesim}
\else
  \set kesim '''2026-10-23'''
\endif
BEGIN READ ONLY;

-- G1 · Zincir sayacı ile LFA sayacı arasındaki fark (oyuncu başına).
-- `totalExecutions` artık yalnız LFA Omegatsu ile artar; ALL_TIME `playCount`
-- de yalnız temiz LFA koşusuyla. Kesimden önce birikmiş fark kalır; bu sayı
-- iki ölçüm arasında BÜYÜMEMELİ.
SELECT 'G1_fark' AS gosterge,
       count(*) FILTER (WHERE u."totalExecutions" > coalesce(l."playCount", 0)) AS oyuncu,
       coalesce(sum(u."totalExecutions" - coalesce(l."playCount", 0))
                FILTER (WHERE u."totalExecutions" > coalesce(l."playCount", 0)), 0) AS toplam_fark
FROM "UserMissionProgress" u
LEFT JOIN "LfaLeaderboard" l
  ON l."userId" = u."userId" AND l."periodType" = 'ALL_TIME';

-- G2 · LFA koşusu OLMAYAN oyuncuya kesimden sonra yazılan zincir ödülleri.
-- Daily Challenge (P1X) ve WHAT REMAINS (Gold, `defter:` anahtarı) zincir ister:
-- LFA'sız oyuncuda 0 olmalı.
SELECT 'G2_lfasiz_zincir_odulu' AS gosterge, e.kind, count(*) AS satir,
       coalesce(sum(e."deltaP1x"), 0) AS p1x, coalesce(sum(e."deltaGold"), 0) AS gold
FROM "EconomyMutation" e
WHERE e."createdAt" >= (:kesim)::date
  AND (e.kind = 'DAILY_CHALLENGE_REWARD'
       OR (e.kind = 'GENERIC_REWARD' AND e."idempotencyKey" LIKE 'defter:%:CHAINS_%')
       OR (e.kind = 'GENERIC_REWARD' AND e."idempotencyKey" LIKE 'defter:%:DEEPEST_CHAIN_%'))
  AND NOT EXISTS (SELECT 1 FROM "LfaLeaderboard" l WHERE l."userId" = e."userId")
GROUP BY e.kind;

-- G3 · Günün ilk eylem P1X'i (`STREAK_DAILY_REWARD`) — kesimden sonra, gün
-- içinde paket açılışından BAŞKA hiçbir eylemi olmayan oyuncuda 0 olmalı.
-- (Seri SK eylemleriyle ödenmeye devam eder — KARAR 129 a; paket artık seri
-- eylemi değildir — b.)
SELECT 'G3_yalniz_paket_gunu_seri_odulu' AS gosterge, count(*) AS satir
FROM "EconomyMutation" e
WHERE e.kind = 'STREAK_DAILY_REWARD'
  AND e."createdAt" >= (:kesim)::date
  AND EXISTS (SELECT 1 FROM "SkPackOpening" o
              WHERE o."userId" = e."userId" AND o."createdAt"::date = e."createdAt"::date)
  AND NOT EXISTS (SELECT 1 FROM "EconomyMutation" x
                  WHERE x."userId" = e."userId" AND x."createdAt"::date = e."createdAt"::date
                    AND x.kind NOT IN ('SK_PACK_OPEN', 'SK_PACK_BUYBACK', 'STREAK_DAILY_REWARD'))
  AND NOT EXISTS (SELECT 1 FROM "LfaLeaderboard" l
                  WHERE l."userId" = e."userId" AND l."periodType" = 'DAILY'
                    AND l."periodStart" = e."createdAt"::date);

COMMIT;
