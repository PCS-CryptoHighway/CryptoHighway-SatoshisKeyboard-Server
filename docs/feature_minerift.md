# Mine Rift

## Overview

Mine Rift, Photon multiplayer odasında oyuncuların kayalar kırarak USD kazandığı bir PvE oyun modudur. Oyuncular farklı tier'lardaki kayaları kırar, backend tier bazlı ödül hesaplar ve aktif tüm oyunculara eşit dağıtır.

### Dimension Mekaniği

Belirli bir skora ulaşıldığında veya Boss kesildiğinde Portal açılır ve oyuncular **Dimension 2**'ye geçer. Dimension 2'de kırılan tüm kayaların USD getirisi **×2** çarpanına girer. Client, oyuncunun hangi boyutta olduğunu `dimension` parametresi ile backend'e iletir.

### Speed Master (Controller Item)

CPS (Clicks Per Second) bazlı yetenekler barındırır:

- **CPS → Combo Boost:** Her vuruşta CPS değeri kadar (max +10) kombo kazandırır.
- **CPS → USD Boost:** CPS hızına göre anlık USD çarpanı verir (10 CPS → 28× bonus).
- **Passive Mugetsu & Dash Boost:** Ulti süresini CPS'e göre doldurur, Dash 3× hit yapar.

Tüm bu hesaplamalar client-side yapılır ve `usdMultiplier` parametresi olarak backend'e gönderilir.

## Configuration

Konum: `src/features/photon/minerift/room/room.config.ts`

| Ayar     | Değer | Açıklama           |
| -------- | ----- | ------------------ |
| `TIER_1` | 1 USD | Common kaya bazı   |
| `TIER_2` | 2 USD | Uncommon kaya bazı |
| `TIER_3` | 5 USD | Rare kaya bazı     |

## Endpoints

Konum: `src/features/photon/minerift/room/room.route.ts`

| Method   | URL                       | Açıklama                          |
| -------- | ------------------------- | --------------------------------- |
| POST     | `/rooms`                  | Oda oluştur                       |
| GET      | `/rooms`                  | Oda listele (keyset pagination)   |
| POST     | `/rooms/:id/join`         | Odaya katıl                       |
| POST     | `/rooms/:id/leave`        | Odadan ayrıl                      |
| POST     | `/rooms/:id/cancel`       | Odayı iptal et (sadece host)      |
| GET      | `/rooms/:id`              | Oda detayı (Photon ID)            |
| GET      | `/rooms/:id/participant`  | Katılımcı bilgisi                 |
| POST     | `/rooms/:id/start-game`   | Oyunu başlat (sadece host)        |
| POST     | `/rooms/:id/submit-score` | Skor gönder (leaderboard'a yazar) |
| **POST** | **`/rooms/:id/mine`**     | **Taş kır (USD kazandırır)**      |

### Mine Endpoint Detayı

**POST** `/rooms/:id/mine`

#### Request Body

```json
{
  "tier": "TIER_1",
  "usdMultiplier": 28.0,
  "dimension": 2
}
```

| Alan            | Tip                          | Zorunlu | Default | Açıklama                               |
| --------------- | ---------------------------- | ------- | ------- | -------------------------------------- |
| `tier`          | `TIER_1 \| TIER_2 \| TIER_3` | ✅      | —       | Kırılan kayanın seviyesi               |
| `usdMultiplier` | `number (>0)`                | Hayır   | `1`     | Speed Master CPS boost + combo çarpanı |
| `dimension`     | `1 \| 2`                     | Hayır   | `1`     | Oyuncunun bulunduğu boyut              |

#### Response

`204 No Content`

#### USD Hesaplama Formülü

```
finalUSD = BASE_USD[tier] × activePlayerCount × usdMultiplier × (dimension == 2 ? 2.0 : 1.0)
```

## Data Structures

### Zod Schemas (Konum: `room.schema.ts`)

- `mineRequestSchema`: HTTP body validasyonu (`tier`, `usdMultiplier`, `dimension`)
- `mineCommandSchema`: Service layer command (`photonRoomId`, `userId`, `tier`, `usdMultiplier`, `dimension`)

### Types (Konum: `room.types.ts`)

- `RoomListView`: Oda listeleme view modeli
- `RoomPlayerListView`: Oyuncu listeleme view modeli
- `EquipmentItemListView`: Ekipman listeleme view modeli

## Notes

- **Combo yönetimi client-side'dadır.** Backend combo takibi yapmaz; client CPS hesaplamalarını `usdMultiplier` içinde gönderir.
- **Anti-cheat henüz aktif değildir.** İleride `usdMultiplier` üst sınır validasyonu ve rate-limiting eklenecektir.
- Taş kırma istekleri performans için **3 saniyede bir batch** olarak gönderilir.
