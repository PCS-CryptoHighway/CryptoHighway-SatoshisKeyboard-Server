/**
 * ABONELİK PLAN DEĞİŞMEZLERİ — TEK KAYNAK (2026-08-25)
 *
 * 🔴 NEDEN AYRI MODÜL: bu liste `seed/start.ts` içinde bir fonksiyon
 * değişkeniydi ve dışarıdan OKUNAMIYORDU. Sonuç: kalkan (`storefront-guard`)
 * prod'daki sapmayı ancak KENDİ kopyasını taşıyarak denetleyebilirdi — ve
 * iki kopya bu deponun ölçülmüş ayrışma kusurudur (`kodu_ayikla` 51 tanım ·
 * tier merdiveninin iki merdiveni · picker'ların iki his deseni).
 *
 * ⚠ ÖLÇÜLMÜŞ CANLI SAPMA (2026-08-25, prod salt-okur):
 *   `VIP Lifetime` → seed `tierLevel: 99` · PROD **tierLevel 2**
 *   Rol düzelmiş (USER ✓) ama tierLevel sapması DURUYOR.
 *
 *   KÖK NEDEN: seed'in sapma onarımı `774b262`te YAZILDI ve o commit prod'a
 *   DEPLOY EDİLDİ — ama `scripts/deploy.sh` seed'i KOŞMUYOR (yalnız
 *   `prisma migrate deploy`). Yani onarım kodu var, çalışma yolu yok:
 *   mekanizma yazıldı ama hiç koşmadı ([[feedback-vakum-basari]] ·
 *   [[feedback-var-olmak-anlamli-degil]]).
 *
 *   BUGÜN ETKİSİZ: plan satılamıyor (`storeProductId: null`) ve 0 abonelik
 *   taşıyor. AMA Reader §11'de "VIP Lifetime KAZANILIR" dedi — o kapı
 *   açıldığı gün oyuncu tier 99 değil **tier 2** faydası alır.
 */

/** Seed'in yazdığı ve kalkanın denetlediği plan değişmezleri. */
export const SUBSCRIPTION_PLAN_SEEDS = [
    {
      id: 'subscription-basic',
      name: 'Basic Monthly',
      duration: 'MONTHLY' as const,
      roleSeedId: 'role-user',
      storeProductSeedId: 'store-product-004', // com.cryptohighway.sub.basic
      tierLevel: 1,
    },
    {
      id: 'subscription-premium',
      name: 'Premium Monthly',
      duration: 'MONTHLY' as const,
      roleSeedId: 'role-user',
      storeProductSeedId: 'store-product-005', // com.cryptohighway.sub.premium
      tierLevel: 2,
    },
    {
      id: 'subscription-pro',
      name: 'Pro Monthly',
      duration: 'MONTHLY' as const,
      roleSeedId: 'role-user',
      storeProductSeedId: 'store-product-006', // com.cryptohighway.sub.pro
      tierLevel: 3,
    },
    {
      id: 'subscription-ultimate',
      name: 'Ultimate Monthly',
      duration: 'MONTHLY' as const,
      roleSeedId: 'role-user',
      storeProductSeedId: 'store-product-007', // com.cryptohighway.sub.ultimate
      tierLevel: 4,
    },
    {
      id: 'subscription-vip-lifetime',
      // GÜVENLİK (audit HIGH): subscription planı ASLA SUPER_ADMIN atamamalı — satın
      // alma/grant ile yetki yükseltme riski (refund/expiry sonrası admin kalma, veya
      // bir store product'a yanlışlıkla linklenirse satın alınabilir admin). Tier-99
      // faydaları tierLevel'dan gelir, role'den DEĞİL → role-user.
      name: 'VIP Lifetime',
      duration: 'LIFETIME' as const,
      roleSeedId: 'role-user',
      storeProductSeedId: null,
      tierLevel: 99,
    },
] as const;

export type SubscriptionPlanSeed = (typeof SUBSCRIPTION_PLAN_SEEDS)[number];
