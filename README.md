# CryptoHighway Backend

CryptoHighway platformunun backend API sunucusu ve worker servisi. Node.js/Express/TypeScript üzerine kurulu, PostgreSQL, Redis, Firebase Auth ve BullMQ kullanan bir monorepo yapısındadır.

## Tech Stack

| Teknoloji | Versiyon | Kullanım |
|-----------|----------|----------|
| Node.js | 18+ | Runtime |
| TypeScript | 5.x | Dil |
| Express | 5.x | HTTP framework |
| Prisma | 6.x | ORM (PostgreSQL) |
| PostgreSQL | 16 | Veritabanı |
| Redis | 7 | Cache, Pub/Sub, BullMQ |
| BullMQ | 5.x | Kuyruk & background job'lar |
| Firebase Admin | 13.x | Authentication |
| Zod | 3.x | Request validation |
| Winston | 3.x | Logging |
| ws | 8.x | WebSocket |
| node-cron | 4.x | Zamanlanmış görevler |
| PM2 | - | Production process manager |

## Gereksinimler

- **Node.js** v18 veya üzeri
- **npm** v9 veya üzeri
- **Docker & Docker Compose** (PostgreSQL ve Redis için)
- **Firebase** service account JSON dosyası (`secrets/` klasörüne konulmalı)

## Hızlı Başlangıç (Development)

### 1. Altyapı Servislerini Başlat

PostgreSQL 16 ve Redis 7'yi Docker ile ayağa kaldır:

```bash
docker-compose up -d
```

Bu komut şunları başlatır:
- **PostgreSQL** → `localhost:5432` (user: `dev`, password: `devpass`, db: `cryptohighway`)
- **Redis** → `localhost:6379`

### 2. Bağımlılıkları Kur

```bash
npm install
```

### 3. Environment Değişkenlerini Ayarla

`.env.example` dosyasını kopyalayıp `.env` olarak düzenle:

```bash
cp .env.example .env
```

Zorunlu değişkenleri doldur (detaylar aşağıdaki [Environment Variables](#environment-variables) bölümünde).

### 4. Firebase Service Account

Firebase Console'dan service account JSON dosyasını indir ve `secrets/` klasörüne koy. Firebase Admin SDK bu dosyayı kullanarak token doğrulama yapar.

### 5. Veritabanını Hazırla

```bash
# Prisma client oluştur
npx prisma generate

# Migration'ları çalıştır
npx prisma migrate deploy

# Seed data yükle (opsiyonel)
npx prisma db seed
```

### 6. Uygulamayı Başlat

```bash
npm run dev
```

Bu komut **iki process'i aynı anda** başlatır:
- **API Server** → `http://localhost:3000` (Express HTTP sunucusu + WebSocket)
- **Worker** → BullMQ worker'ları + cron job scheduler

Swagger API dokümantasyonu: `http://localhost:3000/api-docs`

---

## Environment Variables

Tüm değişkenlerin listesi ve açıklamaları `.env.example` dosyasında bulunur. Kritik olanlar:

| Değişken | Açıklama | Zorunlu |
|----------|----------|---------|
| `DATABASE_URL` | PostgreSQL bağlantı URL'i | Evet |
| `REDIS_HOST` | Redis sunucu adresi | Evet |
| `REDIS_PORT` | Redis port | Evet |
| `REDIS_PASSWORD` | Redis şifresi (varsa) | Hayır |
| `FIREBASE_API_KEY` | Firebase API anahtarı | Evet |
| `HOST` | Sunucu bind adresi (varsayılan: `127.0.0.1`) | Hayır |
| `NODE_ENV` | Ortam (`development` / `test` / `production`) | Hayır |
| `LOG_LEVEL` | Log seviyesi (`debug` / `info` / `warn` / `error`) | Hayır |
| `SMTP_HOST` | E-posta SMTP sunucusu | Evet* |
| `SMTP_USER` | SMTP kullanıcı adı | Evet* |
| `SMTP_PASS` | SMTP şifresi | Evet* |

*E-posta gönderimi gerektiren özellikler için zorunlu (pre-registration vb.)

Tüm değişkenler için `.env.example` dosyasına bakın.

---

## NPM Scripts

### Geliştirme

| Script | Açıklama |
|--------|----------|
| `npm run dev` | API + Worker birlikte başlatır (concurrently) |
| `npm run dev:api` | Sadece API sunucusunu başlatır (ts-node-dev, hot reload) |
| `npm run dev:worker` | Sadece Worker'ı başlatır (ts-node-dev, hot reload) |

### Build & Production

| Script | Açıklama |
|--------|----------|
| `npm run build` | TypeScript → JavaScript derler (`dist/` klasörüne) |
| `npm run start` | Derlenmiş API + Worker'ı başlatır |
| `npm run start:api` | Derlenmiş API sunucusunu başlatır |
| `npm run start:worker` | Derlenmiş Worker'ı başlatır |

### Prisma

| Script | Açıklama |
|--------|----------|
| `npm run prisma:generate:dev` | Prisma client oluştur |
| `npm run prisma:migrate:dev` | Yeni migration oluştur ve uygula |
| `npm run prisma:migrate:prod` | Migration'ları production'a uygula (`migrate deploy`) |
| `npm run prisma:migrate:reset` | DB'yi sıfırla ve migration'ları yeniden uygula |
| `npm run prisma:db:pull:dev` | Mevcut DB şemasını Prisma'ya çek |

### Kod Kalitesi

| Script | Açıklama |
|--------|----------|
| `npm run lint` | ESLint ile lint kontrolü |
| `npm run lint:fix` | ESLint ile otomatik düzeltme |
| `npm run format` | Prettier ile formatlama |
| `npm run format:check` | Format kontrolü |
| `npm run check:types` | TypeScript tip kontrolü (compile etmeden) |

### Test

| Script | Açıklama |
|--------|----------|
| `npm test` | Test DB'yi hazırla + tüm testleri çalıştır |
| `npm run test:file <path>` | Tek test dosyası çalıştır |
| `npm run test:watch` | Watch modunda testleri çalıştır |
| `npm run test:coverage` | Coverage raporu ile testleri çalıştır |
| `npm run test:prepare` | Test DB'yi sıfırla (migration reset) |
| `npm run test:prepare:light` | Test DB'yi hızlı sıfırla (sadece truncate) |

---

## Test

### Test Ortamını Hazırla

1. PostgreSQL'de `crypto-highway-test` veritabanını oluştur:

```sql
CREATE DATABASE "crypto-highway-test";
```

2. `.env.test` dosyası zaten mevcut. Test DB URL'ini kontrol et:

```
DATABASE_URL="postgresql://dev:devpass@localhost:5432/crypto-highway-test?schema=public"
```

### Testleri Çalıştır

```bash
# Tüm testler (DB reset + full suite)
npm test

# Tek dosya
npm run test:file tests/auth/auth.test.ts

# Coverage raporu
npm run test:coverage
```

### Test Mimarisi

- **Tür**: Integration / E2E (supertest ile gerçek HTTP istekleri)
- **Firebase Auth**: Test modunda otomatik mock'lanır (`FIREBASE_AUTH_MOCK=true`)
- **DB Reset**: Her test dosyası kendi seed'ini yükler, testler arası izolasyon sağlanır
- **Seed Yapısı**: Global seed (`tests/seed/`) + feature-spesifik seed'ler (`tests/<feature>/seed/`)
- **Test Kullanıcıları**: `user@cryptohighway.com`, `anotheruser@cryptohighway.com`, `adminuser@cryptohighway.com`
- **Nodemailer**: Global mock ile e-posta gönderimi simüle edilir

---

## Production Deployment

### Build

```bash
npm run build
```

Bu komut TypeScript kodunu `dist/` klasörüne derler.

### Migration

```bash
npm run prisma:migrate:prod
```

Production veritabanına migration'ları uygular (`prisma migrate deploy` - yeni migration oluşturmaz, sadece bekleyen migration'ları çalıştırır).

### PM2 ile Başlatma

```bash
pm2 start ecosystem.config.js
```

Bu 2 process başlatır:

| Process | Açıklama |
|---------|----------|
| `api` | Express HTTP sunucusu + WebSocket |
| `worker` | BullMQ worker'ları + cron job scheduler |

> **ÖNEMLİ**: Worker process'i **kesinlikle 1 instance** olarak çalışmalıdır. Hafızada in-memory state tutar (ör. `openPositions` Map). Birden fazla instance veri tutarsızlığına yol açar.

### Sunucu Bilgileri

- **OS**: Ubuntu
- **Proje dizini**: `/home/ubuntu/crypto-highway`
- **Process manager**: PM2 (fork mode)
- Worker çökerse 5 saniye sonra otomatik yeniden başlar (`restart_delay: 5000`)

### Deploy Adımları (Özet)

```bash
# 1. Kodu çek
git pull origin main

# 2. Bağımlılıkları güncelle
npm install

# 3. Build
npm run build

# 4. Migration'ları uygula
npm run prisma:migrate:prod

# 5. Prisma client'ı yeniden oluştur
npm run prisma:generate:prod

# 6. PM2 restart
pm2 restart all
```

> **SIRA BAĞLAYICIDIR: `build` → `migrate deploy` → `prisma generate` → `pm2 restart`.**
> 5. adım (`prisma:generate:prod`) **atlanamaz**. `prisma generate` normalde
> `postinstall` ile `npm install` sırasında koşar; ancak `package.json`/lockfile
> değişmeyen bir deploy'da `npm install` no-op olur ve postinstall **koşmaz**.
> O durumda `node_modules/.prisma/client` eski şemayla kalır: migration ile
> eklenen kolon DB'de vardır ama client onu bilmez ⇒ o alana dokunan her sorgu
> `Unknown arg` ile patlar. `generate` **migrate'ten sonra, restart'tan önce**
> çalışmalıdır (aksi hâlde client, henüz var olmayan kolonla üretilir).

---

## Proje Yapısı

```
crypto-highway-backend/
├── src/
│   ├── app.ts                 # Express app konfigürasyonu (route, middleware, CORS)
│   ├── server.ts              # HTTP sunucu bootstrap (port 3000 + WebSocket)
│   ├── core/                  # Ortak altyapı (middleware, config, types, services)
│   ├── features/              # Feature modülleri (route → controller → service)
│   ├── workers/               # BullMQ background worker'lar
│   ├── jobs/                  # Cron job tanımları (scheduler)
│   ├── sockets/               # WebSocket sunucusu
│   ├── utils/                 # Yardımcı fonksiyonlar
│   ├── seed/                  # Veritabanı seed scriptleri
│   └── test-support/          # Firebase auth mock (test ortamı)
├── tests/                     # Integration & E2E testler
├── prisma/
│   ├── schema.prisma          # Veritabanı şeması (67 model)
│   └── migrations/            # Migration dosyaları
├── scripts/                   # Operasyonel/bakım scriptleri
├── secrets/                   # Firebase service account vb. (gitignore'da)
├── docs/                      # Ek dokümantasyon
├── docker-compose.yml         # PostgreSQL + Redis (development)
├── ecosystem.config.js        # PM2 production konfigürasyonu
└── ARCHITECTURE.md            # Detaylı mimari dokümantasyon
```

Detaylı mimari bilgiler için [ARCHITECTURE.md](./ARCHITECTURE.md) dosyasına bakın.

---

## API Dokümantasyonu

Swagger UI: `http://localhost:3000/api-docs`

### Genel Response Formatı

**Başarılı response (tek obje):**
```json
{ "data": { "id": "...", "name": "..." } }
```

**Başarılı response (liste):**
```json
{ "data": [...], "cursor": "...", "limit": 20 }
```

**Hata response:**
```json
{ "status": "error", "message": "...", "code": "ENTITY_NOT_FOUND" }
```
