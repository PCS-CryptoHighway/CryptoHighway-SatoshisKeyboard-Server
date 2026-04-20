# CryptoHighway Server — Glossary

Bu dosya backend'deki tüm feature'ları, route'ları ve DB modellerini tanımlar.

---

## ROUTE → FEATURE HARİTASI

### Public Routes (Auth gerektirmez)

| Route | Feature | Ne Yapar |
|-------|---------|----------|
| `GET /health` | health | Sunucu sağlık kontrolü (DB, Firebase) |
| `/market` | market | Kripto fiyatları, chart, ticker, coin bilgisi |
| `/auth` | auth | Giriş, kayıt, şifre sıfırlama, email/username kontrol |
| `/pre-registrations` | pre-registration | Erken erişim kayıt sistemi |
| `GET /avatars` | avatar | Avatar listesi |
| `POST /logs/error` | ui-log | Client-side hata loglama |
| `GET /app-info/{platform}` | app | Uygulama versiyon bilgisi (IOS/ANDROID) |
| `/app-disclaimer` | disclaimer | Yasal uyarı metinleri |
| `POST /refund/webhook/google` | refund | Google Play iade webhook'u |
| `GET /stats` | statistics | Genel istatistikler (public) |
| `GET /caravan/ad-reward/callback` | caravan | AdMob SSV callback |

### Protected Routes (Auth gerektirir)

| Route | Feature Dir | Ne Yapar | Kanonik İsim |
|-------|-------------|----------|--------------|
| `/users` | user | Kullanıcı CRUD, memory-core, items, notifications, store | **User** |
| `/memory-cores` | memoryCore | Cüzdan: mod değiştir, pool transfer, barbell strategy | **Wallet** |
| `/intel` | mission | Sinyal oluştur/güncelle/uygula, streak, reaksiyonlar | **Signal** |
| `/active-intel` | leverage/activeMission | Açık pozisyonlar: listele, kapat, harvest profits | **Position** |
| `/processing-queue` | leverage/deployment | Limit emirler: oluştur, listele, kapat, düzenle | **Order** |
| `/favorites` | leverage/favorite | Favori coin ekle/sil/listele | **Favorite** |
| `/pcs` | p1xelScore | PNL istatistikleri ve analiz, portfolio snapshot | **PNL** |
| `/categories` | category | Item kategorileri CRUD | **Category** |
| `/games` | game | Oyun yönetimi CRUD | **Game** |
| `/items` | item | Item yönetimi CRUD | **Item** |
| `/configurations` | configuration | Sistem ayarları CRUD | **Configuration** |
| `/caravan` | caravan | Dönemsel mağaza: item'lar + top-up paketleri | **Caravan** |
| `/store` | store | P2P item satışı: listele, satın al, teklif ver | **Store** |
| `/marketplace` | marketplace | Order-book item trading: limit/market emirler, pair'ler | **Marketplace** |
| `/offers` | p2p/offer | P2P teklif oluştur/listele/iptal | **P2P Offer** |
| `/trades` | p2p/trade | P2P trade execute/listele | **P2P Trade** |
| `/photon` | photon | Multiplayer oyun sunucusu: MineRift, FightArena, MergeFall | **Photon** |
| `/friends` | friend | Arkadaş listesi + arkadaşlık istekleri | **Friend** |
| `/leaderboards` | leaderboard | Sıralama tabloları + ödül dağıtımı (admin) | **Leaderboard** |
| `/store-products` | store-product | Mağaza ürünleri CRUD (admin) | **StoreProduct** |
| `/purchases` | purchase | Satın alma kayıtları | **Purchase** |
| `/notifications` | notification | Push bildirim kampanyaları, şablonlar, cihaz yönetimi | **Notification** |
| `/subscriptions` | subscription | Abonelik yönetimi (Apple/Google IAP) | **Subscription** |
| `/rewards` | reward | Günlük görev/kampanya ödülleri | **Reward** |
| `/lfa` | lfa | LFA mini oyun: badge durumu, debug | **LFA** |
| `/statistics` | statistics | Kullanıcı leaderboard istatistikleri | **Statistics** |
| `/refinement` | refinement | Item yükseltme: blueprint, preview, refine | **Refinement** |
| `/showcase` | showcase | Profil vitrin (favori item gösterimi) | **Showcase** |
| `/app-info` | app | Uygulama versiyon yönetimi (admin) | **AppInfo** |

### V3 Routes

| Route | Feature Dir | Ne Yapar | Kanonik İsim |
|-------|-------------|----------|--------------|
| `/v3/apple` | v3-apple | Apple IAP webhook | **Apple IAP** |
| `/v3/badges` | v3-badge | Badge slot sistemi + passive item seçimi | **Badge** |
| `/v3/exchange` | v3-exchange | Item borsası: list + buy | **Exchange** |
| `/v3/prompts` | v3-prompt | Radar intel + prompt execute | **Prompt** |
| `/v3/tycoon` | v3-tycoon | Lazy Tycoon pasif gelir: overload claim | **Tycoon** |

---

## FEATURE DETAYLARI

### Signal (mission/)

Oyunun ana içerik mekanizması. Admin sinyal oluşturur, oyuncular uygular.

```
POST   /intel              → Sinyal oluştur (admin)
GET    /intel/current       → Aktif sinyali getir
PATCH  /intel/current       → Sinyali güncelle (admin)
GET    /intel/history       → Sinyal geçmişi
GET    /intel/cards         → Kullanıcının sinyal kartları
POST   /intel/execute       → Sinyali uygula (pozisyon aç)
GET    /intel/can-execute   → Uygulayabilir mi kontrol
GET    /intel/progress      → Streak, XP, level bilgisi
GET    /intel/positions     → Sinyalden açılan pozisyonlar
GET    /intel/leaderboard/streak     → Streak sıralaması
GET    /intel/leaderboard/executions → Uygulama sıralaması
POST   /intel/{id}/react    → Emoji reaksiyon (⚡️🪖🔥)
GET    /intel/{id}/reactions → Reaksiyon sayıları
```

**DB:** Mission, MissionCycle, MissionAsset, MissionReaction, UserMissionSession, UserMissionProgress

### Position (leverage/activeMission/)

Açık kaldıraçlı pozisyonlar. Signal execute veya manual order'dan oluşur.

```
GET    /active-intel              → Açık pozisyonları listele
PUT    /active-intel/{id}         → Pozisyona deployment ekle
POST   /active-intel/{id}/close   → Pozisyonu kapat
DELETE /active-intel/close-all    → Tüm pozisyonları kapat
POST   /active-intel/harvest-profits        → Kar hasat et
GET    /active-intel/harvest-profits/preview → Hasat önizleme
```

**DB:** ActiveMission (status: OPEN, CLOSED, LIQUIDATED)

### Order (leverage/deployment/)

Bekleyen limit emirler. Tetiklenince ActiveMission olur.

```
POST   /processing-queue           → Emir oluştur
GET    /processing-queue           → Emirleri listele
POST   /processing-queue/{id}/close → Emri kapat
PUT    /processing-queue/{id}       → Emri düzenle
```

**DB:** Deployment

### Wallet (memoryCore/)

Oyuncu cüzdanı. P1X bakiye, pool sistemi, barbell stratejisi.

```
PATCH  /memory-cores/mode            → Mod değiştir (cross/isolated)
PUT    /memory-cores/distribution    → Pool dağılımı ayarla
POST   /memory-cores/pool-transfer   → Poollar arası transfer
PATCH  /memory-cores/strategy-mode   → Barbell stratejisi toggle
```

**DB:** MemoryCore, MemoryCoreTransaction, MemoryCorePoolBalance, MemoryCoreLedger, MemoryCoreDistribution

### PNL (p1xelScore/)

Portföy performans analizi. Net worth hesaplama, PNL tracking.

```
GET    /pcs/stats      → PNL istatistikleri (24h, 7d)
GET    /pcs/analysis   → Detaylı PNL analizi (balance, total, unrealized, realized)
POST   /pcs/snapshot   → Portfolio snapshot tetikle (admin)
```

**DB:** MemoryCoreSnapshot (günlük net worth kayıtları)

### Marketplace (marketplace/)

Item trading order-book sistemi. Limit ve market emirler.

```
POST   /marketplace/deployments       → Limit emir oluştur
GET    /marketplace/deployments       → Emirleri listele
DELETE /marketplace/deployments/{id}  → Emir iptal
POST   /marketplace/market/buy        → Anında satın al
POST   /marketplace/market/sell       → Anında sat
GET    /marketplace/market/quote      → Fiyat teklifi al
GET    /marketplace/snapshot/{id}     → Order book snapshot
GET    /marketplace/trades            → Trade geçmişi
GET    /marketplace/trades/me         → Kullanıcı trade geçmişi
GET    /marketplace/trades/ohlc/{id}  → OHLC chart verisi
GET    /marketplace/pairs             → Trading pair listesi
```

**DB:** TechNetwork (pair), MarketDeployment (emir), MarketExchange (trade), MarketItemReservation

### Caravan (caravan/)

Dönemsel mağaza. Gerçek para ile item/top-up satın alma.

```
GET    /caravan/items/current   → Aktif dönem item'ları
POST   /caravan/items           → Item ekle (admin)
PUT    /caravan/items/{id}      → Item güncelle (admin)
DELETE /caravan/items/{id}      → Item sil (admin)
GET    /caravan/topups          → Top-up paketleri
POST   /caravan/topups          → Top-up ekle (admin)
```

**DB:** CaravanItem, StoreProduct, TopUp, Purchase

### Store (store/)

Oyuncudan oyuncuya item satışı. Teklif/kabul sistemi.

```
POST   /store/items              → Item'ı satışa koy
GET    /store/items              → Satıştaki item'ları listele
DELETE /store/items/{id}         → Satıştan çek
POST   /store/items/{id}/purchase → Satın al
POST   /store/items/{id}/bid     → Teklif ver
```

**DB:** StoreItem, StoreItemBid, StoreSale

### LFA (lfa/)

LFA mini oyun backend'i. WebSocket üzerinden gerçek zamanlı.

```
GET    /lfa/badge   → Badge durumu (tamamlanma + aktif passive'ler)
GET    /lfa/debug   → Debug verisi (memoryCore, items, badge)
```

**WebSocket:** `/lfa/socket` — gerçek zamanlı combo/score/omegatsu state

**DB:** LfaLeaderboard, LFAScoreEntry, UserBadge

### Refinement (refinement/)

Item yükseltme sistemi. Tier'ler: Standard → Paragon → Ancient → Primal Ancient.

```
GET    /refinement/blueprints              → Item blueprint'leri
GET    /refinement/preview/{userItemId}    → Yükseltme maliyeti/şansı önizleme
GET    /refinement/sacrifice-candidates/{id} → Feda edilebilecek item'lar
POST   /refinement/refine                  → Yükseltme dene
```

**DB:** RefinementConfig, RefinementLevelConfig, UserItem

### Photon (photon/)

Multiplayer oyun sunucusu. Unity oyunlarını yönetir.

```
/photon/key         → API key doğrulama
/photon/minerift    → MineRift odaları
/photon/fightarena  → FightArena maçları
/photon/mergefall   → MergeFall oturumları
```

**DB:** Room, Participant, FightArena, FightArenaParticipant, Mergefall, MineriftLeaderboard

### Badge (v3-badge/)

Rozet slot sistemi. 3 slot: LFA, Prompt, CryptoHighway.

```
GET    /v3/badges              → Tüm badge slot'ları
GET    /v3/badges/{slot}       → Belirli slot bilgisi
POST   /v3/badges/{slot}/passive → Passive item seç
```

**DB:** UserBadge

### Tycoon (v3-tycoon/)

Lazy Tycoon pasif gelir sistemi.

```
POST   /v3/tycoon/overload   → Pasif gelir topla (claim)
```

**DB:** MemoryCore, MemoryCoreLedger

### Prompt (v3-prompt/)

Radar intel ve prompt sistemi.

```
GET    /v3/prompts/radar    → Radar intel bilgisi
POST   /v3/prompts/execute  → Prompt execute
```

**DB:** Prompt, ActivePrompt

---

## DB MODEL GRUPLARI

### Kullanıcı & Hesap
User, MemoryCore, MemoryCoreTransaction, MemoryCorePoolBalance, MemoryCoreLedger, MemoryCoreDistribution, MemoryCoreSnapshot, UserRole, UserSubscription, Friend, FriendRequest, DeviceToken, UserNotificationPreference

### Trading & Pozisyon
Mission, MissionCycle, MissionAsset, MissionReaction, UserMissionSession, UserMissionProgress, ActiveMission, Deployment, FavoriteCoin

### Item & Envanter
Item, UserItem, UserItemEquipment, UserItemReservation, Category, Game, StoreProduct, TopUp

### Marketplace
TechNetwork, MarketDeployment, MarketExchange, MarketItemReservation, StoreItem, StoreItemBid, StoreSale, P2POffer, P2PTrade, ExchangeOrder

### Oyun & Sıralama
Room, Participant, FightArena, FightArenaParticipant, Mergefall, MineriftLeaderboard, FightArenaLeaderboard, MergefallLeaderboard, MarketLeaderboard, LfaLeaderboard, LFAScoreEntry, UserBadge

### Monetizasyon
CaravanItem, Purchase, Refund, SubscriptionPlan, UserSubscription

### Sistem
Configuration, RefinementConfig, RefinementLevelConfig, AppInfo, UiErrorLog, NotificationCampaign, NotificationTemplate, NotificationDelivery, RewardCampaign, RewardDailyTask, UserRewardCampaign, UserRewardProgress, LeaderboardRewardConfig, LeaderboardRewardDistribution, Prompt, ActivePrompt

---

## KANONİK İSİM → ROUTE → FEATURE DİZİNİ

| Kanonik İsim | Route | Feature Dir |
|--------------|-------|-------------|
| Signal | `/intel` | `mission/` |
| Position | `/active-intel` | `leverage/activeMission/` |
| Order | `/processing-queue` | `leverage/deployment/` |
| Wallet | `/memory-cores` | `memoryCore/` |
| PNL | `/pcs` | `p1xelScore/` |
| Caravan | `/caravan` | `caravan/` |
| Store | `/store` | `store/` |
| Marketplace | `/marketplace` | `marketplace/` |
| LFA | `/lfa` | `lfa/` |
| Refinement | `/refinement` | `refinement/` |
| Badge | `/v3/badges` | `v3-badge/` |
| Exchange | `/v3/exchange` | `v3-exchange/` |
| Tycoon | `/v3/tycoon` | `v3-tycoon/` |
| Prompt | `/v3/prompts` | `v3-prompt/` |
| Leaderboard | `/leaderboards` | `leaderboard/` |
| Notification | `/notifications` | `notification/` |
| Subscription | `/subscriptions` | `subscription/` |
| Photon | `/photon` | `photon/` |
| Friend | `/friends` | `friend/` |
| Showcase | `/showcase` | `showcase/` |
