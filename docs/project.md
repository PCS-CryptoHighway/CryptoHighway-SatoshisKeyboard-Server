# Proje Dokümantasyonu (v1.0.0)

Bu doküman Crypto Highway projesinin mimarisini, klasör yapısını, kullanılan teknolojileri, kurulum ve çalışma adımlarını, test altyapısını, veri modeli (ER), scriptleri ve operasyonel bileşenleri (Prisma, Redis, Docker, .env) kapsar. Belge sürümlenebilir ve düzenli güncellenecektir.

Güncelleme Tarihi: 2025-08-26

---

## Genel Bakış

- Tür: Node.js + TypeScript, Express tabanlı REST API
- Amaç: Oyun içi varlıklar, kullanıcı cüzdanı, P2P teklif/trade, karavan rotasyonları, konfigürasyon yönetimi
- Mimari: Feature-tabanlı modüler yapı + `core` altyapı modülü

---

## Klasör Yapısı (Özet)

```
src/
  app.ts           # Express app kurulumu
  server.ts        # Sunucu başlatma, WSS
  core/            # Ortak altyapı (config, middlewares, rest, services, types)
  features/        # Feature modülleri (auth, item, game, offer, caravan, ...)
  sockets/         # WebSocket servisleri
  utils/           # Yardımcılar (validasyon, profane, filterParser, ...)
seed/              # Seed verileri ve başlatıcılar
prisma/            # Prisma şema ve migration'lar
  schema.prisma
  migrations/
docs/              # Dokümantasyon (core.md, features.md, project.md)
tests/             # Jest testleri ve test seed'leri
```

Detaylı feature açıklamaları için `docs/features.md`, core için `docs/core.md`.

---

## Kullanılan Teknolojiler

- Dil: TypeScript (ts-node-dev, tsc)
- Web: Express 5
- ORM: Prisma (@prisma/client, prisma)
- Veri Tabanı: PostgreSQL (DATABASE_URL)
- Validasyon: Zod
- Kimlik: Firebase Admin (ID token doğrulama), Firebase REST (test kullanıcı işlemleri)
- Önbellek: Redis (redis v5)
- Loglama: Winston + Daily Rotate File
- API Dokümanı: swagger-jsdoc + swagger-ui-express (OpenAPI 3)
- WebSocket: ws
- Test: Jest, Supertest, ts-jest
- Araçlar: dotenv-cli, cross-env, ESLint, Prettier

---

## Uygulama Mimarisi

- Core modülü
  - config: `db` (PrismaClient), `logger`, `redis`, `firebase`, `swagger`, `env`, `eventBus`, `transporter`
  - middlewares: `auth` (Firebase token), `permission`, `validator` (Zod), `logger`, `error`
  - rest: `ResponseModelBuilder` (includes), `result` tipleri
  - services: `rulesService` (iş kuralları), `redis.service`, `permission.service`
  - types: `HttpError`, `AuthRequest`, request şemaları
- Feature modülleri
  - controller → service → repository (Prisma) akışı
  - schema (Zod) ile hem controller girişinde hem service katmanında doğrulama
  - routes’ta permission ve validator zinciri
  - rules (opsiyonel) iş kurallarını merkezi kayıt ile çalıştırır
- Yanıt Kalıbı
  - Tekil ve koleksiyon çıktılarında `ResponseModelBuilder` ile includes destekli, tutarlı sözleşmeler
- Güvenlik
  - JWT (Firebase ID Token) doğrulama, `SecurityContext` ile ALS tabanlı rol/permission bağlamı

---

## Veri Modeli (Entity-Relation)

Prisma şeması `prisma/schema.prisma` temel varlıkları:

- User (1-1 Wallet, 1-N UserItem, 1-N UserRole, 1-N ExchangeOffer, 1-N Trade ilişkileri)
- Wallet (User ile birebir, `solanaWalletAddress` opsiyonel unique)
- Role, Permission, RolePermission (N-N)
- Game, Category, Item (Item → Game/Category)
- UserItem (User-Item M:N, quantity içerir)
- CaravanRotation (type: DAILY/WEEKLY, items: CaravanRotationItem)
- StoreProduct (TopUp ve CaravanRotationItem ile ilişkili)
- TopUp ve TopupTransaction (kullanıcı bazlı topup işlemleri)
- CaravanPurchase (karavan üzerinden item satın alımı)
- ExchangeOffer (makerId → User, status/fundingStatus), ExchangeTrade (offer ve iki kullanıcı arası trade)
- Enum’lar: Currency (USD, PCS, USDT, PIX), OfferStatus, FundingStatus, TradeStatus, RotationType

Bu bölüm ER diyagramı için referanstır; diyagram aracınızla `schema.prisma`dan görsel üretebilirsiniz.

---

## Ortam Değişkenleri ve Yapılandırma

- .env dosyaları: `.env.development`, `.env.test`, `.env.production`
  - DATABASE_URL, REDIS_URL, FIREBASE_API_KEY, SMTP_HOST/USER/PASS, LOG_LEVEL vb.
- Yükleme: `src/core/config/env.ts` dosyası `NODE_ENV`e göre ilgili `.env.*` dosyasını yükler ve loglar.

---

## Scriptler (package.json)

- Geliştirme:
  - `dev`: `.env.development` yükler, Prisma seed çalıştırır, ts-node-dev ile sunucuyu başlatır
  - `start`: production build çalıştırır (`dist/server.js`)
  - `build`: TypeScript derlemesi
- Kod Kalitesi:
  - `lint`, `lint:fix`, `format`, `format:check`, `check:types`
- Test:
  - `test:prepare`: `.env.test` ile `prisma migrate reset --force --skip-seed`
  - `test`, `test:watch`, `test:coverage`, `test:debug`, `test:file`
- Prisma:
  - `prisma:generate:*`: client üretimi (dev/test/prod)
  - `prisma:migrate:dev`: develop migration
  - `prisma:migrate:prod` ve `:test`: deploy
  - `prisma:db:pull:*`: şemayı veritabanından çekme

---

## Kurulum ve Çalıştırma

1. Gereksinimler: Node 18+, npm; PostgreSQL ve Redis
2. Depoyu klonlayın, bağımlılıkları yükleyin:
   - `npm install`
3. Ortam dosyalarını oluşturun:
   - `.env.development`, `.env.test`, `.env.production` (DATABASE_URL, REDIS_URL vb.)
4. Prisma client üretimi ve migration’lar:
   - Dev: `npm run prisma:migrate:dev`
   - Test: `npm run prisma:migrate:test`
   - Prod: `npm run prisma:migrate:prod`
5. Seed (gerekliyse):
   - `npx prisma db seed` veya `npm run dev` ilk çalıştırmada otomatik
6. Uygulamayı çalıştırın:
   - Dev: `npm run dev`
   - Prod: `npm run build && npm start`

---

## Test Altyapısı

- Jest + Supertest
- `npm run test` → `.env.test` ile veritabanı reset + jest
- Test dizini: `tests/` (feature bazlı, seed/start dosyaları mevcut)
- CI/CD’de izolasyon için `.env.test` veritabanı kullanımı

---

## Docker (Öneri)

Proje Dockerfile/docker-compose içermiyor. Örnek kompozisyon:

- postgres: veritabanı (DATABASE_URL ile eşleştir)
- redis: cache/queue
- app: node:18-alpine tabanlı, `npm ci && npm run build && npm start`
  Not: Production için `NODE_ENV=production`, `prisma migrate deploy` adımı eklenmeli.

---

## Redis

- Client: `src/core/config/redis.ts`, `initRedis()` ile bağlantı
- Servis: `src/core/services/redis.service.ts` (JSON set/get/del, TTL destekli)
- Kullanımlar: doğrulama kodu cache’i, genel amaçlı cache

---

## Swagger (OpenAPI)

- Kurulum: `src/core/config/swagger.ts`
- UI: `/api-docs`
- Kaynak: `./src/features/**/*.ts` içindeki JSDoc/OpenAPI açıklamaları

---

## Loglama ve Hata Yönetimi

- Logger: Winston + günlük rotasyonu (`logs/` dizini)
- Global hata yakalayıcı: `src/core/middlewares/error.ts`, `HttpError` sözleşmesi

---

## Güvenlik ve Yetkilendirme

- Doğrulama: Firebase Admin ile ID token verify
- Bağlam: `AsyncLocalStorage` tabanlı `SecurityContext`
- Yetki: `requirePermission(resource/ACTION, allowRoles)` ve `checkPermission()`

---

## WebSocket

- `src/sockets/wssOnline.ts`: çevrimiçi kullanıcı takibi veya gerçek zamanlı olaylar (ihtiyaca göre genişletilebilir)

---

## Sürümleme ve Değişiklik Yönetimi

- Bu doküman sürümlendirilmiştir. Değişikliklerde başlıktaki sürüm ve tarih güncellenmelidir.
- Öneri: SemVer (örn. v1.1.0 – yeni feature dokümantasyonu; v1.0.1 – düzeltmeler)

---

## SSS / İpuçları

- Includes nasıl çalışır? Controller’da `ResponseModelBuilder({ includeKey: fetcher })` ile talep edilen includes (`?includes=...`) dinamik eklenir.
- Sort nasıl yazılır? `field:asc,other:desc`
- Query nasıl yazılır? `field==value`, `age>=18`, `name=cont=john`

---

## İlgili Belgeler

- `docs/core.md`: Çekirdek altyapı ve bileşenler
- `docs/features.md`: Tüm feature’ların detaylı açıklamaları
