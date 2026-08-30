-- KAMPANYA KATILIMCI SAYACI — GERİYE DÖNÜK ONARIM (2026-08-25)
--
-- ═══ KUSUR ══════════════════════════════════════════════════════════════
-- Prod ölçümü: `New User Daily Starter` kampanyasında **17 katılım kaydı**
-- (`UserRewardCampaign`) vardı ve `RewardCampaign.currentParticipants`
-- **0** yazıyordu.
--
-- O alan iOS `RewardCampaign` DTO'suyla ekrana gidiyor ⇒ **17 kişi
-- katılmışken oyuncu "0 katılımcı" okuyordu.** Authenticity yasa-1 (GERÇEK)
-- ihlali: ekrandaki sayı veriyle uyuşmuyordu.
--
-- Sebep koddaydı ve aynı commit'te kapatıldı: sayacı artıran iki kod yolu da
-- `type = 'FIRST_N_USERS'` dalındaydı (slot yarışı için atomik updateMany);
-- `NEW_USER_DAILY` katılımı başka bir fonksiyondan geçiyor ve sayaca hiç
-- dokunmuyordu. İki kampanya tipi, tek alan, tek yazıcı.
--
-- ═══ NEDEN MIGRATION ════════════════════════════════════════════════════
-- Kod düzeltmesi yalnız BUNDAN SONRAKİ katılımları sayar. Geçmişteki 17
-- kayıt, kod ne kadar doğru olursa olsun sayaca kendiliğinden dönmez —
-- ve ekran o kadar süre yanlış sayı göstermeye devam ederdi.
--
-- ⚠ KAPSAM: sayaç GERÇEK SATIR SAYIMINDAN türetilir, elle bir sayı yazılmaz.
-- Kimlik, ad, ödül, süre, `isActive`, `maxParticipants` DEĞİŞMEZ.
--
-- ⚠ İDEMPOTENT: `WHERE currentParticipants <> <gerçek sayım>` sayesinde
-- ikinci koşuda 0 satır günceller.
--
-- ⚠ SAPMA YALNIZ EKSİ YÖNDE DÜZELMEZ: sayaç gerçek sayımdan BÜYÜKSE de
-- (FIRST_N_USERS dalında slot tüketimi bilerek geri alınmıyor — kodun kendi
-- yorumu bunu yazıyor) bu UPDATE onu aşağı çeker. Bu bilinçli: oyuncuya
-- gösterilen sayı, "kaç slot harcandı" değil "kaç kişi katıldı" olmalıdır.
UPDATE "RewardCampaign" c
SET "currentParticipants" = s.n
FROM (
  SELECT "campaignId" AS id, COUNT(*)::int AS n
  FROM "UserRewardCampaign"
  GROUP BY "campaignId"
) s
WHERE c.id = s.id
  AND c."currentParticipants" <> s.n;
