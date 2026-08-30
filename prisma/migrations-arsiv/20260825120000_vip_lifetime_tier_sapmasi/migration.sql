-- VIP LIFETIME — TIER SAPMASI ONARIMI (2026-08-25)
--
-- ═══ KUSUR ══════════════════════════════════════════════════════════════
-- Prod ölçümü: `subscription-vip-lifetime`.tierLevel = **2**.
-- Seed'in kendi tanımı (`src/seed/subscription-plans.ts`) = **99**.
--
-- tierLevel 2, prod'da `Premium Monthly` ile AYNI seviyedir. Yani "Lifetime
-- VIP" satın alan biri, aylık Premium ile aynı faydaları görürdü — ve planın
-- kendi yorumu faydaların tam olarak tierLevel'dan geldiğini yazıyor:
-- *"Tier-99 faydaları tierLevel'dan gelir, role'den DEĞİL."*
--
-- ═══ NEDEN ŞİMDİ, NEDEN MIGRATION ═══════════════════════════════════════
-- Kalkan (`storefront-guard`) bunu SEED_SAPMASI olarak yakalıyor ve `/health`
-- bu TEK SATIR yüzünden **degraded** kalıyordu. İhlal bugün kimseyi
-- etkilemiyor (ölçüldü: **0 abone**, `storeProductId: null`) ama ikinci bir
-- zarar veriyordu: *sürekli kırmızı bir kalkan, bir sonraki GERÇEK ihlali
-- kendi gürültüsünde saklar.*
--
-- Kalkanın kendi çözüm önerisi birebir uygulandı: *"seed sapma onarımı KODDA
-- var ama deploy.sh seed'i koşmuyor (yalnız prisma migrate deploy). Ya deploy
-- hattına seed eklenir ya da düzeltme bir migration olarak yazılır (bu
-- deponun kendi deseni: UPDATE taşıyan migration emsalleri var)."*
--
-- Seed'i deploy hattına eklemek SEÇİLMEDİ: her deploy'da tüm seed'i koşturmak
-- bu tek satırdan çok daha geniş bir yüzeye dokunur ve kendi riskini getirir.
--
-- ⚠ KAPSAM: TEK SATIR, TEK ALAN. Kimlik, ad, süre, role, storeProduct
-- DEĞİŞMEZ. `WHERE tierLevel <> 99` sayesinde İDEMPOTENT — ikinci koşuda
-- 0 satır günceller.
UPDATE "SubscriptionPlan"
SET "tierLevel" = 99
WHERE "id" = 'subscription-vip-lifetime'
  AND "tierLevel" <> 99;
