# CryptoHighway Backend - Mimari Dokümantasyon

Bu doküman projenin teknik mimarisini, klasör yapısını, kullanılan pattern'leri ve tüm alt sistemleri detaylıca açıklar.

---

## Sistem Genel Görünümü

Proje **iki bağımsız process** olarak çalışır:

```
┌─────────────────────────────────────────────────┐
│                   API Server                     │
│  (Express HTTP + WebSocket, port 3000)           │
│                                                  │
│  Request → Middleware → Controller → Service     │
│                                    → DB/Redis    │
│                                    → Event emit  │
└───────────────┬─────────────────────────────────┘
                │  Redis Pub/Sub & BullMQ Queues
                ▼
┌─────────────────────────────────────────────────┐
│                    Worker                        │
│  (BullMQ Workers + Cron Scheduler)               │
│                                                  │
│  9 Worker  → Background job processing           │
│  7 Cron Job → Zamanlanmış görevler               │
└─────────────────────────────────────────────────┘
```

**API Server** (`src/server.ts`): HTTP isteklerini karşılar, WebSocket bağlantılarını yönetir. Tüm iş mantığı burada başlar, response'a katkısı olmayan side effect'ler event/queue üzerinden Worker'a aktarılır.

**Worker** (`src/workers/run-worker.ts`): API'den bağımsız bir process olarak çalışır. BullMQ kuyruklarını dinler, cron job'ları çalıştırır. Response'a katkısı olmayan, arka planda yapılması gereken işleri üstlenir (bildirim gönderme, leaderboard hesaplama, bot işlemleri vb.)

---

## Klasör Yapısı

```
src/
├── app.ts                     # Express konfigürasyonu
│                              # - CORS (cryptohighway.app)
│                              # - Rate limiting (300/dk, test'te 10000/dk)
│                              # - JSON parsing
│                              # - Swagger setup
│                              # - Route mounting (public + authenticated)
│                              # - Event consumer initialization
│
├── server.ts                  # HTTP server bootstrap
│                              # - Port 3000'de dinler
│                              # - Redis bağlantısını başlatır
│                              # - WebSocket server'ı aynı HTTP server üzerinde kurar
│                              # - Redis pub/sub subscription'larını başlatır
│
├── core/                      # Ortak altyapı katmanı
│   ├── config/                # Client & konfigürasyon
│   │   ├── db.ts              # PrismaClient singleton, Tx/TxOnly tipleri
│   │   ├── redis.ts           # Redis client (publisher + subscriber)
│   │   ├── bullmq.ts          # BullMQ bağlantı ayarları
│   │   ├── firebase.ts        # Firebase Admin SDK init
│   │   ├── eventBus.ts        # In-process EventEmitter (globalThis)
│   │   ├── context.ts         # AsyncLocalStorage<SecurityContext>
│   │   ├── logger.ts          # Winston logger
│   │   ├── swagger.ts         # Swagger/OpenAPI setup
│   │   ├── transporter.ts     # Nodemailer SMTP transporter
│   │   ├── env.ts             # Environment config
│   │   └── json.ts            # JSON config
│   │
│   ├── middlewares/           # Express middleware'lar
│   │   ├── auth.ts            # Firebase token doğrulama
│   │   │                      # → User roles/permissions DB'den yüklenir
│   │   │                      # → SecurityContext oluşturulur
│   │   │                      # → AsyncLocalStorage'a yazılır
│   │   │                      # → Suspended user kontrolü
│   │   ├── error.ts           # Global error handler
│   │   │                      # → Tüm hataları HttpError'a normalize eder
│   │   │                      # → { status: "error", message, code } döner
│   │   ├── permission.ts      # requirePermission(perm, allowRoles?) factory
│   │   ├── validator.ts       # Zod schema validation factory
│   │   ├── subscription.ts    # Abonelik seviyesi kontrolü
│   │   └── logger.ts          # Request logging
│   │
│   ├── types/                 # Paylaşılan tipler
│   │   ├── error.ts           # HttpError class + ErrorCode enum
│   │   ├── request.ts         # AuthRequest (Express Request + user)
│   │   └── schema.ts          # Ortak Zod şemaları (id, pagination, includes)
│   │
│   ├── services/              # Paylaşılan servisler
│   │   ├── permission.service.ts  # RBAC kontrol mantığı
│   │   ├── redis.service.ts       # setCache/getCache/delCache helpers
│   │   └── rules.service.ts       # İş kuralları servisi
│   │
│   ├── rest/                  # API response yapıları
│   │   ├── result.ts          # Result<T>, PageResult<T>, ListResult<T>, CursorResult<T,C>
│   │   └── responseModel.ts   # ResponseModelBuilder
│   │                          # → ?includes=field1,field2 desteği
│   │                          # → Lazy-loaded ilişkili veri fetcher'ları
│   │                          # → Single, list, page, cursor response builder
│   │
│   └── firebase/
│       └── push.service.ts    # Firebase Cloud Messaging (push notification)
│
├── features/                  # Feature modülleri (aşağıda detaylı)
│
├── workers/                   # BullMQ worker tanımları
│   ├── run-worker.ts          # Worker bootstrap (tüm worker'ları başlatır + cron init)
│   └── *.worker.ts            # Her bir worker dosyası
│
├── jobs/                      # Cron job tanımları
│   ├── scheduler.ts           # node-cron ile job kayıtları
│   └── *.job.ts               # Her bir job dosyası
│
├── sockets/
│   └── wssOnline.ts           # WebSocket server (ws kütüphanesi)
│                              # Redis pub/sub'dan gelen mesajları client'lara iletir
│
├── utils/                     # Yardımcı fonksiyonlar
├── seed/                      # DB seed scriptleri (prisma db seed)
└── test-support/
    └── firebase-auth.mock.ts  # Firebase Auth in-memory mock (test ortamı)
```

---

## Mimari Pattern'ler

### Feature-Based Organization

Her feature kendi klasöründe, tamamen route tabanlı bir dağıtıma sahiptir:

```
src/features/<feature-name>/
├── route.ts          # Express Router - tüm endpoint tanımları
├── controller.ts     # Request/Response işleme
├── service.ts        # İş mantığı, DB işlemleri, transaction'lar
├── schema.ts         # Zod validation şemaları
├── types.ts          # Feature-spesifik tipler (opsiyonel)
├── fetchers.ts       # ResponseModelBuilder includes fetcher'ları (opsiyonel)
├── config.ts         # Feature konfigürasyonu (opsiyonel)
└── <sub-feature>/    # Alt feature (kendi route/controller/service yapısıyla)
```

Bazı feature'lar alt feature'lara ayrılır. Örneğin:
- `user/` → `item/`, `notification/`, `store/`
- `notification/` → `campaign/`, `delivery/`, `device/`, `preference/`, `push/`, `template/`
- `marketplace/` → `order/`, `pair/`, `trade/`, `engine/`
- `store/` → `item/`, `sale/`
- `leverage/` → `order/`, `position/`, `favorite/`, `binance/`

### Request Akışı

```
HTTP Request
  → CORS
  → Rate Limiter
  → JSON Parser
  → [authenticator middleware] (korumalı route'lar için)
      → Firebase token doğrula
      → User roles/permissions DB'den yükle
      → SecurityContext oluştur (AsyncLocalStorage)
  → [requirePermission] (yetki gerektiren endpoint'ler için)
  → [validator(schema)] (Zod validation)
  → Controller
      → Request'ten veri parse et
      → Service'i çağır
  → Service
      → İş mantığı uygula
      → Prisma transaction (gerekirse)
      → Event emit / Queue'ya ekle (side effect'ler için)
      → Result döndür
  → Controller
      → ResponseModelBuilder ile response oluştur
      → includes varsa fetcher'ları çalıştır
  → Response
```

### Response Formatı

**Tek obje:**
```json
{ "data": { "id": "...", "name": "..." } }
```

**Liste (cursor pagination):**
```json
{ "data": [...], "cursor": "next-cursor-value", "limit": 20 }
```

**Hata:**
```json
{ "status": "error", "message": "Kayıt bulunamadı", "code": "ENTITY_NOT_FOUND" }
```

ErrorCode enum değerleri: `ENTITY_NOT_FOUND`, `CONFLICT`, `VALIDATION_ERROR` ve diğerleri (`src/core/types/error.ts`).

### SecurityContext & RBAC

```typescript
// src/core/config/context.ts
AsyncLocalStorage<SecurityContext>

SecurityContext = {
  userId: string;
  roles: string[];
  permissions: string[];
}
```

Her authenticated request için `auth.ts` middleware'ı:
1. Firebase token'ı doğrular
2. DB'den user'ın role ve permission'larını çeker
3. `SecurityContext` oluşturup `AsyncLocalStorage`'a yazar
4. Herhangi bir service'ten `getContext()` ile erişilebilir

Permission kontrolü: `requirePermission("items.create")` middleware'ı ile route seviyesinde yapılır.

### ResponseModelBuilder & Includes

```typescript
// Controller'da kullanım örneği
const result = await service.getUser(id);
return new ResponseModelBuilder(result)
  .include("wallet", walletFetcher)      // ?includes=wallet
  .include("items", itemsFetcher)         // ?includes=items
  .build(req, res);
```

Client `?includes=wallet,items` query parametresi gönderdiğinde, ilgili fetcher fonksiyonları lazy olarak çalıştırılır ve response'a eklenir.

---

## Feature'lar

| Feature | Route | Açıklama |
|---------|-------|----------|
| **auth** | `/auth` | Firebase Authentication (kayıt, giriş, token) |
| **user** | `/users` | Kullanıcı profili, envanter, mağaza, bildirim ayarları |
| **wallet** | `/wallets` | Cüzdan yönetimi, bakiye, transfer, Solana entegrasyonu, pool sistemi |
| **item** | `/items` | Oyun item kataloğu, CRUD |
| **category** | `/categories` | Item kategorileri |
| **game** | `/games` | Platform oyunları yönetimi |
| **store** | `/store` | Kullanıcılar arası item satışı, teklif (bid) sistemi |
| **marketplace** | `/marketplace` | Order book tabanlı item borsası (emir defteri, eşleşme motoru) |
| **caravan** | `/caravan` | Kervan ticaret sistemi (item + topup) |
| **leverage** | `/orders`, `/positions`, `/favorites` | Kaldıraçlı kripto trading (Binance entegrasyonu) |
| **p2p** | `/offers`, `/trades` | Peer-to-peer ticaret |
| **signal** | `/signals` | Trading sinyal sistemi |
| **photon** | `/photon` | Oyun sunucusu entegrasyonu (Minerift, Fight Arena, Mergefall) |
| **leaderboard** | `/leaderboards` | Sıralama tabloları (oyun bazlı, ödüllü) |
| **reward** | `/rewards` | Ödül kampanyaları, günlük görevler |
| **notification** | `/notifications` | Bildirim sistemi (push, kampanya, template, tercih) |
| **subscription** | `/subscriptions` | Abonelik planları (Apple/Google IAP) |
| **purchase** | `/purchases` | Uygulama içi satın alma (Google Play) |
| **friend** | `/friends` | Arkadaşlık sistemi (istek, kabul) |
| **role** | `/roles` | Rol yönetimi (admin) |
| **permission** | `/permissions` | Yetki yönetimi (admin) |
| **configuration** | `/configurations` | Uygulama konfigürasyonu (key-value) |
| **refinement** | `/refinement` | Item geliştirme/upgrade sistemi |
| **showcase** | `/showcase` | Kullanıcı vitrin sistemi |
| **pnl** | `/pnl` | Kâr/zarar takibi |
| **statistics** | `/statistics`, `/stats` | İstatistikler |
| **lfa** | `/lfa` | LFA oyun modu |
| **bot** | `/admin/bots` | Otomatik trading bot yönetimi (admin) |
| **store-product** | `/store-products` | Mağaza ürünleri |
| **store-provider** | (dahili) | Apple/Google IAP adaptörleri (adapter pattern) |
| **avatar** | `/avatars` | Kullanıcı avatarları |
| **pre-registration** | `/pre-registrations` | Ön kayıt sistemi (e-posta doğrulama) |
| **health** | `/health` | Sağlık kontrolü endpoint'i |
| **app** | `/app-info` | Uygulama versiyon bilgisi |
| **ui-log** | `/logs` | Frontend hata loglama |
| **refund** | `/refund` | Google Play iade webhook |
| **click** | - | Click tracking |

---

## Event Sistemi

Projede **3 farklı event mekanizması** kullanılır:

### 1. In-Process EventEmitter (`src/core/config/eventBus.ts`)

Node.js `EventEmitter` tabanlı, senkron, aynı process içinde çalışır. `globalThis` üzerinde singleton olarak tutulur (max 50 listener).

**Kullanım alanı**: Store satış/bid işlemleri gibi, aynı request cycle içinde tetiklenmesi gereken yan etkiler.

**Mevcut event'ler:**
| Event | Consumer | Açıklama |
|-------|----------|----------|
| `storeItem.purchase.completed` | `store.sale.consumer.ts` | Satış tamamlandığında `StoreSale` kaydı oluşturur |
| `storeItem.purchase.completed` | `store.item.consumer.ts` | Satılan item'ın açık tekliflerini iptal eder, dondurulan bakiyeleri serbest bırakır |

```typescript
// Event emit (src/features/store/item/store.item.event.ts)
emitPurchaseCompleted(payload);

// Event dinle
onPurchaseCompleted((payload) => { ... });
```

### 2. BullMQ Kuyrukları (Async Job Processing)

Redis üzerinde çalışan, retry mekanizmalı, asenkron job kuyruğu. API Server job'u kuyruğa ekler, Worker process'i işler.

| Kuyruk | Dosya | Açıklama |
|--------|-------|----------|
| `market-order-queue` | `marketplace/order/market.order.queue.ts` | Marketplace emir eşleşme |
| `notification-event-queue` | `notification/notification.queue.ts` | Bildirim olaylarını işle (5 retry, exponential backoff) |
| `reward-event-queue` | `reward/reward.queue.ts` | Ödül dağıtımı (5 retry, exponential backoff) |
| `leaderboard_entry` | `leaderboard/leaderboard.queue.ts` | Leaderboard skor girişi |
| `bot-trading` | `bot/bot.queue.ts` | Trading bot çalıştırma |

### 3. Redis Pub/Sub (Real-time WebSocket)

Redis'in publish/subscribe mekanizması üzerinden, Worker'dan API Server'a (WebSocket) gerçek zamanlı mesaj iletimi.

**Akış:**
```
Worker (NotificationEventWorker)
  → Redis'e publish ("notifications:new" channel)
API Server (wssOnline.ts)
  → Redis'ten subscribe
  → İlgili WebSocket client'a ilet
```

---

## Background Workers

Worker process'inde (`src/workers/run-worker.ts`) 9 BullMQ worker çalışır:

| Worker | Açıklama |
|--------|----------|
| **PositionWorker** | Kaldıraçlı pozisyon yönetimi |
| **OrderWorker** | Kaldıraçlı emir işleme, pozisyon oluşturma |
| **MarketOrderWorker** | Marketplace emir eşleşme motoru |
| **CampaignWorker** | Bildirim kampanyası çalıştırma |
| **PushWorker** | Firebase push notification batch gönderimi |
| **NotificationEventWorker** | Bildirim event'lerini işle, WebSocket'e ilet (concurrency: 10) |
| **LeaderboardWorker** | Leaderboard skor hesaplama |
| **RewardWorker** | Ödül dağıtımı (strategy pattern) (concurrency: 10) |
| **TradingBotWorker** | Otomatik trading bot stratejilerini çalıştır |

---

## Zamanlanmış Görevler (Cron Jobs)

`src/jobs/scheduler.ts` içinde `node-cron` ile tanımlı:

| Schedule | Görev | Açıklama |
|----------|-------|----------|
| `1 0 * * *` (günlük 00:01 UTC) | Caravan status updates | Kervan durumu güncelleme |
| `0 7 * * *` (günlük 07:00 UTC) | Reward reminders | Günlük ödül hatırlatma bildirimi |
| `0 * * * *` (saatlik) | Wallet snapshots | Cüzdan bakiye snapshot'ları (PnL için) |
| `*/5 * * * *` (5 dk'da bir) | Bot trading | Tüm bot'ları çalıştır (kuyruğa ekler) |
| `*/5 * * * *` (5 dk'da bir) | Market 24h stats | Trade pair 24 saatlik istatistiklerini güncelle |
| `* * * * *` (dakikalık) | Expired orders | Süresi dolan LIMIT emirlerini iptal et |
| `5 0 * * *` (günlük 00:05 UTC) | Leaderboard rewards | Günlük leaderboard ödüllerini dağıt |

---

## Veritabanı

### Genel Bilgiler

- **ORM**: Prisma 6.x
- **DB**: PostgreSQL 16
- **Şema**: `prisma/schema.prisma` (67 model, 42 enum)
- **Migration'lar**: `prisma/migrations/` (80+ migration, Ekim 2025'ten beri)

### Önemli Modeller

| Model | Açıklama |
|-------|----------|
| `User` | Kullanıcı (Firebase Auth UID primary key) |
| `Wallet` | Cüzdan (Solana entegrasyonu, pool sistemi) |
| `WalletTransaction` | Cüzdan hareket geçmişi |
| `Item` / `UserItem` | Item kataloğu / Kullanıcı envanteri |
| `StoreItem` / `StoreSale` | Mağaza listelemesi / Satış kaydı |
| `MarketOrder` / `MarketTrade` | Marketplace emri / İşlem kaydı |
| `Order` / `Position` | Kaldıraçlı emir / Pozisyon |
| `Signal` / `SignalCycle` | Trading sinyalleri |
| `NotificationTemplate` / `NotificationDelivery` | Bildirim şablonları / Gönderim kaydı |
| `SubscriptionPlan` / `UserSubscription` | Abonelik planı / Kullanıcı aboneliği |
| `RewardCampaign` / `UserRewardProgress` | Ödül kampanyası / İlerleme takibi |

### Migration Yönetimi

```bash
# Development: Yeni migration oluştur
npm run prisma:migrate:dev

# Production: Bekleyen migration'ları uygula
npm run prisma:migrate:prod

# Reset (DİKKAT: Tüm veriyi siler!)
npm run prisma:migrate:reset
```

---

## WebSocket

`src/sockets/wssOnline.ts` dosyasında `ws` kütüphanesi ile kurulan WebSocket sunucusu, HTTP server ile aynı port üzerinde çalışır.

**Çalışma prensibi:**
1. Client WebSocket bağlantısı kurar
2. Server Redis pub/sub channel'larına subscribe olur
3. Worker bildirim işlediğinde Redis'e publish eder
4. Server ilgili client'a mesajı iletir

---

## Test Mimarisi

### Genel Yaklaşım

- **Tür**: Integration / E2E (gerçek HTTP istekleri, gerçek DB)
- **Framework**: Jest + Supertest
- **Mock seviyesi**: Minimal (sadece Firebase Auth ve nodemailer)
- **Çalışma modu**: Serial (`maxWorkers: 1`, `runInBand`)
- **Timeout**: 60 saniye

### Dosya Yapısı

```
tests/
├── setup/
│   ├── test-env.ts          # NODE_ENV=test, FIREBASE_AUTH_MOCK=true, TEST_DB_RESET_MODE=light
│   └── test-teardown.ts     # afterAll: Prisma/Redis/BullMQ disconnect
├── helpers/
│   ├── app.ts               # Express app instance (re-export)
│   └── auth.ts              # signInAs(email), bearerToken(token)
├── utils/
│   ├── databaseReset.ts     # DB reset stratejileri (full/light/hybrid)
│   └── resetDatabase.ts     # Wrapper
├── seed/
│   ├── seed.start.ts        # Global seed (permissions, roles, 3 test user)
│   └── *.seed.json          # Seed data dosyaları
└── <feature>/
    ├── <feature>.test.ts    # Test dosyası
    └── seed/
        └── <feature>.start.ts  # Feature-spesifik seed
```

### Firebase Auth Mock

`src/test-support/firebase-auth.mock.ts`:
- `NODE_ENV=test` olduğunda otomatik aktif olur
- E-posta adresinden deterministik UID üretir (SHA-256)
- In-memory kullanıcı cache'i tutar, cache'te yoksa DB'den çeker
- `mock-token.` prefix'li test token'ları oluşturur
- Firebase Admin SDK interface'ini taklit eder

### DB Reset Stratejileri

| Mod | Açıklama | Kullanım |
|-----|----------|----------|
| `full` | `prisma migrate reset` (tam sıfırlama) | İlk kurulum |
| `light` | Tüm tabloları truncate (hızlı) | Varsayılan (test arası) |
| `hybrid` | İlk çağrıda full, sonrakilerde light | Opsiyonel |

---

## Harici Entegrasyonlar

| Servis | Kullanım | Dosya(lar) |
|--------|----------|------------|
| **Firebase Auth** | Kullanıcı authentication & token doğrulama | `src/core/config/firebase.ts`, `src/core/middlewares/auth.ts` |
| **Firebase Cloud Messaging** | Push notification gönderimi | `src/core/firebase/push.service.ts` |
| **Binance API** | Kaldıraçlı trading için fiyat/emir verileri | `src/features/leverage/binance/` |
| **Google Play** | IAP doğrulama, iade webhook | `src/features/store-provider/google.adapter.ts`, `src/features/refund/` |
| **Apple App Store** | IAP doğrulama | `src/features/store-provider/apple.adapter.ts` |
| **Solana (Web3)** | Kripto cüzdan bağlama, transfer | `src/features/wallet/` |
| **SMTP (Nodemailer)** | E-posta gönderimi (ön kayıt doğrulama vb.) | `src/core/config/transporter.ts` |

---

## Operasyonel Scriptler

`scripts/` klasöründe bakım ve veri yönetimi scriptleri bulunur:

| Script | Açıklama |
|--------|----------|
| `bootstrap-market.ts` | Marketplace ilk kurulumu |
| `create-trade-pairs.ts` | Trade pair'leri oluştur |
| `setup-trading-bots.ts` | Trading bot'ları kur |
| `fund-bots.ts` / `topup-bots.ts` | Bot'lara bakiye yükle |
| `backfill-default-avatar.ts` | Varsayılan avatar ata |
| `give-items.ts` | Kullanıcılara item ver |
| `seed-marketplace-notification-templates.ts` | Bildirim şablonlarını yükle |
| `migrate-wallet-pools.ts` | Cüzdan pool migration |

Çalıştırma: `npx ts-node scripts/<script-name>.ts`
