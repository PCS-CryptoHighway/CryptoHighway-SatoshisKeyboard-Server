/**
 * ÇIKIŞ SINIRI — para alanlarının istemci adları (X393, 2026-11-17).
 *
 * RPG refactor'ı (a30a24c6, 2026-04-11) `Order` → `Deployment` ve
 * `Position` → `ActiveMission` sütunlarını yeniden adlandırdı:
 *   `marginUsd` → `baseEnergy` · `sizeUsd` → `energyP1x` · `leverage` → `powerMultiplier`.
 * İstemciler (iOS `Order.swift` / `Position`, RN `IOrder` / `IPosition`) hâlâ
 * eski adları okur. Pozisyon yanıtına eşleme 588542e2'de eklendi; emir
 * yanıtına hiç eklenmedi ve iOS `Order.marginUsd` / `sizeUsd` ZORUNLU
 * çözüldüğü için bekleyen emir listesi o günden beri boş düştü (X393).
 *
 * Eşleme TEK yerde: hem `sanitizeMission` hem `sanitizeDeployment` bunu
 * çağırır — inline kopya YASAK (`sanitize-side.ts` dersiyle aynı).
 *
 * Birim: `baseEnergy` istemcinin `marginUsd` diye gönderdiği sayının ta
 * kendisidir (iOS `OrderViewModel` `baseEnergy: marginUsd`, RN
 * `toCreateOrderBody` `baseEnergy: order.marginUsd`); `energyP1x` =
 * `baseEnergy × powerMultiplier` (`deployment.schema.ts` komut dönüşümü) =
 * büyüklük. Tel adı `…Usd` tarihseldir; değer istemcinin gönderdiği birimdedir.
 *
 * Yalnız EKLEME: ham sütunlar silinmez (silme kararı çağıranın iç alan
 * listesindedir), mevcut anahtarlar aynen kalır.
 */
export const withClientMoneyFields = (result: Record<string, unknown>) => {
  result.marginUsd = String(result.baseEnergy ?? '0');
  result.sizeUsd = String(result.energyP1x ?? result.baseEnergy ?? '0');
  result.leverage = result.powerMultiplier;
  return result;
};
