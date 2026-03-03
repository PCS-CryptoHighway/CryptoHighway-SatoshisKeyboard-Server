# CryptoHighway API Dokümanı

**Versiyon:** 2.0  
**Son Güncelleme:** 06.01.2026  
**Base URL:** `https://api.cryptohighway.app`

> [!NOTE]
> Bu doküman, backend route yapısından otomatik olarak oluşturulmuştur.
> Swagger/OpenAPI: `/api-docs` adresinden interaktif dokümantasyona erişebilirsiniz.

---

## İçindekiler

1. [Genel Bilgiler](#genel-bilgiler)
2. [Public Endpoints](#public-endpoints)
3. [Protected Endpoints](#protected-endpoints)
4. [Game Modules (Photon)](#game-modules-photon)
5. [Trading & Market](#trading--market)
6. [Notifications](#notifications)
7. [Admin Endpoints](#admin-endpoints)

---

## Genel Bilgiler

### Authentication

Protected endpoint'ler için Firebase ID Token gereklidir:

```http
Authorization: Bearer <firebase_id_token>
```

### Rate Limiting

- **Genel Limit:** 300 istek/dakika
- **Test Ortamı:** 10000 istek/dakika

### Ortak Query Parametreleri

Listeleme endpoint'leri için:

| Parametre  | Tip    | Açıklama                                |
| ---------- | ------ | --------------------------------------- |
| `cursor`   | string | Pagination cursor                       |
| `limit`    | number | Sayfa başına kayıt (max: 100)           |
| `sort`     | string | Sıralama (örn: `-createdAt,id`)         |
| `query`    | string | Filtreleme (örn: `status:eq:ACTIVE`)    |
| `includes` | string | İlişkili veriler (örn: `game,category`) |

### Hata Formatı

```json
{
  "status": 400,
  "message": "Validation error",
  "code": "VALIDATION_ERROR",
  "details": {}
}
```

---

## Public Endpoints

Bu endpoint'ler authentication gerektirmez.

### Health Check

| Method | Endpoint  | Açıklama             |
| ------ | --------- | -------------------- |
| `GET`  | `/health` | Sistem sağlık durumu |

**Response:**

```json
{
  "status": "ok",
  "db": "Connected",
  "firebase": "Connected",
  "timestamp": "2026-01-06T10:00:00Z"
}
```

---

### Auth

| Method | Endpoint                      | Açıklama                                 |
| ------ | ----------------------------- | ---------------------------------------- |
| `POST` | `/auth/verifications`         | Doğrulama kodu gönder                    |
| `POST` | `/auth/verifications/confirm` | Doğrulama kodunu onayla                  |
| `POST` | `/auth/reset-password`        | Şifre sıfırlama                          |
| `POST` | `/auth/check-email`           | E-posta kullanılabilirlik kontrolü       |
| `POST` | `/auth/check-username`        | Kullanıcı adı kullanılabilirlik kontrolü |

#### POST /auth/verifications

```json
{
  "email": "user@example.com",
  "type": "REGISTER" // REGISTER | PASSWORD_RESET
}
```

#### POST /auth/verifications/confirm

```json
{
  "email": "user@example.com",
  "code": "123456"
}
```

---

### Pre-Registration

| Method | Endpoint                     | Açıklama          |
| ------ | ---------------------------- | ----------------- |
| `POST` | `/pre-registrations/request` | Ön kayıt talep et |
| `GET`  | `/pre-registrations/verify`  | Token ile doğrula |

---

### App Info

| Method | Endpoint              | Açıklama                  |
| ------ | --------------------- | ------------------------- |
| `GET`  | `/app-info/:platform` | Platform versiyon bilgisi |

**Platforms:** `IOS`, `ANDROID`, `WEB`

---

### Avatars

| Method | Endpoint   | Açıklama       |
| ------ | ---------- | -------------- |
| `GET`  | `/avatars` | Avatar listesi |

---

### UI Logs (Public)

| Method | Endpoint      | Açıklama          |
| ------ | ------------- | ----------------- |
| `POST` | `/logs/error` | Client hata kaydı |

```json
{
  "message": "Error description",
  "stack": "Error stack trace",
  "url": "/screen/name",
  "appVersion": "1.0.0"
}
```

---

### Refund Webhook

| Method | Endpoint                 | Açıklama                 |
| ------ | ------------------------ | ------------------------ |
| `POST` | `/refund/webhook/google` | Google Play RTDN webhook |

> [!WARNING]
> Bu endpoint Google Pub/Sub tarafından çağrılır. Manuel kullanılmamalıdır.

---

## Protected Endpoints

Authentication gerektirir: `Authorization: Bearer <token>`

### Users

| Method   | Endpoint            | Açıklama           | Rol   |
| -------- | ------------------- | ------------------ | ----- |
| `POST`   | `/users`            | Kullanıcı oluştur  | -     |
| `GET`    | `/users/:id`        | Kullanıcı detayı   | USER  |
| `PUT`    | `/users/:id`        | Kullanıcı güncelle | USER  |
| `DELETE` | `/users/:id`        | Kullanıcı sil      | USER  |
| `GET`    | `/users/:id/wallet` | Cüzdan bilgisi     | USER  |
| `GET`    | `/users`            | Kullanıcı listesi  | ADMIN |

#### Nested Routes

| Method | Endpoint                   | Açıklama                    |
| ------ | -------------------------- | --------------------------- |
| `GET`  | `/users/:id/store/items`   | Kullanıcının store ilanları |
| `GET`  | `/users/:id/items`         | Kullanıcının envanteri      |
| `GET`  | `/users/:id/notifications` | Kullanıcının bildirimleri   |

---

### Wallet

| Method | Endpoint                    | Açıklama                          |
| ------ | --------------------------- | --------------------------------- |
| `POST` | `/wallets/solana/challenge` | Solana bağlantı challenge oluştur |
| `POST` | `/wallets/solana/link`      | Solana cüzdanı bağla              |

#### POST /wallets/solana/challenge

```json
{
  "publicKey": "5KU...abc"
}
```

#### POST /wallets/solana/link

```json
{
  "publicKey": "5KU...abc",
  "signature": "base64_signature",
  "nonce": "challenge_nonce"
}
```

---

### Items

| Method   | Endpoint     | Açıklama             |
| -------- | ------------ | -------------------- |
| `POST`   | `/items`     | Item oluştur (ADMIN) |
| `PUT`    | `/items/:id` | Item güncelle        |
| `DELETE` | `/items/:id` | Item sil             |
| `GET`    | `/items/:id` | Item detayı          |
| `GET`    | `/items`     | Item listesi         |

---

### Games

| Method   | Endpoint     | Açıklama      |
| -------- | ------------ | ------------- |
| `POST`   | `/games`     | Oyun oluştur  |
| `PUT`    | `/games/:id` | Oyun güncelle |
| `DELETE` | `/games/:id` | Oyun sil      |
| `GET`    | `/games/:id` | Oyun detayı   |
| `GET`    | `/games`     | Oyun listesi  |

---

### Categories

| Method   | Endpoint                | Açıklama                |
| -------- | ----------------------- | ----------------------- |
| `POST`   | `/categories`           | Kategori oluştur        |
| `PUT`    | `/categories/:id`       | Kategori güncelle       |
| `DELETE` | `/categories/:id`       | Kategori sil            |
| `GET`    | `/categories/:id`       | Kategori detayı         |
| `GET`    | `/categories`           | Kategori listesi        |
| `GET`    | `/categories/:id/items` | Kategoriye ait item'lar |

---

### Store (Silkroad)

| Method   | Endpoint                    | Açıklama      |
| -------- | --------------------------- | ------------- |
| `POST`   | `/store/items`              | İlan oluştur  |
| `GET`    | `/store/items/:id`          | İlan detayı   |
| `DELETE` | `/store/items/:id`          | İlan iptal et |
| `GET`    | `/store/items`              | İlan listesi  |
| `POST`   | `/store/items/:id/purchase` | Satın al      |
| `POST`   | `/store/items/:id/bid`      | Teklif ver    |

#### POST /store/items

```json
{
  "userItemId": "uuid",
  "price": "1000000",
  "currency": "USD",
  "note": "Açıklama"
}
```

---

### Friends

| Method | Endpoint                       | Açıklama                 |
| ------ | ------------------------------ | ------------------------ |
| `POST` | `/friends/requests`            | Arkadaşlık isteği gönder |
| `POST` | `/friends/requests/:id/accept` | İsteği kabul et          |
| `POST` | `/friends/requests/:id/reject` | İsteği reddet            |
| `GET`  | `/friends`                     | Arkadaş listesi          |
| `GET`  | `/friends/requests`            | Bekleyen istekler        |

---

### Leaderboard

| Method | Endpoint               | Açıklama         |
| ------ | ---------------------- | ---------------- |
| `GET`  | `/leaderboards/:title` | Liderlik tablosu |

**Title Değerleri:**

- `minerift` - MineRift sıralaması
- `fightarena` - FightArena sıralaması
- `mergefall` - Mergefall sıralaması
- `market` - Market PnL sıralaması
- `lfa` - LFA sıralaması
- `wallet` - USD bakiye sıralaması

**Query Parametreleri:**

```
?query=periodType:eq:DAILY&sort=-bestScore
```

---

### Signal

| Method | Endpoint           | Açıklama       | Rol   |
| ------ | ------------------ | -------------- | ----- |
| `POST` | `/signals`         | Sinyal oluştur | ADMIN |
| `GET`  | `/signals/current` | Güncel sinyal  | USER  |
| `GET`  | `/signals/history` | Signal geçmişi | USER  |
| `GET`  | `/signals/cards`   | Signal card geçmişi (Official/Player PnL) | USER  |
| `POST` | `/signals/apply`   | Sinyali uygula | USER  |

#### GET /signals/history

Query:

```txt
cursor=<base64>&limit=20&from=2026-01-01T00:00:00.000Z&to=2026-03-01T00:00:00.000Z&includeCurrent=true
```

Response:

```json
{
  "data": [
    {
      "id": "signal-id",
      "createdAt": "2026-03-02T12:00:00.000Z",
      "assets": [{ "symbol": "BTCUSDT", "percentage": 55 }]
    }
  ],
  "cursor": "next-cursor",
  "limit": 20
}
```

#### GET /signals/cards

Query:

```txt
cursor=<base64>&limit=20&includeCurrent=false
```

Response:

```json
{
  "data": [
    {
      "id": "session-id",
      "status": "CLOSED",
      "entryAt": "2026-03-01T09:25:00.000Z",
      "exitAt": "2026-03-03T11:25:00.000Z",
      "officialEntryAt": "2026-03-01T09:25:00.000Z",
      "officialExitAt": "2026-03-03T11:25:00.000Z",
      "officialPnlPercent": "5.100000",
      "playerPnlPercent": "3.700000"
    }
  ],
  "cursor": "next-cursor",
  "limit": 20
}
```

#### POST /signals/apply

Response (`data.action`):

- `APPLIED_FIRST_TIME`
- `NOOP_ALREADY_APPLIED`
- `NOOP_FOLLOWING`
- `REOPENED_AFTER_MANUAL_CLOSE`
- `SCALED_WITH_NEW_BALANCE`
- `ROTATED_TO_NEW_SIGNAL`

Not:

- Signal işlemleri `ACTIVITY` havuzu üzerinden çalışır.
- Cüzdan `ISOLATED` moddaysa `ACTIVITY` bakiyesi kullanılır.
- Cüzdan `CROSS` moddaysa wallet servis mapping'i nedeniyle ortak bakiye (`MAIN`) kullanılır.

---

### Statistics

| Method | Endpoint                     | Açıklama                             |
| ------ | ---------------------------- | ------------------------------------ |
| `GET`  | `/statistics/:userId/:title` | Kullanıcı leaderboard istatistikleri |

---

### LFA (Live Fight Arena)

| Method | Endpoint     | Açıklama                 |
| ------ | ------------ | ------------------------ |
| `POST` | `/lfa/claim` | Ödül talep et            |
| `POST` | `/lfa/score` | Skor gönder              |
| `GET`  | `/lfa/stats` | Kullanıcı istatistikleri |

---

### Purchases

| Method | Endpoint     | Açıklama           |
| ------ | ------------ | ------------------ |
| `POST` | `/purchases` | Satın alma doğrula |
| `GET`  | `/purchases` | Satın alma geçmişi |

#### POST /purchases

```json
{
  "provider": "GOOGLE", // GOOGLE | APPLE
  "receipt": "purchase_token",
  "type": "TOPUP", // TOPUP | ITEM
  "topupId": "uuid", // type == TOPUP ise
  "caravanItemId": "uuid" // type == ITEM ise
}
```

---

### Refund (Admin)

| Method | Endpoint          | Açıklama       | Rol   |
| ------ | ----------------- | -------------- | ----- |
| `POST` | `/refund/process` | Refund işle    | ADMIN |
| `GET`  | `/refund/list`    | Refund listesi | ADMIN |
| `GET`  | `/refund/:id`     | Refund detayı  | ADMIN |

---

## Game Modules (Photon)

Oyun modülleri Photon server üzerinden çağrılır ve API Key doğrulaması gerektirir.

### Photon API Key

| Method | Endpoint      | Açıklama        |
| ------ | ------------- | --------------- |
| `POST` | `/photon/key` | API key oluştur |

---

### MineRift

**Base Path:** `/photon/minerift`

| Method | Endpoint                  | Açıklama          |
| ------ | ------------------------- | ----------------- |
| `POST` | `/rooms`                  | Oda oluştur       |
| `GET`  | `/rooms`                  | Oda listesi       |
| `GET`  | `/rooms/:id`              | Oda detayı        |
| `POST` | `/rooms/:id/join`         | Odaya katıl       |
| `POST` | `/rooms/:id/leave`        | Odadan ayrıl      |
| `POST` | `/rooms/:id/cancel`       | Odayı iptal et    |
| `POST` | `/rooms/:id/start-game`   | Oyunu başlat      |
| `POST` | `/rooms/:id/submit-score` | Skor gönder       |
| `POST` | `/rooms/:id/mine`         | Maden kaz         |
| `GET`  | `/rooms/:id/participant`  | Katılımcı bilgisi |

---

### FightArena

**Base Path:** `/photon/fightarena`

| Method   | Endpoint        | Açıklama         |
| -------- | --------------- | ---------------- |
| `POST`   | `/`             | Arena oluştur    |
| `GET`    | `/`             | Arena listesi    |
| `GET`    | `/:id`          | Arena detayı     |
| `POST`   | `/:id/join`     | Arenaya katıl    |
| `POST`   | `/:id/quit`     | Arenadan çık     |
| `POST`   | `/:id/ready`    | Hazır işaretle   |
| `POST`   | `/:id/run`      | Arenayı başlat   |
| `POST`   | `/:id/complete` | Arenayı tamamla  |
| `DELETE` | `/:id`          | Arenayı iptal et |

---

### Mergefall

**Base Path:** `/photon/mergefall`

| Method | Endpoint      | Açıklama    |
| ------ | ------------- | ----------- |
| `POST` | `/`           | Oyun başlat |
| `POST` | `/:id/score`  | Skor gönder |
| `POST` | `/:id/finish` | Oyunu bitir |

---

## Trading & Market

### Leverage Trading (Orders)

**Base Path:** `/orders`

| Method | Endpoint     | Açıklama         |
| ------ | ------------ | ---------------- |
| `POST` | `/`          | Emir oluştur     |
| `GET`  | `/`          | Emirleri listele |
| `PUT`  | `/:id`       | Emri düzenle     |
| `POST` | `/:id/close` | Emri iptal et    |

#### POST /orders

```json
{
  "symbol": "BTCUSDT",
  "side": "LONG", // LONG | SHORT
  "type": "MARKET", // MARKET | LIMIT
  "mode": "MARKET", // MARKET | CRYPTO_MARKET
  "marginUsd": "1000",
  "leverage": 10,
  "stopLossPrice": "45000.00",
  "takeProfitPrice": "55000.00"
}
```

---

### Leverage Trading (Positions)

**Base Path:** `/positions`

| Method   | Endpoint                   | Açıklama                 |
| -------- | -------------------------- | ------------------------ |
| `GET`    | `/`                        | Pozisyonları listele     |
| `PUT`    | `/:id`                     | Pozisyon düzenle (TP/SL) |
| `POST`   | `/:id/close`               | Pozisyonu kapat          |
| `DELETE` | `/close-all`               | Tümünü kapat             |
| `POST`   | `/harvest-profits`         | Kar topla                |
| `GET`    | `/harvest-profits/preview` | Kar önizleme             |

---

### Favorites

**Base Path:** `/favorites`

| Method   | Endpoint | Açıklama         |
| -------- | -------- | ---------------- |
| `POST`   | `/`      | Favori coin ekle |
| `GET`    | `/`      | Favori coinler   |
| `DELETE` | `/:coin` | Favori sil       |

---

### P2P Trading

#### Offers

**Base Path:** `/offers`

| Method   | Endpoint | Açıklama           |
| -------- | -------- | ------------------ |
| `POST`   | `/`      | Teklif oluştur     |
| `GET`    | `/`      | Teklifleri listele |
| `DELETE` | `/:id`   | Teklifi iptal et   |

```json
{
  "baseAsset": "PCS", // PCS | USD
  "quoteAsset": "USDT", // USD | PCS | USDT
  "unitPrice": "0.001",
  "totalQty": "1000"
}
```

#### Trades

**Base Path:** `/trades`

| Method | Endpoint | Açıklama      |
| ------ | -------- | ------------- |
| `POST` | `/`      | Trade başlat  |
| `GET`  | `/`      | Trade geçmişi |

---

### Marketplace V2 (Order Book)

#### Trade Pairs

**Base Path:** `/marketplace/pairs`

| Method | Endpoint | Açıklama             |
| ------ | -------- | -------------------- |
| `GET`  | `/`      | Pair listesi         |
| `GET`  | `/:id`   | Pair detayı          |
| `POST` | `/`      | Pair oluştur (ADMIN) |

#### Orders

**Base Path:** `/marketplace`

| Method   | Endpoint        | Açıklama            |
| -------- | --------------- | ------------------- |
| `POST`   | `/orders`       | Limit emir oluştur  |
| `GET`    | `/orders`       | Kullanıcı emirleri  |
| `DELETE` | `/orders/:id`   | Emir iptal et       |
| `POST`   | `/market/buy`   | Market alış         |
| `POST`   | `/market/sell`  | Market satış        |
| `GET`    | `/market/quote` | Fiyat teklifi al    |
| `GET`    | `/snapshot/:id` | Order book snapshot |

#### Trades

**Base Path:** `/marketplace/trades`

| Method | Endpoint    | Açıklama             |
| ------ | ----------- | -------------------- |
| `GET`  | `/`         | Trade geçmişi        |
| `GET`  | `/me`       | Kullanıcı trade'leri |
| `GET`  | `/ohlc/:id` | OHLC chart verisi    |

---

## Notifications

### Devices

**Base Path:** `/notifications/devices`

| Method   | Endpoint    | Açıklama         |
| -------- | ----------- | ---------------- |
| `POST`   | `/register` | Cihaz kaydet     |
| `GET`    | `/`         | Kayıtlı cihazlar |
| `DELETE` | `/:id`      | Cihaz sil        |

```json
{
  "token": "fcm_token",
  "platform": "ANDROID", // ANDROID | IOS
  "locale": "tr",
  "timezone": "Europe/Istanbul"
}
```

---

### Preferences

**Base Path:** `/notifications/preferences`

| Method | Endpoint | Açıklama            |
| ------ | -------- | ------------------- |
| `POST` | `/`      | Tercihleri güncelle |
| `GET`  | `/`      | Tercihleri getir    |

```json
{
  "pushEnabled": true,
  "allowedTopics": ["SYSTEM", "TRADE", "SOCIAL"]
}
```

---

## Admin Endpoints

### Roles

**Base Path:** `/roles`

| Method   | Endpoint           | Açıklama     |
| -------- | ------------------ | ------------ |
| `POST`   | `/`                | Rol oluştur  |
| `PUT`    | `/:id`             | Rol güncelle |
| `DELETE` | `/:id`             | Rol sil      |
| `GET`    | `/:id`             | Rol detayı   |
| `GET`    | `/`                | Rol listesi  |
| `POST`   | `/:id/permissions` | İzin ekle    |
| `DELETE` | `/:id/permissions` | İzin kaldır  |

---

### Permissions

**Base Path:** `/permissions`

CRUD operations for permissions (ADMIN only).

---

### Configurations

**Base Path:** `/configurations`

System configuration management (ADMIN only).

---

### Caravan (Sistem Mağazası)

#### Items

**Base Path:** `/caravan/items`

| Method   | Endpoint   | Açıklama             |
| -------- | ---------- | -------------------- |
| `POST`   | `/`        | Caravan item oluştur |
| `GET`    | `/current` | Aktif item'lar       |
| `GET`    | `/`        | Tüm item'lar         |
| `GET`    | `/:id`     | Item detayı          |
| `PUT`    | `/:id`     | Item güncelle        |
| `DELETE` | `/:id`     | Item sil             |

#### TopUps

**Base Path:** `/caravan/topups`

| Method   | Endpoint | Açıklama       |
| -------- | -------- | -------------- |
| `POST`   | `/`      | TopUp oluştur  |
| `GET`    | `/`      | TopUp listesi  |
| `GET`    | `/:id`   | TopUp detayı   |
| `PUT`    | `/:id`   | TopUp güncelle |
| `DELETE` | `/:id`   | TopUp sil      |

---

### Store Products

**Base Path:** `/store-products`

IAP product management (ADMIN only).

---

### Subscriptions

**Base Path:** `/subscriptions`

| Method | Endpoint  | Açıklama       |
| ------ | --------- | -------------- |
| `POST` | `/apple`  | Apple webhook  |
| `POST` | `/google` | Google webhook |

---

### App Info (Admin)

| Method | Endpoint              | Açıklama          |
| ------ | --------------------- | ----------------- |
| `POST` | `/app-info`           | Versiyon oluştur  |
| `PUT`  | `/app-info/:platform` | Versiyon güncelle |

---

## Özet: Toplam Endpoint Sayısı

| Kategori                  | Endpoint Sayısı |
| ------------------------- | --------------- |
| Public                    | 12              |
| Users & Auth              | 15              |
| Wallet                    | 2               |
| Items/Games/Categories    | 16              |
| Store (Silkroad)          | 6               |
| Friends                   | 5               |
| Leaderboard & Stats       | 2               |
| Signal                    | 3               |
| LFA                       | 3               |
| Purchases                 | 2               |
| Photon (Games)            | 23              |
| Leverage Trading          | 13              |
| P2P Trading               | 5               |
| Marketplace V2            | 13              |
| Notifications             | 8               |
| Admin (Roles/Caravan/etc) | 25+             |
| **TOPLAM**                | **~150**        |

---

## Değişiklik Geçmişi

| Versiyon | Tarih      | Açıklama                               |
| -------- | ---------- | -------------------------------------- |
| 1.0      | -          | İlk sürüm                              |
| 2.0      | 06.01.2026 | Tüm endpoint'ler backend'den çıkarıldı |
