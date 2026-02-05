# Leaderboard

**Konum:** `src/features/leaderboard`

## Overview

Leaderboard sistemi, kullanıcıların çeşitli oyun ve aktivitelerdeki performanslarını sıralar ve belirli periyotlarda (Güntük, Haftalık) ödüller dağıtılmasını sağlar.

Bu modül iki ana sorumluluğa sahiptir:

1.  **Sıralama Takibi:** Oyunlardan gelen skorların kaydedilmesi ve sıralanması (Async Worker ile).
2.  **Ödül Sistemi:** Belirlenen periyotlar (DAILY/WEEKLY) tamamlandığında, yapılandırılmış kurallara göre en iyi kullanıcılara otomatik veya manuel ödül dağıtımı.

## Yapılandırma (Reward Config)

Ödül sistemi, her `leaderboardId` ve `periodType` çifti için ayrı bir konfigürasyona sahiptir.
Örn: `minerift` + `DAILY`.

Config yapısı:

- `isActive`: Dağıtımın aktif olup olmadığı.
- `tiers`: Sıralama aralıklarına göre ödüller. Örn: Rank 1-1 -> 100 Gold; Rank 2-10 -> 50 Gold.

## Endpoints

| Method | Endpoint                                  | Açıklama                                                               |
| :----- | :---------------------------------------- | :--------------------------------------------------------------------- |
| `GET`  | `/leaderboards/:title`                    | Belirtilen leaderboard (`minerift` vb.) için anlık sıralamayı getirir. |
| `POST` | `/leaderboards/rewards/config`            | (Admin) Yeni bir ödül konfigürasyonu oluşturur.                        |
| `GET`  | `/leaderboards/rewards/config`            | (Admin) Config detaylarını getirir (`?leaderboardId=x&periodType=y`).  |
| `PUT`  | `/leaderboards/rewards/config/:id`        | (Admin) Config veya Tier'ları günceller.                               |
| `POST` | `/leaderboards/rewards/distribute-manual` | (Admin) Geçmiş bir dönem için ödül dağıtımını manuel tetikler.         |

## Data Structures

### Reward Tier

```typescript
{
  minRank: number;
  maxRank: number;
  rewards: {
    currency?: { [currencyCode: string]: number }; // Örn: { "USD": 10 }
    items?: { itemId: string; count: number }[];
  }
}
```

## Async Architecture

### Leaderboard Entry (Score Updates) ⚡

Oyun sunucuları veya servisler, skor güncellemelerini asenkron olarak kuyruğa bırakır.

- **Queue Name:** `leaderboard_entry`
- **Trigger:** Oyun tamamlandığında veya skor değiştiğinde (örn. `minerift`, `fightarena`).
- **Worker:** `src/workers/leaderboard.worker.ts`
- **Process:**
  1. Gelen skoru ilgili veritabanı tablosuna (örn. `MineriftLeaderboard`) yazar veya günceller.
  2. Gerekirse kümülatif skorları günceller.

### Reward Distribution

Şu an için ödül dağıtımı **Synchronous** (Senkron) olarak tetiklenmektedir (`/distribute-manual` endpointi üzerinden).
Büyük ölçekli dağıtımlar için ileride bu işlemin `leaderboard_reward` isimli ayrı bir kuyruğa taşınması planlanmaktadır.
