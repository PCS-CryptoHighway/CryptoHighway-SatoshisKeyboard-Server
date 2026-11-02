-- S-P09-4 · SURESI_DOLDU (2026-11-02, P09-EXPIRE-TASLAK-2026-11-02.md d1 §2 · P09-PLAN :422 orkestra KARAR 16)
-- Yarım kalan tur/sefer: açık öğesi kalmadan son kilitten 14 gün geçince sunucu kapatır (ödülsüz, karne yazılır).
-- Ham değer yalnız kapalı doğan `SK_TRAIN_SURE_TAVANI` açılınca üretilir (eski iOS build, Z2 sıra kuralı).
--
-- 🔒 YALNIZ EKLEME (`schema_add_only`): iki enum değeri. Veri göçü yok; hiçbir değer silinmez ya da daraltılmaz.
-- ⚠ IDEMPOTENT: `ADD VALUE IF NOT EXISTS` (emsal `20261011190000_sk_efsane_kaybi`). `0_baseline` tablo aynasıdır,
--   sonradan eklenen enum değerleri zincirdeki bu göçle gelir (emsal `LEGEND_LOST`).

ALTER TYPE "SkTrainTurDurum" ADD VALUE IF NOT EXISTS 'SURESI_DOLDU';
ALTER TYPE "SkTrainSeferDurum" ADD VALUE IF NOT EXISTS 'SURESI_DOLDU';
