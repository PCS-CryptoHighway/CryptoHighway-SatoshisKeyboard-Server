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

### Ödül verebilen tahtalar — tek kaynak (KARAR 74, 2026-10-08)

Sıralama ödülü yalnız `ACTIVE_LEADERBOARDS` kümesindeki tahtalara tanımlanır ve dağıtılır
(`src/features/leaderboard/reward/odul-tahtasi.ts` → `ODUL_TAHTALARI`, kopya liste yok).
`streak` ve `mindleague` tahtaları **görünür ama ödülsüzdür** (Mind League TME tasarımında para yok;
streak'in parası günlük streak P1X + milestone ödülünde). Kümede olmayan tahta üç kapıda yüksek sesle
reddedilir — eskiden sessizce ölüyordu:

| Kapı | Eski davranış | Şimdi |
|---|---|---|
| `POST /leaderboards/rewards/config` | her `leaderboardId` kabul, tanım hiç ödenmiyor | **400 `BOARD_NOT_REWARDABLE`**, satır yazılmaz |
| `POST /leaderboards/rewards/distribute-manual` | 200 + deftere `SKIPPED_NO_DATA · leaderboard_empty` (yalan: tahta boş değil, desteklenmiyor) | **400 `BOARD_NOT_REWARDABLE`**, defter satırı yok; servis düzeyi `SKIPPED_NOT_REWARDABLE` |
| `GET /leaderboards/rewards/preview` | yanlış tanım varsa `active:true` (vaat var, teslim yok) | `active:false, tiers:[]` |

Her ret tek yapısal log satırı: `leaderboard.reward.board_not_rewardable { leaderboardId, kapi }` (PII yok) —
"saha bunu istiyor mu" ölçülür. `fetchLeaderboardRankings` bilinmeyen tahtada `[]` değil hata döner.
Nöbet: `tests/reward/odulsuz-tahta-kapisi.test.ts` · mutasyon `tools/nobet/odulsuz_tahta_mutasyon.py`.

### Reward Distribution

Şu an için ödül dağıtımı **Synchronous** (Senkron) olarak tetiklenmektedir (`/distribute-manual` endpointi üzerinden).
Büyük ölçekli dağıtımlar için ileride bu işlemin `leaderboard_reward` isimli ayrı bir kuyruğa taşınması planlanmaktadır.
