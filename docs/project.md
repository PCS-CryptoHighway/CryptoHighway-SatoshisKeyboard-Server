# 🛠️ Cripto Highway Backend - Project Documentation

Bu döküman, Cripto Highway projesinin backend tarafında gerçekleştirilen kurulum, yapılandırma ve geliştirilen tüm özellikleri kapsamlı bir şekilde açıklamaktadır. Proje Node.js, Express.js ve TypeScript ile geliştirilmiş olup; PostgreSQL, Prisma ORM, Redis, Firebase, WebSocket gibi güçlü teknolojilerle desteklenmektedir. Kodlama, production-ready prensipleri gözetilerek inşa edilmiştir.

---

## 🚀 Proje Kurulumu

### 📦 Temel Kurulumlar

- Node.js ve Express.js kurulumu yapıldı.
- TypeScript ile çalışma ortamı oluşturuldu (`tsconfig.json` yapılandırıldı).
- Ortak kullanılacak middleware'ler yüklendi ve konfigüre edildi:
  - `cors`
  - `express.json()`
  - `express-rate-limit`

### 🧱 Katmanlı Mimari Kurulumu

- `core/` modülü oluşturuldu ve sistemin altyapısı buraya taşındı.
- Ortak yapılandırmalar `core/config` altında toplandı.

---

## ⚙️ Core Configurasyonlar

### .env Ortamları

- `development`, `test`, ve `production` ortamları için `.env` yapılandırmaları tanımlandı.

### Veri Tabanı

- PostgreSQL kurulumu gerçekleştirildi.
- Prisma ORM entegre edildi ve konfigüre edildi.
- Migration ve seeding işlemleri için Prisma CLI komutları hazırlandı.

### Redis

- Redis kurulumu gerçekleştirildi.
- Cache altyapısı `ioredis` ile konfigüre edildi.

### Firebase

- Firebase projesi oluşturuldu.
- Google ve Email tabanlı kimlik doğrulama etkinleştirildi.
- `idToken` doğrulama ve kullanıcı kontrolü için yapı kuruldu.

### Swagger / OpenAPI

- Swagger konfigürasyonu yapıldı.
- OpenAPI dökümantasyonu otomatik olarak üretilecek şekilde yapılandırıldı.

---

## 🧩 Middleware Yapısı

### Core Middleware'ler

- `logger`: Winston ile isteklerin ve hataların loglanması sağlandı.
- `errorHandler`: Tüm hatalar burada toplanır ve standart log + response üretimi yapılır.
- `auth`: Firebase idToken doğrulama yapılır, doğrulanan kullanıcı `req.auth`'a atanır.
- `validator`: Endpoint bazlı gelen veriler validate edilir (DTO/schemas).
- `permission`: Route bazlı yetki kontrolü yapılır.

---

## 📤 Core REST Response Altyapısı

### Response Model Builders

- `ResponseModelBuilder`, `CollectionModel`, `PageModel`, `ListModel` sınıfları oluşturuldu.
- İsteklerde `include` parametresi varsa ilgili modeller dahil edilir.
- `RequestModel` sınıfı yazıldı:
  - `query`, `search`, `page`, `size`, `sort` gibi parametreler parse edilir.

### Error Handling

- `HttpError` sınıfı ile özelleştirilmiş hata fırlatma altyapısı oluşturuldu.

---

## 👥 Authentication & Authorization

- Firebase tabanlı `auth` middleware geliştirildi.
- `role` ve `permission` sistemleri geliştirildi.
  - Roller için CRUD endpointler.
  - İzinler için CRUD endpointler.
  - Prisma ile ilişkisel yapı kurulumu.
  - `permission middleware` ile yetki kontrolü sağlandı.

---

## 🧪 Test Altyapısı

- Jest + Supertest ile tüm sistem için test ortamı kuruldu.
- Her test izole çalışır, kendi test verisi (seed) ile başlatılır.
- Feature bazlı test klasörleri:
  - `user.test.ts`
  - `role.test.ts`
  - `permission.test.ts`
  - `wallet.test.ts`
  - vs...

---

## 📬 E-posta Doğrulama Sistemi

- `nodemailer` ile transporter kuruldu.
- Kullanıcılara doğrulama maili gönderilebiliyor.
- Doğrulama sistemi testleri yazıldı.

---

## 🧩 Geliştirilen Feature’lar

### 🔐 User Feature

- `/users/me` endpointi ile kullanıcıya özel işlemler yapılır.
- `POST`, `GET`, `DELETE`, `UPDATE` endpointleri mevcut.

### 🎭 Role & Permission

- CRUD işlemleri ve ilişkisel yapı kuruldu.
- Admin panelleri için yetkilendirme mantığı entegre edildi.

### 🏷️ Item / Category / Game / Wallet

- Her biri için:
  - Schema ve types dosyaları tanımlandı.
  - Yetkili CRUD endpointler yazıldı.
  - Validasyonlar tamamlandı.
  - Test dosyaları yazıldı.

---

## 🔁 Real-time Altyapı (WebSocket)

- WebSocket sunucusu kuruldu.
- Oyuna bağlı aktif kullanıcı sayısını anlık olarak döndürür.
- Gerekirse diğer oyun içi işlemlerde de genişletilebilir.

---

## 📚 Kullanılan Teknolojiler

| Teknoloji         | Açıklama                           |
| ----------------- | ---------------------------------- |
| Express.js        | HTTP sunucusu ve routing altyapısı |
| TypeScript        | Güvenli ve ölçeklenebilir JS       |
| PostgreSQL        | İlişkisel veritabanı               |
| Prisma ORM        | Type-safe DB işlemleri             |
| Firebase          | Auth ve kullanıcı yönetimi         |
| Redis             | Cache ve Pub/Sub işlemleri         |
| Jest              | Test frameworkü                    |
| Supertest         | HTTP test araçları                 |
| Winston           | Loglama sistemi                    |
| Nodemailer        | E-posta doğrulama                  |
| WebSocket         | Gerçek zamanlı veri akışı          |
| Swagger (OpenAPI) | API dökümantasyonu                 |

---

## 📁 Proje Yapısı

```text
├── src
│   ├── core
│   │   ├── config
│   │   ├── middleware
│   │   ├── rest
│   │   └── logger
│   ├── features
│   │   ├── user
│   │   ├── role
│   │   ├── permission
│   │   ├── item
│   │   ├── wallet
│   │   └── ...
│   ├── tests
│   │   └── ...
│   └── main.ts
├── prisma
│   ├── schema.prisma
│   └── seed.ts
├── .env
├── tsconfig.json
├── package.json
└── README.md
```
