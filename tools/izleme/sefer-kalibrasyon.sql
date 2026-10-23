-- KARAR 128 (Blok 421) GÖSTERGELERİ — Sefer kalibrasyonu.
-- SALT OKUNUR: tek READ ONLY işlem; hiçbir satır yazmaz.
-- Kullanım:  psql -h 127.0.0.1 -p 5433 -d <db> -f tools/izleme/sefer-kalibrasyon.sql
-- Tablo yoksa (göç uygulanmamış) yalnız G1 koşar ve bunu açıkça yazar.
BEGIN READ ONLY;

-- G1 · Kalibrasyona yakılan P1X / gün (sink). Bayrak kapalıyken 0 olmalı.
SELECT 'G1_yakilan_p1x' AS gosterge, e."createdAt"::date AS gun,
       count(*) AS yatirim, -sum(e."deltaP1x") AS yakilan_p1x
FROM "EconomyMutation" e
WHERE e.kind = 'SEFER_KALIBRASYON'
GROUP BY e."createdAt"::date
ORDER BY gun;

-- G2 · Gönderim anında basamak ≥ 2 olan seferlerin oranı (taban ≥ 400.000 + Slot 3).
SELECT 'G2_basamak2_orani' AS gosterge, count(*) AS sefer,
       count(*) FILTER (WHERE "kalibrasyonBasamagi" >= 2) AS basamak2,
       round(100.0 * count(*) FILTER (WHERE "kalibrasyonBasamagi" >= 2) / nullif(count(*), 0), 2) AS yuzde
FROM "Sefer";

SELECT to_regclass('"SeferKalibrasyon"') IS NOT NULL AS tablo_var \gset
\if :tablo_var
-- G3 · TUTARLILIK NÖBETİ — her satır 0 dönmeli.
--  a) basamak 0..3, hedef yoksa taban da yok; hedef varsa = basamak + 1.
SELECT 'G3a_bicim' AS gosterge, count(*) AS ihlal
FROM "SeferKalibrasyon"
WHERE basamak NOT BETWEEN 0 AND 3
   OR ("hedefBasamak" IS NULL) <> (taban IS NULL)
   OR ("hedefBasamak" IS NOT NULL AND "hedefBasamak" <> basamak + 1);
--  b) pencere tabanı oyuncunun ALL_TIME playCount'unu aşamaz (sayaç geri gitmez).
SELECT 'G3b_taban_sayac' AS gosterge, count(*) AS ihlal
FROM "SeferKalibrasyon" k
LEFT JOIN "LfaLeaderboard" l ON l."userId" = k."userId" AND l."periodType" = 'ALL_TIME'
WHERE k.taban IS NOT NULL AND k.taban > coalesce(l."playCount", 0);
--  c) mühürlü ya da açık her basamağın bedeli ödenmiş olmalı (iadesiz, sırayla).
SELECT 'G3c_bedelsiz_basamak' AS gosterge, count(*) AS ihlal
FROM "SeferKalibrasyon" k
CROSS JOIN generate_series(1, 3) AS b(n)
WHERE b.n <= greatest(k.basamak, coalesce(k."hedefBasamak", 0))
  AND NOT EXISTS (SELECT 1 FROM "EconomyMutation" e
                  WHERE e."idempotencyKey" = 'sefer-kalibrasyon:' || k."userId" || ':' || b.n);
--  d) gönderilen sefer, gönderim anındaki basamağı oyuncunun mühürlü basamağını aşamaz.
SELECT 'G3d_sefer_basamagi' AS gosterge, count(*) AS ihlal
FROM "Sefer" s
LEFT JOIN "SeferKalibrasyon" k ON k."userId" = s."userId"
WHERE s."kalibrasyonBasamagi" > coalesce(k.basamak, 0);
\else
SELECT 'G3_tutarlilik' AS gosterge, 'ÖLÇÜLEMEDİ: SeferKalibrasyon tablosu yok (göç uygulanmamış)' AS durum;
\endif

COMMIT;
